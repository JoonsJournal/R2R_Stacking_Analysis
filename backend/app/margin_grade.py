"""③ 마진·Grade 탭 (PLAN C3 · H11): for the rolls chosen in ③ (none: every roll of the equipment · model shown)

  ranking     why the grades dropped — over the bars whose final grade is B or worse: their main cause group (bar
              table margin_main_group), then inside it the factor that used the most margin: bar count and the
              mean margin they used (%p, margin_groups / margin_factors at the cause layer)
  scatter     a shape index against the bar's final MARGIN, the conversion line = OLS of the margin used
              (100 − final MARGIN) on the index, and where it meets the grade limits: "이 지수가 n 이면 B / C"
  by_grade    H11: the index per final grade (A … E) as box statistics, the Kruskal–Wallis test over the grades
              (scipy) and its effect size ε² = H (n + 1) / (n² − 1)
The numbers come from the bar table (the same as the ④ cause panel and the ③ quality chain)."""

from __future__ import annotations

import json

import numpy as np
import pandas as pd
from scipy import stats

from barshape import cause, labels

from . import aggregate as agg
from . import quality
from .chain import _limits, _value
from .matrix import MATRIX_METRICS

GRADES = "ABCDE"


def _json(v) -> dict:
    try:
        return json.loads(v) if isinstance(v, str) and v else {}
    except ValueError:
        return {}


def _str(v) -> str | None:
    """A bar-table text cell: None for NaN / empty (bars without a cause split)."""
    return v if isinstance(v, str) and v else None


def _f(v) -> float | None:
    return float(v) if v is not None and np.isfinite(v) else None


def box(v: np.ndarray) -> dict:
    v = np.sort(v[np.isfinite(v)])
    if not len(v):
        return {"n": 0}
    q1, med, q3 = np.percentile(v, [25, 50, 75])
    return {"n": int(len(v)), "min": float(v[0]), "q1": float(q1), "median": float(med), "q3": float(q3), "max": float(v[-1])}


def kruskal(groups: list[np.ndarray]) -> dict | None:
    """Kruskal–Wallis over the groups with ≥ 2 values (≥ 2 such groups), ε² = H (n + 1) / (n² − 1)."""
    gs = [g[np.isfinite(g)] for g in groups]
    gs = [g for g in gs if len(g) >= 2]
    if len(gs) < 2:
        return None
    n = sum(len(g) for g in gs)
    try:
        h, p = stats.kruskal(*gs)
    except ValueError:  # all values equal
        return None
    return {"H": float(h), "p": float(p), "eps2": float(h * (n + 1) / (n * n - 1)) if n > 1 else None, "n": int(n), "k": len(gs)}


def crossing(b0: float, b1: float, used: float) -> float | None:
    """The index value where the conversion line uses `used` %p (None when the line is flat)."""
    return None if not np.isfinite(b1) or abs(b1) < 1e-12 else (used - b0) / b1


LEVER_MAX, LEVER_CHANGE = 3, 0.5  # fix 19: up to 3 high-leverage points; "좌우함" when the slope moves by half without them


def conversion(xv: np.ndarray, used: np.ndarray, la: float | None, lb: float | None, unit: str) -> dict | None:
    """Fix 19 (D2 2.18): the conversion line by Theil–Sen (robust to outlying bars). A grade limit the line's intercept
    (the index at 0 — the other factors) already uses → "이 지수와 무관하게 이미 B 이하 (다른 요인 n %p)", no value;
    a crossing on the far side of 0 from the bars' values is no limit either. Leverage: the points with
    h > 4 / n (at most LEVER_MAX); when the slope without them moves by more than LEVER_CHANGE of itself (or turns),
    "점 n개가 좌우함" and the limits are only "가능성"."""
    if len(xv) < 3 or np.ptp(xv) <= 0:
        return None
    b1, b0, *_ = stats.theilslopes(used, xv)
    n = len(xv)
    h = 1 / n + (xv - xv.mean()) ** 2 / float(((xv - xv.mean()) ** 2).sum())
    hi = [int(i) for i in np.argsort(-h) if h[i] > 4 / n][:LEVER_MAX]
    lever = 0
    if hi and n - len(hi) >= 3:
        rest = np.setdiff1d(np.arange(n), hi)
        if np.ptp(xv[rest]) > 0:
            s1 = stats.theilslopes(used[rest], xv[rest])[0]
            if np.sign(s1) != np.sign(b1) or abs(s1 - b1) > LEVER_CHANGE * abs(b1):
                lever = len(hi)
    side = np.sign(np.median(xv)) or 1.0
    cuts = {}
    for grade, lim in (("B", la), ("C", lb)):
        if lim is None:
            continue
        target = 100.0 - lim
        if b0 >= target:
            cuts[grade] = {"value": None, "already": True, "weak": False,
                           "text": f"이 지수와 무관하게 이미 {grade} 이하 (다른 요인 {b0:.1f} %p)"}
            continue
        x = crossing(b0, b1, target)
        if x is None or np.sign(x) != side:
            cuts[grade] = None
            continue
        cuts[grade] = {"value": float(x), "already": False, "weak": bool(lever),
                       "text": f"이 지수가 {x:.3g} {unit}이면 {grade}".replace("  ", " ") + (" (가능성)" if lever else "")}
    return {"slope": float(b1), "intercept": float(b0), "limits": {"A": la, "B": lb}, "cuts": cuts, "method": "theil-sen",
            "leverage": lever, "leverage_note": f"점 {lever}개가 좌우함" if lever else None,
            "r": float(np.corrcoef(xv, used)[0, 1]) if np.ptp(used) > 0 else None, "n": int(n)}


def margin_grade(eq: str, product: str, metric: str, rolls: list[str] | None = None) -> dict:
    if metric not in MATRIX_METRICS or MATRIX_METRICS[metric].get("quality") or MATRIX_METRICS[metric]["kind"] == "categorical":
        raise ValueError(f"metric must be a shape index, not {metric!r}")
    spec = MATRIX_METRICS[metric]
    g = agg.ordered(eq, product)
    g = g[(g["status"] == "valid") & g["usable"].astype(bool)]
    if rolls:
        g = g[g["roll_id"].astype(str).isin(set(rolls))]
    q = quality.bar_quality()
    rows = []
    for r in g.itertuples():
        fin = quality.grade_letter(q.at[r.uid, "final"]) if r.uid in q.index else None
        fm = q.at[r.uid, "final_margin"] if r.uid in q.index and "final_margin" in q else np.nan
        rows.append({"uid": r.uid, "label": r.label, "roll_id": str(r.roll_id), "final_grade": fin,
                     "final_margin": None if pd.isna(fm) else float(fm), "value": _value(spec, r),
                     "groups": _json(getattr(r, "margin_groups", None)), "factors": _json(getattr(r, "margin_factors", None)),
                     "main_group": _str(getattr(r, "margin_main_group", None)),
                     "main_factor": _str(getattr(r, "margin_main_factor", None))})
    # ranking: the B-or-worse bars by their main group, then factor
    worse = [x for x in rows if x["final_grade"] and x["final_grade"] != "A" and x["main_group"]]
    ranking = []
    for gk in cause.GROUPS:
        mem = [x for x in worse if x["main_group"] == gk]
        if not mem:
            continue
        keys = [k for k, v in cause.FACTOR_GROUP.items() if v == gk]
        # each bar under the factor that used the most margin inside its main group
        top = {x["uid"]: max(keys, key=lambda k: x["factors"].get(k) if x["factors"].get(k) is not None else -np.inf) for x in mem}
        facs = []
        for fk in keys:
            fm_ = [x for x in mem if top[x["uid"]] == fk]
            if fm_:
                facs.append({"key": fk, "name": labels.name(fk), "n": len(fm_),
                             "mean_pp": _f(np.nanmean([x["factors"].get(fk, np.nan) for x in fm_]))})
        facs.sort(key=lambda x: -x["n"])
        ranking.append({"key": gk, "name": labels.name(gk), "n": len(mem),
                        "mean_pp": _f(np.nanmean([x["groups"].get(gk, np.nan) for x in mem])), "factors": facs})
    ranking.sort(key=lambda x: -x["n"])
    # scatter and the conversion line
    pts = [x for x in rows if x["value"] is not None and x["final_margin"] is not None]
    line = None
    if len(pts) >= 3:
        xv = np.array([p["value"] for p in pts], float)
        used = 100.0 - np.array([p["final_margin"] for p in pts], float)
        la, lb, _ = _limits(pts[0]["uid"])
        line = conversion(xv, used, la, lb, spec["unit"])
    # H11: the index per final grade
    by = {gr: np.array([x["value"] for x in rows if x["final_grade"] == gr and x["value"] is not None], float) for gr in GRADES}
    from .chain import _clean
    return _clean({"equip_id": eq, "product": product, "metric": metric, "metric_label": spec["label"], "unit": spec["unit"],
            "rolls": sorted({x["roll_id"] for x in rows}), "n_bars": len(rows), "n_worse": len(worse),
            "ranking": ranking, "points": [{k: p[k] for k in ("uid", "label", "final_grade", "final_margin", "value")} for p in pts],
            "line": line, "by_grade": {gr: box(v) for gr, v in by.items() if len(v)}, "test": kruskal(list(by.values()))})
