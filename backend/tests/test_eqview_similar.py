"""rc9 '비슷한 것 찾기 (시험)' (S8_rc9_step0_similar §1 · §2) on made-up shapes: the odd bars' answer from the base (order ·
roll narrowing · the 3,000-bar cut · the 2 × / 3 × counts · a restart · a short bar unscored) · the narrowed signals' numbers
· one bar's overlay · the distance · noise floor · times · likeness · size ratio · the groups left out · the near order."""
from __future__ import annotations

import numpy as np
import pytest

from app.eqview import base as B
from app.eqview import similar as SM

RNG = np.random.default_rng(11)
SHAPE = np.sin(np.linspace(0, 3 * np.pi, B.BINS))[None, :] * np.array([3, -2, 1.5, -1, 2.5, -1.5, 1, -0.5])[:, None]
OTHER = np.cos(np.linspace(0, 2 * np.pi, B.BINS))[None, :] * np.array([-1, 2, 3, -2.5, 1, 1.5, -3, 2])[:, None]


def bar(uid: str, shape: np.ndarray, noise: float = 0.3, gap: float | None = 1.0, skip: str | None = None, n_layers: int = 400) -> dict:
    D = RNG.normal(0, 5, 8)
    tr = D[:, None] + shape + RNG.normal(0, noise, shape.shape)
    return {"uid": uid, "label": uid, "status": "valid", "n_layers": n_layers, "t0": f"2026-11-01T{uid[-2:]}", "gap_before_min": gap, "skip": skip,
            "f": {"trace": tr.tolist(), "D": D.tolist(), "n_layers": n_layers}}


def roll(name: str, bars: list[dict], eq="EQ1", model="M1") -> dict:
    return {"roll": name, "equip_id": eq, "product": model, "bars": bars}


def rolls_of(shape: np.ndarray, n_rolls=4, n_bars=8, tag="R", noise=0.3) -> list[dict]:
    return [roll(f"{tag}{i}", [bar(f"{tag}{i}B{k:02d}", shape, noise) for k in range(n_bars)]) for i in range(n_rolls)]


def group(rolls: list[dict]) -> dict:
    return B.build([B.reduce(r) for r in rolls], gap_minutes=30.0)


# ---- signals -----------------------------------------------------------------------------------------------------------

def test_signals_order_and_bad_input():
    assert SM.signals("1111", "xy") == list(range(8))
    assert SM.signals("1000", "xy") == [0, 4] and SM.signals("0101", "y") == [5, 7] and SM.signals("1111", "x") == [0, 1, 2, 3]
    assert len(SM.columns([0, 4])) == 2 * B.BINS
    for c, a in (("111", "xy"), ("0000", "xy"), ("1111", "z"), ("12a1", "x")):
        with pytest.raises(ValueError):
            SM.signals(c, a)


# ---- §1 odd -------------------------------------------------------------------------------------------------------------

def test_odd_far_bar_restart_and_short_bar():
    rs = rolls_of(SHAPE)
    rs[1]["bars"][5] = bar("R1B05", SHAPE + 4 * OTHER, noise=0.3)          # (far from its roll)
    rs[2]["bars"][3] = bar("R2B03", SHAPE + 3 * OTHER, noise=0.3, gap=45)  # (after a 45-minute stop — restarted and far)
    rs[3]["bars"][2] = bar("R3B02", SHAPE, skip="층 수 부족")               # (ended short — no score)
    g = group(rs)
    a = SM.odd(g)
    assert [r["roll"] for r in a["rolls"]] == ["R0", "R1", "R2", "R3"] and a["n_bars"] == 32 and a["cut"] is None
    by = {b["uid"]: b for r in a["rolls"] for b in r["bars"]}
    top = sorted((b for b in by.values() if b["s"] is not None), key=lambda b: -b["s"])[:2]
    assert {b["uid"] for b in top} == {"R1B05", "R2B03"} and top[0]["s"] > 3
    assert by["R2B03"]["restart"] and by["R2B03"]["gap"] == 45 and a["restart2"] >= 1
    assert by["R3B02"]["s"] is None and by["R3B02"]["why"] == "층 수 부족" and by["R3B03"]["restart"]  # (the bar after a short one: restarted)
    assert a["over2"] == sum(1 for b in by.values() if b["s"] is not None and b["s"] >= 2) >= 2
    assert a["over3"] <= a["over2"] and a["n_scored"] == 31
    assert [b["order"] for b in a["rolls"][0]["bars"]] == list(range(8)) and a["rolls"][0]["t0"]


def test_odd_rolls_narrowed_and_cut_latest_first():
    g = group(rolls_of(SHAPE, n_rolls=5, n_bars=6))
    a = SM.odd(g, rolls_in={"R1", "R3"})
    assert [r["roll"] for r in a["rolls"]] == ["R1", "R3"] and a["n_bars"] == 12
    c = SM.odd(g, limit=14)  # (two rolls fit — the latest)
    assert [r["roll"] for r in c["rolls"]] == ["R3", "R4"] and c["cut"] == {"n_rolls": 3, "n_bars": 18}
    one = SM.odd(g, limit=2)  # (one roll at least)
    assert [r["roll"] for r in one["rolls"]] == ["R4"]


def test_rescore_all_signals_is_the_base_and_one_camera_follows_that_camera():
    rs = rolls_of(SHAPE)
    far = SHAPE.copy()
    far[[1, 5]] += 6 * OTHER[[1, 5]]  # (FP2 X · Y only)
    rs[2]["bars"][4] = bar("R2B04", far, noise=0.3)
    red = [B.reduce(r) for r in rs]
    g = B.build(red, gap_minutes=30.0)
    all8 = SM.rescore(g, red, list(range(8)))
    by = {b["uid"]: b for b in g["bars"]}
    for u, (s, se) in all8.items():  # (the base's numbers, but for its P_roll's rounding)
        assert s == pytest.approx(by[u]["s_roll"], abs=2e-3) and se == pytest.approx(by[u]["s_ep"], abs=2e-3)
    fp2 = SM.rescore(g, red, SM.signals("0100", "xy"))
    fp1 = SM.rescore(g, red, SM.signals("1000", "xy"))
    assert fp2["R2B04"][0] > 2 * all8["R2B04"][0] / 2 and fp2["R2B04"][0] > fp1["R2B04"][0] * 3
    a = SM.odd(g, scores=fp1)
    b = next(x for r in a["rolls"] for x in r["bars"] if x["uid"] == "R2B04")
    assert b["s"] == fp1["R2B04"][0]


def test_bar_overlay_shape_band_and_signals():
    global RNG
    RNG = np.random.default_rng(11)  # (its own draws — the module's RNG made it depend on the tests run before it)
    r = roll("R0", [bar(f"R0B{k:02d}", SHAPE) for k in range(7)] + [bar("R0B07", SHAPE, skip="층 수 부족")])
    red = B.reduce(r)
    o = SM.bar_overlay(red, "R0B03")
    assert o and len(o["x"]) == 8 and len(o["x"][0]) == B.BINS and o["n"] == 7
    pr, lo, hi = np.array(o["P_roll"]), np.array(o["band"][0]), np.array(o["band"][1])
    assert (lo <= pr + 1e-9).all() and (pr <= hi + 1e-9).all()
    assert np.corrcoef(pr.reshape(-1), (SHAPE - SHAPE.mean(1, keepdims=True)).reshape(-1))[0, 1] > 0.95
    assert SM.bar_overlay(red, "R0B07") is None and SM.bar_overlay(red, "nope") is None
    one = SM.bar_overlay(red, "R0B03", [0, 4])
    assert one["x"][1] is None and one["x"][0] is not None and one["signals"] == [0, 4]
    few = SM.bar_overlay(B.reduce(roll("R9", [bar(f"R9B{k:02d}", SHAPE) for k in range(3)])), "R9B01")
    assert few and "P_roll" not in few


# ---- §2 the computation -------------------------------------------------------------------------------------------------

def test_distance_times_likeness_size():
    a, b = SHAPE.reshape(-1), (SHAPE + 1.0).reshape(-1)
    assert SM.dist(a, b) == pytest.approx(1.0) and SM.dist(a, a) == 0
    assert SM.dist(a, b, [0]) == pytest.approx(1.0)
    assert SM.times(3.0, 1.0, 1.5) == pytest.approx(2.0) and SM.times(3.0, None, None) is None and SM.times(3.0, 0.0, None) is None
    assert SM.likeness(a, b) == pytest.approx(1.0)       # (an offset only — the form is the same)
    assert SM.likeness(a, -a) == pytest.approx(-1.0)
    assert SM.size_ratio(a, 2 * a) == pytest.approx(2.0) and SM.size_ratio(a, b) == pytest.approx(1.0)
    z = np.zeros(8 * B.BINS)
    assert SM.likeness(z, a) is None and SM.size_ratio(z, a) is None


def test_noise_floor_is_the_middle_roll_distance():
    quiet, loud = group(rolls_of(SHAPE, noise=0.1)), group(rolls_of(SHAPE, noise=1.0))
    fq, fl = SM.floor(quiet), SM.floor(loud)
    assert fq is not None and fl is not None and fl > 3 * fq
    pe = np.array(quiet["P_ep"])
    ds = sorted(SM.dist(np.array(r["P_roll"]), pe) for r in quiet["rolls"])
    assert fq == pytest.approx((ds[1] + ds[2]) / 2)
    assert SM.floor(None) is None and SM.floor(group(rolls_of(SHAPE, n_rolls=1, n_bars=6))) is None  # (six bars: no common shape)


def test_left_out_and_near_order():
    same1 = group(rolls_of(SHAPE, tag="A"))
    same2 = group(rolls_of(SHAPE, tag="B"))
    other = group(rolls_of(SHAPE + 2.5 * OTHER, tag="C"))
    few = group(rolls_of(SHAPE, n_rolls=2, n_bars=6, tag="D"))                  # (12 bars — no common shape)
    split = group([roll(f"E{i}", [bar(f"E{i}B{k:02d}", SHAPE if k % 2 else -SHAPE) for k in range(8)]) for i in range(4)])
    assert SM.left_why(same1) is None and SM.left_why(few) == "few" and SM.left_why(split) == "split" and SM.left_why(None) == "missing"
    bases = {("EQ1", "M1"): same1, ("EQ2", "M1"): same2, ("EQ3", "M1"): other, ("EQ4", "M1"): few, ("EQ5", "M1"): split,
             ("EQ6", "M1"): None, ("EQ1", "M2"): same2}
    n = SM.near(("EQ1", "M1"), bases)
    assert [x["eq"] for x in n["near"]] == ["EQ2", "EQ3"] and n["near"][0]["times"] < 3 < n["near"][1]["times"]
    assert n["near"][0]["r"] > 0.95 and n["near"][0]["size"] == pytest.approx(1.0, abs=0.1)
    assert {x["eq"]: x["why"] for x in n["left"]} == {"EQ4": "few", "EQ5": "split"} and n["missing"] == [{"eq": "EQ6", "model": "M1"}]
    assert n["me"]["floor"] > 0 and n["me"]["why"] is None
    c = SM.near(("EQ1", "M1"), bases, cross=True)
    assert ("EQ1", "M2") in {(x["eq"], x["model"]) for x in c["near"]}
    assert SM.near(("EQ4", "M1"), bases)["me"]["why"] == "few"


def test_near_one_camera_follows_that_camera():
    a = group(rolls_of(SHAPE, tag="A"))
    sh = SHAPE.copy()
    sh[[0, 4]] += 3 * OTHER[[0, 4]]  # (FP1 differs only)
    b = group(rolls_of(sh, tag="B"))
    bases = {("EQ1", "M1"): a, ("EQ2", "M1"): b}
    t1 = SM.near(("EQ1", "M1"), bases, SM.signals("1000", "xy"))["near"][0]["times"]
    t3 = SM.near(("EQ1", "M1"), bases, SM.signals("0010", "xy"))["near"][0]["times"]
    assert t1 > 3 > t3
