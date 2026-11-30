"""7단계 차례 3 걸음 5 — one equipment's control chart (app/eqview/control): the rolls in time order · the centre and limits
from its first half (I-MR) · the EWMA · the rolls outside · rc8's change point (the same function and arguments)."""
from __future__ import annotations

import numpy as np
import pytest

from app.eqview import control
from app.rolltrend.roll import change_point


def rolls(ys, start=0):
    return [{"roll": f"R{i:03d}", "product": "M1", "t0": f"2026-11-{1 + (start + i) // 24:02d}T{(start + i) % 24:02d}:00:00", "v": v} for i, v in enumerate(ys)]


def test_order_few_and_none_values():
    rs = rolls([1.0, 2.0, None, 3.0])
    c = control.chart(list(reversed(rs)))
    assert c["few"] and c["n"] == 3 and [p["roll"] for p in c["points"]] == ["R000", "R001", "R003"]


def test_centre_limits_from_the_first_half_and_the_change_point():
    rng = np.random.default_rng(7)
    y = np.r_[10 + rng.normal(0, 0.5, 12), 14 + rng.normal(0, 0.5, 12)]
    c = control.chart(rolls(list(y)))
    nb = 12
    assert c["base_n"] == nb
    assert c["centre"] == pytest.approx(y[:nb].mean())
    assert c["sigma"] == pytest.approx(np.abs(np.diff(y[:nb])).mean() / 1.128)
    assert c["ucl"] == pytest.approx(c["centre"] + 3 * c["sigma"]) and c["lcl"] == pytest.approx(c["centre"] - 3 * c["sigma"])
    want = change_point(y, 4, 3.0)
    assert c["change"]["at"] == want["at"] == 12 and c["change"]["size"] == pytest.approx(want["size"]) and c["change"]["roll"] == "R012"
    assert set(range(12, 24)) <= set(c["out"]) and not set(range(12)) & set(c["out"])  # (every roll after the step: outside the first half's limits)
    assert len(c["ewma"]) == 24 and c["ewma"][0] == pytest.approx(0.2 * y[0] + 0.8 * c["centre"])


def test_a_share_is_cut_to_0_100_and_a_flat_line_has_no_change():
    c = control.chart(rolls([0.0, 50.0] * 6), bounded=True)
    assert c["lcl"] >= 0.0 and c["ucl"] <= 100.0
    flat = control.chart(rolls([5.0] * 10))
    assert flat["change"] is None and flat["sigma"] == 0.0 and flat["out"] == []


def test_an_index_that_cannot_be_below_zero_has_no_limit_below_zero():
    """G7 앞의 작은 것: a non-negative index (a norm · an RMS) — the lower limits cut at 0; a signed one as it was."""
    from app.eqview.control import chart
    rolls = [{"roll": f"r{i}", "product": "M", "t0": f"2026-11-{i + 1:02d}", "v": v} for i, v in enumerate([0.2, 1.5, 0.1, 1.8, 0.3, 1.6, 0.2, 1.7, 0.4, 1.5])]
    a, b = chart(rolls, nonneg=True), chart(rolls)
    assert b["lcl"] < 0 and a["lcl"] == 0.0 and a["ucl"] == b["ucl"] and a["ewma_lcl"] >= 0.0 and b["ewma_lcl"] < 0
