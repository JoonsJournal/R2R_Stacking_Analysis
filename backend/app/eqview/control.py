"""7단계 차례 3 걸음 5 (S7_차례3_걸음5_걸음0_관리도): one equipment's control chart — its rolls in time order with their
values (rc8's timeline roll values — the same numbers), the centre and limits from its own earlier rolls (I-MR: the
first half, at least BASE_MIN — σ = mean moving range ÷ 1.128, ± 3σ), the EWMA, the rolls outside, and rc8's one change
point (rolltrend.roll.change_point — the same function and arguments as the roll trend). Pure given the rolls."""
from __future__ import annotations

import math

import numpy as np

from ..rolltrend.roll import change_point

MIN_ROLLS = 8  # (PRECHECK_7 181: a control chart needs 8 rolls)
BASE_MIN = 8   # (the baseline: the first half of the rolls, at least this many — a display choice, asked of the reviewer)
D2 = 1.128     # (the moving range of two: E|x1 − x2| = 1.128 σ)
LAMBDA = 0.2   # (EWMA weight)


def chart(rolls: list[dict], bounded: bool = False, nonneg: bool = False) -> dict:
    """rolls: [{roll, product, t0, v}] (any order; v may be None) → the chart. bounded: a share in % (limits cut to 0 ~ 100).
    nonneg: an index that cannot be below 0 (a norm · an amplitude · an RMS — D2 6) — the lower limits cut at 0 (G7 앞의 작은 것:
    a lower limit below 0 says nothing a roll could reach)."""
    pts = sorted((r for r in rolls if r.get("t0")), key=lambda r: r["t0"])
    pts = [r for r in pts if r.get("v") is not None and math.isfinite(r["v"])]
    n = len(pts)
    out = {"n": n, "points": [{"roll": r["roll"], "product": r["product"], "t0": r["t0"], "v": float(r["v"])} for r in pts]}
    if n < MIN_ROLLS:
        return {**out, "few": True, "need": MIN_ROLLS}
    y = np.array([p["v"] for p in out["points"]], float)
    nb = max(BASE_MIN, n // 2)
    base = y[:nb]
    mr = np.abs(np.diff(base))
    sigma = float(mr.mean() / D2) if len(mr) else 0.0
    centre = float(base.mean())
    ucl, lcl = centre + 3 * sigma, centre - 3 * sigma
    if bounded:
        ucl, lcl = min(100.0, ucl), max(0.0, lcl)
    elif nonneg:
        lcl = max(0.0, lcl)
    z = np.empty(n)
    acc = centre
    for i, v in enumerate(y):
        acc = LAMBDA * v + (1 - LAMBDA) * acc
        z[i] = acc
    w = 3 * sigma * math.sqrt(LAMBDA / (2 - LAMBDA))
    cp = change_point(y, 4, 3.0)
    return {**out, "few": False, "base_n": nb, "centre": centre, "sigma": sigma, "ucl": ucl, "lcl": lcl,
            "ewma": [float(v) for v in z], "ewma_ucl": centre + w, "ewma_lcl": max(0.0, centre - w) if (bounded or nonneg) else centre - w,
            "out": [i for i, v in enumerate(y) if v > ucl or v < lcl],
            "change": None if cp is None else {**cp, "roll": out["points"][cp["at"]]["roll"], "t0": out["points"][cp["at"]]["t0"]}}
