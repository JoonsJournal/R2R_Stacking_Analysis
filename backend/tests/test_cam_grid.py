"""W-1 · switch camGrid: the camera × camera correlation per axis — a flipped camera's row and column negative, the others positive."""
from __future__ import annotations

import numpy as np

from app.causeanalysis import analyze as ca


def _rolls(flip: int | None, seed: int = 0) -> list[dict]:
    rng = np.random.default_rng(seed)
    rolls = []
    for _ in range(3):
        bars = []
        for _ in range(12):
            common = rng.normal(0, 3, 2)  # (the sheet moves the four together — X · Y)
            E = np.concatenate([common[0] + rng.normal(0, 0.3, 4), common[1] + rng.normal(0, 0.3, 4)])
            D = np.concatenate([common[0] * 2 + rng.normal(0, 0.3, 4), common[1] * 2 + rng.normal(0, 0.3, 4)])
            if flip is not None:
                E[flip] *= -1; D[flip] *= -1  # (that camera's X flipped)
            bars.append({"f": {"E": E.tolist(), "D": D.tolist()}})
        rolls.append({"feat": {"bars": bars}})
    return rolls


def test_a_flipped_camera_has_its_row_and_column_negative():
    X, Y = ca._pair_corr(_rolls(flip=2))
    for j in range(4):
        if j != 2:
            assert X[2][j] < -0.8 and X[j][2] < -0.8
    assert all(X[i][j] > 0.8 for i in range(4) for j in range(4) if 2 not in (i, j))
    assert all(v > 0.8 for row in Y for v in row)  # (Y not flipped)
    assert X[2][2] == 1.0


def test_too_few_moves_none():
    assert ca._pair_corr([{"feat": {"bars": [{"f": {"E": [0.0] * 8, "D": [0.0] * 8}}] * 2}}]) is None
