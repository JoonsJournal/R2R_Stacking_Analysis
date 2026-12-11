"""U-204 차례 6 (걸음 0-b §4 · S7-181e §2): the time left from this server's own records — one function · the median of the
last jobs of a kind · no record: the fixed rate said '어림' · the estimate and the actual kept side by side · the rest corrected
by the first one's speed."""
from __future__ import annotations

import json

from app import eta, paths


def test_no_record_is_said_as_a_guess_then_the_records_rule(tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "config_dir", lambda: tmp_path)
    g = eta.eta("recompute", 27_749)
    assert g["basis"] == "어림" and g["n"] == 0 and 500 < g["s"] < 600
    for secs in (100.0, 120.0, 400.0):  # (the median, not the mean — one slow run does not swing it)
        eta.record("recompute", 10_000, secs, expected=g["s"])
    r = eta.eta("recompute", 20_000)
    assert r["basis"] == "기록" and r["n"] == 3 and r["s"] == 240.0
    kept = json.loads((tmp_path / "eta_records.json").read_text(encoding="utf-8"))
    assert kept[0]["expected"] == g["s"] and kept[0]["seconds"] == 100.0  # (the estimate and the actual side by side)
    assert eta.eta("rebuild", 1_000_000)["basis"] == "어림"  # (kinds apart)


def test_the_rest_corrected_by_the_first_ones_speed():
    assert eta.corrected([100.0, 50.0], first_estimate=10.0, first_actual=20.0) == [200.0, 100.0]
    assert eta.corrected([100.0], first_estimate=0.0, first_actual=5.0) == [100.0]
