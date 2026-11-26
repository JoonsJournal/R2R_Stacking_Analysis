"""Grade quality (v0.6, PLAN H1·H2, 5.9): screen aggregates from the stored layer grades — independent of the
engine key (no barshape code), cached per dataset in memory like every screen aggregate.

Layer grade = the DB GRADE (1–5 = A–E) where it has one, else ours (A–D, `grade_calc`) — the rule of
matrix.layer_quality / lib/grade.layerGrade. Per bar (segment uid):
  final        the grade of its last graded layer (1–5), None when no layer has a grade (회색)
  r_A … r_E    share of graded layers per grade (sum 1); r_le_b = 1 − r_A, r_le_c = r_C + r_D + r_E
  score        Σ w_X r_X, w from display.json quality_weights (default A100 B75 C50 D25 E0)
  first_drop   first layer number whose grade is worse than the bar's first graded layer (None = never)
MARGIN is a running minimum, so the grades only get worse up the stack and r_A = (first B layer − 1) / N.
Per roll / equipment: the final-grade distribution of its bars (counts and shares A–E), p_le_c, p_d, p_a, the
mean score — NG (미완) bars and bars without a grade left out (counted apart)."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from . import site_values
from .store import store

GRADES = ("A", "B", "C", "D", "E")
DEFAULT_WEIGHTS = {"A": 100.0, "B": 75.0, "C": 50.0, "D": 25.0, "E": 0.0}


DISPLAY_PATH = Path(__file__).with_name("display.json")  # GET /settings


def weights() -> dict[str, float]:
    try:
        from .display_settings import display  # noqa: PLC0415 — O8
        w = display().get("quality_weights") or {}
    except (OSError, ValueError):
        w = {}
    return {g: float(w.get(g, DEFAULT_WEIGHTS[g])) for g in GRADES}


def layer_grades(ld: pd.DataFrame) -> pd.DataFrame:
    """uid, layer_idx, g (1–5 float, NaN = none) of every stored layer, in layer order."""
    if ld is None or ld.empty:
        return pd.DataFrame({"uid": [], "layer_idx": [], "g": []})
    db = pd.to_numeric(ld["grade"], errors="coerce") if "grade" in ld else pd.Series(np.nan, index=ld.index)
    db = db.where((db >= 1) & (db <= 5))
    calc = pd.to_numeric(ld["grade_calc"], errors="coerce") if "grade_calc" in ld else pd.Series(np.nan, index=ld.index)
    out = pd.DataFrame({"uid": ld["uid"].to_numpy(), "layer_idx": ld["layer_idx"].to_numpy(), "g": db.fillna(calc).to_numpy(float)})
    return out.sort_values(["uid", "layer_idx"], kind="stable")


def bar_quality_table(ld: pd.DataFrame, w: dict[str, float] | None = None) -> pd.DataFrame:
    """One row per uid with a graded layer: final, n, r_A…r_E, r_le_b, r_le_c, score, first_drop."""
    w = w or weights()
    lg = layer_grades(ld)
    lg = lg[np.isfinite(lg["g"])]
    if lg.empty:
        return pd.DataFrame(columns=["final", "n", *[f"r_{g}" for g in GRADES], "r_le_b", "r_le_c", "score", "first_drop"])
    grp = lg.groupby("uid", sort=False)
    n = grp.size()
    cnt = pd.crosstab(lg["uid"], lg["g"].astype(int)).reindex(columns=range(1, 6), fill_value=0)
    r = cnt.div(n, axis=0)
    out = pd.DataFrame(index=n.index)
    out["final"] = grp["g"].last().astype(int)
    out["n"] = n
    for i, g in enumerate(GRADES, start=1):
        out[f"r_{g}"] = r[i].reindex(out.index).to_numpy()
    out["r_le_b"] = 1.0 - out["r_A"]
    out["r_le_c"] = out["r_C"] + out["r_D"] + out["r_E"]
    out["score"] = sum(w[g] * out[f"r_{g}"] for g in GRADES)
    first = grp["g"].transform("first")
    worse = lg[lg["g"] > first]
    out["first_drop"] = worse.groupby("uid", sort=False)["layer_idx"].first().reindex(out.index)
    return out


def final_margins(ld: pd.DataFrame | None, lt: pd.DataFrame | None) -> pd.Series:
    """uid → the bar's final MARGIN (%): the DB's MARGIN of its last layer, else ours (margin_calc)."""
    out = pd.Series(dtype=float)
    if ld is not None and len(ld) and "margin_calc" in ld:
        m = ld[["uid", "layer_idx", "margin_calc"]].dropna().sort_values(["uid", "layer_idx"])
        out = m.groupby("uid", sort=False)["margin_calc"].last()
    if lt is not None and len(lt) and "margin" in lt:
        db = lt[["uid", "layer_idx", "margin"]].copy()
        db["margin"] = pd.to_numeric(db["margin"], errors="coerce")
        db = db.dropna().sort_values(["uid", "layer_idx"]).groupby("uid", sort=False)["margin"].last()
        out = db.combine_first(out)
    return out


def bar_quality() -> pd.DataFrame:
    """bar_quality_table of the current dataset with the final MARGIN (cached per dataset)."""
    v = store.view
    s = getattr(v, "summary", None) if v is not None else None
    if s:  # PLAN P1: the bar summary table (the same function's values, made when the dataset was saved)
        def from_summary() -> pd.DataFrame:
            t = s["bar"].copy()
            w = weights()
            t["score"] = sum(w[g] * t[f"r_{g}"] for g in GRADES)
            return t
        return store.memo(("quality-bars", store.key), from_summary)

    def make() -> pd.DataFrame:
        d = store.data
        uids = site_values.dummy_uids(getattr(d, "segments", None)) if d is not None else frozenset()
        ld = site_values.mask(d.layer_disp, uids) if d is not None else None  # (U-133: a dummy bar's — ours)
        t = bar_quality_table(ld)
        if d is not None and len(t):
            t["final_margin"] = final_margins(ld, site_values.mask(getattr(d, "layers", None), uids)).reindex(t.index)
        else:
            t["final_margin"] = np.nan
        return t
    return store.memo(("quality-bars", store.key), make)


def layer_bands(ld: pd.DataFrame | None, lt: pd.DataFrame | None = None) -> dict[str, list]:
    """uid → [[0, first letter], [f, next letter], …] (PLAN H13, ② 층 등급 띠): where inside the bar the layer
    grade changes, as a fraction 0…1 of the bar — of its layer times when every graded layer has one (lt
    time_utc), else of its layer numbers. Only bars with a graded layer."""
    lg = layer_grades(ld)
    lg = lg[np.isfinite(lg["g"])]
    if lg.empty:
        return {}
    pos = lg["layer_idx"].astype(float)
    if lt is not None and len(lt) and "time_utc" in lt:
        t = lt[["uid", "layer_idx", "time_utc"]].dropna().drop_duplicates(["uid", "layer_idx"])
        m = lg.merge(t, on=["uid", "layer_idx"], how="left")
        tt = pd.to_datetime(m["time_utc"], errors="coerce")
        full = tt.notna().groupby(m["uid"].to_numpy()).transform("all").to_numpy()
        pos = pd.Series(np.where(full, tt.astype("int64") / 1e9, lg["layer_idx"].to_numpy(float)), index=lg.index)
    lg = lg.assign(p=pos.to_numpy(float))
    out: dict[str, list] = {}
    for uid, g in lg.groupby("uid", sort=False):
        p, gr = g["p"].to_numpy(float), g["g"].to_numpy(int)
        span = p[-1] - p[0]
        ch = np.flatnonzero(gr[1:] != gr[:-1]) + 1
        out[str(uid)] = [[0.0, GRADES[gr[0] - 1]]] + [
            [round(float((p[i] - p[0]) / span), 4) if span > 0 else 0.0, GRADES[gr[i] - 1]] for i in ch]
    return out


def bar_bands() -> dict[str, list]:
    """layer_bands of the current dataset (cached per dataset)."""
    v = store.view
    s = getattr(v, "summary", None) if v is not None else None
    if s:
        return s["bands"]
    d = store.data
    def make() -> dict:
        if d is None:
            return {}
        uids = site_values.dummy_uids(getattr(d, "segments", None))  # (U-133: a dummy bar's — ours)
        return layer_bands(site_values.mask(d.layer_disp, uids), site_values.mask(getattr(d, "layers", None), uids))
    return store.memo(("quality-bands", store.key), make)


def grade_letter(g) -> str | None:
    return GRADES[int(g) - 1] if g is not None and np.isfinite(g) and 1 <= int(g) <= 5 else None


def bar_row(uid: str) -> dict:
    """The quality of one bar for the screens (④ header, ③ cells): letters, shares, score, first drop."""
    q = bar_quality()
    if uid not in q.index:
        return {"final_grade": None}
    r = q.loc[uid]
    return {"final_grade": grade_letter(r["final"]), "grade_ratio": {g: round(float(r[f"r_{g}"]), 4) for g in GRADES},
            "r_le_c": round(float(r["r_le_c"]), 4), "quality_score": round(float(r["score"]), 2),
            "first_drop_layer": None if pd.isna(r["first_drop"]) else int(r["first_drop"])}


def distribution(uids, status=None) -> dict:
    """Final-grade distribution of bars (uids, with their status: 'ng' bars left out): counts and shares A–E,
    p_le_b, p_le_c, p_d, p_a, mean score; n = graded bars, n_none = without a grade, n_ng = left out."""
    q = bar_quality()
    uids = list(uids)
    st = list(status) if status is not None else ["valid"] * len(uids)
    ng = sum(s == "ng" for s in st)
    keep = [u for u, s in zip(uids, st) if s != "ng"]
    have = [u for u in keep if u in q.index]
    fin = q.loc[have, "final"].to_numpy(int) if have else np.zeros(0, int)
    n = len(fin)
    counts = {g: int((fin == i).sum()) for i, g in enumerate(GRADES, start=1)}
    share = (lambda c: round(c / n, 4)) if n else (lambda c: None)
    return {"n": n, "n_none": len(keep) - n, "n_ng": ng, "counts": counts, "shares": {g: share(c) for g, c in counts.items()},
            "p_le_b": share(n - counts["A"]) if n else None,  # H14: B-or-worse share (the [B | C] choice)
            "p_le_c": share(counts["C"] + counts["D"] + counts["E"]), "p_d": share(counts["D"]), "p_a": share(counts["A"]),
            "score": round(float(q.loc[have, "score"].mean()), 2) if n else None,
            "margin_mean": _mean(q.loc[have, "final_margin"]) if n and "final_margin" in q else None,
            "first_drop_mean": _mean(q.loc[have, "first_drop"]) if n else None}  # C1: mean first grade-drop layer


def _mean(s: pd.Series) -> float | None:
    s = pd.to_numeric(s, errors="coerce").dropna()
    return round(float(s.mean()), 2) if len(s) else None
