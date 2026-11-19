"""② roll bar marks (app/aggregate.bar_marks): bar ticks in seconds from the roll start, restarts inside a
bar, and pauses over 15 min as gaps."""

from __future__ import annotations

import pandas as pd

from app.aggregate import GAP_MARK_S, bar_marks


def _seg(h, seg_no, a, b):
    return {"equip_id": "EQ1", "product": "M1", "roll_id": "R1@x", "content_hash": h, "seg_no": seg_no,
            "start_time": f"2026-11-05T{a}", "end_time": f"2026-11-05T{b}"}


def test_bars_restarts_and_gaps():
    df = pd.DataFrame([
        _seg("A", 1, "08:00:00", "08:10:00"),
        _seg("B", 1, "08:12:00", "08:20:00"), _seg("B", 2, "08:21:00", "08:40:00"),  # restarted at 08:21
        _seg("C", 1, "08:55:01", "09:30:00"),  # 15 min 1 s after B → a gap
        _seg("D", 1, "09:45:00", "10:00:00"),  # exactly 15 min after C → no gap
    ])
    m = bar_marks(df)[("EQ1", "M1", "R1@x")]
    assert m["bars"] == [[0, 600], [720, 2400, [1260]], [3301, 5400], [6300, 7200]]
    assert m["gaps"] == [[2400, 3301]]
    assert 3301 - 2400 == GAP_MARK_S + 1


def test_no_times_no_marks():
    df = pd.DataFrame([{**_seg("A", 1, "08:00:00", "08:10:00"), "start_time": None, "end_time": None}])
    assert bar_marks(df) == {} and bar_marks(df.iloc[0:0]) == {}
