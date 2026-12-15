"""만약 보기 P4 · 영향 보기 ⑤ (걸음 0 M1 · P3 · P4 §3-1 · §3-3 · 영향보기 §4): the flow's spread and the linking rate — pure
functions on made rolls (start values D · inside growth E · the flow F)."""

import numpy as np
import pytest

from app.assume import flow


def _roll(n=20, slope=10.0, noise=1.0, inside=0.0, seed=0, flowed=True, enoise=0.01):
    rng = np.random.default_rng(seed)
    F = slope * (np.arange(n) + 0.5) / n
    D = F + rng.normal(0, noise, n)
    E = inside * np.append(np.diff(F), np.diff(F)[-1]) + rng.normal(0, enoise, n)  # (the growth inside bar j = c × the flow's next step)
    return {"roll": f"R{seed}", "D": {"Sx": D, "Sy": D * 0.5}, "E": {"Sx": E, "Sy": E * 0.5}, "F": {"radius": {"Sx": F, "Sy": F * 0.5}} if flowed else {}}


def test_no_flow_leaves_the_spread_as_it_is():
    per = [_roll(seed=i, flowed=False) for i in range(5)]
    a = flow.spread(per, "Sx")
    assert a == flow.spread(per, "Sx", {"radius": 0.0}) == flow.spread(per, "Sx", {"radius": 0.0, "settle": 0.0})


def test_the_flow_taken_out_leaves_the_noise():
    per = [_roll(seed=i, noise=1.0) for i in range(6)]
    now, out, half = flow.spread(per, "Sx")["sigma"], flow.spread(per, "Sx", {"radius": 0.0})["sigma"], flow.spread(per, "Sx", {"radius": 0.5})["sigma"]
    assert now > 2.0 and out == pytest.approx(1.0, abs=0.35) and out < half < now  # (k = ½ keeps half the flow)
    ans = flow.size_answer(per)
    assert ans["Sx"]["sigma"][0] == now and ans["Sx"]["sigma"][1] == out and ans["Sy"]["sigma"][1] == pytest.approx(out / 2, abs=0.2)
    assert ans["Sx"]["chance"] == pytest.approx(6 / ans["Sx"]["n_bars"], abs=1e-3)


@pytest.mark.parametrize("c", [0.0, 0.8])
def test_the_linking_rate_is_read_from_the_inside_growth(c):
    per = [_roll(seed=i, inside=c, noise=0.2) for i in range(4)]
    assert flow.linking(per, "radius", "Sx", me=1.0) == pytest.approx(c, abs=0.05)


def test_scattered_ratios_give_no_number():
    """검토 S8-13a §3: c = 0.5 with a small noise → 0.5 ± 0.1 · three times the noise → none ('scatter' — the field's −4 … +4)."""
    small = flow.linking_why([_roll(seed=i, inside=0.5, noise=0.2, enoise=0.15) for i in range(4)], "radius", "Sx", me=1.0)
    assert small["why"] is None and small["c"] == pytest.approx(0.5, abs=0.1) and small["iqr"] < 1.0
    big = flow.linking_why([_roll(seed=i, inside=0.5, noise=0.2, enoise=0.45) for i in range(4)], "radius", "Sx", me=1.0)
    assert big["c"] is None and big["why"] == "scatter" and big["iqr"] > 1.0
    assert flow.linking_why([_roll(seed=i, inside=0.5, noise=0.2, enoise=0.45) for i in range(4)], "radius", "Sx", me=1.0, iqr_max=5.0)["c"] is not None
    assert flow.linking_why([_roll(n=6)], "radius", "Sx", me=1.0)["why"] == "few"


def test_too_few_pairs_cannot_be_told():
    assert flow.linking([_roll(n=6, slope=10.0)], "radius", "Sx", me=1.0) is None
    assert flow.linking([_roll(slope=0.1)], "radius", "Sx", me=1.0) is None  # (steps under ¼ of the smallest effect)


def test_the_models_split_adds_up():
    per = [_roll(seed=i) for i in range(5)]
    for p, off in zip(per, range(5), strict=True):
        p["D"]["Sx"] = p["D"]["Sx"] + 20 * off  # (the rolls far apart)
    sp = flow.split(per, "Sx")
    assert sp["between_roll"] + sp["within_roll"] == pytest.approx(100.0, abs=0.2) and sp["between_roll"] > 80


def test_p4_is_a_step_that_leaves_the_bars_and_checks_its_share():
    from app.assume import scenario as sc
    from app.assume import transforms as tf
    assert sc.canonical({"steps": [{"kind": "P4", "keep": 0.5}]})["steps"][0]["kind"] == "P4"
    with pytest.raises(ValueError):
        sc.canonical({"steps": [{"kind": "P4", "keep": 1.5}]})
    x = {"actual": np.arange(24.0).reshape(3, 4, 2), "odd": np.array([True, False, True]), "z": np.array([1, 2, 3])}
    assert np.array_equal(tf.apply(x, {"steps": [{"kind": "P4", "keep": 0.0}]}), x["actual"])  # (between the bars only — the bars as they are)
