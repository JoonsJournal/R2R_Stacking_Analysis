"""Decisive layers of a bar (PLAN B5, PLAN 5.5; D2 2.14): the layers that made an index what it is.

  overlap  the layers whose edge bounds the all-layer intersection where its width is measured (the MD and CD
           lines through the centre) — removing such a layer widens the intersection
  margin   the layers where the running minimum of the bar's MARGIN dropped (the largest drops, and the layer of
           the final minimum)
  tilt     the layers with the largest influence on the tilt slope (OLS of t_x, t_y on z: the change of the slope
           vector when the layer is left out, closed form)
  bow      the same for the curvature (the quadratic term of t_x, t_y on z)

Numbers only (numpy, shapely); the server attaches them to ④ (◆ on the event rail and the layer slider).
"""

from __future__ import annotations

import numpy as np
from shapely.geometry import LineString, Point, Polygon

from .decompose import arms

TOP = 3


def _quads(d: np.ndarray, a: float, b: float) -> tuple[np.ndarray, np.ndarray]:
    p = arms(a, b)
    return p[None, :, 0] + d[:, :, 0], p[None, :, 1] + d[:, :, 1]


def overlap_layers(z: np.ndarray, d: np.ndarray, a: float, b: float) -> list[dict]:
    """Layers owning the intersection's edges crossed by the MD (y = 0) and CD (x = 0) centre lines."""
    xs, ys = _quads(np.asarray(d, float), a, b)
    quads = []
    inter = None
    for k in range(len(xs)):
        q = Polygon(np.stack([xs[k], ys[k]], axis=1))
        if not q.is_valid:
            q = q.buffer(0)
        quads.append(q)
        inter = q if inter is None else inter.intersection(q)
        if inter.is_empty:
            return []
    if inter is None or inter.geom_type != "Polygon":
        return []
    big = 4 * max(a, b)
    out, seen = [], set()
    for side, line in (("MD+", LineString([(0, 0), (big, 0)])), ("MD−", LineString([(0, 0), (-big, 0)])),
                       ("CD+", LineString([(0, 0), (0, big)])), ("CD−", LineString([(0, 0), (0, -big)]))):
        hit = inter.exterior.intersection(line)
        if hit.is_empty:
            continue
        pt = Point(hit.coords[0] if hit.geom_type == "Point" else hit.geoms[0].coords[0])
        # the layer whose boundary passes through that point (the first in layer order on ties)
        dist = np.array([q.exterior.distance(pt) for q in quads])
        k = int(np.argmin(dist))
        if (k, side) in seen:
            continue
        seen.add((k, side))
        out.append({"layer": int(z[k]), "kind": "overlap", "side": side})
    return out


def overlap_polygon(z: np.ndarray, d: np.ndarray, a: float, b: float) -> dict | None:
    """B7 상면 겹침 그림 (D2 2.14): the all-layer intersection (design rectangle + each layer's displacement) as its
    vertices, its edges merged by the layer that makes them (the layer whose quad boundary is nearest the edge's
    middle), the design rectangle and the share of its area kept. None when the layers do not overlap."""
    xs, ys = _quads(np.asarray(d, float), a, b)
    quads, inter = [], None
    for k in range(len(xs)):
        if not (np.isfinite(xs[k]).all() and np.isfinite(ys[k]).all()):
            quads.append(None)
            continue
        q = Polygon(np.stack([xs[k], ys[k]], axis=1))
        if not q.is_valid:
            q = q.buffer(0)
        quads.append(q)
        inter = q if inter is None else inter.intersection(q)
        if inter.is_empty:
            return None
    if inter is None or inter.geom_type != "Polygon":
        return None
    v = np.asarray(inter.exterior.coords)[:-1]
    owners = []
    for i in range(len(v)):
        mid = Point((v[i] + v[(i + 1) % len(v)]) / 2)
        dist = np.array([q.exterior.distance(mid) if q is not None else np.inf for q in quads])
        owners.append(int(np.argmin(dist)))
    edges = []
    for i, k in enumerate(owners):
        seg = float(np.hypot(*(v[(i + 1) % len(v)] - v[i])))
        if edges and edges[-1]["k"] == k:
            edges[-1]["to"] = (i + 1) % len(v)
            edges[-1]["length_um"] += seg
        else:
            edges.append({"k": k, "from": i, "to": (i + 1) % len(v), "length_um": seg})
    if len(edges) > 1 and edges[0]["k"] == edges[-1]["k"]:  # the ring closes on the same layer
        edges[0]["from"] = edges[-1]["from"]
        edges[0]["length_um"] += edges[-1]["length_um"]
        edges.pop()
    p = arms(a, b)
    return {"design": p.tolist(), "polygon": v.tolist(), "area_kept": float(inter.area / Polygon(p).area),
            "edges": [{"layer": int(z[e["k"]]), "from": e["from"], "to": e["to"], "length_um": round(e["length_um"], 3)} for e in edges]}


def margin_layers(z: np.ndarray, margin: np.ndarray) -> list[dict]:
    """Where the running minimum of the MARGIN dropped: the TOP largest drops and the layer of the final minimum."""
    m = np.asarray(margin, float)
    ok = np.isfinite(m)
    if ok.sum() < 2:
        return []
    zz, mm = np.asarray(z)[ok], m[ok]
    run = np.minimum.accumulate(mm)
    drop = np.concatenate([[0.0], run[:-1] - run[1:]])
    idx = [int(i) for i in np.argsort(-drop)[:TOP] if drop[i] > 0]
    last = int(np.flatnonzero(mm == run[-1])[0])
    if last not in idx:
        idx.append(last)
    return [{"layer": int(zz[i]), "kind": "margin", "drop_pp": round(float(drop[i]), 3), "final": i == last}
            for i in sorted(idx)]


def _influence(z: np.ndarray, Y: np.ndarray, degree: int) -> np.ndarray:
    """|Δ coefficient vector| of the highest-degree term when each layer is left out (OLS, closed form)."""
    zc = (z - z.mean()) / (z.std() or 1.0)
    X = np.column_stack([zc ** p for p in range(degree + 1)])
    XtXi = np.linalg.pinv(X.T @ X)
    B = XtXi @ X.T @ Y
    R = Y - X @ B
    h = np.einsum("ij,jk,ik->i", X, XtXi, X)
    row = (XtXi @ X.T)[degree]  # the top coefficient's row of (XᵀX)⁻¹Xᵀ
    dfb = row[:, None] * R / np.maximum(1.0 - h, 1e-9)[:, None]  # (n, 2) change of that coefficient per axis
    return np.hypot(dfb[:, 0], dfb[:, 1])


def influence_layers(z: np.ndarray, tx: np.ndarray, ty: np.ndarray) -> list[dict]:
    z = np.asarray(z, float)
    Y = np.column_stack([np.asarray(tx, float), np.asarray(ty, float)])
    ok = np.isfinite(Y).all(axis=1)
    if ok.sum() < 6:
        return []
    out = []
    for kind, deg in (("tilt", 1), ("bow", 2)):
        inf = _influence(z[ok], Y[ok], deg)
        for i in np.argsort(-inf)[:TOP]:
            out.append({"layer": int(z[ok][i]), "kind": kind, "influence": round(float(inf[i] / (inf.mean() or 1.0)), 2)})
    return out


def decisive(z, d, a: float, b: float, tx, ty, margin=None) -> list[dict]:
    """All decisive layers of a bar, in layer order (one entry per layer and kind)."""
    z = np.asarray(z)
    out = overlap_layers(z, d, a, b) + influence_layers(z, tx, ty)
    if margin is not None:
        out += margin_layers(z, margin)
    return sorted(out, key=lambda r: (r["layer"], r["kind"]))
