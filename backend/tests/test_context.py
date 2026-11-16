"""PLAN K3 · K4 · K5 (common 2.10): the conclusion rule table on 12 input bundles (expected sentences); a weak signal
is never asserted; a flag is always said; an event planted on the same layer of several bars of a roll is
"recurring", on one bar it is not; the baseline needs 30 bars and equals a direct computation."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app import context as ctxmod
from app.conclude import conclude, conclude_roll, datum_fragments

SEG = lambda m, a, b, cls, d=2.0: {"metric": m, "k_start": a, "k_end": b, "class": cls, "delta_um": d, "slope_um_per_100": d}  # noqa: E731
BASE = {"tilt": {"name": "경사 (Tilt)", "ratio": 2.3}, "bow": {"name": "휨 (Bow)", "ratio": 1.1}}

CASES = [
    ("nothing", {}, {}, "특이점 없음 — 지수가 평소 범위"),
    ("grade drop", {"grade": {"changes": [{"layer": 212, "from": "B", "to": "C"}]}}, {}, "212층 B→C"),
    ("cause confirmed", {"cause": {"groups": {"group_trend": 7.3, "group_jitter": 2.0, "group_datum": 0.7}, "main_group": "group_trend"}}, {},
     "형상·추세 (Trend) 73 %"),
    ("cause weak", {"cause": {"groups": {"group_trend": 4.0, "group_jitter": 3.5, "group_datum": 2.5}, "main_group": "group_trend"}}, {},
     "형상·추세 (Trend) 40 % (가능성)"),
    ("trend", {"segments": [SEG("tilt_md", 120, 260, "up", 4.5), SEG("scale", 1, 300, "flat")]}, {}, "경사 MD (Tilt MD) 120~260층 ▲"),
    ("trend weak", {"segments": [SEG("twist", 40, 90, "weak_down", -1.0)]}, {}, "비틀림 (Twist) 40~90층 ▼ (가능성)"),
    ("baseline", {}, {"baseline": BASE}, "경사 (Tilt) 이 설비 평소의 2.3배"),
    ("recurring", {}, {"recurring": [{"layer": 187, "signal": "scale", "kind": "step", "n_bars": 12, "n_roll": 16, "share": 0.75}]},
     "187층 간격 (Scale) 계단 — 이 롤 12개 bar 에서 반복 (높이에 따른 원인 가능성)"),
    ("baseline small ratio", {}, {"baseline": {"tilt": {"name": "경사 (Tilt)", "ratio": 0.3}, "bow": {"name": "휨 (Bow)", "ratio": 0.1}}},
     "특이점 없음 — 지수가 평소 범위"),  # rc4: 0.3× · 0.1× stay on the index cards only
    ("baseline few", {}, {"baseline": {"tilt": {"name": "경사 (Tilt)", "ratio": 2.3, "few": True}}}, "경사 (Tilt) 이 설비 평소의 2.3배 (표본 적음, 참고)"),
    ("equipment common", {"cause": {"main_factor": "f_tilt"}, "grade": {"decisive_point": "FP3·L"}},
     {"equip_profile": {"factor": "f_tilt", "factor_name": "경사 (Tilt)", "camera": "FP3"}},
     "주 요인 경사 (Tilt) — 이 설비 공통 · 결정 카메라 FP3 — 이 설비 공통 (그 모서리 점검 후보)"),
    ("this bar alone", {"cause": {"main_factor": "f_bow"}}, {"equip_profile": {"factor": "f_tilt", "factor_name": "경사 (Tilt)", "camera": None}},
     "주 요인 휨 (Bow) — 이 bar 만의 것"),
    ("pause", {"uid": "u"}, {"stop": {"pause_before_min": 95.2, "restarted": False}}, "정지 95분 뒤 첫 bar"),
    ("change", {"uid": "u"}, {"change": {"hits": [{"index": "tilt", "name": "경사 (Tilt)", "this": False}]}}, "롤 변화점 직후 (경사)"),
    ("flag only", {}, {"flags": [{"key": "datum_uncertain", "text": "기준 불확실", "tone": "caution"}]},
     "특이점 없음 — 지수가 평소 범위 · 기준 불확실"),
    ("all", {"uid": "u", "grade": {"changes": [{"layer": 212, "from": "B", "to": "C"}]},
             "cause": {"groups": {"group_trend": 7.3, "group_jitter": 2.0, "group_datum": 0.7}, "main_group": "group_trend"},
             "segments": [SEG("tilt_md", 120, 260, "up", 4.5)]},
     {"baseline": BASE, "stop": {"pause_before_min": 95}, "equipment": [{"index": "tilt", "name": "경사 (Tilt)", "ratio": 1.8}],
      "flags": [{"key": "datum_uncertain", "text": "기준 불확실", "tone": "caution"}]},
     "212층 B→C · 형상·추세 (Trend) 73 % · 경사 MD (Tilt MD) 120~260층 ▲ · 경사 (Tilt) 이 설비 평소의 2.3배 · 정지 95분 뒤 첫 bar · 설비 공통: 경사 1.8배 · 기준 불확실"),
]


@pytest.mark.parametrize("name,bundle,ctx,want", CASES, ids=[c[0] for c in CASES])
def test_rule_table(name, bundle, ctx, want):
    r = conclude(bundle, ctx)
    assert r["text"] == want
    for f in r["fragments"]:
        if "가능성" in f["text"] and f["rule"] in ("R2", "R3"):
            assert f["tone"] == "weak"  # a weak signal is never asserted
    if ctx.get("flags"):
        assert r["fragments"][-1]["tone"] == "caution" and r["fragments"][-1]["link"] == {"panel": "datum"}


def _roll(n: int, events_of) -> pd.DataFrame:
    return pd.DataFrame({"uid": [f"b{i}" for i in range(n)]}), {f"b{i}": {"segments": [], "events": events_of(i)} for i in range(n)}


@pytest.mark.parametrize("planted,recurring", [(range(0, 6, 2), True), ([0], False)])
def test_recurring_layer(monkeypatch, planted, recurring):
    ev = lambda layer: {"layer": layer, "kind": "step", "signal": "scale"}  # noqa: E731
    roll, segs = _roll(6, lambda i: [ev(187 + (i % 3))] if i in planted else [ev(40)] if i == 5 else [])
    monkeypatch.setattr(ctxmod, "bar_segments", lambda u, key: segs[u])
    r = ctxmod._recurring(roll, "b0")
    assert bool(r) is recurring
    if recurring:
        assert r[0]["n_bars"] == 3 and r[0]["share"] == pytest.approx(0.5)


def test_baseline_two_levels_and_matches():
    rng = np.random.default_rng(3)
    v = rng.normal(0.02, 0.01, 40)
    valid = pd.DataFrame({"tilt_um_per_layer": v})
    me = pd.Series({"tilt_um_per_layer": 0.05})
    b = ctxmod._baseline(valid, me)["tilt"]
    assert b["median"] == pytest.approx(np.median(np.abs(v))) and b["ratio"] == pytest.approx(0.05 / np.median(np.abs(v)))
    assert b["percentile"] == pytest.approx((np.abs(v) <= 0.05).mean() * 100)
    assert b["few"] is False
    few = ctxmod._baseline(valid.iloc[:29], me)["tilt"]  # fix 24: 15 … 29 bars → shown faint ("참고")
    assert few["few"] is True and few["n"] == 29
    assert ctxmod._baseline(valid.iloc[:14], me) is None


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    yield from fx.__wrapped__(tmp_path_factory)


def test_api_context_and_conclusion(client):
    """K3 · K4 · K5 on the file dataset: a few bars → no baseline (< 30), the place in the roll, flags a list; the
    conclusion's fragments each with a rule and a link (or none), the text their join."""
    c, ds = client
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    u = bars[1]["uid"]
    ctx = c.get(f"/bars/u/{u}/context?dataset={ds}").json()
    assert ctx["baseline"] is None and ctx["equipment"] is None  # too few bars to say what is usual
    assert ctx["stop"]["n_in_roll"] >= 2 and 1 <= ctx["stop"]["position"] <= ctx["stop"]["n_in_roll"]
    assert isinstance(ctx["flags"], list) and all({"key", "text", "why"} <= set(f) for f in ctx["flags"])
    r = c.get(f"/bars/u/{u}/conclusion?dataset={ds}").json()
    assert r["fragments"] and r["text"] == " · ".join(f["text"] for f in r["fragments"])
    assert all(f["rule"].startswith("R") for f in r["fragments"])
    assert c.get(f"/bars/u/nope/context?dataset={ds}").status_code == 404


def test_roll_recurring_clusters(monkeypatch):
    """K3 for ③: events of the same signal and kind within ±5 layers in 3 of 6 bars of a roll = one recurring layer
    (its median); an event in one bar is not."""
    ev = lambda layer, sig="scale": {"layer": layer, "kind": "step", "signal": sig}  # noqa: E731
    bars = pd.DataFrame({"uid": [f"b{i}" for i in range(6)], "roll_id": "R1", "status": "valid", "bar_id": range(6),
                         "start_time": pd.date_range("2026-11-01", periods=6, freq="h"), "seg_no": 1})
    evs = {"b0": [ev(187)], "b1": [ev(189), ev(40, "twist")], "b2": [ev(186)], "b3": [], "b4": [], "b5": []}
    monkeypatch.setattr(ctxmod.store, "frame", lambda eq, p: bars, raising=False)
    monkeypatch.setattr(ctxmod, "bar_segments", lambda u, key: {"events": evs[u], "segments": []})
    r = ctxmod.roll_recurring("EQ", "P", ["R1"])
    assert len(r) == 1 and r[0]["layer"] == 187 and r[0]["n_bars"] == 3 and r[0]["from"] == 186 and r[0]["to"] == 189


def _rrow(n, le_c, ng=0):
    return {"grade_dist": {"n": n, "p_le_c": le_c}, "n_ng": ng}


def test_roll_rule_table():
    """G9 (D3 4장) L rules: the rolls' C-or-worse share against the equipment, the B-or-worse bars' main group
    (weak under 50 %), a recurring layer, the Datum move, NG; nothing → L0."""
    eq = {"grade_dist": {"p_le_c": 0.1}}
    r = conclude_roll([_rrow(10, 0.3), _rrow(10, 0.5)], eq, {"group_trend": 6, "group_jitter": 4}, [
        {"layer": 187, "signal": "scale", "kind": "step", "n_bars": 4, "n_roll": 10}], {"move": {"text": "Datum 이 Bar3 이후 이동", "bar": 2}})
    rules = [f["rule"] for f in r["fragments"]]
    assert rules == ["L1", "L2", "L3", "L4"]
    assert "C 이하 40 % (bar 20) — 설비 전체 10 % 의 4.0배" == r["fragments"][0]["text"]
    assert r["fragments"][1]["tone"] is None and "60 %" in r["fragments"][1]["text"]
    assert r["fragments"][2]["link"] == {"tab": "layers", "layer": 187}
    w = conclude_roll([_rrow(10, 0.1, ng=2)], eq, {"group_trend": 4, "group_jitter": 3, "group_datum": 3}, [], {"move": {"text": "", "bar": None}})
    assert [f["rule"] for f in w["fragments"]] == ["L1", "L2", "L5"] and w["fragments"][1]["tone"] == "weak" and "가능성" in w["fragments"][1]["text"]
    assert w["fragments"][0]["tone"] == "info" and "비슷" in w["fragments"][0]["text"]
    z = conclude_roll([_rrow(10, 0.1)], eq, {}, [], None)
    assert z["fragments"][0]["rule"] == "L0"


def test_datum_fragments_link_their_bars():
    parts = {"move": {"text": "m", "bar": 1}, "stability": {"text": "s", "bars": [2]}, "effect": {"text": "e", "rho": 0.4}}
    f = datum_fragments(parts, ["u0", "u1", "u2"])
    assert [x["rule"] for x in f] == ["D1", "D2", "D3"] and f[0]["link"] == {"bar": "u1"} and f[1]["link"] == {"bar": "u2"}
    assert f[2]["tone"] == "weak"
