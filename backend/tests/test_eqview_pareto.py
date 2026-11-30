"""7단계 차례 2 걸음 5 — 손실 Pareto (app/eqview/pareto): the factors by their mean %p (bars with a MARGIN only), each one's
share of the positive use and the running share · the target's equipment narrows the bars."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app.eqview import pareto


def made():
    return pd.DataFrame({"equip": ["E1"] * 4 + ["E2"] * 4, "y": [1, 2, 3, np.nan, 1, 1, 1, 1],
                         "f_tilt": [3.0, 3.0, 3.0, 99.0, 1.0, 1.0, 1.0, 1.0], "f_bow": [1.0, 1.0, 1.0, 99.0, 0.0, 0.0, 0.0, 0.0], "f_twist": [-1.0] * 8})


def test_rank_shares_and_running_share():
    p = pareto.pareto(made())
    assert [x["factor"] for x in p["factors"]] == ["f_tilt", "f_bow", "f_twist"]
    assert p["n_bars"] == 7  # (the bar without a MARGIN left out — as rc8 compare)
    assert p["factors"][0]["mean_pp"] == pytest.approx((9 + 4) / 7)
    assert sum(x["share"] for x in p["factors"]) == pytest.approx(100.0)
    assert p["factors"][-1]["cum"] == pytest.approx(100.0) and p["factors"][-1]["share"] == 0.0  # (a negative use counts as none)


def test_the_target_narrows():
    p = pareto.pareto(made(), ["E2"])
    assert p["n_eq"] == 1 and p["n_bars"] == 4 and p["factors"][0]["mean_pp"] == pytest.approx(1.0)
