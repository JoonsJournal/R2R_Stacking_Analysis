"""U-204 (걸음 0-b §9-2): the check of one data set — read only · the kinds of duplicates counted by the loads' own rule · what to do
· kept in health.json and not read again while the rows · rule · key are the same."""
from __future__ import annotations

import json
from datetime import datetime, timedelta

import pandas as pd

from app import align
from barshape import dataset

from test_dbrows_repeated import again, rows  # (the same made rows as the rule's own tests)


def _set(tmp_path, df: pd.DataFrame | None):
    from app import store as S
    S.save_keeping(dataset.empty("t", "stacker_fpvalue_v1", ds_id="abc"), tmp_path)
    p = tmp_path / "abc"
    if df is not None:
        df.to_parquet(p / "db_rows.parquet", index=False)
    return p


def test_the_kinds_are_counted_and_rebuild_is_chosen(tmp_path):
    clean = rows()
    b = again(clean, clean["bar_no"] == 2); b.loc[b["index"] >= 100_000, ["equip_id", "grade"]] = [9, "C"]
    p = _set(tmp_path, b)
    before = sorted(x.name for x in p.iterdir())
    h = align.check(p, key="k")
    assert h["dup"]["dup_b"] == 60 and h["dup"]["dup_a"] == 0 and h["rows_kept"] and h["todo"] == "rebuild" and "dup" in h["why"]
    assert sorted(x.name for x in p.iterdir()) == sorted([*before, "health.json"])  # (read only — the health file the one written)


def test_duplicates_already_dropped_by_todays_rule_are_not_to_fix(tmp_path):
    """The kept rows file holds the rows as received; when every DB load since the last rebuild went through today's rule the
    bars have no duplicates — counted (the report), not a reason (S7-182b · the align test: after a rebuild still 'rebuild')."""
    from app import dbrows
    clean = rows()
    b = again(clean, clean["bar_no"] == 2); b.loc[b["index"] >= 100_000, ["equip_id", "grade"]] = [9, "C"]
    p = _set(tmp_path, b)
    d = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    for ups, todo in (([{"source": "db", "rule": 1}], "rebuild"),
                      ([{"source": "db"}, {"source": "db", "rebuild": True, "rule": dbrows.RULE}], "none"),
                      ([{"source": "db", "rebuild": True, "rule": dbrows.RULE}, {"source": "db", "rule": dbrows.RULE - 1}], "rebuild")):
        (p / "dataset.json").write_text(json.dumps({**d, "uploads": ups}), encoding="utf-8")
        h = align.check(p, key=d.get("cache_key"), again=True)
        assert h["todo"] == todo and ("dup" in h["why"]) == (todo == "rebuild") and h["dup"]["dup_b"] == 60, (ups, h["todo"], h["why"])


def test_kept_until_the_rows_change(tmp_path, monkeypatch):
    p = _set(tmp_path, rows())
    h1 = align.check(p, key="k")
    assert h1["todo"] in ("none", "recompute") and h1["dup"]["dup_a"] == 0
    calls = []
    monkeypatch.setattr(align, "duplicates", lambda *a, **k: calls.append(1) or h1["dup"])
    align.check(p, key="k")
    assert not calls  # (the same stamp — not read again)
    again(rows(), rows()["bar_no"] == 1).to_parquet(p / "db_rows.parquet", index=False)
    align.check(p, key="k")
    assert calls  # (the rows file changed)


def test_no_rows_kept_cannot_rebuild(tmp_path):
    p = _set(tmp_path, None)
    d = json.loads((p / "dataset.json").read_text(encoding="utf-8")); d["needs_reload"] = True
    (p / "dataset.json").write_text(json.dumps(d), encoding="utf-8")
    h = align.check(p, key="k")
    assert h["rows_kept"] is False and h["todo"] == "reload" and "pre_rc5" in h["why"]  # (S7-188 §2-3: no rows to rebuild from — loaded anew, not 'indices only')


def test_a_rebuild_clears_the_old_loads_dummy_mark():
    """After [받은 행부터 다시 만들기] every earlier load's rows went through today's dummy split — the mark (U-133) goes; a load
    after the rebuild without the split would mark it again."""
    from app.jobs import DUMMY_FROM, dummy_reload
    old = {"source": "db", "filter": {"to": DUMMY_FROM}}
    assert dummy_reload({"uploads": [old]})
    assert not dummy_reload({"uploads": [old, {"source": "db", "rebuild": True, "dummy_split": 1, "filter": {"to": DUMMY_FROM}}]})
    assert dummy_reload({"uploads": [old, {"source": "db", "rebuild": True, "dummy_split": 1}, old]})


def test_a_stopped_check_writes_nothing(tmp_path):
    """S7-182a §2: the check stops between equipments (the job's [그만두기] raises from the progress) — no health file half made."""
    from app.compjobs import Cancelled
    p = _set(tmp_path, rows())
    seen = []

    def stop(i, n):
        seen.append((i, n))
        raise Cancelled()
    try:
        align.check(p, key="k", progress=stop)
        raise AssertionError("not stopped")
    except Cancelled:
        pass
    assert seen == [(1, seen[0][1])] and not (p / "health.json").exists()
