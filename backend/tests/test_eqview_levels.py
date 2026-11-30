"""7단계 차례 2 걸음 4 — 레벨 기여 (app/eqview/levels): four nested parts counted in order, summing to 100; a made data set
where the equipment sets the value gives the equipment part; one model per equipment is said."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app.eqview import levels


def made(eq_sd=5.0, model_sd=0.0, roll_sd=0.5, bar_sd=0.5, seed=3):
    rng = np.random.default_rng(seed)
    rows = []
    for e in range(8):
        ev = rng.normal(0, eq_sd)
        for m in range(2 if e % 2 else 1):
            mv = rng.normal(0, model_sd)
            for r in range(4):
                rv = rng.normal(0, roll_sd)
                for b in range(10):
                    rows.append({"equip_id": f"E{e}", "product": f"M{e}{m}", "roll_id": f"R{e}{m}{r}", "status": "valid", "usable": True,
                                 "bow_um": ev + mv + rv + rng.normal(0, bar_sd)})
    return pd.DataFrame(rows)


def test_the_parts_sum_to_100_and_the_equipment_leads():
    c = levels.contribution(made())
    (row,) = c["rows"]
    assert row["index"] == "bow_um" and row["n"] == 480
    assert row["eq"] + row["model"] + row["roll"] + row["bar"] == pytest.approx(100.0)
    assert row["eq"] > 80 and row["bar"] < 10
    assert c["one_model"] == pytest.approx(50.0) and c["rolls_per_cell"] == 4 and c["bars_per_roll"] == 10


def test_the_bar_part_when_bars_vary_and_too_few_bars_give_nothing():
    (row,) = levels.contribution(made(eq_sd=0.1, roll_sd=0.1, bar_sd=5.0))["rows"]
    assert row["bar"] > 80
    assert levels.contribution(made().head(30))["rows"] == []


def test_ng_and_unusable_bars_are_left_out_and_eqs_narrow():
    bf = made()
    bf.loc[:9, "status"] = "ng"
    bf.loc[10:19, "usable"] = False
    assert levels.contribution(bf)["n_bars"] == 460
    assert levels.contribution(bf, ["E1", "E3"])["n_eq"] == 2
