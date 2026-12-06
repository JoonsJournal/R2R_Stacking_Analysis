"""7-나 걸음 1 (S7_rc6_걸음0_7나 §1): the seven context names — read only · the forms when missing (with what makes them) ·
none · later; the cause answer only peeked (never started)."""
from __future__ import annotations

from app import ctx


def _g(**kw):
    base = dict(ledger=lambda: {}, states=lambda e, r: None, norm=lambda u: None, cause_peek=lambda e, r: None)
    base.update(kw)
    return ctx.gather(kw.pop("eq", "EQ1"), "M1", kw.pop("rolls", ["R1", "R2"]), kw.pop("bar", "u1"), **{k: base[k] for k in ("ledger", "states", "norm", "cause_peek")})


def test_seven_names_in_order_and_missing_forms():
    out = _g()
    assert tuple(out) == ctx.NAMES
    assert out["eq"] == {"state": "missing", "why": "원인 분석 전", "act": "cause"}
    assert out["roll"] == {"state": "missing", "why": "설비 분석 전", "act": "l1"}
    assert out["bar"]["state"] == "missing" and out["bar"]["act"] == "l1"
    assert out["span"] == {"state": "missing", "why": "원인 분석 전", "act": "cause"}
    assert all(out[k]["state"] == "later" for k in ("model", "band", "action"))


def test_read_when_made():
    led = {"EQ1": {"verdict": "사행 문제", "side": "process", "pct": 62, "keys": ["sway"], "product": "M1", "rolls": ["R1", "R2"], "at": "2026-12-06T14:20:00", "excluded": False}}
    st = {"R1": {"sway": "hit", "settle": "none"}, "R2": {"sway": "none", "settle": "none"}}
    res = {"families": [{"key": "sway", "candidates": [{"x": 1}], "verdict": "문제", "ridge_x": [[100, 300]], "period_layers": 38},
                        {"key": "settle", "candidates": [], "verdict": "없음", "settled_at": 7}]}
    calls = []
    out = _g(ledger=lambda: led, states=lambda e, r: st, norm=lambda u: {"found": True, "indices": {}}, cause_peek=lambda e, r: calls.append(r) or res)
    assert out["eq"]["state"] == "ready" and out["eq"]["data"]["verdict"] == "사행 문제" and "excluded" not in out["eq"]["data"]
    assert out["roll"]["state"] == "ready" and out["roll"]["data"]["marked"] == {"R1": ["sway"], "R2": []}
    assert out["bar"]["state"] == "ready"
    assert out["span"]["state"] == "ready" and out["span"]["data"][0] == {"ph": "sway", "verdict": "문제", "ridge_x": [[100, 300]], "period": 38}
    assert out["span"]["data"][1]["bars"] == [1, 7] and calls == [["R1", "R2"]]


def test_none_and_pending():
    out = _g(states=lambda e, r: {"R1": {"sway": "none"}, "R2": {"sway": "unseen"}})
    assert out["roll"] == {"state": "none", "data": {"states": {"R1": {"sway": "none"}, "R2": {"sway": "unseen"}}, "marked": {"R1": [], "R2": []}}, "why": "표지 없음"}
    pend = _g(states=lambda e, r: {"R1": {"sway": "pending"}})
    assert pend["roll"]["state"] == "missing"
    empty = ctx.gather(None, None, [], None, ledger=lambda: {}, states=lambda e, r: None, norm=lambda u: None, cause_peek=lambda e, r: None)
    assert all(empty[k]["state"] in ("none", "later") for k in ctx.NAMES)


def test_the_cause_key_is_the_memo_key():
    # (ctx.span peeks _cause's memo — the same key or it never finds the answer)
    import inspect
    from app import main
    src = inspect.getsource(main._cause)
    assert "store.memo(_cause_key(eq, rl, ex, cfg), make)" in src
