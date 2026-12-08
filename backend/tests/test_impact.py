"""영향 보기 걸음 1 (S7_rc6_걸음0_영향보기 §1 · §3 · §8): the exposures on made-up rolls and the paired comparison — an effect
planted is found with its size, none planted says none, too few rolls says cannot, the same key gives the same interval."""
import math

import numpy as np

from app.impact import compare as cp
from app.impact import exposure as ex


def test_settle_exposure_counts_again_after_a_stop():
    e = ex.settle({"A": -6.0, "tau": 2.0}, 6, [{"bar": 5}])
    assert [round(v, 2) for v in e] == [6.0, round(6 * math.exp(-0.5), 2), round(6 * math.exp(-1), 2), round(6 * math.exp(-1.5), 2), 6.0, round(6 * math.exp(-0.5), 2)]
    assert ex.settle(None, 5) is None and ex.settle({"A": 1, "tau": 0}, 5) is None


def test_radius_against_the_core_and_the_wave_inside_a_bar():
    assert ex.radius([3, 0, 0, 0], [4, 0, 0, 0])[0] == 5.0
    x = np.arange(40)
    sine = np.vstack([np.zeros((4, 40)), np.tile(4 * np.sin(2 * np.pi * x / 10), (4, 1)) + 0.05 * x])  # (X rows · Y rows: ±4 µm + a line)
    w = ex.wave(sine.tolist())
    assert abs(w - 1.4826 * 4 * math.sin(math.pi / 4)) < 0.4  # (the formula as written: 1.4826 × the middle |rest|)
    assert ex.wave(np.tile(0.3 * x, (8, 1)).tolist()) < 1e-6  # (a straight line only)
    assert ex.restart([None, 0, 200, 0, 0, 0, 0], 60) == [None, None, 1, 2, 3, 4, 4]


def _rolls(n_rolls, shift, seed=0, n=30):
    rng = np.random.default_rng(seed)
    out = []
    for i in range(n_rolls):
        e = rng.uniform(0, 10, n)
        y = 70 + rng.normal(0, 0.5, n)
        top = e >= np.quantile(e, 2 / 3)
        y[top] += shift
        out.append({"roll": f"R{i}", "e": e.tolist(), "y": y.tolist()})
    return out


def test_a_planted_effect_found_none_planted_none_few_rolls_cannot():
    r = cp.effect(_rolls(8, -3.0), "k1")
    assert abs(r["effect"] + 3) < 0.5 and r["lo"] < r["hi"] < 0 and r["n_rolls"] == 8 and len(r["pairs"]) == 8
    assert r["dose"]["rho"] < 0 and r["dose"]["per_um"] < 0
    z = cp.effect(_rolls(8, 0.0, seed=1), "k2")
    c = cp.cells([{**r, "ph": "settle", "y": "margin"}, {**z, "ph": "radius", "y": "margin"}], {"margin": 2.0})
    assert [x["state"] for x in c] == ["big", "none"]
    few = cp.effect(_rolls(4, -3.0), "k3")
    assert few["lo"] is None and cp.cells([{**few, "ph": "settle", "y": "margin"}], {"margin": 2.0})[0]["state"] == "cannot"
    assert cp.effect(_rolls(8, -3.0), "k1")["lo"] == r["lo"]  # (the same key — the same draws)


def test_settling_splits_at_its_settled_bar_and_a_short_side_leaves_the_roll_out():
    assert cp.split([5, 4, 3, 2, 1, 0, 0, 0], [1] * 8, settled_at=4) == ([3, 4, 5, 6, 7], [0, 1, 2])
    assert cp.split([5, 4, 1, 0], [1] * 4, settled_at=2) is None
