"""7단계 차례 1 걸음 5 — the polish (S7_차례1_걸음0 §3 ⑪): the reviewer's survey tool's --selftest cases, the same numbers
(docs/v070_review/tools/field_cause_survey.py — its cases 1 and 3), on the moved code."""
from __future__ import annotations

import numpy as np

from app.eqview.polish import groups, median_polish, prune


def test_polish_finds_what_was_planted():  # (selftest 1)
    rng = np.random.default_rng(1)
    row_true = np.array([0.0, 2.0, -1.0, 4.0, 0.5])
    col_true = np.array([0.0, -3.0, 1.0, 2.0])
    M = 10 + row_true[:, None] + col_true[None, :] + rng.normal(0, 0.05, (5, 4))
    M[2, 1] += 6.0
    M[4, 3] = np.nan
    ov, row, col, res = median_polish(M)
    assert list(np.argsort(row)) == list(np.argsort(row_true)) and list(np.argsort(col)) == list(np.argsort(col_true))
    assert np.nanargmax(np.abs(res)) == np.ravel_multi_index((2, 1), M.shape) and np.isnan(res[4, 3])
    assert abs(ov + row[1] + col[2] + res[1, 2] - M[1, 2]) < 1e-9  # (the parts add back up)


def test_the_groups():  # (selftest 3 — the cells of 3+ rolls)
    cells = {("A", "x"): 3, ("A", "y"): 4, ("B", "x"): 5, ("B", "y"): 3, ("C", "z"): 9, ("D", "x"): 1}
    g = groups([k for k, n in cells.items() if n >= 3])
    assert len(g) == 1 and g[0]["eq"] == {"A", "B"} and g[0]["model"] == {"x", "y"} and g[0]["cells"] == 4


def test_prune_again_and_again():
    M = np.array([[1.0, 2.0, np.nan], [3.0, 4.0, np.nan], [np.nan, np.nan, 5.0], [6.0, np.nan, 7.0]])
    r, c, A = prune(["a", "b", "c", "d"], ["x", "y", "z"], M)
    assert r == ["a", "b"] and c == ["x", "y"] and A.shape == (2, 2)  # (c goes → z has one left and goes → then d)
    r, c, A = prune(["a", "b"], ["x", "y"], np.array([[1.0, np.nan], [np.nan, 2.0]]))
    assert r == [] and A.size == 0
