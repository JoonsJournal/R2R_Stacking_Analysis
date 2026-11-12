"""③ 마진·Grade 탭 (PLAN C3 · H11): the Kruskal–Wallis test = scipy's with ε² = H (n + 1) / (n² − 1), the box
statistics, the conversion line's crossing of a grade limit."""

import numpy as np
import pytest
from scipy import stats

from app import margin_grade as mg


def test_kruskal_matches_scipy_and_epsilon():
    rng = np.random.default_rng(3)
    a, b, c = rng.normal(0, 1, 20), rng.normal(1, 1, 15), rng.normal(2, 1, 10)
    r = mg.kruskal([a, b, c, np.array([5.0])])  # a group of one value is left out
    h, p = stats.kruskal(a, b, c)
    assert r["H"] == pytest.approx(h) and r["p"] == pytest.approx(p) and r["k"] == 3 and r["n"] == 45
    assert r["eps2"] == pytest.approx(h * 46 / (45**2 - 1))
    assert mg.kruskal([a, np.array([1.0])]) is None


def test_box_and_crossing():
    b = mg.box(np.array([1.0, 2, 3, 4, 5, np.nan]))
    assert b == {"n": 5, "min": 1.0, "q1": 2.0, "median": 3.0, "q3": 4.0, "max": 5.0}
    assert mg.box(np.array([np.nan]))["n"] == 0
    assert mg.crossing(1.0, 0.5, 3.0) == pytest.approx(4.0)  # used = 1 + 0.5 x = 3 → x = 4
    assert mg.crossing(1.0, 0.0, 3.0) is None
