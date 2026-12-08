"""7-나 걸음 1 (S7_rc6_걸음0_7나 §1 · 검토 S7-125): the seven context names — read only · the forms when missing (with what makes
them) · none · later; another model's verdict kept with its tag; the places per roll from the newest answer holding that roll
(never started); a new cause answer moves the context stamp."""
from __future__ import annotations

from app import ctx


def _g(eq="EQ1", product="M1", rolls=("R1", "R2"), bar="u1", **kw):
    r = dict(ledger=lambda: {}, states=lambda e, x: None, norm=lambda u: None, answer_for=lambda e, x: None)
    r.update(kw)
    return ctx.gather(eq, product, list(rolls), bar, **r)


def test_seven_names_in_order_and_missing_forms():
    out = _g()
    assert tuple(out) == ctx.NAMES
    assert out["eq"] == {"state": "missing", "why": "원인 분석 전", "act": "cause"}
    assert out["roll"] == {"state": "missing", "why": "설비 분석 전", "act": "l1"}
    assert out["bar"]["state"] == "missing" and out["bar"]["act"] == "l1"
    assert out["span"] == {"state": "missing", "why": "원인 분석 전", "act": "cause"}
    assert out["model"]["state"] == "later"
    assert out["action"] == {"state": "none", "data": {"all": 0}, "why": "조치 기록 없음"}  # (R7: no record)
    assert out["band"] == {"state": "none", "data": {"rolls": 0, "of": 0}, "why": "같은 설비 × 모델의 롤이 모자람(0)"}  # (R3: no other roll kept)


LED = {"EQ1": {"verdict": "사행 문제", "side": "process", "pct": 62, "keys": ["sway"], "product": "M1", "rolls": ["R1", "R2"], "at": "2026-12-06T14:20:00", "excluded": False}}
RES = {"families": [{"key": "sway", "candidates": [{"x": 1}], "verdict": "문제", "ridge_x": [[100, 300], [50]], "period_layers": 38},
                    {"key": "settle", "candidates": [], "verdict": "없음", "settled_at": [7, None]},
                    {"key": "radius", "candidates": [], "verdict": "없음"}]}


def test_read_when_made():
    st = {"R1": {"sway": "hit", "settle": "none"}, "R2": {"sway": "none", "settle": "none"}}
    out = _g(ledger=lambda: LED, states=lambda e, r: st, norm=lambda u: {"found": True}, answer_for=lambda e, r: (RES, ["R1", "R2"].index(r), ["R1", "R2"]))
    assert out["eq"]["state"] == "ready" and out["eq"]["data"]["verdict"] == "사행 문제" and "excluded" not in out["eq"]["data"] and "other_model" not in out["eq"]["data"]
    assert out["roll"]["state"] == "ready" and out["roll"]["data"]["marked"] == {"R1": ["sway"], "R2": []}
    assert out["bar"]["state"] == "ready"
    sp = out["span"]
    assert sp["state"] == "ready" and sp["data"]["n"] == 2 and sp["data"]["of"] == 2
    r1 = sp["data"]["rolls"]["R1"]["places"]
    assert r1[0] == {"ph": "sway", "verdict": "문제", "ridge_x": [100, 300], "period": 38}
    assert r1[1]["bars"] == [1, 7] and r1[2] == {"ph": "radius", "verdict": "없음", "whole_roll": True, "together": True}
    r2 = sp["data"]["rolls"]["R2"]["places"]
    assert [p["ph"] for p in r2] == ["sway", "radius"] and r2[0]["ridge_x"] == [50]  # (R2 has no settled_at — no settle place)


def test_another_models_verdict_is_kept_with_its_tag():
    out = _g(product="M2", ledger=lambda: LED)
    assert out["eq"]["state"] == "ready" and out["eq"]["data"]["other_model"] == "M1"


def test_places_per_roll_n_of_m():
    out = _g(rolls=("R1", "R2", "R3"), answer_for=lambda e, r: (RES, 0, ["R1", "R9"]) if r == "R1" else None)
    sp = out["span"]["data"]
    assert sp["n"] == 1 and sp["of"] == 3 and sp["rolls"]["R2"] is None and sp["rolls"]["R1"]["with"] == ["R1", "R9"]


def test_none_and_pending():
    out = _g(states=lambda e, r: {"R1": {"sway": "none"}, "R2": {"sway": "unseen"}})
    assert out["roll"]["state"] == "none" and out["roll"]["why"] == "표지 없음"
    assert _g(states=lambda e, r: {"R1": {"sway": "pending"}})["roll"]["state"] == "missing"
    empty = ctx.gather(None, None, [], None, ledger=lambda: {}, states=lambda e, r: None, norm=lambda u: None, answer_for=lambda e, r: None)
    assert all(empty[k]["state"] in ("none", "later") for k in ctx.NAMES)  # (band · action: none without a roll)


def test_a_new_cause_answer_moves_the_context_stamp():
    import inspect
    from app import main
    src = inspect.getsource(main._cause)
    assert "store.memo(key, make)" in src and "_CAUSE_MADE[\"n\"] += 1" in src
    assert "_CAUSE_MADE['n']" in inspect.getsource(main._set_stamps)


def test_the_windows_model_verdict_first_then_the_equipments_with_its_tag():
    led = {"EQ1": {"verdict": "자리 잡기", "product": "M2", "keys": ["settle"], "at": "t2"}}
    ms = {"EQ1|M1": {"verdict": "사행 문제", "product": "M1", "keys": ["sway"], "at": "t1"}, "EQ1|M2": led["EQ1"]}
    m1 = _g(product="M1", ledger=lambda: led, models=lambda: ms)["eq"]["data"]
    assert m1["verdict"] == "사행 문제" and "other_model" not in m1
    m3 = _g(product="M3", ledger=lambda: led, models=lambda: ms)["eq"]["data"]
    assert m3["verdict"] == "자리 잡기" and m3["other_model"] == "M2"


def _ser(g, d=None):
    """A roll trend series of one mode row and one camera signal — the bars' g (and d)."""
    d = d if d is not None else g
    return {"uids": [f"u{i}" for i in range(len(g))], "rows": {"Tx": {"g": g, "d": d}}, "cams": {"FP1 X": {"g": g, "d": d}}, "rho": [None] + g[1:], "jitter": g, "parity": g}


def test_band_from_the_other_rolls_the_middle_and_the_two_widths():
    """R3 (검토 S7-148 §2-2): the other rolls' bars pooled — numpy linear quantiles (as lib/box) · under three rolls: none, said."""
    from app.ctxband import bands
    three = [_ser([1.0, 2.0, 3.0]), _ser([4.0, 5.0, None]), _ser([6.0, 7.0, 8.0, 9.0, 10.0])]
    out = _g(band=lambda e, p, r: (three, 4))
    b = out["band"]
    assert b["state"] == "ready" and b["data"]["rolls"] == 3 and b["data"]["of"] == 4 and b["data"]["bars"] == 11
    tx = b["data"]["rows"]["Tx"]["g"]
    assert [tx[k] for k in ("q05", "q25", "q50", "q75", "q95", "n")] == [1.45, 3.25, 5.5, 7.75, 9.55, 10]  # (1 ~ 10 — lib/box.test's numbers)
    assert b["data"]["cams"]["FP1 X"]["d"]["q50"] == 5.5 and b["data"]["misc"]["rho"]["n"] == 7
    assert bands([])["rows"] == {} and _g(band=lambda e, p, r: (three[:2], 2))["band"]["why"] == "같은 설비 × 모델의 롤이 모자람(2)"
    assert _g(product=None, band=lambda e, p, r: (three, 3))["band"]["state"] == "none"  # (no model: no band)


def test_action_the_records_between_the_rolls():
    """R7: a record between two drawn rolls — the rolls before (ended before it) and after; before the first or after the last
    roll: not between; a roll running across it is in neither side."""
    T = {"R1": ("2026-11-01T08:00", "2026-11-02T08:00"), "R2": ("2026-11-03T08:00", "2026-11-04T08:00"), "R3": ("2026-11-05T08:00", "2026-11-06T08:00")}
    recs = [{"id": "a", "at": "2026-11-02T20:00", "kind": "유지보수", "memo": "롤러 교체"}, {"id": "b", "at": "2026-10-30T00:00", "kind": "기타", "memo": ""},
            {"id": "c", "at": "2026-11-03T12:00", "kind": "카메라 조정", "memo": ""}]
    out = _g(rolls=("R1", "R2", "R3"), action=lambda e, r: (recs, T))["action"]
    assert out["state"] == "ready" and out["data"]["all"] == 3
    a, c = out["data"]["records"]
    assert (a["id"], a["before"], a["after"], a["memo"]) == ("a", ["R1"], ["R2", "R3"], "롤러 교체")
    assert (c["id"], c["before"], c["after"]) == ("c", ["R1"], ["R3"])  # (R2 runs across it)
    assert _g(rolls=("R1",), action=lambda e, r: (recs, {"R1": T["R1"]}))["action"]["why"] == "조치 기록 없음"
