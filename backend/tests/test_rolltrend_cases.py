"""RC6 3-3 롤 경향 분석기 — the light step and the case decision (P5 · P6 · P7; docs/RC6_DESIGN_ROLL_TREND.md 4.5 – 4.7 · 5) on
synthetic rolls of rolltrend_cases.py (size 5 µm, jitter σ 1.5 µm, 300 layers, 20 bars): each single-roll case is found
(the D cases need several rolls — stage 6), a roll without a trend gives nothing, 50 bars in under 0.15 s.
The full grid (sizes, σ, bar and layer counts, seeds) and its pass rates are 3-4 (test_rolltrend_validation.py)."""
from __future__ import annotations

import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_cases as rc  # noqa: E402
import rolltrend_synth as sy  # noqa: E402

from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}  # (RC8 Q41: the scenes are at the rc6 scale — growth 5 µm, σ 1.5 µm, no design margin — with that scale's µm floor; the margin rule (U-12 ~ U-19) is test_rolltrend_margin.py)
SINGLE = [c["id"] for c in rc.CASES if c["group"] != "D"]


@pytest.mark.parametrize("cid", SINGLE)
def test_each_case_is_found(cid):
    r = analyse(sy.roll(cid, size=5, sigma=1.5, layers=300, nb=20, seed=2), S)
    assert r["enough"]
    assert cid in [f["id"] for f in r["findings"]], [f["id"] for f in r["findings"]]


@pytest.mark.parametrize("seed", [11, 12, 13])
def test_a_roll_without_a_trend_gives_nothing(seed):
    r = analyse(sy.roll("A16", size=0.0, sigma=1.5, layers=300, nb=20, seed=seed), S)
    assert r["findings"] == [] and r["none"]


def test_too_few_bars_is_said():
    r = analyse(sy.roll("A1", nb=6), S)
    assert not r["enough"] and "8개 이상" in r["why"]


def test_fifty_bars_in_a_fraction_of_a_second():
    """Design 10: the light step of 50 bars ≤ 100 ms. The design's bound (with half again) under R2R_PERF=1 on an idle
    machine; the regular run and CI only catch a slip of an order (shared runners and a parallel check vary 2×)."""
    import os
    f = sy.roll("C8", nb=50, layers=300, seed=1)
    analyse(f, S)
    t = time.perf_counter()
    analyse(f, S)
    assert time.perf_counter() - t < (0.15 if os.environ.get("R2R_PERF") == "1" else 1.0)


def test_outlier_bars_left_out_and_said():
    """C3: the outlier bar is named, and the roll's own case (A1) is judged without it."""
    r = analyse(sy.roll("C3", seed=2), S)
    assert [b["label"] for b in r["outlier_bars"]] == ["Bar11"]
    assert {"C3", "A1"} <= {f["id"] for f in r["findings"]}
    r2 = analyse(sy.roll("C3", seed=2), S, exclude={"C3-10"})
    assert "C3" not in {f["id"] for f in r2["findings"]}


def test_a_part_of_the_roll_alone():
    """C5 (the words change at bar 10 of 20): each part alone has one case."""
    f = sy.roll("C5", seed=2)
    first = {x["id"] for x in analyse(f, S, part=(0, 9))["findings"]}
    second = {x["id"] for x in analyse(f, S, part=(10, 19))["findings"]}
    assert "A1" in first and "A3" in second


def test_cases_under_the_bar_are_hidden_not_dropped():
    """3-4 · D24: a case that fell under 95 % in the synthetic verification (C3 · C6) is still computed and recorded, but
    its finding carries show = false (the screens and the probabilities leave it out); the outlier bars stay listed."""
    r = analyse(sy.roll("C3", seed=2), S)
    c3 = [f for f in r["findings"] if f["id"] == "C3"]
    assert c3 and not c3[0]["show"] and r["outlier_bars"]
    assert all(f["show"] for f in r["findings"] if f["id"] not in ("C3", "C6"))
