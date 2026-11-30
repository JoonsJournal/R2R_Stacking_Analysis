"""7단계 차례 2 걸음 5 (PRECHECK_7 E · S7_차례2_걸음0_순위_기여): 손실 Pareto — which factors use the margin, over the valid bars
with a final MARGIN (the same bars and the same rank as rc8 ② compare's 'factors' — the mean %p per bar), the target's
equipment only when given. Each factor: its mean %p, its share of all factors' use and the running share (the 80 % line).
Pure given compare.frame()."""
from __future__ import annotations

import pandas as pd

from barshape import labels

from ..compare import FACTOR_KO


def pareto(d: pd.DataFrame, eqs: list[str] | None = None) -> dict:
    have = d.dropna(subset=["y"]) if len(d) else d
    if eqs and len(have):
        have = have[have["equip"].isin(eqs)]
    facs = [k for k in FACTOR_KO if k in have and have[k].notna().any()]
    rank = sorted(({"factor": k, "name": labels.name(k), "mean_pp": float(have[k].mean())} for k in facs), key=lambda x: -x["mean_pp"])
    pos = sum(max(0.0, x["mean_pp"]) for x in rank)
    run = 0.0
    for x in rank:
        x["share"] = max(0.0, x["mean_pp"]) / pos * 100 if pos > 0 else 0.0
        run += x["share"]
        x["cum"] = run
    return {"factors": rank, "n_bars": int(len(have)), "n_eq": int(have["equip"].nunique()) if len(have) else 0}
