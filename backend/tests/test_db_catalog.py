"""① filter lists (app/catalog.py): the hour before the newest row, a per-site cache (hour, loads, wide
job), "최근 1일로 넓히기" only as a background job, more than an hour in a request refused."""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from app import catalog
from app import db as dbapi
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db


@pytest.fixture
def client(tmp_path, tmp_path_factory, monkeypatch):
    seeded()
    site_yaml(tmp_path)
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    monkeypatch.setenv("R2R_DB_PW_TEST", _password())
    old = store.settings
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw"), meta_dir=old.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("cat") / "datasets", incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        yield DatasetClient(c)
    store.settings = old
    store.data = None


def test_hour_list_cache_and_wide_job(client):
    c = client
    t = time.perf_counter()
    cat = c.get("/sites/test/catalog").json()
    took = time.perf_counter() - t
    assert [e["equip"] for e in cat["equipments"]] == ["SEQ6"] and cat["equipments"][0]["recent"]  # last hour: SEQ6
    assert cat["until"].startswith("2026-11-04T22:34") and took < 2.0
    r = c.get("/sites/test/catalog?hours=24")
    assert r.status_code == 422 and r.json()["kind"] == "input" and "최근 1일로 넓히기" in r.json()["detail"]
    job = c.post("/sites/test/catalog_jobs?days=1").json()["job_id"]
    for _ in range(300):
        s = c.get(f"/catalog_jobs/{job}").json()
        if s["status"] not in ("running", "cancelling"):
            break
        time.sleep(0.05)
    assert s["status"] == "done" and [e["equip"] for e in s["result"]["equipments"]] == ["SEQ4", "SEQ5", "SEQ6"]
    # the cache keeps them: the next hour list shows all three, SEQ6 still the only recent one
    cat = c.get("/sites/test/catalog").json()
    assert [(e["equip"], e["recent"]) for e in cat["equipments"]] == [("SEQ4", False), ("SEQ5", False), ("SEQ6", True)]
    assert cat["n_cached"] == 3 and "최근 1일" in cat["equipments"][0]["sources"]


def test_a_load_adds_its_equipments_to_the_cache(client):
    c = client
    job = c.post("/sites/test/load", json={"from": "2026-11-02T08:00:00", "to": "2026-11-02T09:59:59",
                                          "new_dataset": True}).json()["job_id"]
    for _ in range(600):
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed"):
            break
        time.sleep(0.05)
    assert s["status"] == "done", s["error"]
    eqs = catalog.cached("test")["equipments"]
    assert {"SEQ4", "SEQ5"} <= set(eqs) and "로드" in eqs["SEQ4"]["sources"] and "MODEL-Y" in eqs["SEQ4"]["models"]
