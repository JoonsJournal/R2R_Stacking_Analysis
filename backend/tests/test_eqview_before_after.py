"""7단계 차례 4 걸음 3 — 설비 기록의 앞뒤 (app/eqview/before_after): n rolls each side of the record's time · Welch's t equals
scipy's ttest_ind(equal_var=False) · the 95 % interval · fewer than 3 on a side → not judged."""
from __future__ import annotations

import numpy as np
import pytest
from scipy import stats

from app.eqview import before_after as ba


def pts(vals, day0=1):
    return [{"roll": f"R{i}", "t0": f"2026-11-{day0 + i:02d}T08:00:00", "v": v} for i, v in enumerate(vals)]


def test_welch_equals_scipy_and_the_interval_holds_the_difference():
    rng = np.random.default_rng(2)
    a, b = list(rng.normal(1.0, 0.3, 6)), list(rng.normal(1.6, 0.5, 6))
    r = ba.before_after(pts(a + b), "2026-11-07T00:00:00", n=4)
    want = stats.ttest_ind(b[:4], a[-4:], equal_var=False)
    assert r["judged"] and r["before"] == ["R2", "R3", "R4", "R5"] and r["after"] == ["R6", "R7", "R8", "R9"]
    assert r["t"] == pytest.approx(want.statistic) and r["p"] == pytest.approx(want.pvalue)
    assert r["ci_lo"] < r["diff"] < r["ci_hi"] and r["diff"] == pytest.approx(np.mean(b[:4]) - np.mean(a[-4:]))


def test_few_rolls_on_a_side_is_not_judged_and_none_values_are_left_out():
    r = ba.before_after(pts([1.0, 1.1, None, 2.0, 2.1, 2.2, 2.3]), "2026-11-03T12:00:00")
    assert not r["judged"] and r["why"] == "few" and r["n_before"] == 2 and r["n_after"] == 4


def test_a_neighbouring_record_cuts_the_side_and_all_takes_every_roll_between():
    v = [1.0] * 5 + [2.0] * 5
    r = ba.before_after(pts(v), "2026-11-06T00:00:00", n=4, others=["2026-11-03T12:00:00"])
    assert r["before"] == ["R3", "R4"] and not r["judged"] and r["why"] == "near"  # (the record of 11-03 12:00 stops the 'before')
    r2 = ba.before_after(pts(v), "2026-11-06T00:00:00", n=None, others=["2026-11-09T12:00:00"])
    assert r2["before"] == ["R0", "R1", "R2", "R3", "R4"] and r2["after"] == ["R5", "R6", "R7", "R8"] and r2["judged"]


def test_times_as_datetimes_and_a_roll_across_the_record_is_left_out():
    """검토 S7-46 §2: '…T09:00' (a record to the minute) and '…T09:00:30' (a roll with seconds) compare as times · a roll whose
    start is before the record and end after it is in neither side (straddle)."""
    p = [{"roll": f"R{i}", "t0": f"2026-11-0{1 + i}T08:00:00", "t1": f"2026-11-0{1 + i}T10:00:00", "v": float(i)} for i in range(8)]
    r = ba.before_after(p, "2026-11-04T09:00", n=3)  # (R3 runs 11-04 08:00 ~ 10:00 — across the record)
    assert r["straddle"] == ["R3"] and r["before"] == ["R0", "R1", "R2"] and r["after"] == ["R4", "R5", "R6"]
    q = [{"roll": "A", "t0": "2026-11-04T09:00:30", "v": 1.0}] + [{"roll": f"B{i}", "t0": f"2026-11-0{i + 1}T00:00:00", "v": 0.0} for i in range(3)]
    s = ba.before_after(q, "2026-11-04T09:00", n=4)
    assert s["after"] == ["A"] and s["before"] == ["B0", "B1", "B2"]  # (09:00:30 is after the record of 09:00 — as times)
