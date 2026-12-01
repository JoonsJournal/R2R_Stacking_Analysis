"""검토 S7-59a §1 (U-171) — 성분 비교's count against answers made apart: synthetic rolls with a known repeat R(k), known
start values D(b) and noise give R and the flow points back within tolerance and V1's shares as the variances put in;
bars bending half one way · half the other give R ≈ 0 and a low agreement; two rolls → V4 not judged; and one roll's R
is the FP run chart's 'repeat' (fprun._derive) on the same bars and layers."""
from __future__ import annotations

import numpy as np
import pytest

from app.eqview.parts import compare, roll_parts
from app.rolltrend.repeat import repeat_component
from test_rolltrend_heavy import client_heavy  # noqa: F401 — the small file dataset with its heavy step

S, BINS = 8, 40


def _roll(R_of, D, L=200, sigma=0.3, seed=0, roll="r1", eq="EQ1", product="M1", sign=None):
    """A kept roll (heavy.features' form): bars of L layers, value = D(b) + s_b · R(k) + noise; traces = 40 bin means."""
    rng = np.random.default_rng(seed)
    z = np.arange(1, L + 1)
    rels, bars = [], []
    for b, d in enumerate(D):
        sb = 1.0 if sign is None else sign[b]
        rel = (sb * R_of(z))[:, None] * np.ones((1, S)) * (1 + 0.1 * np.arange(S))[None, :] + rng.normal(0, sigma, (L, S))
        rels.append(rel)
        full = rel + np.asarray(d, float)[None, :]
        edges = np.linspace(0, L, BINS + 1).round().astype(int)
        trace = np.array([full[a:c].mean(0) for a, c in zip(edges[:-1], edges[1:])]).T
        mid = z[np.clip((edges[:-1] + edges[1:]) // 2, 0, L - 1)].astype(float)
        bars.append({"uid": f"{roll}|b{b}", "label": f"Bar{b + 1}", "status": "valid", "n_layers": L, "gap_before_min": 1.0,
                     "t0": f"2026-11-01T{8 + b // 6:02d}:{(b % 6) * 10:02d}:00", "skip": None,
                     "f": {"D": np.asarray(d, float), "trace": trace, "trace_k": mid}})
    k, Rm = repeat_component(rels, [z] * len(rels), [True] * len(rels))
    return {"roll": roll, "equip_id": eq, "product": product, "signals": [f"FP{i} X" for i in range(1, 5)] + [f"FP{i} Y" for i in range(1, 5)],
            "xi": [-1, -1, 1, 1], "eta": [1, -1, 1, -1], "bars": bars, "repeat": {"k": k.tolist(), "R": Rm.T.tolist()}}


def shape(z):
    return 2.0 * np.sin(2 * np.pi * z / 200.0)


def test_synthetic_roll_gives_R_and_the_flow_back():
    D = [[0.5 * b + 0.1 * s for s in range(S)] for b in range(12)]
    p = roll_parts(_roll(shape, D))
    k = np.asarray(p["repeat"]["k"])
    R0 = np.asarray(p["repeat"]["R"][0], float)
    assert np.nanmax(np.abs(R0 - shape(k))) < 0.4  # R as put in (signal 0: factor 1)
    v = np.array([b["v"][0] for b in p["flow"]["bars"]], float)
    assert np.max(np.abs(v - np.array([d[0] for d in D]))) < 0.15  # the flow point = D(b) (the bar's own lean ≈ 0)
    assert p["repeat"]["agree"][0] >= 90  # every bar follows R


def test_V1_shares_follow_the_variances_put_in():
    D = [[1.5 * (b % 4)] * S for b in range(16)]
    sigma, L = 0.3, 200
    g = compare([{"id": "g1", "eq": "EQ1", "product": "M1", "rolls": [_roll(shape, D, L=L, sigma=sigma)]}])["groups"][0]
    v1 = g["v1"][0]
    vr = np.var(shape(np.arange(1, L + 1)))
    vd = np.var([1.5 * (b % 4) for b in range(16)])
    ve = sigma ** 2 / (L / BINS)  # (a bin averages L / 40 layers)
    want = 100 * np.array([vr, vd, ve]) / (vr + vd + ve)
    assert np.allclose([v1["R"], v1["D"], v1["e"]], want, atol=3.0)


def test_two_way_bending_gives_R_near_zero_and_a_low_agreement():
    sign = [1 if b % 2 else -1 for b in range(14)]
    p = roll_parts(_roll(shape, [[0.0] * S] * 14, sign=sign, seed=3))
    R0 = np.asarray(p["repeat"]["R"][0], float)
    assert np.nanmax(np.abs(R0)) < 0.6 * np.max(np.abs(shape(np.arange(1, 201))))  # (half up · half down: the median is near 0)
    assert p["repeat"]["agree"][0] is not None and p["repeat"]["agree"][0] <= 65  # (≈ 50 % — never a 'common shape')


def test_two_rolls_V4_not_judged_three_judged():
    D = [[0.2 * b] * S for b in range(10)]
    two = compare([{"id": "g", "eq": "EQ1", "product": "M1", "rolls": [_roll(shape, D, roll="a", seed=1), _roll(shape, D, roll="b", seed=2)]}])
    assert two["groups"][0]["v4"]["judged"] is False and "3" in two["groups"][0]["v4"]["why"]
    three = compare([{"id": "g", "eq": "EQ1", "product": "M1", "rolls": [_roll(shape, D, roll=x, seed=i) for i, x in enumerate("abc")]}])
    v = three["groups"][0]["v4"]
    assert v["judged"] and v["common"][0] is not None and v["common"][0] > 80  # (the same rising flow in all three)


def test_V3_rolls_close_equipment_apart():
    D = [[0.0] * S] * 8
    a = [_roll(shape, D, roll=f"a{i}", seed=i) for i in range(2)]
    b = [_roll(lambda z: shape(z) + 1.5, D, roll=f"b{i}", seed=10 + i, eq="EQ2") for i in range(2)]
    v = compare([{"id": "a", "eq": "EQ1", "product": "M1", "rolls": a}, {"id": "b", "eq": "EQ2", "product": "M1", "rolls": b}])["v3"]
    assert v["rolls"] < 0.3 and v["eqs_same_model"] > 1.0 and v["models_same_eq"] is None


def test_mode_signals_are_the_modes_of_the_traces():
    D = [[0.1 * b] * S for b in range(8)]
    p = roll_parts(_roll(shape, D), kind="mode")
    assert p["signals"][:2] == ["Tx", "Ty"] and len(p["repeat"]["R"]) == 8 and len(p["repeat"]["k"]) == BINS


def test_one_roll_R_is_the_fp_run_charts_repeat(client_heavy):
    """S7-59a §1 시험 2: one roll's R (the roll-trend's kept repeat) = the FP run chart's 'repeat' (fprun._derive) — the same
    definition (the median over the bars of the Datum-relative value per layer number) on the same bars, up to the median
    layer count (the kept R stops there; the chart goes on to the longest bar)."""
    from app import fprun
    from app.store import store
    c, ds, heavy, _ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    h = heavy.make("EQA", prod, roll)
    k = np.asarray(h["repeat"]["k"], int)
    Rh = np.asarray(h["repeat"]["R"], float)  # [S × k]
    base = fprun._assemble("EQA", prod, [roll], "actual", True, None, 31, store.key, "layers", None)
    ser = fprun._derive(base, "cams", "repeat", 31, "layers")
    cl = np.asarray(base["cols_layer"], int)
    compared = 0
    for si, name in enumerate(h["signals"]):
        cam, ax = name.rsplit(" ", 1)
        s0 = next((s for s in ser if str(s["cam"]) == cam and s["axis"] == ax.lower()), None)
        assert s0 is not None, name
        v = np.asarray(s0["v"], float)
        for j, kk in enumerate(k):
            at = np.flatnonzero(cl == kk)
            if not len(at) or not np.isfinite(Rh[si, j]):
                continue
            assert v[at[0]] == pytest.approx(Rh[si, j], abs=1e-6), (name, int(kk))
            compared += 1
    assert compared > 100


def test_the_file_names_nothing_when_anon():
    from app.eqview.parts import sheets
    D = [[0.1 * b] * S for b in range(6)]
    d = compare([{"id": "EQ9|M9", "eq": "EQ9", "product": "M9", "rolls": [_roll(shape, D, roll="R-secret", eq="EQ9", product="M9")]}])
    book = sheets(d, [("데이터 세트", "—")], anon=True)
    text = repr(book)
    assert "EQ9" not in text and "M9" not in text and "R-secret" not in text and "묶음 1" in text and "롤 1-1" in text
    assert [n for n, _, _ in book] == ["결과", "반복", "흐름", "조건"]


def test_rolls_not_made_are_listed_then_made_by_the_job(client_heavy):
    """S7-59a §1: the rolls whose heavy step is not made → `missing` · POST …/make makes them (a job) · asked again: drawn."""
    import time

    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    prod = bars[0]["product"]
    folder = store_.registry.path(store_.data.info["id"]) / "rolltrend"
    for f in folder.glob("*.json") if folder.exists() else []:
        f.unlink()  # (the fixture's own data set — none made)
    a = c.get(f"/eqview/parts?dataset={ds}&eps=EQA|{prod}").json()
    assert a["missing"] and not a["groups"] and a["n_rolls"] == len(a["missing"])
    c.post(f"/eqview/parts/make?dataset={ds}&eps=EQA|{prod}")
    for _ in range(100):
        b = c.get(f"/eqview/parts?dataset={ds}&eps=EQA|{prod}").json()
        if not b["missing"] and not (b["job"] and b["job"].get("status") in ("running", "queued")):
            break
        time.sleep(0.1)
    assert not b["missing"] and b["groups"] and b["groups"][0]["n_rolls"] == a["n_rolls"]
    assert len(b["groups"][0]["repeat"]["R"]) == 8


def test_V4_unrelated_rolls_give_common_near_chance():
    """S7-61 §2 ①: three rolls with flows that have nothing in common → the common share minus its chance ≈ 0 and not
    'clear' (before the chance, the median of three alone gave 30 ~ 40 %)."""
    rolls = []
    for i in range(3):
        rng = np.random.default_rng(100 + i)
        D = [[float(x)] * S for x in rng.normal(0, 1.0, 30)]  # (each roll its own flow, unrelated · stationary — NOTE: independent
        #  random WALKS still come out ≈ 15 ~ 20 %p over chance (they share the start and the growing spread) — said in NOW)
        rolls.append(_roll(shape, D, roll=f"u{i}", seed=200 + i))
    v = compare([{"id": "g", "eq": "EQ1", "product": "M1", "rolls": rolls}])["groups"][0]["v4"]
    diffs = [c - h for c, h in zip(v["common"], v["chance"]) if c is not None and h is not None]
    assert diffs and abs(float(np.median(diffs))) < 15 and not any(v["clear"])
    # the same rising flow in three rolls → clearly above chance
    same = [_roll(shape, [[0.3 * b] * S for b in range(30)], roll=f"s{i}", seed=300 + i) for i in range(3)]
    w = compare([{"id": "g", "eq": "EQ1", "product": "M1", "rolls": same}])["groups"][0]["v4"]
    assert all(w["clear"]) and w["common"][0] - w["chance"][0] > 30


def test_V3_compares_single_rolls_at_every_level():
    """S7-61 §2 ②: the same R + the same noise in every roll, split into two equipment of one model → the roll-to-roll
    distance inside a group ≈ the one across equipment (both between single rolls)."""
    D = [[0.0] * S] * 10
    a = [_roll(shape, D, roll=f"a{i}", seed=i, sigma=0.6) for i in range(3)]
    b = [_roll(shape, D, roll=f"b{i}", seed=10 + i, sigma=0.6, eq="EQ2") for i in range(3)]
    v = compare([{"id": "a", "eq": "EQ1", "product": "M1", "rolls": a}, {"id": "b", "eq": "EQ2", "product": "M1", "rolls": b}])["v3"]
    assert v["pairs"] == {"rolls": 6, "eqs_same_model": 9, "models_same_eq": 0}
    assert abs(v["rolls"] - v["eqs_same_model"]) < 0.25 * v["rolls"]


def test_small_roll_agreement_is_against_the_other_bars():
    """S7-61 §2 (small): under 20 bars a bar is compared with the OTHER bars' median — bars that share the shape still agree."""
    p = roll_parts(_roll(shape, [[0.0] * S] * 8, sigma=0.3, seed=7))
    assert p["repeat"]["agree"][0] >= 85
