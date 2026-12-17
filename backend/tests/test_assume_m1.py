"""rc7 만약 보기 M1 (걸음 0 M1 §2-4): a camera turned θ in a span of rolls, turned back on a copy and judged again."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
from barshape import margin

from app.assume import judge, scenario as sc, transforms as tf

RULE = json.loads((Path(__file__).parent / "fixtures" / "turn_rule.json").read_text(encoding="utf-8"))
FWD = {90: lambda v: np.stack([v[:, 1], -v[:, 0]], 1), 180: lambda v: -v, 270: lambda v: np.stack([-v[:, 1], v[:, 0]], 1)}  # (what a turned camera reads)


def _x(actual, n, L=30.0, W=45.0, variant="Y"):
    """(L ≠ W: X's limit and Y's differ — a 90° turn moves a camera's X into Y, so the margin changes; 180° keeps each axis)"""
    z = np.arange(1, n + 1)
    odd = z % 2 == 1
    enable = np.ones((n, 4), bool)
    Ls, Ws = np.full(n, L), np.full(n, W)
    lp, wp = margin.point_rates(actual, odd, z, enable, Ls, Ws, variant)
    A, B, C = np.full(n, 90.0), np.full(n, 80.0), np.full(n, 70.0)
    return {"z": z, "odd": odd, "actual": actual, "lp": lp, "wp": wp, "L": Ls, "W": Ws, "A": A, "B": B, "C": C, "variant": variant, "dbg": np.full(n, np.nan)}


def _true(seed, n=300, tilt=(0.04, 0.02)):
    """A sheet that tilts and wanders (all four cameras) + a little noise — the true values, before any camera turned."""
    rng = np.random.default_rng(seed)
    z = np.arange(1, n + 1)
    move = np.stack([tilt[0] * z + rng.normal(0, 0.5, n).cumsum() * 0.1, tilt[1] * z + rng.normal(0, 0.5, n).cumsum() * 0.1], 1)
    a = move[:, None, :] + rng.normal(0, 0.4, (n, 4, 2)) + rng.uniform(-200, 200, (1, 4, 2))
    a[:, 2, 0] += 0.03 * z  # (FP3 stretches a little in X — the cameras do not see one same move)
    return a


def test_one_rule_table_for_the_server_and_the_screen():
    p = np.array([RULE["point"]], float)
    for t, want in RULE["back"].items():
        assert tf.turn_back(p, int(t))[0].tolist() == want
        assert tf.turn_back(FWD[int(t)](p), int(t))[0].tolist() == RULE["point"]  # (back undoes what the turned camera reads)


@pytest.mark.parametrize("seed,variant", [(0, "Y"), (1, "Y"), (2, "X"), (3, "X")])
def test_180_changes_no_grade_and_no_margin(seed, variant):
    """(whatif.rates reads |d| in both variants — the size of the move, not its sign)"""
    x = _x(_true(seed), 300, variant=variant)
    for cam in range(4):
        r = judge.judge(x, tf.apply(x, {"steps": [{"kind": "M1", "cam": cam, "turn": 180}]}))
        assert not r["changed"] and r["grade0"] == r["grade1"]
        assert np.nanmax(np.abs(r["_after"]["margin"] - r["_now"]["margin"])) <= 1e-9


@pytest.mark.parametrize("turn", [90, 270])
def test_a_camera_turned_then_turned_back_gives_the_true_margin(turn):
    a = _true(7)
    obs = np.array(a, copy=True)
    obs[:, 2, :] = FWD[turn](a[:, 2, :])  # (FP3 installed turned — reads (y, −x) for 90°)
    xt, xo = _x(a, 300), _x(obs, 300)
    true = judge.rejudge(xt, a)["margin"]
    back = judge.rejudge(xo, tf.apply(xo, {"steps": [{"kind": "M1", "cam": 2, "turn": turn}]}))["margin"]
    assert np.nanmax(np.abs(back - true)) <= 1e-6
    assert np.nanmax(np.abs(judge.rejudge(xo, obs)["margin"] - true)) > 1e-3  # (turned, the margin was not the true one)


def test_the_centre_of_the_turn_does_not_reach_the_result():
    x = _x(_true(5), 300)
    m = judge.judge(x, tf.apply(x, {"steps": [{"kind": "M1", "cam": 1, "turn": 90}]}))["_after"]["margin"]
    shifted = np.array(x["actual"], copy=True)
    shifted[:, 1, :] += np.array([123.0, -45.0])  # (another camera centre — a constant the Datum takes off)
    xs = _x(shifted, 300)
    ms = judge.judge(xs, tf.apply(xs, {"steps": [{"kind": "M1", "cam": 1, "turn": 90}]}))["_after"]["margin"]
    assert np.nanmax(np.abs(m - ms)) <= 1e-9


def test_the_span_and_the_key():
    a = _true(3)
    x = _x(a, 300)
    d = sc.canonical({"steps": [{"kind": "M1", "cam": 2, "turn": 90, "rolls": ["R2", "R1"]}]})
    assert d["steps"][0]["rolls"] == ["R1", "R2"]
    assert np.array_equal(tf.apply(x, d, roll="R9"), x["actual"]) and tf.outside(d, "R9") and not tf.outside(d, "R1")
    assert not np.array_equal(tf.apply(x, d, roll="R1"), x["actual"])
    k1 = sc.key(d, "e", "s"); k2 = sc.key({"steps": [{"kind": "M1", "cam": 2, "turn": 90, "rolls": ["R1"]}]}, "e", "s")
    assert k1 != k2
    with pytest.raises(ValueError):
        sc.canonical({"steps": [{"kind": "M1", "cam": 2, "turn": 45}]})
    rows, left = sc.run([{"uid": "u1", "roll": "R1"}, {"uid": "u2", "roll": "R9"}], d, lambda u: x, lambda u: judge.judge(x)["grade0"])
    s = sc.summary(rows, left)
    assert s["n"] == 2 and s["outside"] == 1 and not left


def test_m2_after_m1_reckons_the_own_part_on_the_turned_values():
    """M1 → M2: after the turn back, the camera's own fast part is as small as the other three's (turned, it was falsely large)."""
    rng = np.random.default_rng(11)
    n = 600
    common = rng.normal(0, 3.0, (n, 1, 2))  # (all four move together, fast — the sheet)
    a = common + rng.normal(0, 0.3, (n, 4, 2)) + np.array([[[10, -5], [3, 7], [-8, 2], [1, 1]]], float)
    obs = np.array(a, copy=True)
    obs[:, 2, :] = FWD[90](a[:, 2, :])
    x = _x(obs, n)
    from tests.test_assume_m2m4 import P  # (the design lever arms of the M2 tests)
    x["P"] = P
    dat = margin.datum(obs, x["odd"], x["z"], np.ones((n, 4), bool))
    x["d"] = obs - np.where(x["odd"][:, None, None], dat[0][None], dat[1][None])
    turned = tf.m2_parts(x, 2, 0)["s_fast"]
    act = tf.apply(x, {"steps": [{"kind": "M1", "cam": 2, "turn": 90}]})
    dat1 = margin.datum(act, x["odd"], x["z"], np.ones((n, 4), bool))
    x1 = {**x, "actual": act, "d": act - np.where(x["odd"][:, None, None], dat1[0][None], dat1[1][None])}
    back, other = tf.m2_parts(x1, 2, 0)["s_fast"], tf.m2_parts(x1, 0, 0)["s_fast"]
    assert back < turned * 0.5 and back < other * 1.5
    # (the run's order: M1 then M2 on the turned values — the same as reckoning the parts by hand on them)
    out = tf.apply(x, {"steps": [{"kind": "M2", "cam": 2, "axis": 0, "target": 0.0, "eq_sigma": 1.0}, {"kind": "M1", "cam": 2, "turn": 90}]})
    by_hand, _ = tf.m2_apply(act, tf.m2_parts(x1, 2, 0), 2, 0, 0.0, 1.0)
    assert np.allclose(out, by_hand, atol=1e-12)


def test_s8_8_r2_the_field_table_and_about_a_datum_is_the_same_grade():
    """검토 S8-8 R-2 (field 12/15): the screen now turns about the origin of the camera's frame, as M1 always did — the field's
    table on absolute values · about any datum the Datum-relative values are the same (so M1's grades do not move)."""
    p = np.array([RULE["absolute"]["point"]], float)
    for t, want in RULE["absolute"]["back"].items():
        assert tf.turn_back(p, int(t))[0].tolist() == want
        d = np.array([[4.0, -9.0]])
        assert np.allclose(tf.turn_back(p, int(t)) - tf.turn_back(d, int(t)), tf.turn_back(p - d, int(t)))


def test_an_m1_result_carries_twist_and_the_file_keeps_it(tmp_path):
    """걸음 0 판 8 §3: an M1 scenario's rows carry the twist callable's four values (only M1 — an M2 / none scenario does not ask) ·
    the results file keeps the columns."""
    from app.assume import store as ast
    a = _true(3)
    x = _x(a, 300)
    asked = []
    tw = lambda u, st, r: asked.append((u, r)) or {"twist0": 1.0, "twist1": 0.5, "tilt0": 0.2, "tilt1": 0.1}  # noqa: E731
    d = sc.canonical({"steps": [{"kind": "M1", "cam": 2, "turn": 90}]})
    rows, _ = sc.run([{"uid": "u1", "roll": "R1"}], d, lambda u: x, lambda u: judge.judge(x)["grade0"], twist=tw)
    assert rows[0]["twist1"] == 0.5 and asked == [("u1", "R1")]
    rows0, _ = sc.run([{"uid": "u1", "roll": "R1"}], sc.canonical({"steps": []}), lambda u: x, lambda u: judge.judge(x)["grade0"], twist=tw)
    assert "twist0" not in rows0[0] and len(asked) == 1
    p = ast.write(tmp_path, "k", "s", d, rows, {})
    import pandas as pd
    assert {"twist0", "twist1", "tilt0", "tilt1"} <= set(pd.read_parquet(p).columns)
