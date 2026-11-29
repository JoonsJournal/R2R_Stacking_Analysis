"""The grid's quality colours (S7_차례1_걸음4_걸음0 §2 · review S7-19 condition 3 · S7-30 §3) — pure: rc8 설비 비교's rows
(`app.compare.frame()` — clean bars with a final MARGIN and a grade) → equipment × model cells. Nothing is reckoned anew:
the MARGIN's middle is rc8's own model-adjusted cell mean (`barshape.compare.grid` — called, not copied) and the sample
states are rc8's two levels (judge 50 bars · 5 rolls / show 15 · 2 — `app.compare.levels()`, the screen's overrides in).

  metric  c    the share of bars graded C or worse (rc8 CUTS['C'] = 3) — Wilson's interval
          b    the share of B or worse (CUTS['B'] = 2)
          mid  the model-adjusted MARGIN mean (rc8 G4's grid value — higher is better)

  state   none     no bar of that combination
          short    under the show level (bars or rolls) — hatched with its bar count, no value
          some     at the show level or over — `trend` (pale) under the judge level
          zero     a share of 0 at the show level or over (the scale's palest)

The model adjustment is over the frame given (the target's period and models — every equipment in them): the cells of
the target's equipment are then kept, so an equipment's colour does not change with which others are picked."""
from __future__ import annotations

import pandas as pd

from barshape import compare as cp

from .stats import wilson

CUTS = {"b": 2, "c": 3}  # (rc8 app/compare CUTS — 'B or worse' · 'C or worse' on the 1 … 5 grade)
METRICS = ("c", "b", "mid")


def state(n_bars: int, n_rolls: int, lv: dict) -> str:
    if n_bars == 0:
        return "none"
    if n_bars < lv["show_min_bars"] or n_rolls < lv["show_min_rolls"]:
        return "short"
    return "some"


def _value(g: pd.DataFrame, metric: str) -> dict:
    """A group's value: a share with its interval (c · b) or the adjusted MARGIN mean (mid — `adj` from cp.grid's way)."""
    if metric == "mid":
        return {"v": float(g["adj"].mean())} if len(g) else {"v": None}
    k, n = int((g["grade"] >= CUTS[metric]).sum()), len(g)
    w = wilson(k, n)
    return {"v": k / n if n else None, "hit": k, "lo": w[0] if w else None, "hi": w[1] if w else None}


def cells(frame: pd.DataFrame, lv: dict, metric: str = "mid", eqs: list[str] | None = None) -> dict:
    """frame: rc8 compare.frame() rows (equip · model · roll · y · grade) → {rows, cols, cells} for the target's equipment."""
    if metric not in METRICS:
        raise ValueError(f"metric: {metric}")
    d = frame.dropna(subset=["y"]).copy()
    if d.empty:
        return {"kind": "Q", "metric": metric, "rows": [], "cols": [], "cells": {}}
    d["adj"] = cp.adjust(d) + d["y"].mean()  # (cp.grid's cell value — the same sum, kept per bar for the row · column sums)
    g = cp.grid(d).set_index(["model", "equip"])
    keep = d if not eqs else d[d["equip"].isin(eqs)]
    out = {}
    for (e, m), x in keep.groupby(["equip", "model"]):
        nb, nr = len(x), int(x["roll"].nunique())
        st = state(nb, nr, lv)
        c = {"state": st, "n": nb, "rolls": nr}
        if st == "some":
            v = _value(x, metric)
            if metric == "mid":
                v = {"v": float(g.at[(m, e), "mean"])}  # (rc8's own number — test ⑫)
            c.update(v)
            c["trend"] = nb < lv["judge_min_bars"] or nr < lv["judge_min_rolls"]
            if metric != "mid" and v.get("hit") == 0:
                c["state"] = "zero"
        out[f"{e}|{m}"] = c
    line = lambda x, i: {"id": i, "n": len(x), **_value(x, metric)}  # noqa: E731
    rows = [line(x, e) for e, x in keep.groupby("equip")]
    cols = [line(x, m) for m, x in keep.groupby("model")]
    return {"kind": "Q", "metric": metric, "rows": rows, "cols": cols, "cells": out}


def select(frame: pd.DataFrame, starts: pd.Series | None, models: list[str] | None, frm: pd.Timestamp | None, to: pd.Timestamp | None) -> pd.DataFrame:
    """The target's frame: its models and its period — by the BAR's start time (rc8 설비 비교's way, not the map's
    overlapping rolls). `starts`: uid → start time."""
    d = frame
    if models:
        d = d[d["model"].isin(models)]
    if starts is not None and (frm is not None or to is not None):
        t = d["uid"].map(starts)
        ok = pd.Series(True, index=d.index)
        if frm is not None:
            ok &= t >= frm
        if to is not None:
            ok &= t <= to
        d = d[ok]
    return d


def answer(frame: pd.DataFrame, starts: pd.Series | None, lv: dict, metric: str, eqs: list[str] | None, models: list[str] | None,
           frm: str | None, to: str | None, set_stamp: str) -> dict:
    """The grid's quality answer, named as the maps' are (its analysis · metric · the server's target key · the levels'
    stamp) — the period read as the maps read it (a zone refused)."""
    from . import target
    d = select(frame, starts, models, target._when(frm), target._when(to, end=True))
    name = {"analysis": "eqview.quality", "metric": metric, "target": target.key(eqs, models, frm, to), "stamp": {"set": set_stamp}}
    return {"name": name, "levels": lv, "map": cells(d, lv, metric, eqs)}
