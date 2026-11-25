"""5단계 차례 3-나 걸음 2: a roll's layer-grade shares in the explorer (`gshare`) — the mean over its valid bars that have
graded layers (an NG segment · a bar without grades does not count); none → None."""
import pandas as pd
import pytest

from app.explorer import _gshare

SH = pd.DataFrame({"r_A": [1.0, 0.5, 0.0], "r_B": [0.0, 0.5, 0.0], "r_C": [0.0, 0.0, 1.0], "r_D": [0.0] * 3, "r_E": [0.0] * 3},
                  index=["b1", "b2", "ng"])


def test_mean_over_valid_graded_bars():
    gr = pd.DataFrame({"uid": ["b1", "b2", "ng", "nograde"], "valid": [True, True, False, True]})
    assert _gshare(gr, SH) == pytest.approx([0.75, 0.25, 0.0, 0.0, 0.0])


def test_none_when_no_valid_graded_bar():
    assert _gshare(pd.DataFrame({"uid": ["ng", "nograde"], "valid": [False, True]}), SH) is None
