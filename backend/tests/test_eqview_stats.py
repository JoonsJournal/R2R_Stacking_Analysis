"""7단계 차례 1 걸음 2 — the maps' statistics (S7_차례1_걸음0 §3 ③ ⑪).

③ Wilson's interval against numbers worked by hand (z = 1.96): 0 / 5 → [0, 0.4345] · 3 / 5 → [0.2307, 0.8824] ·
9 / 12 → [0.4677, 0.9111]  (centre (p + z²/2n) / (1 + z²/n), half z·√(p(1−p)/n + z²/4n²) / (1 + z²/n)).
A normal approximation would give 0 / 5 the interval [0, 0] — it fails the first.
⑪ BH = the engine's own (barshape.compare._bh) on the same p · NaN kept apart."""
from __future__ import annotations

import numpy as np
import pytest

from app.eqview import stats
from barshape.compare import _bh


@pytest.mark.parametrize("k,n,lo,hi", [(0, 5, 0.0, 0.4345), (3, 5, 0.2307, 0.8824), (9, 12, 0.4677, 0.9111)])
def test_wilson_by_hand(k, n, lo, hi):
    a, b = stats.wilson(k, n)
    assert abs(a - lo) < 1e-3 and abs(b - hi) < 1e-3, (a, b)


def test_wilson_empty():
    assert stats.wilson(0, 0) is None


def test_bh_is_the_engines():
    p = np.array([0.001, 0.04, 0.03, 0.2, 0.5, 0.012])
    assert np.allclose(stats.bh(p), _bh(p))
    q = stats.bh([0.01, float("nan"), 0.02])
    assert np.isnan(q[1]) and np.allclose(q[[0, 2]], _bh(np.array([0.01, 0.02])))


def test_boot_is_the_same_for_the_same_stamp():
    g = [[1, 0, 1], [0, 0], [1, 1, 1, 0], [0, 1]]
    share = lambda gs: float(np.mean([x for r in gs for x in r]))  # noqa: E731
    a, b = stats.boot(g, share, "s1"), stats.boot(g, share, "s1")
    assert a == b and a[0] <= share(g) <= a[1] and stats.boot(g, share, "s2") != a
