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


def test_conversion_line_is_robust_and_honest():
    """Fix 19: Theil–Sen (an outlying bar does not tilt it); the intercept already over a limit → "이미 B 이하",
    no value; a crossing on the other side of 0 → no limit; 2 high-leverage points steering it → "좌우함" + 가능성."""
    rng = np.random.default_rng(1)
    x = rng.uniform(1, 5, 40)
    used = 2.0 + 1.0 * x + rng.normal(0, 0.1, 40)
    used[0] += 30
    L = mg.conversion(x, used, 95.0, 90.0, "µm")  # B at 5 %p used, C at 10 %p
    assert L["slope"] == pytest.approx(1.0, abs=0.05) and L["cuts"]["B"]["value"] == pytest.approx(3.0, abs=0.15)
    assert not L["cuts"]["B"]["already"] and L["leverage"] == 0
    hi = mg.conversion(x, used + 4.0, 95.0, 90.0, "µm")  # intercept 6 ≥ 5 → already B or worse
    assert hi["cuts"]["B"]["already"] and hi["cuts"]["B"]["value"] is None and "이미 B 이하 (다른 요인 6." in hi["cuts"]["B"]["text"]
    neg = mg.conversion(x, 6.0 - 0.5 * x, 95.0, 90.0, "µm")  # used falls with the index: B would be at x < 0
    assert neg["cuts"]["B"]["already"] or neg["cuts"]["B"] is None
    flat = rng.uniform(1, 1.2, 20)
    xs = np.r_[flat, 9.0, 10.0]
    us = np.r_[3.0 + rng.normal(0, 0.05, 20), 12.0, 13.0]  # two far points make the slope
    lv = mg.conversion(xs, us, 95.0, 90.0, "µm")
    assert lv["leverage"] == 2 and lv["leverage_note"] == "점 2개가 좌우함" and "(가능성)" in (lv["cuts"]["C"] or {}).get("text", "(가능성)")
