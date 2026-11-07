"""Periodic collection into the cache (app/collector.py, 5-2): a round reads the slices of
"now − 20 min − N ~ now − 20 min" plus gaps of the hour before, makes no dataset, skips quiet hours and
running loads, and a failed round is filled in by the next one."""

from __future__ import annotations

import json
from dataclasses import replace
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import collector as col
from barshape.dbsource import cache, sites
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

NOW = datetime(2026, 11, 2, 10, 25)  # window end = floor(10:05) = 10:00 → 09:50…10:00 + the hour before


def test_quiet_hours():
    assert col.quiet(datetime(2026, 11, 2, 23, 0), "22-6") and col.quiet(datetime(2026, 11, 2, 5, 59), "22-6")
    assert not col.quiet(datetime(2026, 11, 2, 6, 0), "22-6") and not col.quiet(datetime(2026, 11, 2, 12, 0), None)
    assert col.quiet(datetime(2026, 11, 2, 2, 0), "1-5") and not col.quiet(datetime(2026, 11, 2, 5, 0), "1-5")


@pytest.fixture
def env(tmp_path, tmp_path_factory, monkeypatch):
    seeded()
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["test"]["auto_collect"] = {"enabled": True, "every_minutes": 10, "quiet_hours": "22-6"}
    d["sites"]["closed"] = {**d["sites"]["test"], "port": 1, "login_timeout": 2}
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    for sid in ("TEST", "CLOSED"):
        monkeypatch.setenv(f"R2R_DB_PW_{sid}", _password())
    from app.main import app
    from app.store import Settings, store
    old = store.settings
    base = tmp_path_factory.mktemp("collect")
    store.settings = Settings(raw_dir=base / "raw", meta_dir=old.meta_dir, datasets_dir=base / "ds", incoming_dir=base / "inc", n_workers=1)
    store.data = None
    c = col.Collector()
    all_sites, _ = sites.load(tmp_path)
    with TestClient(app) as client:
        yield c, {s.id: s for s in all_sites}, client
    store.settings = old
    store.data = None


@needs_db
def test_a_round_fills_the_window_and_the_hour_before_and_makes_no_dataset(env):
    c, ss, client = env
    st = c.run_once(ss["test"], NOW)
    assert st["error"] is None and st["slices"] == 7 and st["rows"] > 0, st
    from app import rowcache
    rc = rowcache.open_(ss["test"])
    assert rc.has(datetime(2026, 11, 2, 9, 50), ()) and rc.has(datetime(2026, 11, 2, 8, 50), ())
    assert not rc.has(datetime(2026, 11, 2, 10, 0), ())  # 10:00–10:10 ends after now − 20 min: not yet
    assert client.get("/datasets").json() == []  # no dataset made
    again = c.run_once(ss["test"], NOW)
    assert again["last_result"] == "새로 받을 조각 없음"
    later = c.run_once(ss["test"], NOW + timedelta(minutes=10))  # the next round adds 10:00
    assert later["slices"] == 1
    st = client.get("/sites/test/collect").json()
    assert st["settings"]["enabled"] and st["settings"]["quiet_hours"] == "22-6"


@needs_db
def test_a_failed_round_is_filled_in_by_the_next(env):
    c, ss, _ = env
    dead = replace(ss["closed"], id="test")  # the same site unreachable for one round
    bad = c.run_once(dead, NOW)
    assert bad["error"]["kind"] == "connection" and "다음 회차" in bad["last_result"]
    ok = c.run_once(ss["test"], NOW)
    assert ok["error"] is None and ok["slices"] == 7


@needs_db
def test_quiet_hours_and_running_loads_skip_a_round(env, monkeypatch):
    c, ss, _ = env
    assert "야간" in c.run_once(ss["test"], datetime(2026, 11, 2, 23, 5))["last_result"]
    from app.jobs import jobs
    monkeypatch.setattr(jobs, "queue", ["someone"])
    assert "로드 중" in c.run_once(ss["test"], NOW)["last_result"]


@needs_db
def test_the_status_line_reads_the_collection_from_ping(env):
    _, _, client = env
    from app.collector import collector
    collector.state["test"] = {"last_ok": "2026-11-02T10:25:00", "last_result": "조각 1개 · DB 10행", "error": None}
    try:
        p = client.get("/sites/test/ping").json()
        assert p["collect"]["enabled"] and p["collect"]["last_ok"] == "2026-11-02T10:25:00" and p["collect"]["every_minutes"] == 10
        assert p["collect"]["ago_min"] > 0
    finally:
        collector.state.pop("test", None)
    assert cache.LAG == timedelta(minutes=20)
