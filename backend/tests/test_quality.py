"""Grade quality (PLAN H1·H2, 5.9): layer-grade shares sum to 1, r_A = (first B layer − 1) / N, the DB grade
first then ours, the final grade = the last graded layer, roll / equipment distributions = the bars' finals."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app import quality

W = quality.DEFAULT_WEIGHTS


def _ld(bars: dict[str, list]) -> pd.DataFrame:
    rows = []
    for uid, gs in bars.items():
        for k, g in enumerate(gs, start=1):
            db, calc = g if isinstance(g, tuple) else (g, np.nan)
            rows.append({"uid": uid, "layer_idx": k, "grade": None if db is None or (isinstance(db, float) and np.isnan(db)) else str(db),
                         "grade_calc": calc})
    return pd.DataFrame(rows)


def test_shares_first_drop_and_final():
    t = quality.bar_quality_table(_ld({"b1": [1] * 30 + [2] * 50 + [3] * 20, "b2": [1] * 100}), W)
    b1 = t.loc["b1"]
    assert sum(b1[f"r_{g}"] for g in quality.GRADES) == pytest.approx(1.0)
    assert b1["r_A"] == pytest.approx((31 - 1) / 100)  # first B at layer 31
    assert b1["first_drop"] == 31 and b1["final"] == 3
    assert b1["r_le_c"] == pytest.approx(0.2) and b1["r_le_b"] == pytest.approx(0.7)
    assert b1["score"] == pytest.approx(100 * 0.3 + 75 * 0.5 + 50 * 0.2)
    assert pd.isna(t.loc["b2", "first_drop"]) and t.loc["b2", "final"] == 1 and t.loc["b2", "score"] == 100


def test_db_grade_first_then_ours_and_none():
    # layer 1: DB A; 2: no DB value → ours C; 3: DB E (경사 불량); a bar with no grade at all is left out
    t = quality.bar_quality_table(_ld({"x": [(1, 2.0), (None, 3.0), (5, 4.0)], "none": [(None, np.nan)] * 3}), W)
    assert t.loc["x", "final"] == 5 and t.loc["x", "r_C"] == pytest.approx(1 / 3)
    assert "none" not in t.index


def test_distribution_matches_the_bars(monkeypatch):
    t = quality.bar_quality_table(_ld({"a": [1] * 5, "b": [1, 2, 3], "c": [1, 4], "ng": [1, 2], "z": [(None, np.nan)]}), W)
    monkeypatch.setattr(quality, "bar_quality", lambda: t)
    d = quality.distribution(["a", "b", "c", "ng", "z"], ["valid", "valid", "valid", "ng", "valid"])
    assert d["counts"] == {"A": 1, "B": 0, "C": 1, "D": 1, "E": 0} and d["n"] == 3 and d["n_ng"] == 1 and d["n_none"] == 1
    assert d["p_le_c"] == pytest.approx(2 / 3, abs=1e-4) and d["p_d"] == pytest.approx(1 / 3, abs=1e-4) and d["p_a"] == pytest.approx(1 / 3, abs=1e-4)
    assert d["score"] == pytest.approx(t.loc[["a", "b", "c"], "score"].mean(), abs=0.01)
    assert sum(d["shares"].values()) == pytest.approx(1.0, abs=1e-3)


def test_final_margin_db_first_then_ours():
    ld = pd.DataFrame({"uid": ["a", "a", "b", "b"], "layer_idx": [1, 2, 1, 2], "margin_calc": [98.0, 95.0, 99.0, 97.0]})
    lt = pd.DataFrame({"uid": ["a", "a"], "layer_idx": [1, 2], "margin": ["98", "94"]})
    m = quality.final_margins(ld, lt)
    assert m["a"] == 94.0 and m["b"] == 97.0  # a: the DB's, b: ours
