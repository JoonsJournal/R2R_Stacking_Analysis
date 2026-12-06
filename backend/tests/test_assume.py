"""만약 보기 걸음 1 (S7_rc6_걸음0_만약보기 §7-1): the empty assumption changes nothing (no bar · margin 1e-9) · 'now' = the grade of
our stored rates' rule (margin.point_rates → layer_margin → grade) · an assumption that moves a camera lowers the margin · the
run leaves bars out by reason · the key · the results file (another stamp: gone) · the switch (off first → 409)."""
from __future__ import annotations

import numpy as np
import pytest
from barshape import margin

from app.assume import judge, scenario as sc, store as ast


def _bar(seed=0, n=60, drift=0.0):
    rng = np.random.default_rng(seed)
    z = np.arange(1, n + 1)
    odd = z % 2 == 1
    actual = rng.normal(0, 1.0, (n, 4, 2)) + np.array([[[10, -5], [3, 7], [-8, 2], [1, 1]]], float)
    actual[:, 0, 1] += drift * np.clip(z - 20, 0, None)[:]  # (camera 1's Y drifts after the Datum)
    enable = np.ones((n, 4), bool)
    L, W = np.full(n, 40.0), np.full(n, 40.0)
    lp, wp = margin.point_rates(actual, odd, z, enable, L, W, "Y")
    A, B, C = np.full(n, 90.0), np.full(n, 80.0), np.full(n, 70.0)
    return {"z": z, "odd": odd, "actual": actual, "lp": lp, "wp": wp, "L": L, "W": W, "A": A, "B": B, "C": C, "variant": "Y", "dbg": np.full(n, np.nan)}


def test_the_empty_assumption_changes_nothing_and_now_is_our_rule():
    x = _bar(drift=0.25)
    r = judge.judge(x)
    assert r["grade0"] == r["grade1"] and not r["changed"]
    m_ours = margin.layer_margin(x["lp"], x["wp"])
    assert np.allclose(r["_now"]["margin"], m_ours, atol=1e-9, equal_nan=True)
    assert r["grade0"] == judge._final(margin.grade(m_ours, x["A"], x["B"], x["C"]))
    same = judge.judge(x, np.array(x["actual"], copy=True))
    assert abs(same["margin1"] - same["margin0"]) <= 1e-9 and not same["changed"]


def test_moving_a_camera_after_the_datum_lowers_the_margin():
    x = _bar(drift=0.0)
    a1 = np.array(x["actual"], copy=True)
    a1[30:, 1, 1] += 9.0  # (camera 2's Y moved by 9 µm after layer 30 — L 40 µm: about 22 %p)
    r = judge.judge(x, a1)
    assert r["changed"] and r["margin1"] < r["margin0"] - 15
    assert r["drop1"] is not None


def test_the_run_leaves_out_by_reason_and_sums():
    good = _bar(seed=1)
    g = judge.judge(good)["grade0"]
    e = dict(good, dbg=np.r_[np.full(59, np.nan), 5.0])
    dbd = dict(good, dbg=np.r_[np.full(59, np.nan), float("ABCD".index(g) + (2 if g == "A" else 0))])
    xs = {"u1": good, "u2": None, "u3": e, "u4": good, "u5": dbd, "u6": good}
    ours = {"u1": g, "u3": g, "u4": None, "u5": g, "u6": "D" if g != "D" else "A"}
    bars = [{"uid": u, "roll": "R1" if u in ("u1", "u2") else "R2", "eq": "EQ1", "product": "M1"} for u in xs]
    prog = []
    rows, left = sc.run(bars, {"steps": []}, xs.get, ours.get, progress=lambda i, n: prog.append(i))
    assert [r["uid"] for r in rows] == ["u1"]
    assert left == {"no_margin": 1, "grade_e": 1, "no_datum": 1, "db_differs": 1, "now_differs": 1}
    s = sc.summary(rows, left)
    assert s["n"] == 1 and s["flow"][g][g] == 1 and s["same"] == 1 and s["up"] == s["down"] == 0 and s["left"] == left
    assert prog[-1] == 6
    stopped, _ = sc.run(bars, {}, xs.get, ours.get, stop=lambda: True)
    assert stopped == []


def test_the_key_and_unknown_assumptions():
    a = sc.key({"steps": [{"kind": "none"}]}, "e1", "s1")
    assert a == sc.key({}, "e1", "s1") and a != sc.key({}, "e1", "s2") and a != sc.key({}, "e2", "s1") and len(a) == 16
    with pytest.raises(ValueError):
        sc.canonical({"steps": [{"kind": "M2", "target": 3}]})


def test_the_results_file_and_another_stamp(tmp_path):
    rows = [{"uid": "u1", "roll": "R1", "eq": "EQ1", "product": "M1", "grade0": "B", "grade1": "B", "margin0": 85.0, "margin1": 85.0, "drop0": 30, "drop1": 30, "changed": False}]
    sums = sc.summary(rows, {})
    ast.write(tmp_path, "k1", "s1", {"steps": []}, rows, sums)
    meta, df = ast.read(tmp_path, "k1", "s1")
    assert meta["sums"]["n"] == 1 and df["uid"].tolist() == ["u1"]
    assert ast.read(tmp_path, "k1", "s2") is None  # (the data set changed)
    ast.write(tmp_path, "k2", "s2", {"steps": []}, rows, sums)
    assert not (tmp_path / "whatif" / "k1.parquet").exists() and (tmp_path / "whatif" / "k2.parquet").exists()


def test_the_switch_is_off_first(monkeypatch):
    from fastapi import HTTPException

    from app import assume, main
    import os
    assert os.environ.get("R2R_ASSUME") != "1" and assume.ON is False
    with pytest.raises(HTTPException) as e:
        main._assume_on()
    assert e.value.status_code == 409
