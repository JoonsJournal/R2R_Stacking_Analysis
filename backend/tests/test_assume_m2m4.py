"""만약 보기 걸음 2 앞 절반 (S7_rc6_걸음0_만약보기 §2-1 · §2-2 · 검토 S7-126): M2 — target = now → no bar changed (margin 1e-9) · the
step 0's synthetic (own shake 6 µm + shaken together 2 µm): target 3 → measured again ≈ 3 ± 0.3 · target 1 → stops at σ_c ≈ 2 ·
'now σ' is the card's rule · M4 — the 21 ~ 40 mean = whatif.rebase's 'mid' (the same final grade and margin) · under 40 layers: left
out · the curve of seven targets."""
from __future__ import annotations

import numpy as np
import pytest
from barshape import margin, whatif

from app.assume import judge, scenario as sc, transforms as tf

P = np.array([[-50.0, -25.0], [50.0, -25.0], [50.0, 25.0], [-50.0, 25.0]])


def _x(n=600, own=6.0, common=2.0, seed=0, drift=0.0, L=30.0):
    rng = np.random.default_rng(seed)
    z = np.arange(1, n + 1)
    odd = z % 2 == 1
    actual = rng.normal(0, 0.3, (n, 4, 2))
    actual += rng.normal(0, common, (n, 1, 2))  # (all four together — a translation)
    actual[:, 0, 0] += rng.normal(0, own, n)  # (camera 1 X alone)
    actual[:, 1, 1] += drift * np.clip(z - 20, 0, None) / n
    enable = np.ones((n, 4), bool)
    Ls = np.full(n, L)
    lp, wp = margin.point_rates(actual, odd, z, enable, Ls, Ls, "Y")
    dat = margin.datum(actual, odd, z, enable)
    d = actual - np.where(odd[:, None, None], dat[0][None], dat[1][None])
    A, B, C = np.full(n, 75.0), np.full(n, 60.0), np.full(n, 45.0)
    return {"z": z, "odd": odd, "actual": actual, "d": d, "lp": lp, "wp": wp, "L": Ls, "W": Ls, "A": A, "B": B, "C": C, "variant": "Y", "P": P, "dbg": np.full(n, np.nan)}


def test_m2_target_now_changes_nothing():
    x = _x()
    p = tf.m2_parts(x, 0, 0)
    a1, g = tf.m2_apply(x["actual"], p, 0, 0, p["s_now"], p["s_now"])
    assert g == pytest.approx(1.0) and np.allclose(a1, x["actual"], atol=1e-12)
    r = judge.judge(x, a1)
    assert not r["changed"] and abs(r["margin1"] - r["margin0"]) <= 1e-9


def test_m2_the_synthetic_target_three_and_the_floor():
    x = _x()
    p = tf.m2_parts(x, 0, 0)
    # (the card's σ rule — the cut step σ ÷ 0.7886 — reads a normal σ × ≈ 0.84 (the central 80 % has σ 0.662, not 0.7886): the
    #  step 0's numbers in the card's own units — M2 works in them, so the card and the assumption say the same σ)
    K = 0.6616 / 0.7886
    assert p["s_now"] == pytest.approx(K * np.hypot(6, 2), rel=0.08) and p["s_c"] == pytest.approx(K * 2.0, abs=0.4)
    a3, _ = tf.m2_apply(x["actual"], p, 0, 0, 3.0, p["s_now"])
    assert tf.sigma(a3[:, 0, 0], x["odd"]) == pytest.approx(3.0, abs=0.3)
    a1, g1 = tf.m2_apply(x["actual"], p, 0, 0, 1.0, p["s_now"])
    assert g1 == 0.0 and tf.sigma(a1[:, 0, 0], x["odd"]) == pytest.approx(p["s_c"], abs=0.3)
    assert np.array_equal(a3[:, 1:, :], x["actual"][:, 1:, :]) and np.array_equal(a3[:, 0, 1], x["actual"][:, 0, 1])  # (that camera · axis only)


def test_m2_now_sigma_is_the_cards_rule():
    from app.rolltrend.features import bar_features
    x = _x(own=3.0)
    dat = margin.datum(x["actual"], x["odd"], x["z"], np.ones((len(x["z"]), 4), bool))
    f = bar_features(x["z"], x["odd"], x["d"], dat[0], dat[1])
    assert tf.m2_parts(x, 0, 0)["s_now"] == pytest.approx(f["sigma"][0], abs=1e-9)  # (camera 1 X — the card's f.sigma)


def test_m4_is_rebases_mid():
    x = _x(own=0.5, common=0.3, drift=40.0, L=20.0)
    r = judge.judge(x, tf.m4_apply(x, x["actual"]))
    ref = whatif.rebase(x["z"], x["odd"], x["d"], x["lp"], x["wp"], x["L"], x["W"], x["A"], x["B"], x["C"], "Y")["mid"]
    assert r["grade1"] == ref["final_grade"] and r["margin1"] == pytest.approx(ref["final_margin"], abs=1e-9)
    short = _x(n=30)
    with pytest.raises(tf.LeftOut):
        tf.m4_apply(short, short["actual"])


def test_the_run_counts_left_out_and_the_curve():
    x = _x(L=12.0)
    mine = judge.judge(x)["grade0"]
    bars = [{"uid": "u1", "roll": "R1", "eq": "E", "product": "M"}, {"uid": "u2", "roll": "R1", "eq": "E", "product": "M"}]
    xs = {"u1": x, "u2": dict(x, P=None)}
    rows, left = sc.run(bars, {"steps": [{"kind": "M2", "cam": 0, "axis": 0, "target": 1.0, "eq_sigma": tf.m2_parts(x, 0, 0)["s_now"]}]}, xs.get, lambda u: mine)
    assert len(rows) == 1 and left == {"no_design": 1}
    es = sc.eq_sigma(bars, xs.get, 0, 0)
    assert es["n"] == 1 and es["sigma"] == pytest.approx(tf.m2_parts(x, 0, 0)["s_now"])
    cv = sc.curve(bars, 0, 0, list(np.linspace(es["sigma"], 1.0, 7)), es["sigma"], xs.get, lambda u: mine)
    assert cv["n"] == 1 and len(cv["points"]) == 7 and cv["left"] == {"no_design": 1}
    assert cv["points"][0]["le_c"] == cv["now"]["le_c"] and cv["points"][0]["up"] == 0  # (the first point = now)
    assert cv["points"][-1]["le_c"] <= cv["points"][0]["le_c"]


def test_m4_both_bases_are_rebases_values():
    # (검토 S7-127: M4's grade1 · margin1 = whatif.rebase's — mid through judge · trend from rebase itself (public) · trend alone)
    x = _x(own=0.5, common=0.3, drift=40.0, L=20.0)
    ref = whatif.rebase(x["z"], x["odd"], x["d"], x["lp"], x["wp"], x["L"], x["W"], x["A"], x["B"], x["C"], "Y")
    mine = judge.judge(x)["grade0"]
    for base in ("mid", "trend"):
        rows, left = sc.run([{"uid": "u", "roll": "R", "eq": "E", "product": "M"}], {"steps": [{"kind": "M4", "base": base}]}, {"u": x}.get, lambda u: mine)
        assert left == {} and rows[0]["grade1"] == ref[base]["final_grade"] and rows[0]["margin1"] == pytest.approx(ref[base]["final_margin"], abs=1e-9)
    with pytest.raises(ValueError):
        sc.canonical({"steps": [{"kind": "M4", "base": "trend"}, {"kind": "M2", "cam": 0, "axis": 0, "target": 1}]})
