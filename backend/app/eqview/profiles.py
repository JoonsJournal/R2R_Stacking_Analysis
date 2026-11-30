"""7단계 차례 2 걸음 6 (S7_차례2_걸음6_걸음0_설비요인): 설비 × 요인 — every equipment's factor profile at once: rc8 설비 진단's
`barshape.compare.factor_profile` (the equipment's mean − the overall mean of each factor's model-adjusted %p · ± 1.96 SE ·
an equipment with < 2 bars of a factor has no cell), counted in one pass instead of once per equipment — the same numbers
(tested). The columns in the factors' margin-use order (손실 Pareto's); the rows' order is the screen's (the ranking, or
'similar together' — the order the profiles cluster in: average linkage, Euclidean, empty cells as 0; an order only)."""
from __future__ import annotations

import numpy as np
import pandas as pd
from barshape import labels

from ..compare import FACTOR_KO


def profiles(d: pd.DataFrame, eqs: list[str] | None = None) -> dict:
    have = d.dropna(subset=["y"]) if len(d) else d
    facs = [k for k in FACTOR_KO if k in have and have[k].notna().any()]
    use = sorted(facs, key=lambda k: -float(have[k].mean()))
    cells: dict[str, dict] = {}
    for f in use:
        x = have.dropna(subset=[f])
        r = x[f] - x.groupby("model")[f].transform("mean")
        g = r.groupby(x["equip"])
        m, s, n = g.mean(), g.std(ddof=1), g.size()
        allm = float(r.mean())
        for eq in m.index:
            if n[eq] < 2 or (eqs and eq not in eqs):
                continue
            diff = float(m[eq] - allm)
            se = float(s[eq] / np.sqrt(n[eq]))
            cells[f"{eq}|{f}"] = {"diff_pp": diff, "ci_lo": diff - 1.96 * se, "ci_hi": diff + 1.96 * se, "n": int(n[eq])}
    rows = sorted({k.split("|")[0] for k in cells})
    return {"factors": [{"factor": f, "name": labels.name(f)} for f in use], "rows": rows, "cells": cells, "similar": similar(rows, use, cells)}


def similar(rows: list[str], facs: list[str], cells: dict) -> list[str]:
    """The rows in the order their profiles cluster (average linkage · Euclidean · an empty cell as 0) — an order only."""
    if len(rows) < 3:
        return rows
    from scipy.cluster.hierarchy import leaves_list, linkage
    x = np.array([[cells.get(f"{e}|{f}", {}).get("diff_pp", 0.0) for f in facs] for e in rows])
    return [rows[i] for i in leaves_list(linkage(x, method="average", metric="euclidean"))]
