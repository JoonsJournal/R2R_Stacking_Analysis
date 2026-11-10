"""5 / 6-camera least squares (D1 §15-3, D2 2.0): t is the displacement at the design origin (not the
mean of the points), the middle cameras ML / MR (y = 0) do not move s_y, and leaving FP2 out (often
off at the company) keeps the bar indices within the noise."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest

from barshape import decompose, io
from barshape.nominal import LAYOUTS

ROOT = Path(__file__).resolve().parents[2]
A, B = 5000.0, 5000.0


def points(layout: int, drop: tuple[str, ...] = ()) -> tuple[list[str], np.ndarray]:
    meta = io.load_meta(ROOT / "data" / "meta")
    nom = meta.nominal_for("MODEL-Y")
    nom.a, nom.b = A, B
    nom = nom.for_source(layout, design_offset=False)
    chans = [c for c in LAYOUTS[layout] if c not in drop]
    return chans, nom.design_points(chans)


@pytest.mark.parametrize("layout", [5, 6])
def test_t_is_the_displacement_at_the_design_origin(layout):
    chans, P = points(layout)
    assert np.isclose(P[:, 1], 0).sum() == layout - 4  # ML (and MR) sit at y = 0
    t = np.array([3.0, -2.0])
    E = np.array([[200e-6, -15e-6], [8e-6, 30e-6]])  # scale, rotation, shear
    d = (t + P @ E.T)[None]
    p = decompose.affine_lsq(d, P)
    assert p["tx"][0] == pytest.approx(3.0, abs=1e-9) and p["ty"][0] == pytest.approx(-2.0, abs=1e-9)
    if layout == 5:  # ML only: the points' mean is off the origin, t is not that mean
        assert abs(d[0, :, 0].mean() - 3.0) > 0.05


@pytest.mark.parametrize("layout", [5, 6])
def test_middle_cameras_do_not_move_s_y(layout):
    chans, P = points(layout)
    rng = np.random.default_rng(2)
    d = rng.normal(0, 1, (200, len(P), 2))
    base = decompose.affine_lsq(d, P)
    mid = np.isclose(P[:, 1], 0)
    d2 = d.copy()
    d2[:, mid, 1] += rng.normal(0, 5, (200, mid.sum()))  # y noise on ML / MR only
    after = decompose.affine_lsq(d2, P)
    assert np.allclose(after["sy"], base["sy"], atol=1e-9)
    assert not np.allclose(after["ty"], base["ty"])  # (they do move the translation)


@pytest.mark.parametrize("layout", [5, 6])
def test_leaving_fp2_out_keeps_the_indices_within_the_noise(layout):
    chans, P = points(layout)
    keep_ch, P2 = points(layout, drop=("FP2",))
    rng = np.random.default_rng(4)
    n = 300
    z = np.arange(1, n + 1)
    t = np.stack([0.12 * (z - z.mean()), np.zeros(n)], axis=1)  # tilt 12 µm / 100 layers along MD
    d = t[:, None, :] + rng.normal(0, 1.5, (n, len(P), 2))
    keep = [chans.index(c) for c in keep_ch]
    full, part = decompose.affine_lsq(d, P), decompose.affine_lsq(d[:, keep], P2)
    for k in ("tx", "ty"):
        assert np.polyfit(z, part[k], 1)[0] * 100 == pytest.approx(np.polyfit(z, full[k], 1)[0] * 100, abs=0.15), k
    assert np.polyfit(z, full["tx"], 1)[0] * 100 == pytest.approx(12.0, abs=0.3)
