"""Size-free µm indices (v0.6, D2 5.13 / PLAN I2): the same FP data analysed with the design size
a = b = 110 / 165 / 220 mm (or the old 5 mm placeholder) gives the same µm indices, shape labels and
4-corner displacements for 4 / 5 / 6 cameras; the invariant indices (Tilt · Bow · Zigzag · t values) as
well. Only a ppm / µrad reference (µm ÷ 2a) would scale inversely with the size."""

from __future__ import annotations

import dataclasses
from pathlib import Path

import numpy as np
import pytest

from barshape import decompose, io, pipeline
from barshape.nominal import LAYOUTS

ROOT = Path(__file__).resolve().parents[2]
SIZES_UM = (5000.0, 110000.0, 165000.0, 220000.0)
UM_KEYS = ("scale_profile_um", "scale_profile_um_t", "scale_drift_um_per_100", "twist_um_per_100", "twist_um_per_100_t",
           "anisotropy_drift_um_per_100", "anisotropy_profile_um", "shear_drift_um_per_100", "tilt_um_per_layer",
           "tilt_um_per_layer_t", "bow_um", "bow_um_t", "zigzag_um_per_100", "envelope_rms_um")


def _bar(layout: int, n: int = 400, seed: int = 11) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """FP (n, m, 2) of a bar with tilt, a waist, twist and noise, generated at a = 110 mm in µm terms
    (the µm deformation does not depend on the size it was generated with)."""
    rng = np.random.default_rng(seed)
    z = np.arange(1, n + 1, dtype=float)
    u = (z - z.mean()) / (n / 2)
    t = np.stack([0.12 * z, -0.05 * z], axis=1)  # tilt µm
    dbar = -3.0 * (1 - u**2)  # waist: mid-layers 3 µm narrower (Δ̄)
    rot = 0.01 * z  # rotation displacement µm
    chans = list(LAYOUTS[layout])
    meta = io.load_meta(ROOT / "data" / "meta")
    nom = meta.nominal_for("MODEL-Y").for_source(layout, design_offset=False)
    corners = nom.corner_channels()
    mids = [c for c in chans if c not in corners]
    P = nom.design_points(corners + mids)
    xi = P / np.array(decompose.half_extent(P))  # normalised positions
    m = len(xi)
    d = np.empty((n, m, 2))
    for i, (x, y) in enumerate(xi):
        d[:, i, 0] = t[:, 0] + dbar / 2 * x - rot / 2 * y
        d[:, i, 1] = t[:, 1] + rot / 2 * x + dbar / 2 * y
    d += rng.normal(0, 0.3, d.shape) + rng.uniform(-3000, 3000, (1, m, 2))  # noise + camera offsets
    return z, d, corners + mids


def _analyze(layout: int, size_um: float):
    z, fp, chans = _bar(layout)
    meta = io.load_meta(ROOT / "data" / "meta")
    nom = dataclasses.replace(meta.nominal_for("MODEL-Y"), a=size_um, b=size_um).for_source(layout, design_offset=False)
    P = nom.design_points(chans)
    return pipeline.analyze_fp(z, fp, nom, P=P)


@pytest.mark.parametrize("layout", [4, 5, 6])
def test_um_indices_do_not_depend_on_the_design_size(layout):
    runs = [_analyze(layout, s) for s in SIZES_UM]
    base = runs[0][4]
    assert base["scale_profile_um"] == pytest.approx(-3.0, abs=0.3)  # the planted waist, µm
    assert base["twist_um_per_100"] == pytest.approx(1.0, abs=0.05)
    assert "waist" in base["shape_kinds"] and "twist" in base["shape_kinds"]
    for _, d4, oc, params, f in runs[1:]:
        for k in UM_KEYS:
            assert f[k] == pytest.approx(base[k], rel=1e-9, abs=1e-9), (layout, k)
        assert f["shape_kinds"] == base["shape_kinds"] and f["shape_label"] == base["shape_label"]
        np.testing.assert_allclose(d4, runs[0][1], atol=1e-9)  # the 3D (design square + displacement)
        np.testing.assert_array_equal(oc, runs[0][2])
        for p in ("dx", "dy", "rot", "shear", "dbar"):
            np.testing.assert_allclose(params[p], runs[0][3][p], atol=1e-9)
        # overlap loss / union gain: exact for translations, O(d²/a) otherwise
        assert f["overlap_loss_um"] == pytest.approx(base["overlap_loss_um"], abs=0.05)
        assert f["union_gain_um"] == pytest.approx(base["union_gain_um"], abs=0.05)
        assert f["bsi"] == pytest.approx(base["bsi"], abs=0.01)  # its overlap term


def test_ppm_reference_scales_inversely_with_the_size():
    """The configured-size reference (frontend lib/sizeRef): ppm = µm / (2a) · 1e6 — inverse in a."""
    f = _analyze(4, SIZES_UM[1])[4]
    ppm = [f["scale_profile_um"] / (2 * a) * 1e6 for a in SIZES_UM[1:]]
    assert ppm[0] / ppm[1] == pytest.approx(165 / 110) and ppm[0] / ppm[2] == pytest.approx(2.0)
