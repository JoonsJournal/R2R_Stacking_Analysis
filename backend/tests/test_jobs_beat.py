"""검토 S7-70 §2: while 'bar 지수 계산' stays at 0 the line says what it does and for how long; no bar in the time — one log
line; the engine's own count (or the grouping step) takes the line back."""
import threading
import time

from app.jobs import _Beat


class _J:
    def __init__(self):
        self.lock = threading.Lock()
        self.stage, self.stage_n, self.current, self.logs = "compute", 0, "", []

    def log(self, level, msg, file=None):
        self.logs.append((level, msg))


def test_beat_says_what_and_how_long_then_lets_go():
    j = _J()
    with _Beat(j, every=0.02, first_bar_s=0.1) as b:
        b.doing("추가 대상 'x' 읽는 중")
        time.sleep(0.2)
        assert j.current.startswith("추가 대상 'x' 읽는 중 · 경과 ")
        assert len(j.logs) == 1 and j.logs[0][0] == "warn" and "첫 bar" in j.logs[0][1]
        j.stage_n, j.current = 3, "engine"          # the engine's count moved — its line stays
        time.sleep(0.08)
        assert j.current == "engine"
        j.stage, j.stage_n, j.current = "group", 0, "롤 추정"  # the grouping step — its line stays
        time.sleep(0.08)
        assert j.current == "롤 추정"
    assert len(j.logs) == 1                         # said once


def test_beat_stops_with_the_block():
    j = _J()
    with _Beat(j, every=0.02) as b:
        b.doing("a")
    j.current = "after"
    time.sleep(0.08)
    assert j.current == "after"
