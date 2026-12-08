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
    E1, E2 = {"eq": "EQ1", "product": "M1"}, {"eq": "EQ2", "product": "M1"}
    assert sc.key({}, "e1", "s1", E1) != sc.key({}, "e1", "s1", E2)  # (the scope is in the key — 12/6)
    assert sc.key({}, "e1", "s1", {**E1, "rolls": ["R2", "R1"]}) == sc.key({}, "e1", "s1", {**E1, "rolls": ["R1", "R2"]})
    assert sc.key({}, "e1", "s1", E1, {"cam": 0}) != sc.key({}, "e1", "s1", E1, {"cam": 1})
    with pytest.raises(ValueError):
        sc.canonical({"steps": [{"kind": "P9", "target": 3}]})  # (an unknown kind)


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


def _wait(cond, t=5.0):
    import time
    t0 = time.time()
    while not cond() and time.time() - t0 < t:
        time.sleep(0.01)
    return cond()


def test_the_run_is_a_compjob_queued_cancelled_and_given_the_data_set(monkeypatch):
    # (검토 S7-125: the server's one long-job form — two at once queue under LIMIT · a stop → cancelled, nothing written ·
    #  ctx() runs in the job's thread first (the request's data set))
    import threading
    from app import compjobs
    from app.assume import jobs as aj
    monkeypatch.setattr(compjobs, "LIMIT", 1)
    gate, seen, written = threading.Event(), [], []
    local = threading.local()
    good = _bar(seed=3)
    g = judge.judge(good)["grade0"]
    bars = [{"uid": f"u{i}", "roll": "R1", "eq": "EQ1", "product": "M1"} for i in range(3)]

    def slow(u):
        seen.append(getattr(local, "ds", None))
        gate.wait(5)
        return good

    j1 = aj.start("ka", bars, {}, slow, lambda u: g, lambda r, s: written.append(("ka", s["n"])), ctx=lambda: setattr(local, "ds", "ds-1"), place="p1")
    assert _wait(lambda: seen)  # (the first bar is being read — in the job's thread with the data set)
    j2 = aj.start("kb", bars, {}, lambda u: good, lambda u: g, lambda r, s: written.append(("kb", s["n"])), place="p2")
    assert j2.status == "queued"
    compjobs.stop(j1.id)
    gate.set()
    assert _wait(lambda: j1.status == "cancelled") and _wait(lambda: j2.status == "done")
    assert seen[0] == "ds-1" and written == [("kb", 3)]  # (the cancelled one wrote nothing)
    assert j2.result == {"key": "kb", "n": 3, "left": 0} and j2.snapshot()["status"] == "done"


def test_p2_scales_the_chosen_factors():
    """만약 보기 §2-4: keep 1 → nothing changes · keep 0 → the chosen factors' parts gone · an unknown factor refused."""
    from barshape import cause, whatif
    from app.assume import transforms as T
    x = _bar(seed=9)
    n = len(x["z"])
    x["d"] = np.array(x["actual"], copy=True)
    x["params"] = {k: np.zeros(n) for k in ("tx", "ty", "rot", "shear", "dx", "dy")}
    x["params"]["tx"] = np.linspace(0, 3, n)
    x["xi"] = np.array([[-1, 1], [1, 1], [1, -1], [-1, -1]], float)
    f = [cause.SHAPE_FACTORS[0]]
    same = T.p2_apply(x, x["actual"], f, 1.0)
    assert np.allclose(same, x["actual"])
    comp = whatif.components(x["z"], x["odd"], x["d"], x["params"], x["xi"])
    gone = T.p2_apply(x, x["actual"], f, 0.0)
    assert np.allclose(gone, x["actual"] - np.nan_to_num(comp[f[0]]))
    with pytest.raises(ValueError):
        T.p2_apply(x, x["actual"], ["nope"], 0.0)


def _sway_roll(amp=6.0, period=40, n_bars=6, L=200, seed=3):
    rng = np.random.default_rng(seed)
    out, at = [], 0
    for i in range(n_bars):
        place = at + np.arange(L)
        y = amp * np.sin(2 * np.pi * place / period) + rng.normal(0, 0.3, L)
        v = np.zeros((L, 4, 2))
        v[:, :, 1] = y[:, None]
        v[:, :, 0] = rng.normal(0, 0.3, (L, 4))
        out.append({"uid": f"b{i}", "v": v, "odd": (np.arange(L) % 2 == 0)})
        at += L
    return out


def test_p1_takes_the_meander_to_the_target():
    """만약 보기 §2-3: the roll's wave (period 40 · ±6) → target 0: measured again, top − bottom < 1.5 · target = now: unchanged ·
    a roll with no period: no model (left as it is)."""
    from app.assume import sway, transforms as T
    lay = _sway_roll()
    m = sway.roll_wave(lay, 4, period=40)  # (the period finder is _sway's — here the fold and the taking off)
    assert m is not None and m["P"] == 40 and 4.5 < m["now"] < 7.5
    new = []
    for b in lay:
        x = {"sway": {"model": m, "uid": b["uid"]}}
        a = T.p1_apply(x, b["v"], 0.0)
        assert np.allclose(T.p1_apply(x, b["v"], m["now"]), b["v"])  # (target = now: nothing)
        new.append({**b, "v": a})
    m2 = sway.roll_wave(new, 4, period=40)
    assert 2 * m2["now"] < 1.5
    flat = [{**b, "v": np.where(np.arange(2)[None, None, :] == 1, 0.0, b["v"]) + np.random.default_rng(1).normal(0, 0.3, b["v"].shape)} for b in lay]
    fm = sway.roll_wave(flat, 4)
    assert fm is None or fm["now"] < 0.5  # (no meander: no model, or a wave too small to take off — the bars' own starts can fake a bar-long period)
    assert np.allclose(T.p1_apply({"sway": {"model": None, "uid": "b0"}}, lay[0]["v"], 0.0), lay[0]["v"])


def test_the_bars_and_the_file_for_a_key(monkeypatch, tmp_path):
    # (만약 보기 ⑤ · §4: the roll matrix's grades now · assumed by uid; the Excel's four sheets each headed by the label)
    from app import assume, main
    from app.eqview import job as l1job
    rows = [{"uid": "u1", "roll": "R1", "eq": "EQ1", "product": "M1", "grade0": "B", "grade1": "A", "margin0": 85.0, "margin1": 91.0, "drop0": 30, "drop1": None, "changed": True},
            {"uid": "u2", "roll": "R1", "eq": "EQ1", "product": "M1", "grade0": "C", "grade1": "C", "margin0": 75.0, "margin1": 75.0, "drop0": 10, "drop1": 10, "changed": False}]
    ast.write(tmp_path, "k9", "s9", {"steps": [{"kind": "M2", "cam": 0, "axis": 0, "target": 1.0}]}, rows, sc.summary(rows, {}))
    monkeypatch.setattr(main, "_assume_on", lambda: None)
    monkeypatch.setattr(l1job, "ds_path", lambda: tmp_path)
    monkeypatch.setattr(l1job, "stamp", lambda: "s9")
    got = main.assume_bars("k9")
    assert got["bars"] == {"u1": ["B", "A"], "u2": ["C", "C"]} and got["label"] == assume.LABEL
    with pytest.raises(main.HTTPException):
        main.assume_bars("nokey")
    import io
    import zipfile
    z = zipfile.ZipFile(io.BytesIO(main.assume_result_xlsx("k9").body))
    sheets = [n for n in z.namelist() if n.startswith("xl/worksheets/sheet")]
    assert len(sheets) == 4 and all(assume.LABEL in z.read(n).decode() for n in sheets)
