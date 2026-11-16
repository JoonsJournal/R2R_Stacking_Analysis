"""PLAN E6 (5.12 (a)–(e)) and E5b against the seeded server: a load that names the preview's 조회 계획 skips the
preview queries and reads the same rows; rows that came after the preview are still read (the tail past the
plan's largest PK); a load into a dataset reads only what it lacks; an old plan or other conditions preview
again; a paused load holds between pages and reads on to the same rows; 상황 점검 within 5 s."""

from __future__ import annotations

import time
from datetime import datetime

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app import plans
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_cancel_db import _slow
from test_db_conn import _password

pytestmark = needs_db

DAY = {"from": "2026-11-03T00:00:00", "to": "2026-11-03T23:59:59"}
DAYS3 = {"from": "2026-11-02T00:00:00", "to": "2026-11-04T23:59:59"}  # the pause test: several pages in a row
TIMINGS: dict[str, float] = {}


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    seeded()
    cfg = tmp_path_factory.mktemp("cfg")
    site_yaml(cfg)
    import json
    y = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))  # no row cache: every load asks the DB (E6 timings)
    y["sites"]["test"]["cache"] = {"enabled": False}
    # the pause test's site: the same server read in small pages on one connection, so pages follow each other and
    # a pause always finds a boundary to hold at (RC5 6.7 — on two connections a day of the seed is one page each)
    y["sites"]["small"] = {**y["sites"]["test"], "name": "테스트 (작은 조각)", "chunk_rows": 1000, "download_connections": 1}
    (cfg / "sites.yaml").write_text(json.dumps(y), encoding="utf-8")
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    mp.setenv("R2R_DB_PW_SMALL", _password())
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    plans.plans.clear()
    with TestClient(app) as c:
        yield DatasetClient(c)
    mp.undo()


def _wait(c, job, timeout=180):
    t = time.time()
    while time.time() - t < timeout:
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            return s
        time.sleep(0.1)
    raise TimeoutError


def _load(c, body) -> dict:
    s = _wait(c, c.post("/sites/test/load", json=body).json()["job_id"])
    assert s["status"] == "done", s["error"]
    return s


def _index(ds: str) -> set[int]:
    return set(pd.read_parquet(store.registry.path(ds) / "db_rows.parquet")["index"].astype("int64"))


def _logs(s) -> str:
    return "\n".join(x["msg"] for x in s["logs"])


def test_a_same_conditions_reuse_the_plan_and_read_the_same_rows(client):
    c = client
    pv = c.post("/sites/test/preview", json=DAY).json()
    assert pv["plan_id"] and pv["reuse"]["db_rows"] == pv["rows"] and pv["reuse"]["held_rows"] == 0
    plain = _load(c, {**DAY, "new_dataset": True, "new_dataset_name": "plain"})
    used = _load(c, {**DAY, "new_dataset": True, "new_dataset_name": "plan", "plan": pv["plan_id"]})
    assert "미리보기 재사용" in _logs(used) and "미리보기 재사용" not in _logs(plain)
    assert used["stage_s"]["preview"] < 0.2 <= plain["stage_s"]["preview"] + 0.2
    assert _index(used["summary"]["dataset_id"]) == _index(plain["summary"]["dataset_id"])
    TIMINGS.update(preview_plain_s=plain["stage_s"]["preview"], preview_plan_s=used["stage_s"]["preview"],
                   total_plain_s=plain["elapsed_s"], total_plan_s=used["elapsed_s"])
    print("\nE6 (e) one day:", TIMINGS)


def test_b_rows_after_the_preview_are_read(client, monkeypatch):
    """The period reaches the last 20 minutes: the plan + the rows past its largest PK (here the plan is made to
    have seen fewer rows — the rows that "came later")."""
    c = client
    from barshape.dbsource import timing
    monkeypatch.setattr(timing, "site_now", lambda tz: datetime(2026, 11, 3, 23, 50))
    monkeypatch.setenv("R2R_LOAD_INPROC", "1")  # the patched clock must reach the load (in this process)
    pv = c.post("/sites/test/preview", json=DAY).json()
    p = plans.plans.get(pv["plan_id"])
    full = _load(c, {**DAY, "new_dataset": True, "new_dataset_name": "full"})
    idx = sorted(_index(full["summary"]["dataset_id"]))
    k = 500
    p.pv.index_max, p.pv.rows = idx[-k - 1], p.pv.rows - k  # the last k rows "arrived after the preview"
    s = _load(c, {**DAY, "new_dataset": True, "new_dataset_name": "tail", "plan": pv["plan_id"]})
    assert "끝 조각만 다시 셈" in _logs(s)
    assert _index(s["summary"]["dataset_id"]) == set(idx)


def test_c_an_overlapping_period_reads_only_the_rows_it_lacks(client):
    c = client
    a = _load(c, {"from": "2026-11-03T00:00:00", "to": "2026-11-03T12:00:00", "new_dataset": True, "new_dataset_name": "am"})
    ds = a["summary"]["dataset_id"]
    held = _index(ds)
    body = {"from": "2026-11-03T06:00:00", "to": "2026-11-03T18:00:00"}
    pv = c.post("/sites/test/preview", json={**body, "dataset": ds}).json()
    assert pv["reuse"]["held_rows"] > 0 and pv["reuse"]["db_rows"] == pv["rows"] - pv["reuse"]["held_rows"]
    s = _load(c, {**body, "dataset": ds, "plan": pv["plan_id"]})
    assert "이미 있는 구간은 받지 않음" in _logs(s)
    whole = _load(c, {"from": "2026-11-03T00:00:00", "to": "2026-11-03T18:00:00", "new_dataset": True, "new_dataset_name": "whole"})
    want = _index(whole["summary"]["dataset_id"])
    assert _index(ds) == want  # the same rows as one load of the whole period
    assert s["transfer"]["rows"] <= len(want - held) + 10  # received = the rows it lacked (the last part's count)
    assert s["transfer"]["rows"] < pv["rows"]


def test_d_old_plan_or_other_conditions_preview_again(client):
    c = client
    pv = c.post("/sites/test/preview", json=DAY).json()
    s = _load(c, {**DAY, "equips": ["SEQ5"], "new_dataset": True, "plan": pv["plan_id"]})
    assert "조회 조건이 미리보기와 다름" in _logs(s) and "미리보기 재사용" not in _logs(s)
    plans.plans.get(pv["plan_id"]).made -= plans.TTL_S + 1
    s = _load(c, {**DAY, "new_dataset": True, "plan": pv["plan_id"]})
    assert "다시 미리보기" in _logs(s) and "미리보기 재사용" not in _logs(s)
    s = _load(c, {**DAY, "new_dataset": True, "plan": "nope"})
    assert "조회 계획이 없음" in _logs(s)


def test_pause_holds_between_pages_and_resume_reads_the_same_rows(client, monkeypatch):
    c = client
    plain = _load(c, {**DAYS3, "new_dataset": True, "new_dataset_name": "p0"})
    # pages of 1000 rows that each take 0.3 s: the worker's state (sent every 0.25 s) shows the download under way
    _slow(monkeypatch, "range_rows_sql", "window_rows_sql", "equip_rows_sql", slow="WAITFOR DELAY '00:00:00.300';\n")
    job = c.post("/sites/small/load", json={**DAYS3, "new_dataset": True, "new_dataset_name": "p1"}).json()["job_id"]

    def brief(s):  # the state a failure shows (RC5 6.7: the 11/14 failures left none)
        return {k: s.get(k) for k in ("status", "stage", "pause", "error")} | {"pages": (s.get("transfer") or {}).get("pages")}

    t = time.time()  # pause once the download is under way: a page read, more to come
    while time.time() - t < 60:
        s = c.get(f"/load/{job}").json()
        if s["stage"] == "fetch" and (s["transfer"] or {}).get("pages", 0) >= 1 or s["status"] != "running" and s["status"] != "queued":
            break
        time.sleep(0.01)
    assert s["status"] == "running" and s["stage"] == "fetch", brief(s)
    assert c.post(f"/load/{job}/pause").json()["paused"]
    t = time.time()
    while time.time() - t < 30:
        s = c.get(f"/load/{job}").json()
        if s.get("pause") and s["pause"]["holding"]:
            break
        time.sleep(0.05)
    assert s.get("pause") and s["pause"]["holding"], brief(s)
    r0 = (s["transfer"] or {}).get("rows", 0)
    time.sleep(1.0)
    s = c.get(f"/load/{job}").json()
    assert (s["transfer"] or {}).get("rows", 0) == r0 and s["status"] == "running" and s["eta_stopped"], brief(s)
    assert c.post(f"/load/{job}/resume").json()["paused"] is False
    s = _wait(c, job)
    assert s["status"] == "done" and "재개" in _logs(s), brief(s)
    assert _index(s["summary"]["dataset_id"]) == _index(plain["summary"]["dataset_id"])
    assert c.post(f"/load/{job}/pause").status_code == 409  # finished


def test_quick_check_within_5_s(client):
    t = time.perf_counter()
    r = client.get("/sites/test/quick-check").json()
    assert time.perf_counter() - t <= 5.5
    assert [x["key"] for x in r["steps"]] == ["login", "ping", "one_row", "count_1h"]
    assert all(x["ok"] for x in r["steps"]) and r["elapsed_s"] <= 5.0 and "usual" in r
