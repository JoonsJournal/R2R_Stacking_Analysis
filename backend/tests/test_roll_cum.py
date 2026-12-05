"""검토 S7-114 §2: matrix.roll_cum — '누적 적층 수': each bar's first layer (its dummies stacked first) and the roll's total; an NG bar
counts only when NG sheets count as consumed (else left out, as the matrix leaves it)."""
from __future__ import annotations

import pandas as pd

from app import matrix


def test_roll_cum_dummies_first_and_ng_by_the_setting():
    h = pd.DataFrame({"uid": ["a", "b", "c"], "status": ["valid", "ng", "valid"], "n_layers": [100, 50, 80]})
    xs, total = matrix.roll_cum(h, {"count_ng_layers_as_consumed": False}, {"a": 10})
    assert xs == {"a": 10, "c": 110} and total == 190
    xs, total = matrix.roll_cum(h, {"count_ng_layers_as_consumed": True}, {"a": 10})
    assert xs == {"a": 10, "b": 110, "c": 160} and total == 240
