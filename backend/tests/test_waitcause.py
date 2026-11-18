"""DB wait causes (PLAN E5a, 5.11): the table of phase × ping × rate → cause, the lamps and the wording."""

from __future__ import annotations

import pytest

from barshape.dbsource import waitcause as wc

USUAL = {"ping_ms": 15.0, "first_row_s": 2.0, "rows_per_s": 50_000.0, "login_ms": 150.0}
OK_PING = {"ok": True, "rtt_ms": 14.0}


@pytest.mark.parametrize("phase,waited,ping,rate,code", [
    ("first_row", 3.0, OK_PING, None, None),  # 1.5 × the usual: not long
    ("first_row", 18.0, OK_PING, None, "db_busy"),
    ("first_row", 7.0, OK_PING, None, "db_busy"),  # ≥ 3 × the usual 2 s
    ("first_row", 18.0, {"ok": True, "rtt_ms": 90.0}, None, "server_busy"),  # ping 6 × the usual, below 200 ms
    ("first_row", 18.0, {"ok": True, "rtt_ms": 320.0}, None, "network"),
    ("first_row", 18.0, None, None, "db_busy"),  # no ping yet
    ("first_row", 18.0, {"ok": False, "rtt_ms": None}, None, "disconnected"),
    ("receive", 12.0, OK_PING, 5_000.0, "transfer"),  # 10 % of the usual rate
    ("receive", 12.0, OK_PING, 40_000.0, None),
    ("receive", 12.0, {"ok": True, "rtt_ms": 400.0}, 5_000.0, "network"),
    ("connect", 11.0, None, None, "connect"),
    ("connect", 0.3, None, None, None),
])
def test_cause_table(phase, waited, ping, rate, code):
    r = wc.classify(phase, waited, ping, USUAL, rate=rate)
    assert (r or {}).get("code") == code, r
    if r:
        assert r["title"] == wc.TITLES[code]
        assert "가능성이 큼" in r["text"]


def test_texts_carry_the_numbers():
    r = wc.classify("first_row", 18.0, OK_PING, USUAL)
    assert r["text"] == ("DB 가 조회를 처리하는 중 — 평소의 9배, 18초째(평소 2.0초). 네트워크 정상(핑 14 ms, 평소 15) → "
                         "DB 서버 부하나 무거운 조회일 가능성이 큼")
    assert r["lights"] == {"network": "ok", "db": "slow", "transfer": "idle"}
    d = wc.classify("first_row", 30.0, {"ok": False, "rtt_ms": None}, USUAL, retry=1)
    assert d["text"].endswith("연결이 끊겼을 가능성이 큼 · 재연결 1/3") and d["lights"]["network"] == "bad"


def test_without_usual_values_the_fixed_ten_seconds_apply():
    assert wc.classify("first_row", 9.0, OK_PING, {}) is None
    assert wc.classify("first_row", 10.0, OK_PING, {})["code"] == "db_busy"


def test_no_rows_in_a_recent_period_is_lag():
    assert wc.classify("done", 0, None, USUAL, rows=0, recent=True)["code"] == "lag"
    assert wc.classify("done", 0, None, USUAL, rows=0, recent=False) is None


def test_moving_median():
    vals: list = []
    for v in (1, 9, 2, 8, 3):
        vals, med = wc.median_push(vals, v)
    assert med == 3 and len(vals) == 5
    for v in range(30):
        vals, med = wc.median_push(vals, 100)
    assert len(vals) == 15 and med == 100
