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
