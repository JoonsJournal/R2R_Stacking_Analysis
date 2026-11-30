"""7단계 차례 2 걸음 6 — 설비 × 요인 (app/eqview/profiles): the one-pass profiles equal barshape.compare.factor_profile for every
equipment and factor · the columns in the margin-use order · 'similar together' is an order of the same rows."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from barshape import compare as cp

from app.eqview import profiles


def made(seed=4):
    rng = np.random.default_rng(seed)
    rows = []
    for e in range(9):
        for m in ("M1", "M2") if e % 3 else ("M1",):
            for b in range(12):
                rows.append({"equip": f"E{e}", "model": m, "y": 1.0, "f_tilt": rng.normal(1 + e * 0.2, 0.3), "f_bow": rng.normal(0.5, 0.2) + (0.8 if m == "M2" else 0),
                             "f_twist": rng.normal(0.2, 0.1)})
    d = pd.DataFrame(rows)
    d.loc[0, "y"] = np.nan  # (a bar without a MARGIN — left out, as rc8)
    return d


def test_the_cells_equal_rc8_factor_profile():
    d = made()
    p = profiles.profiles(d)
    have = d.dropna(subset=["y"])
    facs = [f["factor"] for f in p["factors"]]
    assert facs == sorted(facs, key=lambda k: -have[k].mean())
    for eq in ("E0", "E4", "E8"):
        for x in cp.factor_profile(have, facs, eq):
            c = p["cells"][f"{eq}|{x['factor']}"]
            assert c["diff_pp"] == pytest.approx(x["diff_pp"]) and c["ci_lo"] == pytest.approx(x["ci_lo"]) and c["n"] == x["n"]


def test_similar_is_an_order_and_eqs_narrow():
    p = profiles.profiles(made())
    assert sorted(p["similar"]) == sorted(p["rows"]) and len(p["rows"]) == 9
    q = profiles.profiles(made(), ["E1", "E2"])
    assert q["rows"] == ["E1", "E2"]
