"""U-198 ② · 8단계 §3-1 (the line that stops it): the site's place and make never leave the server — a test that knows the test
site's host · database · table · user reads the whole body of every answer the screen gets about it (the list, the status, the
ping, the catalogue, a preview and its job, a load's error and five errors made on purpose) and finds none of them.
The server's record (errors.jsonl · the log) keeps the why; the screen gets the class and the request's id."""

from __future__ import annotations

import json
import time

import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from app.store import Settings, store
from barshape.dbsource import pool
from conftest import DatasetClient
from dbtest import HOST, needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db
RANGE = {"from": "2026-11-03T08:00:00", "to": "2026-11-03T08:59:59"}


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    s, _ = seeded()
    cfg = tmp_path_factory.mktemp("cfg-hidden")
    site_yaml(cfg)
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    store.data = None
    dbapi._status.clear()
    pool.close_all()
    y = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))["sites"]["test"]
    words = {HOST, str(y["port"]), y["database"], y["user"], str(cfg)}
    tbl = y.get("table") or s.table
    if tbl:
        words |= {tbl, tbl.split(".")[-1]}
    with TestClient(app) as c:
        yield DatasetClient(c), {w for w in words if w and len(w) > 2}
    pool.close_all()
    mp.undo()


def _wait(c, url, until=("done", "failed", "cancelled"), timeout=120):
    t = time.time()
    while time.time() - t < timeout:
        r = c.get(url)
        if r.json().get("status") in until:
            return r
        time.sleep(0.05)
    raise TimeoutError(url)


def test_no_answer_carries_the_site_s_place(client):
    c, words = client
    bodies = {}
    bodies["sites"] = c.get("/sites")
    bodies["status"] = c.get("/sites/test/status", params={"refresh": "true"})
    bodies["ping"] = c.get("/sites/test/ping")
    bodies["catalog"] = c.get("/sites/test/catalog")
    job = c.post("/sites/test/preview_jobs", json=RANGE)
    bodies["preview_start"] = job
    if job.status_code == 200 and "job_id" in job.json():
        bodies["preview_job"] = _wait(c, f"/preview_jobs/{job.json()['job_id']}")
    # (errors made on purpose: an unknown site · a bad range · an unknown preview job · an unknown load · a site with no password)
    bodies["err_site"] = c.get("/sites/nope/status")
    bodies["err_range"] = c.get("/sites/test/catalog", params={"hours": 99})  # (more than an hour: a job only — an input error)
    bodies["err_preview"] = c.get("/preview_jobs/no-such-job")
    bodies["err_load"] = c.get("/load/no-such-load")
    mp = pytest.MonkeyPatch()
    mp.delenv("R2R_DB_PW_TEST", raising=False)
    dbapi._status.clear()
    try:
        bodies["err_nopw"] = c.get("/sites/test/status", params={"refresh": "true"})
        bodies["err_nopw_ping"] = c.get("/sites/test/ping")
    finally:
        mp.undo()
        dbapi._status.clear()
    assert bodies["status"].json().get("ok"), bodies["status"].text
    leaks = {k: [w for w in words if w in r.text] for k, r in bodies.items()}
    assert not any(leaks.values()), leaks
    assert bodies["err_nopw"].json()["error"] == dbapi.NOT_USABLE
