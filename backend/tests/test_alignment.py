"""PLAN common 3.4 (Q3): the camera alignment check on synthetic equipments — one camera turned 0.3° · 1° · 2° is
recovered within its CI and judged as the limits say; nothing turned → no "점검 필요" over many seeds; too little
movement or too few layers → 판정 불가; a gain error shows as gain, not rotation. Test 2 (a real deformation not read
as a turn) does NOT pass — both forms are kept as strict xfail, so the check stays off the screens (PLAN 3.4)."""

from __future__ import annotations

import numpy as np
import pytest

from barshape import alignment as al

P = np.array([[-50000.0, 40000.0], [50000.0, 40000.0], [50000.0, -40000.0], [-50000.0, -40000.0]])  # µm, the corners
NAMES = ["FP1", "FP2", "FP3", "FP4"]


def _equipment(seed=0, rot=None, gain=None, deform=0.0, n_bars=30, n_layers=100, spread=20.0, noise=0.3, indep=0.0):
    """d (n, 4, 2): per bar an offset (± spread µm) and a drift, per layer an affine deformation (deform × t: scale
    and twist moving with the translation), the cameras' noise; then camera turns / gains applied to what they read."""
    rng = np.random.default_rng(seed)
    rows, groups = [], []
    for b in range(n_bars):
        off = rng.uniform(-spread, spread, 2)
        drift = rng.normal(0, 2.0, 2)
        own = rng.normal(0, indep, 2)  # a bar's own scale / twist (ppm), independent of where it sits
        for k in range(n_layers):
            t = off + drift * k / n_layers + rng.normal(0, 0.5, 2)
            A = (np.array([[1.0, -1.0], [1.0, 1.0]]) * deform * t[0] * 1e-6  # scale + twist ∝ t_x
                 + np.array([[own[0], -own[1]], [own[1], own[0]]]) * (k / n_layers) * 1e-6 + rng.normal(0, 2e-6, (2, 2)))
            d = t[None, :] + P @ A.T + rng.normal(0, noise, (4, 2))
            for i, phi in (rot or {}).items():
                ph = np.radians(phi)
                d[i] = [d[i, 0] + ph * d[i, 1], d[i, 1] - ph * d[i, 0]]
            for i, g in (gain or {}).items():
                d[i] = d[i] * (1 + g)
            rows.append(d)
            groups.append(b)
    return np.array(rows), np.array(groups)


@pytest.mark.parametrize("phi,want", [(0.3, {"정상", "주의"}), (1.0, {"점검 필요"}), (2.0, {"점검 필요"})])
def test_a_turned_camera_is_recovered(phi, want):
    d, g = _equipment(seed=1, rot={2: phi})
    r = al.check(d, P, g, NAMES)
    assert r["judgeable"]
    c = r["cams"][2]
    assert abs(c["phi_deg"] - phi) <= max(1.96 * c["phi_se_deg"], 0.05), c  # within its CI
    assert c["verdict"] in want
    for j in (0, 1, 3):  # the others: no rotation of their own (the turned one sits in their fit, a little)
        assert r["cams"][j]["verdict"] != "점검 필요"


def test_nothing_turned_never_says_check():
    hits = 0
    for s in range(20):
        d, g = _equipment(seed=100 + s)
        hits += sum(c["verdict"] == "점검 필요" for c in al.check(d, P, g, NAMES)["cams"])
    assert hits == 0


@pytest.mark.xfail(strict=True, reason="a bar's own twist correlates by chance with its place over 30 bars: up to 1.25° read as a turn (seeds 7–16)")
def test_a_deformation_together_with_the_movement_is_not_a_rotation():
    """Q3 test 2 (as separable): scale change and twist in the same bars as the movement (up to ± 3 µm at the
    corners, random per bar) but not driven by it — no camera reads as turned."""
    for seed in range(7, 17):
        d, g = _equipment(seed=seed, indep=30.0)
        r = al.check(d, P, g, NAMES)
        assert r["judgeable"]
        for c in r["cams"]:
            assert abs(c["phi_deg"]) < al.OK_DEG and c["verdict"] == "정상", c  # (chance correlation over 30 bars stays under 0.3°)


@pytest.mark.xfail(strict=True, reason="not separable with 4 corner cameras: a twist driven by the translation reads as a turn (see barshape/alignment.py)")
def test_a_deformation_driven_by_the_translation_is_not_a_rotation():
    """Q3 test 2 (strict): scale change and twist that move *with* the translation (300 ppm per µm of t_x)."""
    d, g = _equipment(seed=7, deform=300.0)
    r = al.check(d, P, g, NAMES)
    assert r["judgeable"]
    for c in r["cams"]:
        assert abs(c["phi_deg"]) < 0.1 and c["verdict"] == "정상", c


def test_gain_is_gain_and_judgeable_needs_movement_and_layers():
    d, g = _equipment(seed=3, gain={1: 0.01})
    c = al.check(d, P, g, NAMES)["cams"][1]
    assert c["gain_pct"] == pytest.approx(1.0, abs=0.2) and abs(c["phi_deg"]) < 0.1
    small, gs = _equipment(seed=4, rot={2: 2.0}, spread=3.0)
    r = al.check(small, P, gs, NAMES)
    assert not r["judgeable"] and all(c["verdict"] == "판정 불가" for c in r["cams"])
    few, gf = _equipment(seed=5, rot={2: 2.0}, n_bars=5)
    assert not al.check(few, P, gf, NAMES)["judgeable"]
