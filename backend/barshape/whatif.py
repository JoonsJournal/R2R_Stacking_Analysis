"""④ 완성 (PLAN A8 · A7 · F2 · F4 · F5; D2 2.12): the factor split of barshape.cause on every layer, point and axis,
and what follows from it.

components()  every point's displacement d (N, m, 2) split into the factors of cause.SHAPE_FACTORS, per layer: the
              same layer split (이동 · 배율 · 회전 · 전단 + residual r) and the same whole-bar fits (z̃, z̃², odd) as
              cause.analyze, kept as series instead of the value at one layer. Σ factors = d (1e-9).
whatif()      A8: d − the dropped factors (a group = all its factors) → our rates, MARGIN, GRADE over the whole bar:
              the new margin series, the final grade, the new grade-drop layers. Nothing dropped = the original;
              everything dropped = 100 %.
arrows()      A7: the decisive point's displacement at one layer as a chain of group / factor arrows (x and y).
datum_quality() F2: the first 20 layers of a point and axis — σ per parity, the initial slope, the parity
              difference of the two Datums, the scale spread, σ/√10 as %p of the design margin.
rebase()      F4: the grades with another reference instead of the standard Datum — the mean of layers 21–40 (per
              parity) or the trend intercept (cause._datum_bias extrapolated to the Datum centre, per point and
              axis), applied to the layers after the Datum (1…20 stay as judged). Diagnostic only; the judgement is always the standard Datum. < 40 layers: not computable.
cloud()       F5: the decisive camera's first 20 layers (odd / even), its two Datums and the stable position (the
              later trend extrapolated to the Datum centre).
"""

from __future__ import annotations

import numpy as np

from . import cause

ALT_FROM, ALT_TO = 21, 40


def _zt(z: np.ndarray) -> tuple[np.ndarray, float, float]:
    zd = z[z <= cause.DATUM_LAYERS].mean() if (z <= cause.DATUM_LAYERS).any() else z.min()
    half = max((z.max() - z.min()) / 2.0, 1.0)
    return (z - zd) / half, float(zd), float(half)


def _fit_series(y: np.ndarray, cols: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """OLS of y on the columns (finite rows); each column's term on every row and the rest (NaN where y is)."""
    V = np.column_stack(list(cols.values()))
    ok = np.isfinite(y)
    out = {k: np.full(len(y), np.nan) for k in [*cols, "_rest"]}
    if ok.sum() < V.shape[1]:
        out["_rest"] = y.copy()
        for k in cols:
            out[k] = np.where(ok, 0.0, np.nan)
        return out
    coef, *_ = np.linalg.lstsq(V[ok], y[ok], rcond=None)
    for j, k in enumerate(cols):
        out[k] = np.where(ok, coef[j] * V[:, j], np.nan)
    out["_rest"] = y - V @ coef
    return out


def components(z, odd, d, params: dict, xi) -> dict[str, np.ndarray]:
    """factor key → (N, m, 2) its part of d on every layer, point and axis (Σ = d)."""
    z = np.asarray(z, float)
    odd = np.asarray(odd, bool)
    d = np.asarray(d, float)
    xi = np.asarray(xi, float)
    n, m, _ = d.shape
    zt, _, _ = _zt(z)
    one = np.ones(n)
    comp = {k: np.zeros((n, m, 2)) for k in cause.SHAPE_FACTORS}
    tx, ty = np.asarray(params["tx"], float), np.asarray(params["ty"], float)
    rot, shear = np.asarray(params["rot"], float), np.asarray(params["shear"], float)
    dxs, dys = np.asarray(params["dx"], float), np.asarray(params["dy"], float)
    for j in range(m):
        xj, yj = xi[j] if np.isfinite(xi[j]).all() else (np.nan, np.nan)
        for ax in (0, 1):
            dv = d[:, j, ax]
            if ax == 0:
                series = {"이동": tx, "배율": dxs / 2 * xj, "회전": -rot / 2 * yj, "전단": shear / 2 * yj}
            else:
                series = {"이동": ty, "배율": dys / 2 * yj, "회전": rot / 2 * xj, "전단": shear / 2 * xj}
            if not np.isfinite([xj, yj]).all():
                series = {"이동": tx if ax == 0 else ty}
            r = dv - sum(series.values())
            f = {k: np.zeros(n) for k in cause.SHAPE_FACTORS}
            if "이동" in series:
                p = _fit_series(np.where(np.isfinite(dv), series["이동"], np.nan), {"c": one, "t": zt, "b": zt**2, "z": odd.astype(float) - 0.5})
                f["f_datum"] += p["c"]
                f["f_tilt"] += p["t"]
                f["f_bow"] += p["b"]
                f["f_zigzag"] += p["z"]
                f["f_envelope"] += p["_rest"]
            if "배율" in series:
                p = _fit_series(np.where(np.isfinite(dv), series["배율"], np.nan), {"c": one, "d": zt, "p": zt**2})
                f["f_datum"] += p["c"]
                f["f_scale_drift"] += p["d"]
                f["f_scale_profile"] += p["p"]
                f["f_scale_jitter"] += p["_rest"]
            if "회전" in series:
                p = _fit_series(np.where(np.isfinite(dv), series["회전"], np.nan), {"c": one, "t": zt})
                f["f_datum"] += p["c"]
                f["f_twist"] += p["t"]
                f["f_rotation_jitter"] += p["_rest"]
            if "전단" in series:
                p = _fit_series(np.where(np.isfinite(dv), series["전단"], np.nan), {"c": one})
                f["f_datum"] += p["c"]
                f["f_shear_jitter"] += p["_rest"]
            f["f_residual"] += r
            f["f_residual"] += dv - sum(f.values())  # numerical closure
            for k in cause.SHAPE_FACTORS:
                comp[k][:, j, ax] = f[k]
    return comp


def expand(drop) -> set[str]:
    """Factor keys of a drop list (group keys → their factors). ValueError for an unknown key."""
    out: set[str] = set()
    for k in drop or []:
        if k in cause.GROUPS:
            out |= {f for f, g in cause.FACTOR_GROUP.items() if g == k}
        elif k in cause.FACTOR_GROUP:
            out.add(k)
        else:
            raise ValueError(f"unknown factor or group {k!r}")
    return out


def rates(d: np.ndarray, L, W, variant: str, on: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(L%, W%) of displacements d (barshape.margin.point_rates without the Datum step)."""
    ax_l, ax_w = (1, 0) if variant == "Y" else (0, 1)
    L, W = np.asarray(L, float)[:, None], np.asarray(W, float)[:, None]
    with np.errstate(invalid="ignore", divide="ignore"):
        lp = np.where(L > 0, 100.0 * (L - np.abs(d[:, :, ax_l])) / L, np.nan)
        wp = np.where(W > 0, 100.0 * (W - np.abs(d[:, :, ax_w])) / W, np.nan)
    lp[~on], wp[~on] = np.nan, np.nan
    return lp, wp


def _grades(margin, A, B, C) -> np.ndarray:
    out = np.full(len(margin), np.nan)
    for i, v in enumerate(margin):
        g = cause._grade(v, A[i], B[i], C[i])
        if g is not None:
            out[i] = g
    return out


def _final(margin, A, B, C) -> str | None:
    g = _grades(margin, A, B, C)
    ok = np.isfinite(g)
    return cause.GRADES[int(g[ok][-1]) - 1] if ok.any() else None


def whatif(z, odd, d, lp, wp, L, W, A, B, C, variant: str, params: dict, xi, drop, comp=None) -> dict:
    """A8: the bar's margin with the dropped factors taken out of every layer and point."""
    z = np.asarray(z, float)
    d = np.asarray(d, float)
    lp, wp = np.asarray(lp, float), np.asarray(wp, float)
    A, B, C = (np.asarray(x, float) for x in (A, B, C))
    on = np.isfinite(lp) | np.isfinite(wp)
    comp = comp if comp is not None else components(z, odd, d, params, xi)
    keys = expand(drop)
    dd = d - sum((comp[k] for k in keys), np.zeros_like(d))
    nlp, nwp = rates(dd, L, W, variant, on)
    _, m0 = cause.margins(lp, wp)
    _, m1 = cause.margins(nlp, nwp)
    dr = cause.drops(m1, A, B, C)
    return {"drop": sorted(keys), "layer_idx": z.astype(int).tolist(),
            "margin": [None if not np.isfinite(v) else round(float(v), 6) for v in m1],
            "margin_orig": [None if not np.isfinite(v) else round(float(v), 6) for v in m0],
            "final_grade": _final(m1, A, B, C), "final_grade_orig": _final(m0, A, B, C),
            "final_margin": None if not np.isfinite(m1).any() else float(m1[np.isfinite(m1)][-1]),
            "drops": [{"layer": int(z[x["i"]]), "from": x["from"], "to": x["to"]} for x in dr],
            "drops_orig": [{"layer": int(z[x["i"]]), "from": x["from"], "to": x["to"]} for x in cause.drops(m0, A, B, C)]}


def arrows(comp: dict, row: int, j: int) -> dict:
    """A7: point j at layer row — per group its (x, y) µm and its factors' (x, y), in cause.GROUPS order."""
    out = []
    for g in cause.GROUPS:
        fs = [k for k in cause.SHAPE_FACTORS if cause.FACTOR_GROUP[k] == g]
        vec = [[float(comp[k][row, j, 0]), float(comp[k][row, j, 1])] for k in fs]
        out.append({"key": g, "x": sum(v[0] for v in vec), "y": sum(v[1] for v in vec),
                    "factors": [{"key": k, "x": v[0], "y": v[1]} for k, v in zip(fs, vec)]})
    return {"groups": out, "x": sum(g["x"] for g in out), "y": sum(g["y"] for g in out)}


def path(comp: dict, j: int) -> dict:
    """A7 replay: point j's group vectors on every layer — {group: [[x, y] | None, …]} (NaN layers None)."""
    out = {}
    for g in cause.GROUPS:
        v = sum(comp[k][:, j, :] for k in cause.SHAPE_FACTORS if cause.FACTOR_GROUP[k] == g)
        out[g] = [None if not np.isfinite(r).all() else [round(float(r[0]), 4), round(float(r[1]), 4)] for r in v]
    return out


def datum_quality(z, odd, actual_j: np.ndarray, d_j: np.ndarray, params: dict, ax: int, design: float) -> dict:
    """F2 for one point (actual_j, d_j: (N, 2)) and axis: the first 20 layers."""
    z = np.asarray(z, float)
    odd = np.asarray(odd, bool)
    first = z <= cause.DATUM_LAYERS
    y = d_j[:, ax]
    ok = first & np.isfinite(y)
    if ok.sum() < 4:
        return {"status": "few", "n": int(ok.sum())}
    sd = {nm: float(np.std(y[ok & par], ddof=1)) if (ok & par).sum() > 1 else None for nm, par in (("odd", odd), ("even", ~odd))}
    slope = float(np.polyfit(z[ok], y[ok], 1)[0]) * 100.0  # µm / 100 layers
    a = actual_j[:, ax]
    m_odd = float(np.nanmean(a[first & odd])) if (first & odd).any() else np.nan
    m_even = float(np.nanmean(a[first & ~odd])) if (first & ~odd).any() else np.nan
    sc = np.asarray(params["dx" if ax == 0 else "dy"], float)[first]
    sc = sc[np.isfinite(sc)]
    sig = max(v for v in sd.values() if v is not None) if any(v is not None for v in sd.values()) else None
    return {"status": "ok", "n": int(ok.sum()), "sd_odd_um": sd["odd"], "sd_even_um": sd["even"], "slope_um_per_100": slope,
            "parity_diff_um": m_odd - m_even if np.isfinite([m_odd, m_even]).all() else None,
            "scale_span_um": float(sc.max() - sc.min()) if len(sc) else None,
            "datum_se_um": sig / np.sqrt(10) if sig is not None else None,
            "datum_se_pp": 100.0 * sig / np.sqrt(10) / design if sig is not None and design else None}


def _trend_shift(z, zt, odd, y, zt_d) -> float:
    b = cause._datum_bias(y, z, zt, odd, zt_d)
    return np.nan if b is None else -b["bias_um"]  # the later trend's value at the Datum centre


def rebase(z, odd, d, lp, wp, L, W, A, B, C, variant: str) -> dict:
    """F4: final grade (and MARGIN) with the standard Datum, the mean of layers 21–40, the trend intercept."""
    z = np.asarray(z, float)
    odd = np.asarray(odd, bool)
    d = np.asarray(d, float)
    lp, wp = np.asarray(lp, float), np.asarray(wp, float)
    A, B, C = (np.asarray(x, float) for x in (A, B, C))
    on = np.isfinite(lp) | np.isfinite(wp)
    _, m0 = cause.margins(lp, wp)
    out = {"company": {"final_grade": _final(m0, A, B, C), "final_margin": _last(m0)}}
    if z.max() < ALT_TO or not ((z >= ALT_FROM) & (z <= ALT_TO)).any():
        out["mid"] = out["trend"] = {"status": "no_layers", "note": "계산 불가 (40층 미만)"}
        return out
    win = (z >= ALT_FROM) & (z <= ALT_TO)
    shift = np.zeros_like(d)
    for par in (odd, ~odd):
        with np.errstate(all="ignore"):
            mu = np.nanmean(np.where((win & par)[:, None, None], d, np.nan), axis=0)  # (m, 2)
        shift[par] = np.where(np.isfinite(mu), mu, 0.0)[None]
    after = (z > cause.DATUM_LAYERS)[:, None, None]  # layers 1…20 are the reference period: kept as the standard judges them
    _, m_mid = cause.margins(*rates(d - np.where(after, shift, 0.0), L, W, variant, on))
    zt, zd, half = _zt(z)
    tr = np.zeros(d.shape[1:])
    for j in range(d.shape[1]):
        for ax in (0, 1):
            v = _trend_shift(z, zt, odd, d[:, j, ax], 0.0)
            tr[j, ax] = v if np.isfinite(v) else 0.0
    _, m_tr = cause.margins(*rates(d - np.where(after, tr[None], 0.0), L, W, variant, on))
    out["mid"] = {"status": "ok", "final_grade": _final(m_mid, A, B, C), "final_margin": _last(m_mid)}
    out["trend"] = {"status": "ok", "final_grade": _final(m_tr, A, B, C), "final_margin": _last(m_tr)}
    return out


def _last(m) -> float | None:
    m = np.asarray(m, float)
    ok = np.isfinite(m)
    return float(m[ok][-1]) if ok.any() else None


def cloud(z, odd, actual_j: np.ndarray, d_j: np.ndarray) -> dict:
    """F5: the point's first 20 layers (actual FP, µm) with parity, its two Datums and the stable position."""
    z = np.asarray(z, float)
    odd = np.asarray(odd, bool)
    first = (z <= cause.DATUM_LAYERS) & np.isfinite(actual_j).all(axis=1)
    pts = [{"layer": int(z[i]), "odd": bool(odd[i]), "x": float(actual_j[i, 0]), "y": float(actual_j[i, 1])} for i in np.nonzero(first)[0]]
    dat = {nm: [float(np.mean(actual_j[first & par, 0])), float(np.mean(actual_j[first & par, 1]))] if (first & par).any() else None
           for nm, par in (("odd", odd), ("even", ~odd))}
    zt, _, _ = _zt(z)
    stable = None
    sh = [_trend_shift(z, zt, odd, d_j[:, ax], 0.0) for ax in (0, 1)]
    if np.isfinite(sh).all() and dat["odd"] is not None and dat["even"] is not None:
        mid = [(dat["odd"][k] + dat["even"][k]) / 2 for k in (0, 1)]
        stable = [mid[0] + sh[0], mid[1] + sh[1]]  # the Datum centre moved by the later trend's value there
    return {"points": pts, "datum": dat, "stable": stable}
