"""Engine validation against the synthetic manifest (ground truth), reference invariance
(design §4.5) and outlier robustness."""

import json

import numpy as np
import pandas as pd
import pytest

from barshape import decompose, indices, io, pipeline, pooling, reference


@pytest.fixture(scope="session")
def meta(synth):
    return io.load_meta(synth["meta"])


@pytest.fixture(scope="session")
def dataset(synth):
    return pipeline.build(synth["raw"], synth["meta"])


@pytest.fixture(scope="session")
def truth(synth):
    return {(b["equip_id"], b["bar_id"]): b for b in synth["manifest"]["bars"]}


def _feat(dataset, eq, bar):
    bf = dataset.bar_features
    return bf[(bf.equip_id == eq) & (bf.bar_id == bar)].iloc[0]


def _components(b, kind):
    return [c for c in b["components"] if c["kind"] == kind]


# ---------- io ----------

def test_parse_filename():
    assert io.parse_filename("EQ03_BAR0044.csv") == ("EQ03", 44)
    with pytest.raises(io.RawFormatError):
        io.parse_filename("EQ3_BAR44.csv")


def test_read_bar_rejects_wrong_columns(tmp_path):
    p = tmp_path / "EQ01_BAR0001.csv"
    p.write_text("Stacking_num,FP1_X\n1,0.0\n", encoding="utf-8")
    with pytest.raises(io.RawFormatError):
        io.read_bar(p)


def test_missing_layers_flagged(synth, truth):
    key, b = next((k, b) for k, b in truth.items() if any(d["kind"] == "missing_layers" for d in b["disturbances"]))
    bar = io.read_bar(synth["raw"] / f"{key[0]}_BAR{key[1]:04d}.csv")
    assert bar.flags["missing_layers"] == b["disturbances"][0]["stacking_num"]


# ---------- decomposition: exact recovery without noise ----------

def test_closed_form_recovers_affine(gen):
    a = b = 5000.0
    p = decompose.arms(a, b)
    lp = {"tx": np.array([3.0]), "ty": np.array([-2.0]), "theta": np.array([40.0]),
          "sx": np.array([25.0]), "sy": np.array([-15.0]), "gamma": np.array([7.0])}
    d = gen.project_to_corners(lp, p)
    out = decompose.closed_form(d, a, b)
    # µm (D2 5.13): spacing change = s·2a, rotation displacement = θ·2a, shear = γ·2a (ppm / µrad × 1e-6)
    want = {"tx": 3.0, "ty": -2.0, "dx": 25.0 * 2 * a * 1e-6, "dy": -15.0 * 2 * b * 1e-6,
            "rot": 40.0 * 2 * a * 1e-6, "shear": 7.0 * 2 * a * 1e-6}
    for k, v in want.items():
        assert out[k][0] == pytest.approx(v, abs=1e-9), k
    assert out["residual"][0] == pytest.approx(0, abs=1e-9)


# ---------- (a) ground-truth recovery ----------

def test_tilt_magnitude_and_direction(dataset, truth):
    n = 0
    for key, b in truth.items():
        for c in _components(b, "tilt"):
            f = _feat(dataset, *key)
            true = c["rate_um_per_100"] / 100
            assert f.tilt_um_per_layer == pytest.approx(true, rel=0.15), key
            ddir = (f.tilt_dir_deg - c["dir_deg"] + 180) % 360 - 180
            assert abs(ddir) < 0.15 * 90, key
            # signed MD/CD components: CI covers the component, t = value / SE
            for ax, comp in (("x", np.cos), ("y", np.sin)):
                k = f"tilt_{ax}_um_per_layer"
                v = getattr(f, k)
                assert v == pytest.approx(f.tilt_um_per_layer * comp(np.radians(f.tilt_dir_deg)), abs=1e-9)
                assert getattr(f, f"{k}_t") == pytest.approx(v / getattr(f, f"{k}_se"))
                assert getattr(f, f"{k}_ci95_lo") < v < getattr(f, f"{k}_ci95_hi")
            n += 1
    assert n >= 20


def test_scale_profile_sign(dataset, truth):
    checked = detected = total = 0
    for key, b in truth.items():
        for kind, sign in (("waist", -1), ("barrel", 1)):
            for c in _components(b, kind):
                f = _feat(dataset, *key)
                total += 1
                detected += kind in f.shape_kinds.split(",")
                if c["amp_ppm"] >= 30:
                    assert np.sign(f.scale_profile_um) == sign, key
                    checked += 1
    assert checked >= 5
    assert detected <= total


def test_zigzag_detection_rate(dataset, truth):
    """Zigzag = linear drift of the even−odd difference (µm/100층), recovered with its direction."""
    keys = [k for k, b in truth.items() if _components(b, "zigzag")]
    hit = sum("zigzag" in _feat(dataset, *k).shape_kinds.split(",") for k in keys)
    assert len(keys) >= 10
    assert hit / len(keys) >= 0.9
    for k in keys:
        c = _components(truth[k], "zigzag")[0]
        f = _feat(dataset, *k)
        n = truth[k].get("n_layers", 600)
        true = (c["end_um"] - c["start_um"]) / (n - 1) * 100
        assert f.zigzag_um_per_100 == pytest.approx(true, abs=max(0.15 * true, 3 * f.zigzag_um_per_100_se)), k
        assert "parity" not in f.shape_kinds.split(",") or _components(truth[k], "parity"), k
    normals = [k for k, b in truth.items() if b["case"] == "normal"]
    false = sum("zigzag" in _feat(dataset, *k).shape_kinds.split(",") for k in normals)
    assert false <= 1


def test_parity_constant_is_offset_error(dataset, truth):
    """Constant even−odd stagger off the design value (design offset 0 for synthetic_v0) → measured as
    parity_offset_error (a detail number), never a shape kind and not Zigzag."""
    keys = [k for k, b in truth.items() if _components(b, "parity")]
    assert len(keys) >= 5
    for k in keys:
        c = _components(truth[k], "parity")[0]
        f = _feat(dataset, *k)
        assert "parity" not in f.shape_kinds.split(","), k
        assert f.parity_offset_error_um == pytest.approx(c["offset_um"], abs=0.3), k
        ang = (f.parity_offset_error_dir_deg - c["dir_deg"] + 180) % 360 - 180
        assert abs(ang) < 10, k
        if not _components(truth[k], "zigzag"):
            assert "zigzag" not in f.shape_kinds.split(","), k
    normals = [k for k, b in truth.items() if b["case"] == "normal"]
    assert sum("parity" in _feat(dataset, *k).shape_kinds.split(",") for k in normals) <= 1


def test_twist_rate(dataset, truth):
    for key, b in truth.items():
        for c in _components(b, "twist"):
            f = _feat(dataset, *key)
            # rotation displacement per 100 layers = θ rate × 2a × 100 (a = 5000 µm: × 1)
            assert f.twist_um_per_100 == pytest.approx(c["rate_urad_per_layer"] * 1e-6 * 1e4 * 100, rel=0.15), key


def test_periodic_wavelength(dataset, truth):
    keys = [k for k, b in truth.items() if _components(b, "periodic")]
    assert keys
    for k in keys:
        f = _feat(dataset, *k)
        assert f.period_wavelength_mm == pytest.approx(314.0, rel=0.05), k
        assert f.period_amp_um == pytest.approx(3.0, rel=0.15), k


def test_acceptance_bar(dataset, acceptance):
    eq, bar, kinds = acceptance
    f = _feat(dataset, eq, bar)
    # v0.6: the synthetic waist (45 ppm at a = 5 mm → Δ̄ 0.45 µm) is below the provisional µm floor (I3):
    # significant (weak/confirmed by t) but not a label — tilt only
    assert abs(f.scale_profile_um) < indices.thresholds()["labels"]["scale_profile_um"]
    assert f.shape_label == "tilt"
    assert set(f.shape_kinds.split(",")) == kinds - {"waist", "barrel"}


def test_label_accuracy_excluding_scale_noise(dataset, truth):
    """Non-scale shape kinds must match the manifest exactly on every bar (the designed odd/even
    stagger — generator kind 'parity' — is not a shape kind)."""
    scale = {"waist", "barrel"}
    for key, b in truth.items():
        true = {c["kind"] for c in b["components"]} - scale - {"parity"}
        got = set(filter(None, _feat(dataset, *key).shape_kinds.split(","))) - scale
        assert got == true, (key, true, got)


# ---------- epochs ----------

def test_epochs_detected_as_in_manifest(dataset, epoch_bars):
    # detection alone (maintenance log ignored)
    bf = dataset.bar_features
    for eq, g in bf.groupby("equip_id"):
        g = g.sort_values("bar_id")
        B = g[[c for c in g.columns if c.startswith("r0_")]].to_numpy()
        ev = reference.detect_epochs(B, g.bar_id.to_numpy())
        assert [e["bar_after"] for e in ev] == epoch_bars[eq], eq
    for eq, starts in epoch_bars.items():
        g = bf[bf.equip_id == eq]
        for i, b in enumerate(starts):
            assert (g[g.bar_id >= b].epoch_id == f"{eq}-E{i + 1}").all()
            assert (g[g.bar_id < b].epoch_id == f"{eq}-E{i}").all()


def test_roll_reset_not_detected():
    rng = np.random.default_rng(0)
    bars = np.arange(1, 61)
    B = 0.6 * (bars - 1)[:, None] * np.ones(8) + rng.normal(0, 2, (60, 8))
    B[30:] += 10.0  # roll reset at bar 31, every channel
    assert reference.detect_epochs(B, bars) == []


def test_uncentred_tilt_bar_not_detected(synth, meta, manifest, epoch_bars):
    """A bar whose L is not centred (tilt 20 µm/100 layers → ~60 µm median shift) must not
    create an epoch, even right at the roll boundary."""
    eq = next(e for e, s in epoch_bars.items() if not s)
    r1 = manifest["rolls"][0]
    targets = {(r1["bar_from"] + r1["bar_to"]) // 2, r1["bar_to"]}  # mid-roll and last bar before the roll boundary
    bar_ids = sorted(b["bar_id"] for b in manifest["bars"] if b["equip_id"] == eq)
    rows = []
    for n in bar_ids:
        bar = io.read_bar(synth["raw"] / f"{eq}_BAR{n:04d}.csv")
        fp = bar.fp[:, meta.corner_order()]
        if n in targets:
            ramp = 0.20 * (bar.layer_idx - 1)
            dirv = np.array([np.cos(0.7), np.sin(0.7)])
            fp = fp + ramp[:, None, None] * dirv[None, None, :]
        rows.append(reference.r0_median(fp).reshape(-1))
    assert reference.detect_epochs(np.array(rows), np.array(bar_ids)) == []


def test_step_window_truncation():
    bars = np.arange(1, 11)
    d = reference.step_statistic(np.zeros((10, 2)), window=5, min_side=3)
    assert np.isnan(d[:3]).all() and np.isnan(d[8:]).all() and not np.isnan(d[3:8]).any()
    assert bars.size == 10


# ---------- (b) reference invariance (design §4.5) ----------

def test_invariant_under_camera_offsets(synth, meta, acceptance):
    bar = io.read_bar(synth["raw"] / f"{acceptance[0]}_BAR{acceptance[1]:04d}.csv")
    fp = bar.fp[:, meta.corner_order()]
    rng = np.random.default_rng(1)
    base = pipeline.analyze_fp(bar.layer_idx, fp, meta)[4]
    # C-offset: arbitrary constant per corner/axis added to raw FP
    shifted = pipeline.analyze_fp(bar.layer_idx, fp + rng.uniform(-500, 500, (4, 2)), meta)[4]
    # reference switch: R0' (early layers) instead of R0, plus extra arbitrary constants
    ref = reference.r0_early(fp, 20) + rng.uniform(-30, 30, (4, 2))
    reref = pipeline.analyze_fp(bar.layer_idx, fp, meta, ref=ref)[4]
    for k in indices.REFERENCE_INVARIANT:
        assert shifted[k] == pytest.approx(base[k], rel=1e-9, abs=1e-9), k
        tol = 0.5 if k in ("overlap_loss_um", "union_gain_um") else 1e-6
        if k == "tilt_dir_deg":
            assert abs((reref[k] - base[k] + 180) % 360 - 180) < 1e-6
        else:
            assert reref[k] == pytest.approx(base[k], rel=tol, abs=tol), k


# ---------- (c) mark mis-detection robustness ----------

@pytest.mark.parametrize("which", ["acceptance", "clean_bar"])
def test_injected_spike_is_flagged_and_harmless(synth, meta, which, request):
    eq, n = request.getfixturevalue(which)[:2]
    bar = io.read_bar(synth["raw"] / f"{eq}_BAR{n:04d}.csv")
    fp = bar.fp[:, meta.corner_order()]
    _, _, oc0, _, base = pipeline.analyze_fp(bar.layer_idx, fp, meta)
    spiked = fp.copy()
    spiked[250, 2, 1] += 200.0
    _, _, oc1, _, after = pipeline.analyze_fp(bar.layer_idx, spiked, meta)
    assert oc1[250] == 2 and (oc0 < 0).all()
    assert (oc1 >= 0).sum() == 1
    for k, tol in [("tilt_um_per_layer", 0.01), ("bow_um", 0.05), ("scale_profile_um", 0.02),
                   ("twist_um_per_100", 0.01), ("zigzag_um_per_100", 0.02),
                   ("parity_offset_error_um", 0.05), ("overlap_loss_um", 0.1)]:
        assert after[k] == pytest.approx(base[k], abs=tol), k
    assert after["shape_kinds"] == base["shape_kinds"]


def test_generated_spike_flagged(dataset, truth):
    key, b = next((k, b) for k, b in truth.items() if any(d["kind"] == "mark_misdetect" for d in b["disturbances"]))
    f = _feat(dataset, *key)
    q = json.loads(f.quality)
    assert q["outlier_layers"] == [b["disturbances"][0]["stacking_num"]]
    assert bool(f.measurement_suspect)
    assert dataset.bar_features.n_outlier_layers.sum() == 1


# ---------- pipeline cache ----------

def test_pipeline_cache(synth, tmp_path):
    ds1 = pipeline.run(synth["raw"], synth["meta"], tmp_path)
    ds2 = pipeline.run(synth["raw"], synth["meta"], tmp_path)
    assert ds1.key == ds2.key
    pd.testing.assert_frame_equal(ds1.bar_features, ds2.bar_features)
    assert len(ds2.layer_disp) == 240 * 600 - 2


# ---------- unobservable mean levels (design §4.5) ----------

def test_mean_levels_unobservable_and_shape_terms_invariant(synth, meta, truth, acceptance):
    """Anisotropy/shear: only z-shape terms are indices; mean levels are null (camera offset C unknown)."""
    eq, bar_id, kinds = acceptance
    assert {c["kind"] for c in truth[(eq, bar_id)]["components"]} == kinds == {"tilt", "waist"}
    bar = io.read_bar(synth["raw"] / f"{eq}_BAR{bar_id:04d}.csv")
    fp = bar.fp[:, meta.corner_order()]
    base = pipeline.analyze_fp(bar.layer_idx, fp, meta)[4]
    for k in indices.UNOBSERVABLE:
        assert base[k] is None, k
    rng = np.random.default_rng(7)
    variants = [
        pipeline.analyze_fp(bar.layer_idx, fp + rng.uniform(-300, 300, (4, 2)), meta)[4],
        pipeline.analyze_fp(bar.layer_idx, fp, meta, ref=reference.r0_early(fp, 20))[4],
        pipeline.analyze_fp(bar.layer_idx, fp, meta, ref=reference.r0_early(fp, 20) + rng.uniform(-50, 50, (4, 2)))[4],
    ]
    for v in variants:
        for k in ("anisotropy_drift_um_per_100", "anisotropy_profile_um", "shear_drift_um_per_100"):
            assert v[k] == pytest.approx(base[k], rel=1e-6, abs=1e-9), k


def test_api_reports_unobservable_as_null(dataset):
    row = dataset.bar_features.iloc[0]
    for k in indices.UNOBSERVABLE:
        assert np.isnan(row[k])


# ---------- significance-based waist/barrel (|t| > t_min) ----------

def scale_significance_table(dataset, truth, t_values=(2.0, 2.5, 3.0)):
    """Rows: (group, n, {t: rate}). Recall per amplitude bin for waist/barrel; false-positive rate on the rest."""
    bins = [(20, 30), (30, 40), (40, 50.01)]
    rows = []
    for kind, sign in (("waist", -1), ("barrel", 1)):
        for lo, hi in bins:
            ts = [_feat(dataset, *k).scale_profile_um_t for k, b in truth.items()
                  for c in _components(b, kind) if lo <= c["amp_ppm"] < hi]
            rows.append((f"{kind} {lo}–{int(hi)} ppm", len(ts),
                         {t: (np.mean([sign * x > t for x in ts]) if ts else float("nan")) for t in t_values}))
    others = [_feat(dataset, *k).scale_profile_um_t for k, b in truth.items()
              if not (_components(b, "waist") or _components(b, "barrel"))]
    rows.append(("정상(waist/barrel 없음) 오검출", len(others), {t: np.mean([abs(x) > t for x in others]) for t in t_values}))
    return rows


def test_scale_significance(dataset, truth):
    t_min = indices.thresholds()["labels"]["t_min"]
    rows = scale_significance_table(dataset, truth)
    ts = list(rows[0][2])
    print("\n| 구간 | n | " + " | ".join(f"|t|>{t}" for t in ts) + " |")
    print("|---|---|" + "---|" * len(ts))
    for name, n, rates in rows:
        print(f"| {name} | {n} | " + " | ".join(f"{100 * rates[t]:.0f}%" for t in ts) + " |")
    fp = rows[-1][2][t_min]
    assert fp <= 0.05
    # labels agree with the t rule
    for key in truth:
        f = _feat(dataset, *key)
        kinds = set(f.shape_kinds.split(","))
        floor = abs(f.scale_profile_um) >= indices.thresholds()["labels"]["scale_profile_um"]
        assert ("waist" in kinds) == (f.scale_profile_um_t < -t_min and floor)
        assert ("barrel" in kinds) == (f.scale_profile_um_t > t_min and floor)


def test_ci_fields_present(dataset, acceptance):
    f = _feat(dataset, *acceptance[:2])
    for k in ("tilt_um_per_layer", "bow_um", "twist_um_per_100", "scale_profile_um"):
        for suf in ("_se", "_t", "_ci95_lo", "_ci95_hi"):
            assert np.isfinite(f[k + suf]), k + suf
        assert f[k + "_ci95_lo"] <= f[k] <= f[k + "_ci95_hi"]
    assert f.tilt_um_per_layer_t > 3 and f.scale_profile_um_t < -3


@pytest.mark.parametrize("kind,amp", [("waist", 45.0), ("barrel", 23.0)])
def test_scale_profile_matches_manifest_definition(gen, manifest, kind, amp):
    """Noise-free: index scale_profile_um (−c₂ of Δ̄ = mid − ends) equals the manifest amp_ppm (signed) × 2a
    (a = 5000 µm: × 0.01), for R0 and R0', with the acceptance bar's tilt mixed in."""
    tilt = next(c for c in manifest["acceptance_bars"][0]["components"] if c["kind"] == "tilt")
    comps = [("tilt", {k: v for k, v in tilt.items() if k != "kind"}), (kind, {"amp_ppm": amp})]
    L = gen.project_to_corners(gen.layer_params(comps, 600), gen.corner_arms(5000, 5000))
    L = L - np.median(L, axis=0, keepdims=True)
    z = np.arange(1, 601)
    for d in (L, L - np.median(L[:20], axis=0)):
        p = decompose.closed_form(d, 5000, 5000)
        f = indices.scale_indices(z, p["dx"], p["dy"], p["rot"], p["shear"])
        expected = (-amp if kind == "waist" else amp) * 1e-6 * 1e4
        for k in ("scale_profile_um", "scale_profile_x_um", "scale_profile_y_um"):
            assert f[k] == pytest.approx(expected, abs=1e-6), k


def test_acceptance_bar_scale_within_ci(dataset, truth, acceptance):
    f = _feat(dataset, *acceptance[:2])
    amp = _components(truth[acceptance[:2]], "waist")[0]["amp_ppm"]
    assert f.scale_profile_um_ci95_lo <= -amp * 0.01 <= f.scale_profile_um_ci95_hi


# ---------- two-tier labels ----------

def test_normal_bar_any_label_rate(dataset, truth):
    """Normal bars (no shape components): fraction with ANY confirmed label (target ≤ 5%),
    plus the rate a single |t|>2 rule would give (= confirmed ∪ weak)."""
    normals = [k for k, b in truth.items() if b["case"] == "normal"]
    conf = [bool(_feat(dataset, *k).shape_kinds) for k in normals]
    weak = [bool(_feat(dataset, *k).weak_kinds) for k in normals]
    either = [c or w for c, w in zip(conf, weak)]
    print(f"\n정상 bar n={len(normals)}: 확정 라벨 ≥1 {100 * np.mean(conf):.1f}% · "
          f"약한 신호 ≥1 {100 * np.mean(weak):.1f}% · (|t|>2 단일 기준이면 {100 * np.mean(either):.1f}%)")
    assert np.mean(conf) <= 0.05


def test_weak_and_confirmed_disjoint(dataset):
    for _, f in dataset.bar_features.iterrows():
        assert not set(filter(None, f.shape_kinds.split(","))) & set(filter(None, f.weak_kinds.split(",")))


# ---------- Newey–West HAC SE: off-label false positives per case (Monte Carlo) ----------

T_KEYS = {"tilt": "tilt_um_per_layer_t", "bow": "bow_um_t", "scale": "scale_profile_um_t", "twist": "twist_um_per_100_t"}
OWN = {"tilt": {"tilt"}, "bow": {"bow"}, "waist": {"scale"}, "barrel": {"scale"}, "twist": {"twist"}}


def _mc_features(gen, comps, rng):
    arms_ = gen.corner_arms(5000, 5000)
    L = gen.project_to_corners(gen.layer_params(comps, 600), arms_)
    L = L - np.median(L, axis=0, keepdims=True)
    fp = L + rng.normal(0, 1.5, L.shape)
    d = fp - np.median(fp, axis=0)
    p = decompose.closed_form(d, 5000, 5000)
    z = np.arange(1, 601)
    f = indices.centre_indices(z, p["tx"], p["ty"], 10.0)
    f.update(indices.scale_indices(z, p["dx"], p["dy"], p["rot"], p["shear"]))
    return f


def _mc_cases(gen):
    def periodic(period):
        return lambda r: [("periodic", {"amp_um": 3.0, "period_layers": period, "phase_rad": r.uniform(0, 2 * np.pi),
                                        "dir_deg": r.uniform(0, 360)})]
    cases = {c: (lambda c: (lambda r: [] if c == "normal" else [(c, gen.draw_primitive(r, c))]))(c)
             for c in ["normal", "tilt", "bow", "waist", "barrel", "zigzag", "parity", "twist", "periodic"]}
    cases["periodic 80층"] = periodic(80.0)
    cases["periodic 150층"] = periodic(150.0)
    return cases


def test_hac_off_label_table(gen, monkeypatch):
    n = 100
    rows = []
    for name, make in _mc_cases(gen).items():
        kind = name.split()[0]
        own_t = OWN.get(kind, set())
        res = {}
        for method in ("iid", "hac"):
            monkeypatch.setattr(indices, "SE_METHOD_OVERRIDE", method)
            rng = np.random.default_rng(11)
            lab, tonly, which = 0, 0, {}
            for _ in range(n):
                f = _mc_features(gen, make(rng), rng)
                _, conf, _ = indices.classify(f)
                lab += bool(set(conf) - {kind})
                hits = [q for q, k in T_KEYS.items() if q not in own_t and abs(f[k]) > 3]
                tonly += bool(hits)
                for q in hits:
                    which[q] = which.get(q, 0) + 1
            res[method] = (lab / n, tonly / n, which)
        rows.append((name, res))
    print("\n| 진짜 케이스 | 확정 라벨 오검출 iid | 확정 라벨 오검출 HAC | t만 |t|>3 iid | t만 |t|>3 HAC (항목) |")
    print("|---|---|---|---|---|")
    for name, r in rows:
        w = ", ".join(f"{k} {v}" for k, v in r["hac"][2].items()) or "–"
        wi = ", ".join(f"{k} {v}" for k, v in r["iid"][2].items()) or "–"
        print(f"| {name} | {100 * r['iid'][0]:.0f}% | {100 * r['hac'][0]:.0f}% | {100 * r['iid'][1]:.0f}% ({wi}) | {100 * r['hac'][1]:.0f}% ({w}) |")
    by = dict(rows)
    for name, r in rows:
        assert r["hac"][0] <= 0.05, name
    # HAC is what keeps long-wavelength residuals from inflating tilt/bow significance
    for name, item in (("periodic 80층", "bow"), ("periodic 150층", "tilt")):
        assert by[name]["iid"][2].get(item, 0) >= 5 and by[name]["hac"][2].get(item, 0) <= 2, name


# ---------- pooled moving-window profiles (design §5.2) ----------

def _bar_series(dataset):
    out = {}
    ld = dataset.layer_disp
    for (eq, bar), g in ld.groupby(["equip_id", "bar_id"]):
        row = _feat(dataset, eq, int(bar))
        out.setdefault(eq, []).append(pooling.BarSeries(int(bar), (row.epoch_id, row.roll_id), g.layer_idx.to_numpy(),
                                                        {n: g[n].to_numpy() for n in pooling.SERIES}))
    return out


def test_pooled_detects_subthreshold_waist_episode(dataset, truth, manifest, episode):
    eq, b_from, b_to = episode
    lo_amp, hi_amp = manifest["waist_episodes"][eq]["amp_ppm"]
    ep = [b for k, b in truth.items() if b.get("waist_episode")]
    assert sorted(b["bar_id"] for b in ep) == list(range(b_from, b_to + 1))
    assert all(lo_amp <= _components(b, "waist")[0]["amp_ppm"] <= hi_amp for b in ep)
    single = [_feat(dataset, b["equip_id"], b["bar_id"]) for b in ep]
    n_single = sum("waist" in f.shape_kinds.split(",") for f in single)
    k = len(ep)
    series = _bar_series(dataset)[eq]
    wins = pooling.pooled_windows(series, "scale_profile", k=k)
    w = next(w for w in wins if (w["bar_from"], w["bar_to"]) == (b_from, b_to))
    true_mean = -np.mean([_components(b, "waist")[0]["amp_ppm"] for b in ep]) * 0.01  # µm at a = 5000 µm
    print(f"\n{eq} bar {b_from}–{b_to} waist 에피소드: 단일 bar 확정 {n_single}/{k} · 풀링(k={k}) {w['value']:.2f} µm "
          f"(95% CI {w['ci95_lo']:.2f}…{w['ci95_hi']:.2f}, t={w['t']:.1f}) · 정답 평균 {true_mean:.2f} µm")
    assert w["t"] < -3 and w["tier"] == "confirmed"
    assert abs(w["value"] - true_mean) < 3 * w["se"]  # pooled mean = mean of single-bar fits; noise only
    assert all(w_["n_bars"] <= k for w_ in wins)
    # windows never cross roll/epoch segments
    seg = {b.bar_id: b.segment for b in series}
    assert all(seg[w_["bar_from"]] == seg[w_["bar_to"]] for w_ in wins)


def test_pooled_false_positive_rate(dataset, truth):
    """Windows whose bars contain no waist/barrel: fraction with confirmed |t|>3 (overlapping windows)."""
    series = _bar_series(dataset)
    clean = hits = 0
    for eq, ss in series.items():
        for w in pooling.pooled_windows(ss, "scale_profile", k=10):
            bars_ = range(w["bar_from"], w["bar_to"] + 1)
            if any(_components(truth[(eq, b)], "waist") or _components(truth[(eq, b)], "barrel") for b in bars_):
                continue
            clean += 1
            hits += w["tier"] == "confirmed"
    print(f"\n풀링 창 (waist/barrel 없는 창) n={clean}: |t|>3 {100 * hits / max(clean, 1):.1f}%")
    assert clean >= 10 and hits / clean <= 0.05


# ---------- vector-magnitude indices: Wald χ²(2) calibration ----------

def test_wald_calibration_normal_bars(gen):
    """Normal bars (noise only), n=1000: significance rates of Tilt/Bow/Zigzag/Parity vs nominal tails
    (|t|>3 ↔ 0.27%, 2<|t|≤3 ↔ 4.28%), the old ‖v‖/SE rule, and labels incl. practical floor."""
    rng = np.random.default_rng(2026)
    n = 1000
    lab = indices.thresholds()["labels"]
    keys = {"Tilt": ("tilt_um_per_layer", "tilt"), "Bow": ("bow_um", "bow"),
            "Zigzag": ("zigzag_um_per_100", "zigzag"), "Parity": ("parity_offset_error_um", "parity")}
    cnt = {k: {"conf": 0, "weak": 0, "old_conf": 0, "old_weak": 0, "lab_conf": 0, "lab_weak": 0} for k in keys}
    for _ in range(n):
        f = _mc_features(gen, [], rng)
        _, conf, weak = indices.classify(f)
        for name, (key, kind) in keys.items():
            t = f[f"{key}_t"]
            old = f[key] / f[f"{key}_se"]
            c = cnt[name]
            c["conf"] += t > lab["t_min"]
            c["weak"] += lab["t_weak"] < t <= lab["t_min"]
            c["old_conf"] += old > 3
            c["old_weak"] += 2 < old <= 3
            c["lab_conf"] += kind in conf
            c["lab_weak"] += kind in weak
    pct = lambda x: f"{100 * x / n:.2f}%"
    print(f"\n정상 bar 몬테카를로 n={n} (HAC, lag={indices.nw_lag(600)})")
    print("| 지수 | Wald 확정 (명목 0.27%) | Wald 약한 신호 (명목 4.28%) | 기존 ‖v‖/SE >3 | 기존 2<‖v‖/SE≤3 | 라벨 확정 (실무 하한 포함) | 라벨 약한 신호 |")
    print("|---|---|---|---|---|---|---|")
    for name, c in cnt.items():
        print(f"| {name} | {pct(c['conf'])} | {pct(c['weak'])} | {pct(c['old_conf'])} | {pct(c['old_weak'])} | "
              f"{pct(c['lab_conf'])} | {pct(c['lab_weak'])} |")
    for name, c in cnt.items():
        assert c["conf"] / n <= 0.010, name  # nominal 0.27%; binomial SD 0.16%
        assert 0.025 <= c["weak"] / n <= 0.070, name  # nominal 4.28%; SD 0.64%


# ---------- company Datum reference (D2 2.1, 2026-11-06) ----------

def _datum_features(layer_idx, d, nom):
    from barshape import decompose
    dr = d - reference.reference_shift(d, "datum", None, layer_idx)
    return dr, indices.bar_indices_subsets(layer_idx, decompose.closed_form(dr, nom.a, nom.b), dr, nom.a, nom.b,
                                           nom.layer_pitch_mm)


def test_datum_removes_each_parity_own_reference_and_absorbs_the_stagger(synth, meta, acceptance):
    bar = io.read_bar(synth["raw"] / f"{acceptance[0]}_BAR{acceptance[1]:04d}.csv")
    fp = bar.fp[:, meta.corner_order()]
    li = bar.layer_idx
    _, d, _, _, base = pipeline.analyze_fp(li, fp, meta)
    nom = meta.nominal_for(None) if hasattr(meta, "nominal_for") else meta.nominal
    dr, feats = _datum_features(li, d, nom)
    first = li <= 20
    for par in (1, 0):  # the odd / even layers 1…20 average to 0 after their own Datum
        sel = first & (li % 2 == par)
        assert np.abs(dr[sel].mean(axis=0)).max() < 1e-9
    # a stagger between odd and even layers (any size, per corner) is absorbed: same result with or without it
    stag = np.where((li % 2 == 0)[:, None, None], np.array([[[-1100.0, 3.0]]] * 1).repeat(4, axis=1), 0.0)
    dr2, feats2 = _datum_features(li, d + stag, nom)
    assert np.abs(dr2 - dr).max() < 1e-9
    # shape indices of each parity subset do not depend on the reference (per-corner constant inside a subset)
    for k in indices.REFERENCE_INVARIANT:
        for pre in ("odd__", "even__"):
            if isinstance(base.get(pre + k), float) and np.isfinite(base[pre + k]) and k != "tilt_dir_deg":
                tol = 0.5 if k in ("overlap_loss_um", "union_gain_um") else 1e-6
                assert feats[pre + k] == pytest.approx(base[pre + k], rel=tol, abs=tol), pre + k
    info = reference.datum_info(d + stag, li, design=True)
    plain = reference.datum_info(d, li, design=True)
    assert info["odd"] == info["even"] == 10 and not info["unstable"]
    # deviation = even Datum − odd Datum of d (design stagger already removed): an extra stagger shows 1:1
    got = np.array(info["deviation_mean_um"]) - np.array(plain["deviation_mean_um"])
    assert got == pytest.approx([-1100.0, 3.0], abs=2e-3)


def test_datum_with_missing_early_layers_is_flagged_unstable():
    rng = np.random.default_rng(3)
    li = np.array([k for k in range(1, 121) if k not in (1, 3, 5, 8)])  # camera off on the first layers
    d = rng.normal(0, 1, (len(li), 4, 2))
    info = reference.datum_info(d, li, design=False)
    assert (info["odd"], info["even"], info["unstable"]) == (7, 9, True) and info["deviation_um"] is None
    shift = reference.reference_shift(d, "datum", None, li)
    odd = li % 2 == 1
    assert np.allclose(shift[odd], shift[odd][0]) and np.allclose(shift[~odd], shift[~odd][0])


def test_datum_n_does_not_change_the_shape_indices(synth, meta, acceptance):
    """Tilt · Bow · Scale-profile · Twist (and every REFERENCE_INVARIANT index) for N = 4 … 100."""
    from barshape import decompose
    bar = io.read_bar(synth["raw"] / f"{acceptance[0]}_BAR{acceptance[1]:04d}.csv")
    li = bar.layer_idx
    _, d, _, _, base = pipeline.analyze_fp(li, bar.fp[:, meta.corner_order()], meta)
    nom = meta.nominal
    for n in (4, 10, 20, 50, 100):
        dr = d - reference.reference_shift(d, "datum", n, li)
        f = indices.bar_indices_subsets(li, decompose.closed_form(dr, nom.a, nom.b), dr, nom.a, nom.b, nom.layer_pitch_mm)
        for k in indices.REFERENCE_INVARIANT:
            if not (isinstance(base.get(k), float) and np.isfinite(base[k])) or k == "tilt_dir_deg" or k.startswith("parity_offset"):
                continue  # the parity offset error is what the per-parity Datum absorbs (datum.deviation instead)
            if k.endswith("_per_100") and k != "zigzag_um_per_100":  # twist / drifts: the two parity constants
                assert f[k] == pytest.approx(base[k], abs=0.01), (n, k)  # act as a tiny zigzag (≤ 0.1 SE)
                continue
            tol = 0.5 if k in ("overlap_loss_um", "union_gain_um") else 1e-6
            assert f[k] == pytest.approx(base[k], rel=tol, abs=tol), (n, k)


def test_datum_n_rules_and_old_references():
    assert [reference.datum_n(n) for n in (None, 1, 4, 7, 20, 21, 100, 101, 5000)] == [20, 4, 4, 6, 20, 20, 100, 100, 100]
    assert {reference.normalize_ref(k) for k in ("median", "mean", "raw", "early", "datum", None)} == {"datum"}
    with pytest.raises(ValueError):
        reference.normalize_ref("nope")


def test_s_shape_is_its_own_kind_and_events_make_step_and_kink():
    """B8: a centre track that bends one way then the other (u³ − u, 4 µm) is 'S자형' — not tilt, not bow; a pure bow
    is not S; a bend at the very end (outside the middle 60 %) is not S; a confirmed step / kink event on a tilt,
    scale or twist lane adds 계단형 / 꺾임형 (the label: that kind alone, else mixed); a jitter-lane event does not."""
    rng = np.random.default_rng(8)
    z = np.arange(1, 401, dtype=float)
    u = (z - z.mean()) / ((z.max() - z.min()) / 2)
    noise = lambda: rng.normal(0, 0.15, len(z))  # noqa: E731
    s_amp = 4.0 / indices.S_PEAK
    zero = np.zeros(len(z))

    def feats(tx, ty):
        f = indices.centre_indices(z, tx, ty, 10.0)
        f.update(indices.scale_indices(z, zero + noise() * 0.1, zero + noise() * 0.1, zero + noise() * 0.01, zero + noise() * 0.01))
        return f
    f = feats(s_amp * (u ** 3 - u) + noise(), noise())
    label, kinds, _ = indices.classify(f)
    assert "s_shape" in kinds and f["s_shape_um"] == pytest.approx(4.0, rel=0.15) and abs(f["s_shape_bend"]) < 0.2, (f["s_shape_um"], f["s_shape_bend"])
    assert "tilt" not in kinds
    fb = feats(6.0 * u ** 2 + noise(), noise())
    assert "s_shape" not in indices.classify(fb)[1]
    late = (u - 0.9)
    fl = feats(30.0 * late ** 3 + noise(), noise())
    assert not (abs(fl["s_shape_bend"]) <= 0.6 and "s_shape" in indices.classify(fl)[1])
    row = {"shape_label": "normal", "shape_kinds": ""}
    indices.add_event_kinds(row, [{"kind": "step", "signal": "tilt_md", "size": 0.8}])  # under the floor
    assert row == {"shape_label": "normal", "shape_kinds": ""}
    indices.add_event_kinds(row, [{"kind": "step", "signal": "tilt_md", "size": 3.0}, {"kind": "spike", "signal": "tilt_md", "size": 9.0}])
    assert row == {"shape_label": "step", "shape_kinds": "step"}
    indices.add_event_kinds(row, [{"kind": "kink", "signal": "twist", "size": -4.0}, {"kind": "kink", "signal": "jitter", "size": 9.0}])
    assert row["shape_kinds"] == "step,kink" and row["shape_label"] == "mixed"
    keep = {"shape_label": "unusable", "shape_kinds": ""}
    indices.add_event_kinds(keep, [{"kind": "step", "signal": "scale", "size": 5.0}])
    assert keep["shape_label"] == "unusable"
    wave = {"shape_label": "periodic", "shape_kinds": "periodic"}
    indices.add_event_kinds(wave, [{"kind": "step", "signal": "tilt_md", "size": 5.0}])
    assert wave["shape_kinds"] == "periodic"  # the wave's own steps


def test_edge_bow_five_and_six_cameras():
    """B11: a middle camera pushed out by a growing amount (0 → 4 µm over 300 layers) on the MD+ side is found there
    (mean ≈ 2 µm, trend ≈ 1.33 µm/100층, both significant); the corner line itself moving (a translation, a tilt of the
    side) gives no edge bow; four cameras → NaN."""
    rng = np.random.default_rng(3)
    z = np.arange(1, 301, dtype=float)
    P = np.array([[-50000.0, 40000.0], [50000.0, 40000.0], [50000.0, -40000.0], [-50000.0, -40000.0], [50000.0, 0.0], [-50000.0, 0.0]])
    n = len(z)
    t = rng.normal(0, 0.5, (n, 1, 2)) + np.linspace(0, 6, n)[:, None, None]
    d = np.repeat(t, 6, axis=1) + rng.normal(0, 0.2, (n, 6, 2))
    d[:, 1, 0] += np.linspace(0, 3, n)  # the MD+ top corner moves on its own: the line follows, no edge bow
    d[:, 4, 0] += np.linspace(0, 1.5, n) + np.linspace(0, 4, n)  # the MD+ middle: half the corner move + its own bulge
    r = indices.edge_bow(z, d, P)
    assert r["edge_bow_side"] == "MD+" and r["edge_bow_n_mid"] == 2
    assert r["edge_bow_um"] == pytest.approx(2.0, abs=0.15) and abs(r["edge_bow_um_t"]) > 3
    assert r["edge_bow_per_100"] == pytest.approx(4.0 / 3.0, abs=0.15) and abs(r["edge_bow_per_100_t"]) > 3
    flat = np.repeat(t, 6, axis=1) + rng.normal(0, 0.2, (n, 6, 2))
    assert abs(indices.edge_bow(z, flat, P)["edge_bow_um_t"]) < 3
    assert np.isnan(indices.edge_bow(z, flat[:, :4], P[:4])["edge_bow_um"])
