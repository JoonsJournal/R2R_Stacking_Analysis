"""S7-31a (현장 rc3): the load window asks the job while its event stream is cut — GET /load/{id}?since gives the logs after
`since` (as a stream opened again with ?since= does), and the job's routes the window needs never wait for a pool thread
(async — the DB-bound sync paths can hold every thread while the DB does not answer)."""
from __future__ import annotations

import inspect

from fastapi.testclient import TestClient

from app import jobs as jobmod
from app import main
from app.main import app


def test_the_job_is_asked_from_the_logs_the_window_has():
    job = jobmod.jobs.create([], source="db")
    for i in range(5):
        job.log("info", f"줄 {i}")
    c = TestClient(app)
    whole = c.get(f"/load/{job.id}").json()
    assert whole["log_count"] == 5 and [x["msg"] for x in whole["logs"]] == [f"줄 {i}" for i in range(5)]
    after = c.get(f"/load/{job.id}?since=3").json()
    assert after["log_count"] == 5 and [x["msg"] for x in after["logs"]] == ["줄 3", "줄 4"]
    assert c.get(f"/load/{job.id}?since=-4").json()["logs"] == whole["logs"]  # (a bad since: from the start)


def test_the_cancel_and_the_jobs_snapshot_never_wait_for_a_pool_thread():
    for f in (main.load_cancel, main.load_status, main.load_events):
        assert inspect.iscoroutinefunction(f), f.__name__


def test_a_page_opened_again_finds_the_running_load_and_can_give_it_up():
    """S7-31a ④: (가) GET /loads/running lists the loads not finished — a reloaded page comes back to it · (나) abandon ends it now
    (cancelled · abandoned · out of the queue) — a new load can start."""
    c = TestClient(app)
    job = jobmod.jobs.create([], source="db")
    job.status = "running"
    ids = [x["job_id"] for x in c.get("/loads/running").json()]
    assert job.id in ids
    r = c.post(f"/load/{job.id}/abandon").json()
    assert r["status"] == "cancelled" and "not_cancellable" not in r
    assert job.abandoned is True and job.summary.get("cancelled") is True
    assert job.id not in [x["job_id"] for x in c.get("/loads/running").json()]
    assert job.id not in jobmod.jobs.queue
    saving = jobmod.jobs.create([], source="db")
    saving.status, saving.saving = "running", True
    assert c.post(f"/load/{saving.id}/abandon").json().get("not_cancellable") == "saving"  # (never cut while it writes)
    saving.status = "done"
