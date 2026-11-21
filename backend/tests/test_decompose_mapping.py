"""Channel→corner mapping generalisation (design points from pattern_nominal, not a fixed p1..p4 order)."""

from pathlib import Path

import numpy as np
import pytest

from barshape import decompose, io, nominal, pipeline, reference

ROOT = Path(__file__).resolve().parents[2]
KEYS = ("tx", "ty", "rot", "dx", "dy", "shear")
A, B = 5000.0, 4000.0  # the nominal's half lever arms (_nom)


def _um(lp, a=A, b=B):
    """The size-free µm parameters (D2 2.10) of strains lp: dx = s_x·2a, rot = m_yx − m_xy with
    m_yx = ε_yx·a, m_xy = ε_xy·b (ε_yx = γ + θ, ε_xy = γ − θ)."""
    sx, sy, th, ga = (np.asarray(lp[k]) * 1e-6 for k in ("sx", "sy", "theta", "gamma"))
    myx, mxy = (ga + th) * a, (ga - th) * b
    return {"tx": lp["tx"], "ty": lp["ty"], "dx": 2 * sx * a, "dy": 2 * sy * b, "rot": myx - mxy, "shear": myx + mxy}


def _affine(P, lp):
    """Exact small-displacement affine field at design points P for layer parameters lp (µm, ppm, µrad)."""
    sx, sy, th, ga = (np.asarray(lp[k]) * 1e-6 for k in ("sx", "sy", "theta", "gamma"))
    tx, ty = np.asarray(lp["tx"]), np.asarray(lp["ty"])
    px, py = P[None, :, 0], P[None, :, 1]
    dx = tx[:, None] + sx[:, None] * px + (ga - th)[:, None] * py
    dy = ty[:, None] + (ga + th)[:, None] * px + sy[:, None] * py
    return np.stack([dx, dy], axis=-1)


@pytest.fixture
def lp():
    rng = np.random.default_rng(3)
    n = 50
    return {"tx": rng.normal(0, 5, n), "ty": rng.normal(0, 5, n), "theta": rng.normal(0, 40, n),
            "sx": rng.normal(0, 30, n), "sy": rng.normal(0, 30, n), "gamma": rng.normal(0, 10, n)}


def _nom(channels, extra=None):
    return nominal.Nominal.from_dict("t", {"a_um": 5000, "b_um": 4000, "channels": channels,
                                           "channel_xy_um": extra or {}})


SYNTH = {"FP1": "TL", "FP2": "TR", "FP3": "BR", "FP4": "BL"}
STACKER = {"FP1": "TL", "FP2": "BL", "FP3": "TR", "FP4": "BR"}


def test_two_mappings_same_physics(lp):
    """Same physical deformation recorded under two camera layouts → identical rotation, spacing, shear (µm)."""
    out = []
    for mapping in (SYNTH, STACKER):
        nom = _nom(mapping)
        chans = ["FP1", "FP2", "FP3", "FP4"]
        raw = _affine(nom.design_points(chans), lp)  # what cameras FP1..FP4 would report
        order = [chans.index(c) for c in nom.corner_channels()]
        out.append(decompose.layer_params(raw[:, order], nom.design_points(nom.corner_channels())))
    want = _um(lp)
    for k in KEYS:
        np.testing.assert_allclose(out[0][k], out[1][k], atol=1e-9)
        np.testing.assert_allclose(out[0][k], want[k], atol=1e-9)


def test_closed_form_equals_least_squares(lp):
    rng = np.random.default_rng(4)
    P = decompose.arms(5000, 4000)
    d = _affine(P, lp) + rng.normal(0, 1.5, (len(lp["tx"]), 4, 2))
    cf = decompose.closed_form(d, 5000, 4000)
    ls = decompose.affine_lsq(d, P)
    for k in (*KEYS, "mxx", "myy", "myx", "mxy", "residual", "dbar"):
        np.testing.assert_allclose(cf[k], ls[k], atol=1e-8, err_msg=k)


def test_unordered_points_use_least_squares(lp):
    """Corners given in a non-canonical order still recover the parameters (LSQ path)."""
    P = decompose.arms(5000, 4000)[[0, 3, 1, 2]]
    assert not decompose.is_canonical(P)[0]
    out = decompose.layer_params(_affine(P, lp), P)
    want = _um(lp)
    for k in KEYS:
        np.testing.assert_allclose(out[k], want[k], atol=1e-9)


@pytest.mark.parametrize("extra", [{"FP5": [0.0, 4000.0]}, {"FP5": [0.0, 4000.0], "FP6": [0.0, -4000.0]}])
def test_five_six_points(lp, extra):
    ch = {**STACKER, **{k: None for k in extra}}
    nom = _nom(ch, extra)
    chans = nom.corner_channels() + sorted(extra)
    P = nom.design_points(chans)
    d = _affine(P, lp)
    out = decompose.layer_params(d, P)
    want = _um(lp)
    for k in KEYS:
        np.testing.assert_allclose(out[k], want[k], atol=1e-9)
    assert np.allclose(out["residual"], 0, atol=1e-9)
    # analyze_fp with extra points: outlier check over all points, corners stored
    r0, d4, oc, params, _ = pipeline.analyze_fp(np.arange(1, len(d) + 1), d + 1000.0, nom, P=P)
    assert d4.shape == (len(d), 4, 2) and (oc < 0).all()
    z = np.arange(1, len(d) + 1)
    ref = decompose.layer_params(d - reference.reference_shift(d, "datum", None, z), P)  # the standard Datum (rc5)
    np.testing.assert_allclose(params["rot"], ref["rot"], atol=1e-6)


def test_missing_design_coordinate_is_error():
    nom = _nom({**STACKER, "FP5": None})
    with pytest.raises(ValueError):
        nom.design_points(["FP1", "FP5"])


def test_nominal_resolution():
    noms = nominal.load_dir(ROOT / "data" / "meta")
    assert {"default", "synthetic_v0"} <= set(noms)
    d = nominal.resolve(noms, "CL05A405MA5EU9B")
    assert d.is_default and d.corner_channels() == ["FP1", "FP3", "FP4", "FP2"]
    np.testing.assert_allclose(d.parity_offset(np.array([1, 2, 3])), [[0, 0], [-1100, 0], [0, 0]])
    s = nominal.resolve(noms, "SYN", fallback="synthetic_v0")
    assert not s.is_default and s.corner_channels() == ["FP1", "FP2", "FP3", "FP4"]
    meta = io.load_meta(ROOT / "data" / "meta")
    assert meta.corner_order() == [0, 1, 2, 3]
