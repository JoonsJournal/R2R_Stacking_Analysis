"""7단계 차례 4 걸음 3 (S7_차례4_걸음0_원인분석 · PRECHECK_7 H · U-146): 설비 기록의 앞뒤 — did the maintenance (a record) change
the equipment's rolls? The n rolls before the record's time against the n rolls from it on (the 관리도's roll values — rc8's
timeline roll values), Welch's t (unequal variances) with the difference after − before and its 95 % interval
(Welch–Satterthwaite df). Fewer than MIN_SIDE rolls on a side → '판단 불가' (no numbers). Pure given the rolls."""
from __future__ import annotations

import math

import numpy as np
from scipy import stats

N_SIDE = 4    # (the rolls on each side — the field's cells hold 2 rolls in the middle: 4 to start, said on screen)
MIN_SIDE = 3  # (fewer on either side: not judged)


def before_after(points: list[dict], at: str, n: int | None = N_SIDE, others: list[str] | None = None) -> dict:
    """points: [{roll, t0, v}] (the 관리도's) · at: the record's time (ISO) · n: rolls a side (None = every roll between the
    neighbouring records) · others: the equipment's other records' times — each side stops at the nearest one (검토 S7-45 §2-3:
    two actions never mixed) → the two sides and the test; too few on a side → not judged ('few' · 'near' when a record cut it)."""
    pts = [p for p in sorted(points, key=lambda p: p["t0"]) if p.get("v") is not None and math.isfinite(p["v"])]
    prev = max((o for o in (others or []) if o < at), default=None)
    nxt = min((o for o in (others or []) if o > at), default=None)
    before_all = [p for p in pts if p["t0"] < at and (prev is None or p["t0"] >= prev)]
    after_all = [p for p in pts if p["t0"] >= at and (nxt is None or p["t0"] < nxt)]
    before = before_all if n is None else before_all[-n:]
    after = after_all if n is None else after_all[:n]
    cut = (n is not None and (len(before) < n or len(after) < n)) and (len([p for p in pts if p["t0"] < at]) > len(before_all) or len([p for p in pts if p["t0"] >= at]) > len(after_all))
    out = {"at": at, "n": n, "before": [p["roll"] for p in before], "after": [p["roll"] for p in after], "n_before": len(before), "n_after": len(after),
           "t_before": [before[0]["t0"], before[-1]["t0"]] if before else None, "t_after": [after[0]["t0"], after[-1]["t0"]] if after else None, "prev": prev, "next": nxt}
    if len(before) < MIN_SIDE or len(after) < MIN_SIDE:
        return {**out, "judged": False, "why": "near" if cut else "few"}
    a, b = np.array([p["v"] for p in before], float), np.array([p["v"] for p in after], float)
    va, vb = a.var(ddof=1) / len(a), b.var(ddof=1) / len(b)
    diff = float(b.mean() - a.mean())
    if va + vb == 0:
        return {**out, "judged": True, "mean_before": float(a.mean()), "mean_after": float(b.mean()), "diff": diff, "t": None, "df": None, "p": 1.0 if diff == 0 else 0.0,
                "ci_lo": diff, "ci_hi": diff}
    se = math.sqrt(va + vb)
    df = (va + vb) ** 2 / ((va ** 2) / (len(a) - 1) + (vb ** 2) / (len(b) - 1)) if va > 0 or vb > 0 else float(len(a) + len(b) - 2)
    t = diff / se
    p = float(2 * stats.t.sf(abs(t), df))
    q = float(stats.t.ppf(0.975, df))
    return {**out, "judged": True, "mean_before": float(a.mean()), "mean_after": float(b.mean()), "diff": diff, "t": float(t), "df": float(df), "p": p,
            "ci_lo": diff - q * se, "ci_hi": diff + q * se}
