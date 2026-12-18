"""모델 맞춤 보기 (시험 · U-215 · 걸음 0 S8_rc9_step0_modelfit §2 · §7): the ranking and its levels · the tags ◆ base / ◇ fit
from the data set's margin polish · the default groups (judge · loose · none) · the camera equipments left out of them · the
between-groups waterfall closing at 0 with one planted factor standing alone · a bar that used more than 100 scaled · the
intervals seeded (the same answer twice) · ② the histogram and grade shares · ④ the phenomena read · the impact marks read only."""
from __future__ import annotations

import numpy as np
import pandas as pd

from app.eqview import modelfit as mf
from app.impact.fall import fall_groups
from barshape import cause

LV = {"judge_min_bars": 50, "judge_min_rolls": 5, "show_min_bars": 15, "show_min_rolls": 2}


def _bar(uid, eq, model, roll, f: dict, margin=None, t="2026-12-01 00:00:00") -> dict:
    g = {gk: sum(v for k, v in f.items() if cause.FACTOR_GROUP[k] == gk) for gk in cause.GROUPS}
    m = 100.0 - sum(g.values()) if margin is None else margin
    grade = 1 if m >= 90 else 2 if m >= 80 else 3
    return {"uid": uid, "equip": eq, "model": model, "roll": roll, "t": pd.Timestamp(t), "margin": m, "grade": float(grade), "G": g, "F": f,
            "twist_um_per_100": 1.0 + f.get("f_twist", 0.0)}


def _base_f() -> dict:
    return {k: 0.5 for k in cause.SHAPE_FACTORS}  # (Σ 6 — margin 94)


def _table(spec: dict[str, tuple[float, int, int]], model="M", rng=None, twist: dict | None = None) -> pd.DataFrame:
    """spec: eq → (margin shift, rolls, bars per roll) — the shift is put on f_residual (negative shift = more use)."""
    rng = rng or np.random.default_rng(0)
    rows = []
    for eq, (shift, nr, nb) in spec.items():
        for r in range(nr):
            for k in range(nb):
                f = _base_f()
                f["f_residual"] += -shift + rng.normal(0, 0.05)
                f["f_twist"] += (twist or {}).get(eq, 0.0)
                rows.append(_bar(f"{eq}-{model}-{r}-{k}", eq, model, f"R{r}", f))
    return pd.DataFrame(rows)


def test_ranking_order_levels_and_the_default_groups():
    t = _table({"E1": (3.0, 6, 10), "E2": (2.0, 6, 10), "E3": (1.0, 6, 10), "E4": (0.0, 6, 10), "E5": (-1.0, 6, 10), "E6": (-2.0, 2, 8), "E7": (5.0, 1, 5)})
    rows = mf.rank(t, LV, "mid", "s")
    assert [r["eq"] for r in rows] == ["E1", "E2", "E3", "E4", "E5", "E6", "E7"]  # (the one that cannot be told apart last, even if best)
    lv = {r["eq"]: r["level"] for r in rows}
    assert lv["E1"] == "judge" and lv["E6"] == "trend" and lv["E7"] == "cannot"
    e1 = rows[0]
    assert e1["n_rolls"] == 6 and e1["n_bars"] == 60 and len(e1["roll_mids"]) == 6 and e1["lo"] <= e1["mid"] <= e1["hi"]
    assert e1["share"]["A"] == 100.0 and e1["bad_b"] == 0.0
    g = mf.default_groups(rows)
    assert g == {"good": ["E1", "E2"], "low": ["E4", "E5"], "loose": False}
    # (b · c: lower is better — E6's B-or-worse share is 0 like the others: the margin breaks the tie)
    assert [r["eq"] for r in mf.rank(t, LV, "b", "s")][:2] == ["E1", "E2"]


def test_loose_none_and_the_camera_equipments():
    """REVIEW S8-24 §3 사: comparable non-camera ≥ 4 → two each · 2 ~ 3 → one each · fewer → the trend ones too (loose)."""
    t = _table({"E1": (3.0, 6, 10), "E2": (2.0, 6, 10), "E3": (1.0, 3, 6), "E4": (0.0, 3, 6)})
    rows = mf.rank(t, LV, "mid", "s")
    assert mf.default_groups(rows) == {"good": ["E1"], "low": ["E2"], "loose": False}  # (two comparable — one each, no trend)
    rows_cam = mf.rank(t, LV, "mid", "s", cams={"E2"})
    assert rows_cam[1]["cam"] is True
    assert mf.default_groups(rows_cam) == {"good": ["E1"], "low": ["E4"], "loose": True}  # (one comparable — the trend ones join)
    assert mf.default_groups(mf.rank(t, LV, "mid", "s", cams={"E1", "E2"})) == {"good": ["E3"], "low": ["E4"], "loose": True}
    assert mf.default_groups(mf.rank(t, LV, "mid", "s", cams={"E1", "E2", "E3"})) is None  # (one left)
    three = mf.answer(_table({"E1": (0.0, 6, 10), "E2": (1.0, 6, 10), "E3": (2.0, 6, 10), "E4": (5.0, 3, 6)}), "M", LV, "set")
    assert three["groups"]["good"] == ["E3"] and three["groups"]["low"] == ["E1"] and not three["groups"]["loose"] and three["why"] is None
    assert three["waterfall"] is not None  # (three comparable — one each; the better trend one E4 stays out)
    one = mf.answer(_table({"E1": (0.0, 6, 10)}), "M", LV, "set")
    assert one["groups"] is None and one["why"] == "one_eq" and len(one["rows"]) == 1
    few = mf.answer(_table({"E1": (0.0, 6, 10), "E7": (1.0, 1, 5)}), "M", LV, "set")
    assert few["groups"] is None and few["why"] == "few" and few["waterfall"] is None
    # (asked groups: taken as given — one each)
    asked = mf.answer(_table({"E1": (0.0, 6, 10), "E2": (1.0, 6, 10), "E3": (2.0, 6, 10)}), "M", LV, "set", good="E3", low="E1")
    assert asked["groups"]["good"] == ["E3"] and asked["groups"]["low"] == ["E1"] and asked["groups"]["asked"]


def test_waterfall_one_planted_factor_stands_alone_and_closes():
    """Low uses Twist 3 %p more, every other factor the same constant → Twist ≈ 3 alone · total 3 · closure 0."""
    t = _table({"G1": (0.0, 6, 10), "G2": (0.0, 6, 10), "L1": (0.0, 6, 10), "L2": (0.0, 6, 10)}, twist={"L1": 3.0, "L2": 3.0}, rng=np.random.default_rng(5))
    t["F"] = [{**f, "f_residual": 0.5} for f in t["F"]]  # (no noise: the planted factor is the only difference)
    t["G"] = [{gk: sum(v for k, v in f.items() if cause.FACTOR_GROUP[k] == gk) for gk in cause.GROUPS} for f in t["F"]]
    t["margin"] = [100.0 - sum(f.values()) for f in t["F"]]
    w = mf.waterfall(t, ["G1", "G2"], ["L1", "L2"], "k")
    assert abs(w["total"] - 3.0) < 1e-9 and abs(w["closure"]) < 1e-9 and not w["loud"] and w["off_bars"] == 0
    assert [f["key"] for f in w["top"]] == ["f_twist"] and abs(w["top"][0]["d"] - 3.0) < 1e-9
    assert w["others"]["n"] == 0 and w["less"] == []
    assert all(abs(f["d"]) < 1e-9 for f in w["factors"] if f["key"] != "f_twist")
    assert w["top"][0]["index"] == {"col": "twist_um_per_100", "good": 1.5, "low": 4.5}
    assert w["lo"] <= w["total"] <= w["hi"]
    assert mf.waterfall(t, ["G1", "G2"], ["L1", "L2"], "k") == w  # (seeded — the same answer twice)


def test_a_bar_spending_over_100_is_capped_and_a_mismatch_is_said():
    rng = np.random.default_rng(3)
    t = _table({"G1": (0.0, 5, 10), "L1": (0.0, 5, 10)}, rng=rng)
    i = t.index[t["equip"] == "L1"][0]
    f = {k: 0.0 for k in cause.SHAPE_FACTORS}
    f["f_twist"] = 150.0
    t.at[i, "F"], t.at[i, "G"], t.at[i, "margin"] = f, {"group_trend": 150.0, "group_jitter": 0.0, "group_datum": 0.0}, 0.0
    w = mf.waterfall(t, ["G1"], ["L1"], "k")
    assert w["capped"] == 1 and w["off_bars"] == 0 and abs(w["closure"]) < 1e-9
    tw = next(x for x in w["factors"] if x["key"] == "f_twist")
    assert abs(tw["d"] - (100.0 - 0.5) / 50) < 1e-6  # (scaled to 100: that bar's twist 100, not 150)
    # a bar whose final margin is 20 %p under 100 − Σ: counted, and the closure says it (0.4 %p over 50 bars — quiet · 0.6 — said)
    j = t.index[t["equip"] == "L1"][1]
    t.at[j, "margin"] = t.at[j, "margin"] - 20.0
    w2 = mf.waterfall(t, ["G1"], ["L1"], "k")
    assert w2["off_bars"] == 1 and abs(w2["closure"] - 0.4) < 1e-6 and not w2["loud"]
    t.at[j, "margin"] = t.at[j, "margin"] - 10.0
    assert mf.waterfall(t, ["G1"], ["L1"], "k")["loud"]


def test_fall_groups_intervals_need_rolls_and_are_seeded():
    rng = np.random.default_rng(4)
    t = _table({"G1": (0.0, 4, 10), "L1": (-1.0, 4, 10)}, rng=rng)
    w = mf.waterfall(t, ["G1"], ["L1"], "k")
    assert w["lo"] is None and abs(w["total"] - 1.0) < 0.1  # (four rolls a side — under fall's MIN_ROLLS: no interval)
    a = fall_groups([], [], "k")
    assert a["total"] is None and a["closure"] is None


def test_the_tags_from_the_margin_polish():
    """E0 is 3 %p better in every model (◆ base) · E1 only in model M (◇ fit) · the rest none."""
    rng = np.random.default_rng(7)
    parts = []
    for model in ("M", "P", "Q"):
        spec = {f"E{i}": (3.0 if i == 0 or (i == 1 and model == "M") else 0.0, 4, 6) for i in range(5)}
        parts.append(_table(spec, model=model, rng=rng))
    t = pd.concat(parts, ignore_index=True)
    pol = mf.polish(t, "stamp")
    rows = {r["eq"]: r for r in mf.rank(mf.select(t, "M"), LV, "mid", "s", pol)}
    assert rows["E0"]["tag"] == "base" and rows["E1"]["tag"] == "fit" and rows["E2"]["tag"] is None
    # (an equipment of this model only — the polish cannot tell: no tag)
    solo = pd.concat([t, _table({"E9": (3.0, 4, 6)}, model="M", rng=rng)], ignore_index=True)
    pol2 = mf.polish(solo, "stamp")
    assert {r["eq"]: r for r in mf.rank(mf.select(solo, "M"), LV, "mid", "s", pol2)}["E9"]["tag"] is None


def test_the_answer_margins_phenomena_and_limits():
    t = _table({"E1": (3.0, 6, 10), "E2": (2.0, 6, 10), "E3": (-8.0, 6, 10), "E4": (-12.0, 6, 10)})
    ph = pd.DataFrame([{"eq": e, "product": "M", "roll": f"R{r}", "settle_seen": True, "settle_hit": e in ("E3", "E4") and r < 3,
                        "settle_v": 4.0 if e == "E4" else 2.0, "sway_seen": False, "sway_hit": False, "sway_v": None}
                       for e in ("E1", "E2", "E3", "E4") for r in range(6)])
    seen = []
    a = mf.answer(t, "M", LV, "set", ph=ph, limits=mf.one_limit(pd.DataFrame({"grade_a": [90.0, 90.0], "grade_b": [80.0, 80.0], "grade_c": [70.0, 70.0]})),
                  impact=lambda e: seen.append(e) or ({"cells": [{"ph": "settle", "y": "margin", "state": "big"}]} if e == "E4" else None))
    assert a["head"]["n_eq"] == 4 and a["head"]["judge"] == 4 and a["head"]["n_rolls"] == 24 and a["head"]["basis"] == "model_only"
    assert a["groups"]["good"] == ["E1", "E2"] and a["groups"]["low"] == ["E3", "E4"] and sorted(seen) == ["E3", "E4"]
    mg = a["margins"]
    assert mg["step"] == 0.5 and sum(mg["good"]["counts"]) == 120 and len(mg["good"]["counts"]) == len(mg["low"]["counts"])
    assert mg["good"]["bad_b"] == 0.0 and mg["low"]["share"]["B"] > 0
    assert a["limits"]["limits"] == {"A": 90.0, "B": 80.0, "C": 70.0}
    w = a["waterfall"]
    assert abs(w["total"] - (mg["good"]["mean"] - mg["low"]["mean"])) < 1e-3 and w["top"][0]["key"] == "f_residual"
    rows = {r["key"]: r for r in a["phenomena"]["rows"]}
    assert len(rows) == 7 and rows["settle"]["good"] == {"hit": 0, "seen": 12, "pct": 0.0, "size": None}
    assert rows["settle"]["low"]["hit"] == 6 and rows["settle"]["low"]["seen"] == 12 and rows["settle"]["low"]["size"] == 3.0
    assert rows["settle"]["impact"] == {"E3": None, "E4": "big"} and rows["sway"]["low"]["seen"] == 0 and rows["jig"]["impact"] is None
    assert mf.one_limit(pd.DataFrame({"grade_a": [90.0, 85.0], "grade_b": [80.0, 80.0], "grade_c": [70.0, 70.0]}))["why"] == "many"
    assert mf.one_limit(None) == {"limits": None, "why": "none"}
    # (no phenomenon rows — '④ after the map is made' · no factors — '③ recompute the data set')
    b = mf.answer(t.assign(F=[{}] * len(t)), "M", LV, "set")
    assert b["phenomena"]["why"] == "no_phenom" and b["waterfall"] == {"why": "no_factors"}
    assert mf.answer(t, "X", LV, "set")["why"] == "no_bars"


def _roll(name: str, bars: list[tuple[dict, float]]) -> dict:
    """[(factors, final margin)] → a fall_groups roll (groups summed from the factors)."""
    gs = [{gk: sum(v for k, v in f.items() if cause.FACTOR_GROUP[k] == gk) for gk in cause.GROUPS} for f, _ in bars]
    return {"roll": name, "groups": gs, "factors": [f for f, _ in bars], "margin": [m for _, m in bars]}


PARTS4 = ("capped", "after", "other", "round")


def test_the_closure_split_into_capped_after_other_and_round():
    """REVIEW S8-24 §3 아 · S8-24b §1-1: closure = mean miss(low) − mean miss(good) (miss = (100 − Σ groups) − final margin),
    split by the kind of bar — capped (used > 100) · after (uncapped, miss > 1 %p: lost after the grade was decided) · other
    (uncapped, miss < −1 %p) · round (uncapped, |miss| ≤ 1 %p); the four add up to the closure (rest 0 — factors sum to
    their groups)."""
    k0 = cause.SHAPE_FACTORS[0]
    one = lambda v: {k: (v if k == k0 else 0.0) for k in cause.SHAPE_FACTORS}  # noqa: E731
    good = [_roll("G1", [(one(10.0), 90.0), (one(10.0), 89.7), (one(10.0), 90.0), (one(10.0), 90.0)])]  # (a round miss +0.3)
    low = [_roll("L1", [(one(120.0), 3.0),    # (capped: scaled to 100 → miss 0 − 3 = −3)
                        (one(10.0), 85.0),    # (after: 90 − 85 = +5 — lost after the grade)
                        (one(10.0), 93.0),    # (other: 90 − 93 = −3)
                        (one(10.0), 90.4),    # (round: −0.4)
                        (one(12.0), 88.0)])]  # (round: exact)
    a = fall_groups(good, low, "k")
    p = a["parts"]
    assert set(p) == {*PARTS4, "rest"}
    assert p["capped"] == {"d": -0.6, "n": 1, "n_good": 0, "n_low": 1}
    assert p["after"] == {"d": 1.0, "n": 1, "n_good": 0, "n_low": 1}
    assert p["other"] == {"d": -0.6, "n": 1, "n_good": 0, "n_low": 1}
    assert abs(p["round"]["d"] - (-0.4 / 5 - 0.3 / 4)) < 1e-4 and p["round"]["n_good"] == 4 and p["round"]["n_low"] == 2
    assert abs(sum(p[k]["d"] for k in PARTS4) - a["closure"]) <= 1e-3 and abs(p["rest"]) <= 1e-3
    assert abs(a["closure"] - (-0.355)) <= 1e-4
    assert abs(a["closure"] - round(a["low"]["off_mean"] - a["good"]["off_mean"], 4)) <= 1e-4
    # (the after part alone on the good side: positive on good → negative d — low − good)
    g2 = [_roll("G2", [(one(10.0), 88.0), (one(10.0), 90.0)])]  # (good miss +2 — after)
    l2 = [_roll("L2", [(one(10.0), 90.0), (one(10.0), 90.0)])]
    assert fall_groups(g2, l2, "k")["parts"]["after"] == {"d": -1.0, "n": 1, "n_good": 1, "n_low": 0}
    # (exactly 1 %p either way — round)
    l3 = [_roll("L3", [(one(10.0), 89.0), (one(10.0), 91.0)])]
    p3 = fall_groups(l2, l3, "k")["parts"]
    assert p3["round"]["n_low"] == 2 and p3["after"]["n"] == 0 and p3["other"]["n"] == 0
    # (nothing else changed: no groups → no parts, the old keys as they were)
    assert fall_groups([], low, "k")["parts"] is None and "parts" not in a["good"] and "parts" not in a["low"]
    # (modelfit's waterfall carries them)
    t = _table({"E1": (3.0, 6, 10), "E2": (2.0, 6, 10), "E3": (0.0, 6, 10), "E4": (-1.0, 6, 10)})
    w = mf.waterfall(t, ["E1"], ["E4"], "k")
    assert set(w["parts"]) == {*PARTS4, "rest"}
    assert abs(sum(w["parts"][k]["d"] for k in PARTS4) + w["parts"]["rest"] - w["closure"]) <= 1e-3


def test_the_share_of_bars_off_by_more_than_1pp_per_side():
    """REVIEW S8-24a §1: per side, the bars whose |(100 − Σ groups) − margin| > 1 %p ÷ the side's bars (capped ones counted after
    the scaling · exactly 1 %p not counted · a bar left out not in the count) — the old keys as they were."""
    k0 = cause.SHAPE_FACTORS[0]
    one = lambda v: {k: (v if k == k0 else 0.0) for k in cause.SHAPE_FACTORS}  # noqa: E731
    good = [_roll("G1", [(one(10.0), 90.0), (one(10.0), 88.5),   # (miss +1.5 — counted)
                         (one(10.0), 89.0),                      # (miss +1.0 — exactly 1, not counted)
                         (one(10.0), 90.0), (one(10.0), 90.0)])]
    low = [_roll("L1", [(one(120.0), 3.0),    # (capped: scaled to 100 → miss −3 — counted)
                        (one(10.0), 95.0),    # (miss −5 — counted)
                        (one(10.0), 90.4),    # (miss −0.4)
                        (one(12.0), 88.0),    # (exact)
                        (one(10.0), float("nan"))])]  # (no finite margin — left out)
    a = fall_groups(good, low, "k")
    assert a["good"]["n_bars"] == 5 and a["good"]["off_big"] == 1 and a["good"]["off_big_pct"] == 20.0
    assert a["low"]["n_bars"] == 4 and a["low"]["left_out"] == 1 and a["low"]["off_big"] == 2 and a["low"]["off_big_pct"] == 50.0
    assert a["check"] == {"n_bars": 9, "off": a["good"]["off"] + a["low"]["off"]} and a["good"]["off"] == 2  # (OFF 0.5: 1.5 and 1.0)
    # (a side with no bar: None · the other side still counted)
    e = fall_groups([], low, "k")
    assert e["good"]["off_big_pct"] is None and e["good"]["off_big"] == 0 and e["low"]["off_big_pct"] == 50.0
    # (modelfit's waterfall carries them on each side)
    t = _table({"E1": (3.0, 6, 10), "E2": (2.0, 6, 10), "E3": (0.0, 6, 10), "E4": (-1.0, 6, 10)})
    w = mf.waterfall(t, ["E1"], ["E4"], "k")
    assert w["good"]["off_big_pct"] == 0.0 and w["low"]["off_big_pct"] == 0.0 and w["good"]["off_big"] == 0


def test_the_model_picker_counts_by_the_same_levels():
    """REVIEW S8-24 §3 자: per model — equipments · comparable · trend only · cannot · top − bottom of the comparable middles;
    comparable most first."""
    a = _table({"E1": (3.0, 6, 10), "E2": (1.0, 6, 10), "E3": (0.0, 2, 8), "E4": (0.0, 1, 3)}, model="MA")
    b = _table({"E1": (2.0, 6, 10), "E2": (1.0, 6, 10), "E5": (-1.0, 6, 10)}, model="MB")
    c = _table({"E9": (0.0, 6, 10)}, model="MC")
    t = pd.concat([a, b, c], ignore_index=True)
    out = mf.models(t, LV)
    rows = {r["model"]: r for r in out["rows"]}
    assert [r["model"] for r in out["rows"]] == ["MB", "MA", "MC"]
    assert {k: rows["MA"][k] for k in ("n_eq", "judge", "trend", "cannot")} == {"n_eq": 4, "judge": 2, "trend": 1, "cannot": 1}
    ra = mf.rank(mf.select(t, "MA"), LV, "mid", "s")
    mids = [r["mid"] for r in ra if r["level"] == "judge"]
    assert abs(rows["MA"]["spread"] - (max(mids) - min(mids))) < 1e-9 and rows["MC"]["spread"] is None
    assert rows["MB"]["judge"] == 3 and abs(rows["MB"]["spread"] - 3.0) < 0.1 and rows["MB"]["eqs"] == ["E1", "E2", "E5"]
    # (the same counts as the answer's head)
    h = mf.answer(t, "MA", LV, "s")["head"]
    assert (h["n_eq"], h["judge"], h["trend"], h["cannot"]) == (4, 2, 1, 1)
    assert mf.models(t, LV, eqs=["E9"])["rows"] == [{**rows["MC"]}]
    # (REVIEW S8-24b §2 ③: the comparable ones that are camera-marked, per model — the answer's own rule (cam_eqs); a trend one
    #  marked is not counted · a mark on another model's roll not counted · no phenomenon rows: 0)
    assert all(r["judge_cam"] == 0 for r in out["rows"])
    ph = pd.DataFrame([{"eq": "E1", "product": "MA", "roll": "R0", "cam_flip_hit": True},
                       {"eq": "E3", "product": "MA", "roll": "R0", "cam_flip_hit": True},   # (E3 is trend only in MA)
                       {"eq": "E2", "product": "MA", "roll": "R1", "cam_flip_hit": False},
                       {"eq": "E5", "product": "MA", "roll": "R0", "cam_flip_hit": True}])  # (E5 is MB's — not MA's)
    rc = {r["model"]: r for r in mf.models(t, LV, ph=ph)["rows"]}
    assert rc["MA"]["judge_cam"] == 1 and rc["MB"]["judge_cam"] == 0 and rc["MC"]["judge_cam"] == 0
    assert rc["MA"]["judge"] == rows["MA"]["judge"]  # (the comparable count includes the camera-marked one)


def test_the_model_picker_says_each_models_share_b_or_worse():
    """REVIEW S8-25 §3 나: per model — the share (%) of its bars graded B or worse (every equipment's, the period's · of `eqs`),
    read as the answer's bad_b (B + C of _share)."""
    a = _table({"E1": (3.0, 6, 10), "E2": (-8.0, 6, 10)}, model="MA")  # (E2's margin ≈ 86 → grade 2 = B)
    b = _table({"E1": (2.0, 6, 10)}, model="MB")
    t = pd.concat([a, b], ignore_index=True)
    rows = {r["model"]: r for r in mf.models(t, LV)["rows"]}
    assert rows["MA"]["bad_b"] == 50.0 and rows["MB"]["bad_b"] == 0.0
    # (the answer's own reading on the same bars: E2 alone all B or worse · E1 none)
    m = mf.margins(mf.select(t, "MA"), ["E1"], ["E2"])
    assert m["good"]["bad_b"] == 0.0 and m["low"]["bad_b"] == 100.0
    # (of `eqs` only: E1's bars — none B or worse in either model)
    assert [r["bad_b"] for r in mf.models(t, LV, eqs=["E1"])["rows"]] == [0.0, 0.0]
