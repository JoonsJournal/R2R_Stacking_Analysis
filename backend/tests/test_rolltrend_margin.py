"""RC8 묶음 E (U-12 ~ U-19, REVIEW_NOTE_1120_1824): the size that matters for the growth inside a bar is a share of the bar's
design margin of that axis. U-19: scenes with design margins 300 · 400 · 500 µm, the layer jitter of the company (4 µm) and
growth sizes like the company's (median 11.6 · 90 % 26.9 · 99 % 54.6 µm) give the four levels in about the reviewer's
estimate (없음 30 · 작음 50 · 큼 17 · 등급 한 칸 3 % at 400 µm)."""
from __future__ import annotations

import numpy as np
import pytest

from app.rolltrend import margin as mg
from app.rolltrend.features import bar_features
from app.rolltrend.light import bar_levels, trends
from app.rolltrend.settings import settings

S = settings()
XI, ETA = [-1, -1, 1, 1], [1, -1, 1, -1]


def _growing_bar(E_um: float, axis: int, L: int = 300, sigma: float = 4.0, seed: int = 0) -> dict:
    """Every corner moves by E_um over the bar along one axis (a translation), with layer jitter σ."""
    layers = np.arange(1, L + 1)
    v = np.zeros((L, 4, 2))
    v[:, :, axis] = (E_um * (layers - 1) / (L - 1))[:, None]
    v += np.random.default_rng(seed).normal(0, sigma, (L, 4, 2))
    odd = layers % 2 == 1
    do, de = v[:20][odd[:20]].mean(0), v[:20][~odd[:20]].mean(0)
    rel = v - np.where(odd[:, None, None], do[None], de[None])
    return {"n_layers": L, "gap_before_min": 1.0, "f": bar_features(layers, odd, rel, do, de)}


def _feat(bars):
    return {"xi": XI, "eta": ETA, "a": 1.0, "b": 0.5, "bars": bars}


def test_the_pairing_of_the_engine():
    """U-13: Y stacking L ↔ Y · W ↔ X, X stacking L ↔ X · W ↔ Y; unknown → the smaller; the modes by their axis."""
    assert mg.mode_margin("Tx", 300.0, 500.0) == 300.0 and mg.mode_margin("By", 300.0, 500.0) == 500.0
    assert [mg.level(p, S) for p in (0.5, 2.0, 4.9, 5.0, 9.9, 10.0, None)] == ["none", "small", "small", "big", "big", "grade", None]


def test_the_same_growth_is_small_on_a_wide_margin_and_large_on_a_narrow_one():
    """U-12: 12 µm along X — 4 %p of 300 µm (작음), 2.4 %p of 500 µm (작음), 1.2 %p of 1000 µm (없음, no trend)."""
    out = {}
    for m in (300.0, 500.0, 1000.0):
        b = {**_growing_bar(12.0, 0, seed=3), "uid": f"m{m}", "margin": (m, m)}
        lv = bar_levels(_feat([b]), [b], S)
        out[m] = (lv["level"][0], bool(trends([b], S, _feat([b])).any()))
    assert out[300.0] == ("small", True) and out[500.0] == ("small", True) and out[1000.0] == ("none", False)


def test_without_a_design_margin_the_um_floor_decides():
    """U-14: no margin (file data) → min_effect_um (6 µm): 12 µm is a trend, 4 µm is not; the level is None (µm 기준)."""
    big, small = ({**_growing_bar(e, 0, sigma=1.0, seed=5), "uid": f"e{e}"} for e in (12.0, 4.0))
    f = _feat([big, small])
    tr = trends([big, small], S, f).any(axis=1)
    assert tr.tolist() == [True, False]
    assert bar_levels(f, [big, small], S)["level"] == [None, None]


@pytest.mark.parametrize("margin", [300.0, 400.0, 500.0])
def test_the_four_levels_at_the_company_scale(margin):
    """U-19: growth sizes drawn like the company's (log-normal: median 11.6, 90 % 26.9 µm), σ 4 µm, 200 bars."""
    rng = np.random.default_rng(int(margin))
    mu, sd = np.log(11.6), (np.log(26.9) - np.log(11.6)) / 1.2816
    sizes = np.exp(rng.normal(mu, sd, 200))
    bars = [{**_growing_bar(float(e) * rng.choice([-1, 1]), int(rng.integers(0, 2)), seed=i), "uid": f"b{i}", "margin": (margin, margin)}
            for i, e in enumerate(sizes)]
    lv = bar_levels(_feat(bars), bars, S)["level"]
    share = {k: sum(x == k for x in lv) / len(lv) for k in mg.LEVELS}
    print(margin, {k: round(v, 3) for k, v in share.items()})
    # the reviewer's estimate at 400 µm: 없음 30 · 작음 50 · 큼 17 · 등급 한 칸 3 % — a wider margin moves bars down a level
    assert sum(share.values()) == pytest.approx(1.0)
    if margin == 400.0:
        assert 0.15 <= share["none"] <= 0.45 and 0.35 <= share["small"] <= 0.65 and 0.07 <= share["big"] <= 0.30 and share["grade"] <= 0.08
    assert share["small"] + share["big"] + share["grade"] > 0.4  # (the levels part the bars — 1 µm called 99.6 % "경향 있음")
