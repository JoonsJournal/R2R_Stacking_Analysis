"""7단계 차례 1 걸음 2 — the map's answer and its name (S7_차례1_걸음0 §4 · §1-5): the name carries the target's key
(the filter's equipment · models · period — the server makes it) and the L1 stamp; a / b counts the target's rolls (not
the data set's); the set stamp moves every 20 new rows or at a job's end — not on every write (no flicker every 2 s)."""
from __future__ import annotations

from test_eqview_maps import PLAN, tables

from app.eqview import api, job


def test_the_name_and_a_over_b_of_the_target():
    first = next(x["roll"] for x in PLAN["rolls"] if x["eq"] == "EQ03" and x["model"] == "M04")
    rolls, rows = tables(drop={first})
    a = api.answer(rolls, rows, "B", "jig", ["EQ03"], ["M04"], None, None, "F", "S", "running")
    n = PLAN["cells"]["EQ03|M04"]
    assert a["l1"]["total"] == n and a["l1"]["done"] == n - 1 and a["l1"]["state"] == "running"
    assert a["name"]["target"] not in ("all", "") and a["name"]["stamp"] == {"l1": f"F#{n - 1}", "set": "S"}
    assert set(a["map"]["cells"]) == {"EQ03|M04"} and a["map"]["cells"]["EQ03|M04"]["state"] == "pending"
    whole = api.answer(rolls, rows, "A", None, None, None, None, None, "F", "S", "running")
    assert whole["name"]["target"] == "all" and whole["l1"]["total"] == len(rolls) - sum(max(0, v - 30) for v in PLAN["cells"].values())
    assert whole["l1"]["capped"]  # (a cell of 33)


def test_an_unknown_phenomenon_is_refused():
    rolls, rows = tables()
    try:
        api.answer(rolls, rows, "B", "nope", None, None, None, None, "F", "S", "done")
    except ValueError:
        return
    raise AssertionError("not refused")


def test_the_set_stamp_moves_by_twenty_or_at_the_end():
    job._moved.update(n=0, at=0)
    for k in (5, 10, 19):
        job._wrote(k)
    assert job.moved() == 0
    job._wrote(20)
    assert job.moved() == 1
    job._wrote(25)
    assert job.moved() == 1
    job._wrote(27, end=True)
    assert job.moved() == 2


def test_the_roll_table_and_counts_are_kept_until_something_moves(tmp_path, monkeypatch):
    """Step 3-1: the roll table (0.66 s) and the counts (0.88 s) are made once per data set version · file stamp · moved()
    · file time — not on every question."""
    import types

    from app.eqview import phenom
    rolls, rows = tables()
    made = {"rolls": 0, "read": 0}

    def fake_table(bf):
        made["rolls"] += 1
        return rolls

    def fake_read(p, st):
        made["read"] += 1
        return rows
    monkeypatch.setattr(job, "store", types.SimpleNamespace(key="v1", bf=None))
    monkeypatch.setattr(job, "ds_id", lambda: "ds")
    monkeypatch.setattr(phenom, "roll_table", fake_table)
    monkeypatch.setattr(phenom, "read", fake_read)
    job._memo.clear()
    job._moved.update(n=0, at=0)
    a = job._counts(tmp_path, "S")
    assert job._counts(tmp_path, "S") == a and made == {"rolls": 1, "read": 1}
    job._wrote(0, end=True)  # (rows came — the stamp moved)
    job._counts(tmp_path, "S")
    assert made == {"rolls": 1, "read": 2}
    job.store.key = "v2"  # (a new data set version)
    job._counts(tmp_path, "S")
    assert made == {"rolls": 2, "read": 3}


def test_the_split_piece_of_map_b():
    """piece=split: the split's words for the target's read rolls; the same answer gives the same intervals; map A refuses."""
    rolls, rows = tables()
    a = api.answer(rolls, rows, "B", "settle", None, None, None, None, "F", "S", "done", "split")
    b = api.answer(rolls, rows, "B", "settle", None, None, None, None, "F", "S", "done", "split")
    assert a["split"]["rows"]["EQ01"]["word"] == "eq_only" and a["split"] == b["split"] and a["name"]["piece"] == "split"
    cells = api.split_cells(rolls, rows, "settle")
    assert sum(len(v) for v in cells.values()) == len(rows)
    try:
        api.answer(rolls, rows, "A", None, None, None, None, None, "F", "S", "done", "split")
    except ValueError:
        return
    raise AssertionError("map A gave a split")
