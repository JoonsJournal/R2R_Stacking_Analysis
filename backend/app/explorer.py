"""v0.7.0 G3 (docs/v070/V070_05): the explorer's lists — the received data as a tree, light enough for 874 rolls.

GET /explorer: equipment → product model → roll (name · bars · the roll's lowest final grade · first and last bar time).
GET /explorer/bars: one roll's bars, read when the roll is opened (about 30,000 bars in all — never sent at once).
Only what the screens already show (the bar list, the final grade); nothing is computed anew and the engine is untouched.
"""

from __future__ import annotations

import pandas as pd

from . import quality
from .store import store


def _final_grades() -> pd.Series:
    q = quality.bar_quality()
    return q["final"] if len(q) and "final" in q else pd.Series(dtype=float)


def _iso(t) -> str | None:
    return None if t is None or pd.isna(t) else pd.Timestamp(t).isoformat(timespec="seconds")


def tree() -> dict:
    bf = store.bf
    if bf is None or bf.empty:
        return {"equipments": [], "n_rolls": 0, "n_bars": 0}
    fin = _final_grades()
    cols = ["equip_id", "product", "roll_id", "uid", "status", "start_time"]
    b = bf[cols].drop_duplicates("uid", keep="last").copy()
    b["g"] = b["uid"].map(fin)
    b["valid"] = b["status"] == "valid"
    out = []
    for eq, ge in b.groupby("equip_id", sort=True):
        prods = []
        for p, gp in ge.groupby("product", sort=True):
            rolls = []
            for rid, gr in gp.groupby("roll_id", sort=False):
                g = gr["g"].dropna()
                st = gr["start_time"].dropna()
                rolls.append({"roll": str(rid), "n_bars": int(gr["valid"].sum()), "n_all": int(len(gr)),
                              "worst": quality.grade_letter(g.max()) if len(g) else None,
                              "start": _iso(st.min()) if len(st) else None, "end": _iso(st.max()) if len(st) else None})
            prods.append({"product": str(p), "n_bars": int(gp["valid"].sum()), "rolls": rolls})
        out.append({"equip": str(eq), "n_bars": int(ge["valid"].sum()), "products": prods})
    return {"equipments": out, "n_rolls": int(b.groupby(["equip_id", "product", "roll_id"]).ngroups), "n_bars": int(b["valid"].sum())}


def bars(eq: str, product: str, roll: str) -> list[dict]:
    g = store.frame(eq, product)
    g = g[g["roll_id"].astype(str) == roll]
    if g.empty:
        return []
    g = g.sort_values(["pos", "seg_no"] if "seg_no" in g else ["pos"])
    fin = _final_grades()
    return [{"uid": r.uid, "bar_id": int(r.bar_id), "label": str(r.label), "status": str(r.status), "n_layers": int(r.n_layers),
             "grade": quality.grade_letter(fin.get(r.uid)), "start": _iso(r.start_time)} for r in g.itertuples()]
