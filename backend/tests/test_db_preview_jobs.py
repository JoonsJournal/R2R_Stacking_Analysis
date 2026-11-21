"""Preview jobs (app/previews.py): stages 행 수 집계 → 설비·롤 목록 → PK 범위 계산 → 예상 시간 계산 → 롤 수 확인,
cancel, the "long range" note, the time estimate (login + aggregation + rows ÷ site rows/s) and its rows/s
source (초기값 → 측정 after a load, sites.yaml rows_per_s first)."""

from __future__ import annotations

import json
import time

import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app import previews, site_stats
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db
HOUR = {"from": "2026-11-03T08:00:00", "to": "2026-11-03T08:59:59"}


@pytest.fixture
def client(tmp_path, tmp_path_factory, monkeypatch):
    seeded()
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["test"]["cache"] = False  # these tests swap query.preview to drive the job; the cache path is test_cache.py
    d["sites"]["scale"] = {**d["sites"]["test"], "table": "log.BarsData_scale"}
    d["sites"]["fixed"] = {**d["sites"]["test"], "rows_per_s": 12345}
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    for sid in ("TEST", "SCALE", "FIXED"):
        monkeypatch.setenv(f"R2R_DB_PW_{sid}", _password())
    old = store.settings
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw"), meta_dir=old.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        yield DatasetClient(c), tmp_path
    store.settings = old
    store.data = None


def _wait(c, job_id, timeout=60):
    t = time.time()
    while time.time() - t < timeout:
        s = c.get(f"/preview_jobs/{job_id}").json()
        if s["status"] not in ("running", "cancelling"):
            return s
        time.sleep(0.02)
    raise TimeoutError


def test_stages_result_and_estimate(client):
    c, cfg = client
    s = _wait(c, c.post("/sites/test/preview_jobs", json=HOUR).json()["job_id"])
    assert s["status"] == "done" and s["progress"] == 1.0 and not s["long"]
    assert [x["key"] for x in s["stages"]] == ["connect", "count", "rolls", "pk", "estimate", "exact"]
    assert all(x["state"] == "done" for x in s["stages"])
    r = s["result"]
    assert r["rows"] > 0 and r["n_rolls_exact"] and r["estimate"]["rows_per_s_source"] == "초기값"
    est = r["estimate"]
    assert est["expected_s"] == pytest.approx(sum(est["parts_s"].values()), abs=0.15)
    assert est["parts_s"]["download"] == pytest.approx(r["rows"] / 30_000, abs=0.05)
    assert est["parts_s"]["process"] == pytest.approx(r["rows"] * site_stats.DEFAULT_PROCESS_MS_PER_ROW / 1000, abs=0.05)


def test_one_hour_of_the_company_scale_table_under_a_second(client):
    c, _ = client
    with __import__("barshape.dbsource.conn", fromlist=["conn"]).connect(seeded()[0].target)[0] as conn_:
        cur = conn_.cursor()
        cur.execute("SELECT OBJECT_ID('log.BarsData_scale')")
        if cur.fetchone()[0] is None:
            pytest.skip("log.BarsData_scale not seeded (python scripts/seed_mssql.py --scale 3h)")
    w = {"from": "2026-11-05T08:00:00", "to": "2026-11-05T08:59:59"}
    _wait(c, c.post("/sites/scale/preview_jobs", json=w).json()["job_id"])  # warm the pool (login)
    t = time.perf_counter()
    s = _wait(c, c.post("/sites/scale/preview_jobs", json=w).json()["job_id"])
    took = time.perf_counter() - t
    assert s["status"] == "done" and 40_000 < s["result"]["rows"] < 90_000 and s["result"]["n_equips"] > 100
    print(f"\n1 h preview (company scale, Docker): {took:.2f} s · {s['result']['rows']:,} rows · stages "
          f"{ {x['key']: x['elapsed_s'] for x in s['stages']} }")
    assert took < 1.0 or __import__("os").environ.get("CI")  # Docker under Rosetta; CI runners only guard blow-ups


def test_cancel_drops_the_connection(client, monkeypatch):
    c, _ = client

    def slow(cur, site, f, on_stage=None, cancelled=None, exact_rolls=True):
        on_stage("count", None)
        for _ in range(200):
            if cancelled():
                raise InterruptedError
            time.sleep(0.02)
        raise AssertionError("not cancelled")
    monkeypatch.setattr(previews.query, "preview", slow)
    job = c.post("/sites/test/preview_jobs", json=HOUR).json()["job_id"]
    time.sleep(0.1)
    sp = next(p for k, p in __import__("barshape.dbsource.pool", fromlist=["pool"])._POOLS.items() if k[0] == "test")
    free_before = len(sp.free)
    assert c.post(f"/preview_jobs/{job}/cancel").status_code == 200
    s = _wait(c, job)
    assert s["status"] == "cancelled" and len(sp.free) == free_before  # its connection was not put back


def test_long_range_note_and_rows_per_s_sources(client):
    c, cfg = client
    s = c.get(f"/preview_jobs/{c.post('/sites/test/preview_jobs', json={'from': '2026-11-02T00:00:00', 'to': '2026-11-04T23:59:59'}).json()['job_id']}").json()
    assert s["long"] and "오래 걸릴 수 있음" in s["note"]
    _wait(c, s["job_id"])
    site = next(x for x in dbapi.sites.load(cfg)[0] if x.id == "test")
    assert site_stats.rows_per_s(site) == (30_000.0, "초기값")
    site_stats.record_load("test", 60_000, 2.0, 150.0)
    assert site_stats.rows_per_s(site) == (30_000.0, "측정")
    site_stats.record_load("test", 40_000, 1.0, 150.0)
    assert site_stats.rows_per_s(site) == (35_000.0, "측정")  # half old, half new
    fixed = next(x for x in dbapi.sites.load(cfg)[0] if x.id == "fixed")
    assert site_stats.rows_per_s(fixed) == (12345.0, "sites.yaml")
    assert json.loads((cfg / "site_stats.json").read_text(encoding="utf-8"))["test"]["loads"] == 2


def test_a_load_shows_its_expected_time_and_records_the_speed(client):
    c, cfg = client
    day = {"from": "2026-11-03T00:00:00", "to": "2026-11-03T23:59:59"}  # ≥ 1 000 rows: the speed is recorded
    job = c.post("/sites/test/load", json={**day, "new_dataset": True}).json()["job_id"]
    for _ in range(600):
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed"):
            break
        time.sleep(0.05)
    assert s["status"] == "done" and s["expected_s"] is not None and s["expected_s"] > 0
    st = json.loads((cfg / "site_stats.json").read_text(encoding="utf-8"))
    assert st["test"]["rows_per_s"] > 0 and st["test"]["loads"] == 1 and st["test"]["process_ms_per_row"] > 0


def test_ping_reuses_the_pooled_login_and_reports_the_last_sql(client):
    c, _ = client
    first = c.get("/sites/test/ping").json()
    assert first["ok"] and first["rtt_ms"] is not None
    _wait(c, c.post("/sites/test/preview_jobs", json=HOUR).json()["job_id"])
    p = [c.get("/sites/test/ping").json() for _ in range(3)]
    assert all(x["ok"] for x in p) and p[-1]["logins"] == p[0]["logins"]  # no new login for the pings
    assert p[0]["last_sql"]["ms"] >= 0 and p[0]["last_sql"]["what"] == "SELECT"


def test_the_estimate_counts_the_cached_rows():
    """RC8 I9: rows all in the server's cache are read too — a load of 342,429 cached rows was estimated 29 s, took 52 s."""
    class Site:
        id, rows_per_s = "i9-site", 30_000
    a = site_stats.estimate(Site(), 342_429, 0.0, 10.0, 0, 0)
    b = site_stats.estimate(Site(), 342_429, 0.0, 10.0, 0, 342_429)
    assert b["parts_s"]["cache"] == pytest.approx(342_429 * site_stats.DEFAULT_CACHE_MS_PER_ROW / 1000, abs=0.1)
    assert b["expected_s"] - a["expected_s"] == pytest.approx(b["parts_s"]["cache"], abs=0.1)
