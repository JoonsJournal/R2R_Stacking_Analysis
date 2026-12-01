"""RC8 묶음 C (RC8_REVIEW 1.5 · E1 ~ E4 · 현장 A2): the long calculations as server jobs — stages, n of total, the time left,
a cancel that stops the server's work between steps, the same question finding the running job."""
from __future__ import annotations

import time

import pytest

from app import compjobs


def test_stages_fraction_and_a_cancel_between_steps():
    seen = []

    def work(job):
        job.enter("a", 1)
        job.step(1)
        job.enter("b", 50)
        for i in range(50):
            time.sleep(0.02)
            job.step(i + 1)
            seen.append(i)
    j = compjobs.start("test", f"t-cancel-{time.time()}", [("a", "하나"), ("b", "둘")], work)
    while j.stage != "b" or j.n < 5:
        time.sleep(0.01)
    snap = j.snapshot()
    assert snap["status"] == "running" and snap["stages"][0]["state"] == "done" and snap["stages"][1]["state"] == "running"
    assert 0.5 < snap["fraction"] < 1 and snap["stages"][1]["total"] == 50
    pub = j.public()  # (F4: the 2판's shape carries them too — the frame draws a meter and the stages after the first poll)
    assert [x["label"] for x in pub["stages"]] == ["하나", "둘"] and pub["stages"][1]["state"] == "running"
    assert 0.5 < pub["fraction"] < 1 and pub["elapsedS"] > 0
    compjobs.cancel(j.id)
    compjobs.wait(j, 5)
    assert j.status == "cancelled"
    assert len(seen) < 50  # (stopped on the server, not only on the screen — E4)


def test_the_same_question_finds_the_running_job_and_a_failure_is_said():
    key = f"t-same-{time.time()}"

    def slow(job):
        job.enter("a", 3)
        for i in range(3):
            time.sleep(0.05)
            job.step(i + 1)
    a = compjobs.start("test", key, [("a", "하나")], slow)
    b = compjobs.start("test", key, [("a", "하나")], slow)
    assert a.id == b.id  # (a screen left and come back to — 현장 A2)
    compjobs.wait(a, 5)
    assert a.status == "done" and a.snapshot()["fraction"] == 1.0
    assert compjobs.start("test", key, [("a", "하나")], slow).id == a.id  # (done and kept)

    def bad(job):
        job.enter("a", 1)
        raise ValueError("나쁨")
    f = compjobs.wait(compjobs.start("test", f"t-bad-{time.time()}", [("a", "하나")], bad), 5)
    assert f.status == "failed" and "나쁨" in f.error


@pytest.fixture(scope="module")
def client_fx(tmp_path_factory):
    from test_decisive import client as fx
    yield from fx.__wrapped__(tmp_path_factory)


def _until(c, jid, ds, s=60):
    t0 = time.time()
    while time.time() - t0 < s:
        snap = c.get(f"/jobs/{jid}?dataset={ds}").json()
        if snap["status"] != "running":
            return snap
        time.sleep(0.05)
    raise AssertionError("the job did not end")


def test_prepare_then_the_answer_at_once(client_fx):
    c, ds = client_fx
    rolls = sorted({b["roll_id"] for b in c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]})
    snap = c.post(f"/jobs/prepare?what=cause&eq=EQA&rolls={','.join(rolls)}&dataset={ds}").json()
    assert [s["key"] for s in snap["stages"]] == ["heavy", "final"]
    done = _until(c, snap["job_id"], ds)
    assert done["status"] == "done" and done["stages"][0]["state"] == "done"
    t0 = time.time()
    assert c.get(f"/equipments/EQA/cause?rolls={','.join(rolls)}&dataset={ds}").status_code == 200
    assert time.time() - t0 < 2.0  # (kept by the job)
    assert c.post(f"/jobs/prepare?what=nope&eq=EQA&rolls=x&dataset={ds}").status_code == 422
    assert c.get(f"/jobs/nope?dataset={ds}").status_code == 404


def test_more_and_xlsx_jobs(client_fx):
    c, ds = client_fx
    snap = c.post(f"/jobs/more?n=5&dataset={ds}").json()
    done = _until(c, snap["job_id"], ds)
    assert done["status"] == "done" and done["stages"][1]["key"] == "rolls"
    q = _until(c, c.post(f"/jobs/xlsx/quality?dataset={ds}").json()["job_id"], ds)
    assert q["status"] == "done" and q["has_file"]
    r = c.get(f"/jobs/{q['job_id']}/file?dataset={ds}")
    assert r.status_code == 200 and r.content[:2] == b"PK" and "quality_report" in r.headers["content-disposition"]
    assert c.get(f"/jobs?kind=more&dataset={ds}").status_code == 200


def test_more_again_after_one_finished_makes_more(client_fx):
    """RC8 5장: [더 계산] pressed again after one finished starts a new job (the finished one was given back for 10 min —
    nothing more was made); the same question to prepare still finds the kept one."""
    c, ds = client_fx
    a = _until(c, c.post(f"/jobs/more?n=1&dataset={ds}").json()["job_id"], ds)
    b = c.post(f"/jobs/more?n=1&dataset={ds}").json()
    assert a["status"] == "done" and b["job_id"] != a["job_id"]
    _until(c, b["job_id"], ds)


def test_the_summary_only_reads_rows_and_a_job_makes_the_missing(client_fx):
    """RC8 R6-1: the summary reads the kept rows only and says how many are missing; /jobs/rows makes them (n of total)."""
    c, ds = client_fx
    _until(c, c.post(f"/jobs/more?n=3&dataset={ds}").json()["job_id"], ds)
    from app.rolltrend import summary
    from app.store import store
    with store.using(store.get(ds)):  # (scoped: a select would stay for the later tests of this thread)
        for p in list(summary.heavy._dir().glob("*.row*.json")):  # (as after an update: no row kept)
            p.unlink()
    s = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()
    assert s["rolls"]["rows_missing"] == s["rolls"]["made"] > 0 and s["rolls"]["analysed"] == 0
    done = _until(c, c.post(f"/jobs/rows?dataset={ds}").json()["job_id"], ds)
    assert done["status"] == "done" and done["stages"][1]["key"] == "rows"
    s2 = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()
    assert s2["rolls"]["rows_missing"] == 0 and s2["rolls"]["analysed"] + s2["rolls"]["too_few"] == s2["rolls"]["made"]


def test_running_jobs_are_this_datasets(client_fx):
    """RC8 R6-4: GET /jobs?kind= lists only the jobs of the dataset asked for."""
    import threading
    c, ds = client_fx
    gate = threading.Event()
    j = compjobs.start("more", "more|another-dataset-state", [("rolls", "x")], lambda job: gate.wait(5))
    try:
        assert all(x["job_id"] != j.id for x in c.get(f"/jobs?kind=more&dataset={ds}").json())
    finally:
        gate.set()
        compjobs.wait(j, 5)


def test_the_compare_job_makes_one_table_per_value_and_leaves_the_settings(client_fx):
    """RC8 U-35: /jobs/rows-compare?pcts=1,2,3 — one stage per value, a table of shares per value, the settings unchanged
    (the summary afterwards is the one of the current value); a bad value is refused."""
    c, ds = client_fx
    _until(c, c.post(f"/jobs/more?n=3&dataset={ds}").json()["job_id"], ds)
    before = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()
    done = _until(c, c.post(f"/jobs/rows-compare?pcts=1,2,3&dataset={ds}").json()["job_id"], ds)
    assert done["status"] == "done" and [x["key"] for x in done["stages"]] == ["p0", "p1", "p2"]
    t = done["result"]["table"]
    assert set(t) == {"1", "2", "3"} and all({"effect_levels", "outlier_any", "reset", "reset_why", "near_threshold"} <= set(v) for v in t.values())
    after = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()
    assert after["settings"] == before["settings"] and after["rolls"]["rows_missing"] == 0
    assert c.post(f"/jobs/rows-compare?pcts=0,2&dataset={ds}").status_code == 422


def test_a_page_that_goes_is_let_go_after_the_grace_a_reload_keeps_the_job(monkeypatch):
    """Review S5-17 §2: pagehide says leave with a grace — asked again within it (a reload) the job goes on; not asked
    again (the window closed) it stops after the grace. Without the grace both would stop at once."""
    monkeypatch.setattr(compjobs, "LEAVE_GRACE", 0.3)

    def work(job):
        job.enter("a", 100)
        for i in range(100):
            if job.cancel_ev.is_set():
                return
            time.sleep(0.02)
            job.step(i + 1)
    j = compjobs.start("test", f"t-grace-{time.time()}", [("a", "하나")], work)
    compjobs.attach(j, "w1")
    compjobs.leave(j.id, "w1", grace=True)
    time.sleep(0.1)
    compjobs.attach(j, "w1")  # (the reload asks again)
    time.sleep(0.4)
    assert j.status == "running"
    compjobs.leave(j.id, "w1", grace=True)  # (now the window closes)
    time.sleep(0.15)
    assert j.status == "running"  # (within the grace)
    time.sleep(0.4)
    compjobs.wait(j, 3)
    assert j.status == "cancelled" and j.why == "left"


def _sheet_names(body: bytes) -> list[str]:
    import io
    import re
    import zipfile
    with zipfile.ZipFile(io.BytesIO(body)) as z:
        return re.findall(r'<sheet [^>]*name="([^"]+)"', z.read("xl/workbook.xml").decode("utf-8"))


def test_the_2pan_quality_report_adds_four_sheets_after_rc8s(client_fx):
    """7단계 차례 8 걸음 2 (검토 S7-55 §2): extra=1 — rc8's 설비 · 롤 · bar, then 현상 지도 · 설비 순위 · 실험 후보 · 조건 (a stage
    of its own); without it the file is rc8's three sheets."""
    c, ds = client_fx
    q = _until(c, c.post(f"/jobs/xlsx/quality?extra=1&dataset={ds}").json()["job_id"], ds)
    assert q["status"] == "done" and [s["key"] for s in q["stages"]] == ["grades", "eqs", "more", "write"]
    assert _sheet_names(c.get(f"/jobs/{q['job_id']}/file?dataset={ds}").content) == ["설비", "롤", "bar", "현상 지도", "설비 순위", "실험 후보", "조건"]
    o = _until(c, c.post(f"/jobs/xlsx/quality?dataset={ds}").json()["job_id"], ds)
    assert _sheet_names(c.get(f"/jobs/{o['job_id']}/file?dataset={ds}").content) == ["설비", "롤", "bar"]


def test_the_rank_and_map_sheets_are_the_answers_rows():
    from app.report import map_sheet, rank_sheet
    cmp = {"cut": "C", "effects": [{"equip": "A", "effect": 2.0}, {"equip": "B", "effect": -3.0}, {"equip": "C", "effect": None}]}
    assert [r[0] for r in rank_sheet(cmp, None)[2]] == ["B", "A", "C"] and [r[0] for r in rank_sheet(cmp, {"A", "C"})[2]] == ["A", "C"]
    mp = {"map": {"rows": [{"id": "A"}], "cols": [{"id": "settle"}, {"id": "jig"}],
                  "cells": {"A|settle": {"state": "some", "n": 5, "seen": 5, "hit": 2, "v": 0.4, "lo": 0.1, "hi": 0.8}, "A|jig": {"state": "short", "n": 1, "seen": 1, "hit": 0}}}}
    name, head, rows = map_sheet(mp, {"settle": "자리 잡기"})
    assert name == "현상 지도" and [r[1] for r in rows] == ["자리 잡기", "jig"] and rows[1][-1].startswith("판단 불가") and rows[1][5] is None
