"""참고 등급 사전 조사 (v0.7 backlog 1.3): the per-bar ingredients on known shapes, and the letters matched to the
current grade shares."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app import refgrade


def _d(n=40, drift=(0.0, 0.0), jitter=0.0, seed=0):
    z = np.arange(n)
    t = np.stack([z / (n - 1) * drift[0], z / (n - 1) * drift[1]], axis=1)
    d = np.repeat(t[:, None, :], 4, axis=1)
    if jitter:
        d = d + np.random.default_rng(seed).normal(0, jitter, d.shape)
    return d, z % 2 == 1


def test_a_drift_is_the_width_and_the_common_overlap_loss():
    d, odd = _d(drift=(5.0, 0.0))
    x = refgrade._bar(d, odd, np.zeros(2), 500.0, 300.0)
    assert x["loss_md"] == pytest.approx(5.0, abs=1e-6) and x["loss_cd"] == pytest.approx(0.0, abs=1e-6)
    assert x["w"]["md+"] == pytest.approx(5.0) and x["far_x"] == pytest.approx(5.0)
    assert x["a99_x"] == pytest.approx(5.0 / 39, rel=1e-6)  # one step of the drift


def test_the_parity_offset_error_moves_the_even_layers_only():
    d, odd = _d()
    x = refgrade._bar(d, odd, np.array([2.0, 0.0]), 500.0, 300.0)
    assert x["loss_md"] == pytest.approx(2.0, abs=1e-6) and x["poe"] == pytest.approx(2.0)
    assert x["a99_x"] == pytest.approx(2.0)  # every neighbour pair crosses the stagger error
    assert x["far_x"] == pytest.approx(0.0)  # the Datum distance does not see it (each parity its own Datum)


def test_letters_follow_the_current_shares():
    cur = pd.Series([1] * 10 + [2] * 30 + [3] * 60)
    score = pd.Series(np.linspace(100, 0, 100))
    ref = refgrade._matched(score, cur)
    assert [(ref == g).sum() for g in (1, 2, 3, 4, 5)] == [10, 30, 60, 0, 0]
    assert ref.iloc[0] == 1 and ref.iloc[-1] == 3
