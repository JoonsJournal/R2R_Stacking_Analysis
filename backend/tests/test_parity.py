"""Design odd/even offset removal, its deviation (parity_offset_error, a detail number — the stagger is
designed and never a shape kind), odd/even subset diagnostics (D2 §3.3, §3.6)."""

from pathlib import Path

import numpy as np
import pytest

from barshape import indices, nominal, pipeline

ROOT = Path(__file__).resolve().parents[2]
N = 600


@pytest.fixture(scope="module")
def nom():
    return nominal.resolve(nominal.load_dir(ROOT / "data" / "meta"), "ANY")  # default: even dx −1100


def _bar(gen, comps=(), even_dx=-1100.0, even_dy=0.0, seed=0, even_only_tilt=None):
    """Canonical-corner FP (N, 4, 2) with a real stagger (even_dx, even_dy) on every corner."""
    rng = np.random.default_rng(seed)
    lp = gen.layer_params(list(comps), N)
    z = np.arange(1, N + 1)
    if even_only_tilt is not None:
        rate, deg = even_only_tilt
        mag = np.where(z % 2 == 0, rate / 100.0 * z, 0.0)
        lp["tx"] += mag * np.cos(np.deg2rad(deg))
        lp["ty"] += mag * np.sin(np.deg2rad(deg))
    L = gen.project_to_corners(lp, gen.corner_arms(5000, 5000))
    stagger = np.where((z % 2 == 0)[:, None], [even_dx, even_dy], 0.0)
    fp = L + stagger[:, None, :] + rng.normal(0, 1.5, L.shape) + rng.uniform(-300, 300, (4, 2))
    return z, fp


def test_offset_removed_no_fake_zigzag(gen, nom):
    z, fp = _bar(gen)
    f = pipeline.analyze_fp(z, fp, nom)[4]
    assert f["parity_offset_error_um"] < 0.5
    assert f["shape_kinds"] == ""
    assert f["envelope_rms_um"] < 2.0
    # without the design offset (synthetic_v0 nominal: parity 0) the parity offset error (common reference)
    # shows the whole −1100 µm; the Datum indices (rc5: each parity's own Datum) absorb the stagger, so the
    # layer overlap / union and the shape do not depend on the design offset any more
    syn = nominal.resolve(nominal.load_dir(ROOT / "data" / "meta"), "SYN", fallback="synthetic_v0")
    lay, g = (lambda r: (r[0], r[4]))(pipeline.analyze_fp(z, fp, syn))
    assert g["parity_offset_error_x_um"] == pytest.approx(-1100, abs=0.5)
    assert g["common__parity_offset_error_x_um"] == g["parity_offset_error_x_um"]
    assert g["overlap_ratio"] == pytest.approx(f["overlap_ratio"], abs=1e-3)
    assert g["union_to_nominal"] == pytest.approx(f["union_to_nominal"], abs=1e-3)
    assert g["shape_kinds"] == f["shape_kinds"] == ""
    assert "parity" not in g["shape_kinds"].split(",")  # never a shape kind, even when wrong


@pytest.mark.parametrize("actual", [(-1097.0, 0.0), (-1100.0, 1.5), (-1103.5, -2.0)])
def test_wrong_design_value_shows_as_parity_error(gen, nom, actual):
    z, fp = _bar(gen, [("tilt", {"rate_um_per_100": 12.0, "dir_deg": 40.0})], *actual, seed=3)
    f = pipeline.analyze_fp(z, fp, nom)[4]
    err = np.array(actual) - nom.parity_even  # even − odd remaining after removing the design value
    for i, ax in enumerate("xy"):
        v = f[f"parity_offset_error_{ax}_um"]
        assert f[f"parity_offset_error_{ax}_um_ci95_lo"] <= err[i] <= f[f"parity_offset_error_{ax}_um_ci95_hi"], ax
        # median-based value (even − odd of t′) and regression 2δ agree, same sign convention
        assert v == pytest.approx(f[f"parity_offset_error_{ax}_reg_um"], abs=0.25), ax
        assert v == pytest.approx(err[i], abs=0.3), ax
    assert f["parity_offset_error_um"] == pytest.approx(np.linalg.norm(err), abs=0.3)
    # every other index is unaffected by the wrong design value
    z0, fp0 = _bar(gen, [("tilt", {"rate_um_per_100": 12.0, "dir_deg": 40.0})], *nom.parity_even, seed=3)
    f0 = pipeline.analyze_fp(z0, fp0, nom)[4]
    for k in ("tilt_um_per_layer", "tilt_dir_deg", "bow_um", "scale_profile_ppm", "twist_urad_per_layer",
              "zigzag_um_per_100", "period_amp_um", "envelope_rms_um"):
        assert f[k] == pytest.approx(f0[k], abs=1e-6), k
    assert f["shape_kinds"].split(",") == ["tilt"]  # a stagger off the design value is a number, not a kind
    assert f["bsi"] == pytest.approx(f0["bsi"], rel=0.01)  # only the overlap term sees a few µm of stagger


def test_parity_median_and_regression_agree_mc(gen, nom):
    """Over noisy bars the two Parity estimators agree to well within one SE, sign even − odd."""
    d = []
    for s in range(30):
        z, fp = _bar(gen, [("parity", {"offset_um": 3.0, "dir_deg": 0.0})], seed=100 + s)
        f = pipeline.analyze_fp(z, fp, nom)[4]
        assert f["parity_offset_error_x_um"] > 0  # generator: even − odd along +x
        d.append((f["parity_offset_error_x_um"] - f["parity_offset_error_x_reg_um"]) / f["parity_offset_error_x_um_se"])
    assert abs(np.mean(d)) < 0.3 and np.std(d) < 0.8


def test_zigzag_drift_vs_constant(gen, nom):
    z, fp = _bar(gen, [("zigzag", {"start_um": -2.0, "end_um": 2.0, "dir_deg": 120.0})], seed=5)
    f = pipeline.analyze_fp(z, fp, nom)[4]
    assert f["zigzag_um_per_100"] == pytest.approx(4.0 / (N - 1) * 100, rel=0.15)
    assert f["shape_kinds"] == "zigzag"  # a drift of the stagger is a defect; the constant stagger is not
    assert np.isfinite(f["zigzag_alt_rms_um"]) and f["zigzag_alt_rms_um"] < 1.0  # no residual alternation
    z, fp = _bar(gen, [("parity", {"offset_um": 4.0, "dir_deg": 120.0})], seed=5)
    g = pipeline.analyze_fp(z, fp, nom)[4]
    assert g["shape_kinds"] == "" and g["parity_offset_error_um"] == pytest.approx(4.0, abs=0.4)


def test_even_only_tilt_found_by_subsets(gen, nom):
    z, fp = _bar(gen, even_only_tilt=(12.0, 30.0), seed=7)
    f = pipeline.analyze_fp(z, fp, nom)[4]
    assert "tilt" in f["even__shape_kinds"].split(",")
    assert "tilt" not in f["odd__shape_kinds"].split(",")
    assert f["even__tilt_um_per_layer"] * 100 == pytest.approx(12.0, rel=0.1)
    assert "tilt" in f["diff__kinds"].split(",") and f["diff__tilt_um_per_layer_t"] > 3
    # subsets never compute parity/zigzag (single parity class)
    assert np.isnan(f["odd__parity_offset_error_um"]) and np.isnan(f["even__zigzag_um_per_100"])
    # a uniform tilt shows no odd/even difference
    z, fp = _bar(gen, [("tilt", {"rate_um_per_100": 12.0, "dir_deg": 30.0})], seed=7)
    g = pipeline.analyze_fp(z, fp, nom)[4]
    assert g["diff__kinds"] == "" and "tilt" in g["odd__shape_kinds"] and "tilt" in g["even__shape_kinds"]


def test_parity_keys_reference_invariant(gen, nom):
    z, fp = _bar(gen, [("parity", {"offset_um": 3.0, "dir_deg": 10.0})], seed=9)
    a = pipeline.analyze_fp(z, fp, nom)[4]
    b = pipeline.analyze_fp(z, fp + np.random.default_rng(1).uniform(-500, 500, (4, 2)), nom)[4]
    for k in ("parity_offset_error_um", "parity_offset_error_x_um", "zigzag_um_per_100"):
        assert a[k] == pytest.approx(b[k], abs=1e-6)
    assert indices.thresholds()["labels"]["parity_offset_um"] > 0
