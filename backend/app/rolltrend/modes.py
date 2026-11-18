"""P3 — modes and wording (docs/RC6_DESIGN_ROLL_TREND.md 4.3).

Four cameras at (ξ·a, η·b) — ξ the MD side (−1 back, +1 front), η the CD side. From the DX values u₁…u₄ and DY values
v₁…v₄ of any per-signal quantity (D, g, E, R, F) the eight modes (µm a corner moved, comparable, not overlapping):
Tx · Ty (shift), Sx · Sy (spacing), Ax · By (sideways / lengthwise push: rotation and shear), Kx · Ky (trapezoid).
A mode's share = its square ÷ the sum of the eight squares. The wording takes the fewest words: one global word ≥ 60 %,
else one edge ≥ 80 %, else one corner ≥ 80 % with the other three without a trend, else two global words ≥ 75 %, else
mixed (the three largest).
"""
from __future__ import annotations

import numpy as np

MODES = ("Tx", "Ty", "Sx", "Sy", "Ax", "By", "Kx", "Ky")
NAMES = {"Tx": "이동 (MD)", "Ty": "이동 (CD)", "Sx": "간격 Δx (MD 길이)", "Sy": "간격 Δy (CD 폭)", "Ax": "가로 밀림", "By": "세로 밀림",
         "Kx": "사다리꼴 X", "Ky": "사다리꼴 Y", "rot": "회전", "shear_md": "전단 (MD 로 밀림)", "shear_cd": "전단 (CD 로 밀림)",
         "rot_shear": "회전 + 전단", "iso": "고른 팽창·수축", "pull": "당겨짐"}
DEFAULT_XI = np.array([-1.0, -1.0, 1.0, 1.0])  # FP1 (−,+) · FP2 (−,−) · FP3 (+,+) · FP4 (+,−)
DEFAULT_ETA = np.array([1.0, -1.0, 1.0, -1.0])
EDGES = (("back", "xi", -1, "뒤쪽 변"), ("front", "xi", 1, "앞쪽 변"), ("pcd", "eta", 1, "+CD 변"), ("mcd", "eta", -1, "−CD 변"))


def modes(u, v, xi=DEFAULT_XI, eta=DEFAULT_ETA) -> dict:
    """The eight modes of 4 DX (u) and 4 DY (v) values."""
    u, v, xi, eta = (np.asarray(a, float) for a in (u, v, xi, eta))
    return {"Tx": u.mean(), "Ty": v.mean(), "Sx": (xi * u).mean(), "Sy": (eta * v).mean(), "Ax": (eta * u).mean(),
            "By": (xi * v).mean(), "Kx": (xi * eta * u).mean(), "Ky": (xi * eta * v).mean()}


def modes_se(su, sv) -> float:
    """The error of any mode from the signals' errors (every mode weighs each signal by ±1/4)."""
    su, sv = np.asarray(su, float), np.asarray(sv, float)
    return float(np.sqrt(np.nansum(su ** 2) + np.nansum(sv ** 2)) / 4)


def describe(u, v, *, trend_u=None, trend_v=None, se=None, a: float = 1.0, b: float = 0.5, xi=DEFAULT_XI, eta=DEFAULT_ETA,
             share_global: float = 0.60, share_edge: float = 0.80, share_corner: float = 0.80, share_pair: float = 0.75,
             rot_angle_deg: float = 25.0, sig_k: float = 3.0) -> dict:
    """The fewest words for the movement u (4 DX) · v (4 DY). trend_u / trend_v: which signals have a trend (for "the
    other three without a trend"); se: the modes' error (a mode under sig_k · se counts as no trend). a, b: the mark
    lever arms (MD, CD) — a pure rotation moves Ax = −θ·b, By = +θ·a."""
    u, v, xi, eta = (np.asarray(x, float) for x in (u, v, xi, eta))
    m = modes(u, v, xi, eta)
    tot = sum(x * x for x in m.values())
    out = {"modes": m, "shares": {k: (m[k] ** 2 / tot if tot > 0 else 0.0) for k in MODES}, "total": float(np.sqrt(tot))}
    if tot <= 0 or not np.isfinite(tot):
        return {**out, "kind": "none", "words": [], "share": 0.0}
    sh = out["shares"]
    flat = (lambda x: se is not None and abs(x) < sig_k * se)
    # global words: rotation / shear from Ax · By together, spacing Δx · Δy together when both are large
    glob = {k: sh[k] for k in ("Tx", "Ty", "Kx", "Ky")}
    rs = sh["Ax"] + sh["By"]
    if rs > 0:
        ang = np.degrees(np.arctan2(m["By"], m["Ax"]))
        rot_ang = np.degrees(np.arctan2(a, -b))  # the direction (Ax, By) of a pure rotation: (−b, a) · θ
        dev = min(abs(((ang - rot_ang + 180) % 360) - 180), abs(((ang - rot_ang) % 360) - 180))
        word = "rot" if dev <= rot_angle_deg else "shear_md" if flat(m["By"]) or abs(m["By"]) < 0.1 * abs(m["Ax"]) \
            else "shear_cd" if flat(m["Ax"]) or abs(m["Ax"]) < 0.1 * abs(m["By"]) else "rot_shear"
        glob[word] = rs
    sx_sy = sh["Sx"] + sh["Sy"]
    if sx_sy > 0 and min(sh["Sx"], sh["Sy"]) >= 0.15 * sx_sy:  # (both clearly there: one word for the pair)
        glob["iso" if np.sign(m["Sx"]) == np.sign(m["Sy"]) else "pull"] = sx_sy
    else:
        glob["Sx"], glob["Sy"] = sh["Sx"], sh["Sy"]
    best = max(glob, key=glob.get)
    edges = {}
    tot8 = float((u ** 2).sum() + (v ** 2).sum())
    for key, side, sgn, name in EDGES:
        on = (xi if side == "xi" else eta) == sgn
        for ax, vec in (("X", u), ("Y", v)):
            # the edge word: those two cameras move together on this axis, everything else still
            e = np.zeros(8)
            e[(np.arange(4) if ax == "X" else np.arange(4, 8))[on]] = 1 / np.sqrt(2)
            full = np.concatenate([u, v])
            edges[f"{key}_{ax}"] = float((full @ e) ** 2 / tot8) if tot8 > 0 else 0.0
    corners = {f"FP{i + 1}": float((u[i] ** 2 + v[i] ** 2) / tot8) if tot8 > 0 else 0.0 for i in range(4)}
    if glob[best] >= share_global:
        return {**out, "kind": "global", "words": [best], "share": glob[best], "edges": edges, "corners": corners}
    e_best = max(edges, key=edges.get)
    if edges[e_best] >= share_edge:
        return {**out, "kind": "edge", "words": [e_best], "share": edges[e_best], "edges": edges, "corners": corners}
    c_best = max(corners, key=corners.get)
    k = int(c_best[2:]) - 1
    others_flat = True
    if trend_u is not None and trend_v is not None:
        others_flat = not any((bool(trend_u[i]) or bool(trend_v[i])) for i in range(4) if i != k)
    if corners[c_best] >= share_corner and others_flat:
        return {**out, "kind": "corner", "words": [c_best], "share": corners[c_best], "edges": edges, "corners": corners}
    two = sorted(glob, key=glob.get, reverse=True)[:2]
    if sum(glob[w] for w in two) >= share_pair:
        return {**out, "kind": "pair", "words": two, "share": sum(glob[w] for w in two), "edges": edges, "corners": corners}
    three = sorted(glob, key=glob.get, reverse=True)[:3]
    return {**out, "kind": "mixed", "words": three, "share": sum(glob[w] for w in three), "edges": edges, "corners": corners}


def edge_name(word: str) -> str:
    key, ax = word.split("_")
    return next(n for k, _, _, n in EDGES if k == key) + f" {ax}"
