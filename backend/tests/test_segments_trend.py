"""Trend segments and events (PLAN T1 · B1 · X4 · X5; bar doc 1.7 · 2.5; D2 2.13): planted steps, kinks and spikes
are found within ±5 layers (boundary error median / max in the validation), ≥ 90 % of them, no confirmed event on a
bar without one; segment changes + steps = the fitted line's end − start; a kink's slope inside its CI; one camera's
step → single_cam, the same move of every camera → translation, outward → scale, a turn → rotation; 750 layers
within the time limit."""

from __future__ import annotations

import time

import numpy as np
import pytest

from barshape import decompose
from barshape import segments_trend as st

N = 700
Z = np.arange(1, N + 1, dtype=float)


def _planted(kind: str, rng, noise=0.3):
    y = rng.normal(0, 0.02) * Z + rng.normal(0, noise, N)
    at = int(rng.integers(80, N - 80))
    if kind == "step":
        y[at - 1:] += rng.choice([-1, 1]) * rng.uniform(1.5, 4.0)
    elif kind == "kink":
        y += np.maximum(Z - at, 0) * rng.choice([-1, 1]) * rng.uniform(0.03, 0.06)
    elif kind == "spike":
        y[at - 1] += rng.choice([-1, 1]) * rng.uniform(3.0, 5.0)
    return y, at


def validate(seed: int = 7, trials: int = 120) -> dict:
    """The detection table of the report: per kind planted / detected / boundary error, false events per bar."""
    rng = np.random.default_rng(seed)
    out = {k: {"planted": 0, "detected": 0, "err": []} for k in ("step", "kink", "spike")}
    none = {"bars": 0, "false": 0}
    for t in range(trials):
        kind = ("step", "kink", "spike", "none")[t % 4]
        y, at = _planted(kind, rng)
        r = st.segment(Z, y, "tilt_md")
        if kind == "none":
            none["bars"] += 1
            none["false"] += len(r["boundaries"])
            continue
        out[kind]["planted"] += 1
        m = [e for e in [*r["boundaries"], *r["spikes"]] if e["kind"] == kind and abs(e["layer"] - at) <= 5]
        if m:
            out[kind]["detected"] += 1
            out[kind]["err"].append(min(abs(e["layer"] - at) for e in m))
    return {"kinds": out, "none": none}


def test_detection_rate_boundary_error_and_false_events():
    v = validate()
    for k, r in v["kinds"].items():
        assert r["detected"] / r["planted"] >= 0.9, (k, r)
        assert max(r["err"]) <= 5 and np.median(r["err"]) <= 2, (k, r["err"])
    assert v["none"]["false"] / v["none"]["bars"] <= 0.01  # confirmed (step / kink) false events per bar


def test_changes_add_up_and_the_kink_slope_is_in_its_ci():
    rng = np.random.default_rng(5)
    y = np.where(Z < 300, 0.0, (Z - 300) * 0.05) + rng.normal(0, 0.3, N)
    y[500:] += 3.0
    r = st.segment(Z, y, "tilt_md")
    steps = sum(b["size"] for b in r["boundaries"] if b["kind"] == "step")
    total = sum(s["delta_um"] for s in r["segments"]) + steps
    assert total == pytest.approx(r["segments"][-1]["fit_end"] - r["segments"][0]["fit_start"], abs=0.5)
    up = next(s for s in r["segments"] if s["class"] == "up")
    assert up["ci_low"] <= 5.0 <= up["ci_high"]
    assert [b["kind"] for b in r["boundaries"]] == ["kink", "step"]


def test_no_trend_no_segments_and_short_bars_one_segment():
    rng = np.random.default_rng(9)
    r = st.segment(Z, rng.normal(0, 0.3, N), "tilt_md")
    assert len(r["segments"]) == 1 and r["segments"][0]["class"] == "flat" and not r["boundaries"]
    short = st.segment(Z[:50], rng.normal(0, 0.3, 50) + Z[:50] * 0.1, "tilt_md")
    assert len(short["segments"]) == 1


def _xi():
    return np.asarray(decompose.arms(1.0, 1.0), float)


@pytest.mark.parametrize("vec,want", [
    ([[2.0, 0.0], [0.05, 0.0], [0.0, 0.05], [0.0, 0.0]], "single_cam"),
    ([[1.0, 0.5], [1.0, 0.5], [1.0, 0.5], [1.0, 0.5]], "translation"),
    ("out", "scale"),
    ("turn", "rotation"),
])
def test_pattern_rules(vec, want):
    xi = _xi()
    if vec == "out":
        v = xi * 0.8
    elif vec == "turn":
        v = np.column_stack([-xi[:, 1], xi[:, 0]]) * 0.8
    else:
        v = np.asarray(vec, float)
    p = st.pattern(v, xi, ["FP1", "FP2", "FP3", "FP4"])
    assert p["pattern"] == want
    if want == "single_cam":
        assert p["pattern_cam"] == "FP1"


def test_a_bar_end_to_end_and_fast():
    """analyze() on a bar: one camera's step is an event judged single_cam; 750 layers within 1 s."""
    rng = np.random.default_rng(2)
    n = 750
    z = np.arange(1, n + 1, dtype=float)
    odd = z % 2 == 1
    xi = _xi()
    dc = rng.normal(0, 0.2, (n, 4, 2))
    dc[400:, 2, 0] += 3.0  # FP3 alone
    P = decompose.arms(110000.0, 110000.0)
    params = decompose.layer_params(dc, P)
    t = time.perf_counter()
    r = st.analyze(z, odd, params, dc, xi, ["FP1", "FP2", "FP3", "FP4"], "Y")
    assert time.perf_counter() - t < 1.0
    ev = [e for e in r["events"] if e["kind"] == "step" and abs(e["layer"] - 401) <= 5]
    assert ev and all(e["pattern"] == "single_cam" and e["pattern_cam"] == "FP3" for e in ev)
    assert {s["metric"] for s in r["segments"]} == set(st.METRICS)
    seg = r["segments"][0]
    assert {"metric", "k_start", "k_end", "slope_um_per_100", "delta_um", "direction", "t_hac", "ci_low", "ci_high", "class",
            "margin_pp", "index_share", "cam_vectors", "pattern", "pattern_cam"} <= set(seg)


def _noise_bar(rng, n=600):
    z = np.arange(1, n + 1, dtype=float)
    dc = rng.normal(0, 0.25, (n, 4, 2))
    dc[z % 2 == 0] += rng.normal(0, 0.15, 2)  # a constant odd / even offset (no zigzag trend)
    return z, z % 2 == 1, dc


def test_windowed_signals_have_no_confirmed_segment_without_a_trend_and_none_shorter_than_30():
    """rc4 0-1 (PLAN 16차): zigzag and jitter are windowed (neighbouring values share most of their layers): their
    segments are ≥ min_len_smooth (30) layers and the slope test counts n / window independent values — on bars
    without a trend no zigzag / jitter segment is confirmed (rc3 found 15-layer +8 / −7 µm/100층 pairs in noise)."""
    rng = np.random.default_rng(31)
    xi = _xi()
    P = decompose.arms(110000.0, 110000.0)
    confirmed, short = 0, 0
    for _ in range(40):
        z, odd, dc = _noise_bar(rng)
        r = st.analyze(z, odd, decompose.layer_params(dc, P), dc, xi, ["FP1", "FP2", "FP3", "FP4"], "Y")
        for s in r["segments"]:
            if s["metric"] in ("zigzag", "jitter"):
                confirmed += s["class"] in ("up", "down", "jitter_up")
                short += (s["k_end"] - s["k_start"] + 1) < 30
    assert confirmed == 0 and short == 0, (confirmed, short)
