"""Server-side cache of DB rows in 10-minute slices (barshape.dbsource.cache, 5-1): slices and plans, the
20-minute write lag, kept equipments, model filters, invalidation by the site settings, pruning; through the
API: the second load of an hour reads 0 DB rows and gives the same bars as a load without the cache."""

from __future__ import annotations

import json
import time
from dataclasses import replace
from datetime import datetime, timedelta

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from barshape.dbsource import cache, sites
from barshape.dbsource.conn import Target

T = datetime(2026, 11, 5, 8, 0)
NOW = datetime(2026, 11, 7, 9, 0)


def _site(**kw) -> sites.Site:
    return sites.Site(id="s", name="s", country="KR", tz="Asia/Seoul", target=Target(host="h"), **kw)


def _rows(n: int, t0: datetime, step_s: float, equip: str = "EQ1", model: str = "M1", i0: int = 1) -> pd.DataFrame:
    return pd.DataFrame({"index": range(i0, i0 + n), "equip_name": equip, "model": model, "roll": "R1", "bar_no": 1,
                         "time": [t0 + timedelta(seconds=step_s * k) for k in range(n)]})


def test_slices_cut_at_10_minutes_and_midnight():
    assert cache.floor(datetime(2026, 11, 5, 8, 9, 59, 999)) == datetime(2026, 11, 5, 8, 0)
    assert cache.slices(datetime(2026, 11, 5, 23, 55), datetime(2026, 11, 6, 0, 10)) == [
        datetime(2026, 11, 5, 23, 50), datetime(2026, 11, 6, 0, 0), datetime(2026, 11, 6, 0, 10)]
    assert len(cache.slices(T, T + timedelta(hours=1) - timedelta(milliseconds=1))) == 6


def test_plan_runs_and_the_20_minute_lag(tmp_path):
    c = cache.SiteCache.open(tmp_path, _site())
    c.write(_rows(10, T, 60), T, T + timedelta(minutes=20), (), NOW)  # 08:00 and 08:10 kept
    p = c.plan(T, T + timedelta(hours=1) - timedelta(seconds=1), (), (), NOW)
    assert p.total == 6 and p.cached == [T, T + timedelta(minutes=10)] and p.pct == pytest.approx(33.3)
    assert p.runs == [(T + timedelta(minutes=20), T + timedelta(hours=1), True)]
    # a slice is kept only when it ended ≥ 20 min before now: 08:20–08:30 ended 19 min ago → read, not kept; 21 → kept
    one = (T + timedelta(minutes=20), T + timedelta(minutes=29))
    assert [r[2] for r in c.plan(*one, (), (), T + timedelta(minutes=30 + 19)).runs] == [False]
    assert [r[2] for r in c.plan(*one, (), (), T + timedelta(minutes=30 + 21)).runs] == [True]
    # a model filter reads a subset: never kept
    assert all(not r[2] for r in c.plan(T + timedelta(hours=2), T + timedelta(hours=3), (), ("M1",), NOW).runs)


def test_kept_equipments_and_filters(tmp_path):
    c = cache.SiteCache.open(tmp_path, _site())
    df = pd.concat([_rows(5, T, 60, "EQ1", "CL05A"), _rows(5, T, 60, "EQ2", "CL10B", i0=100)], ignore_index=True)
    c.write(df[df.equip_name == "EQ1"], T, T + timedelta(minutes=10), ("EQ1",), NOW)
    assert c.has(T, ("EQ1",)) and c.has(T, ("eq1",)) and not c.has(T, ("EQ1", "EQ2")) and not c.has(T, ())
    c.write(df, T, T + timedelta(minutes=10), (), NOW)  # read for every equipment
    assert c.has(T, ()) and c.has(T, ("EQ2",))
    assert len(c.read([T], ("EQ2",), ())) == 5 and len(c.read([T], (), ("cl10",))) == 5 and len(c.read([T], (), ())) == 10
    again = cache.SiteCache.open(tmp_path, _site())  # the manifest is on disk
    assert again.has(T, ()) and again.rows_in([T]) == 10 and again.disk_bytes() > 0


def test_empty_slices_count_as_read(tmp_path):
    c = cache.SiteCache.open(tmp_path, _site())
    assert c.write(pd.DataFrame(), T, T + timedelta(minutes=30), (), NOW) == 3
    p = c.plan(T, T + timedelta(minutes=29), (), (), NOW)
    assert p.pct == 100 and p.runs == [] and len(c.read(p.cached, (), ())) == 0


@pytest.mark.parametrize("change, why", [("table", "테이블"), ("columns", "컬럼 매핑"), ("schema", "캐시 형식")])
def test_changed_settings_make_the_site_cache_ignored(tmp_path, monkeypatch, change, why):
    c = cache.SiteCache.open(tmp_path, _site())
    c.write(_rows(5, T, 60), T, T + timedelta(minutes=10), (), NOW)
    if change == "table":
        s2 = _site(table="log.Other")
    elif change == "columns":
        s2 = _site()
        cols = dict(s2.columns)
        cols["model"] = sites.Column("ModelName", "nvarchar(100)")
        s2 = replace(s2, columns=cols)
    else:
        s2 = _site()
        monkeypatch.setattr(cache, "SCHEMA", cache.SCHEMA + 1)
    c2 = cache.SiteCache.open(tmp_path, s2)
    assert c2.ignored and why in c2.ignored and not c2.has(T, ())
    assert c2.plan(T, T + timedelta(minutes=9), (), (), NOW).runs  # read from the DB
    c2.write(_rows(2, T, 60), T, T + timedelta(minutes=10), (), NOW)  # the first new slice replaces the old cache
    c3 = cache.SiteCache.open(tmp_path, s2)
    assert c3.ignored is None and c3.rows_in([T]) == 2
    assert json.loads((tmp_path / "s" / "manifest.json").read_text(encoding="utf-8"))["fingerprint"] == cache.fingerprint(s2)


def test_prune_by_days(tmp_path):
    c = cache.SiteCache.open(tmp_path, _site())
    c.write(_rows(3, T, 60), T, T + timedelta(minutes=10), (), NOW)
    c.write(_rows(3, T + timedelta(days=10), 60, i0=50), T + timedelta(days=10), T + timedelta(days=10, minutes=10), (), NOW)
    assert c.prune(5, T + timedelta(days=12)) == 1
    assert not c.has(T, ()) and c.has(T + timedelta(days=10), ()) and not (tmp_path / "s" / "20261105").exists()


def test_site_settings(tmp_path):
    (tmp_path / "sites.yaml").write_text("sites:\n  a:\n    host: h\n    cache: {enabled: false, days: 3}\n"
                                         "    auto_collect: {enabled: true, every_minutes: 25, quiet_hours: '22-06'}\n", encoding="utf-8")
    (s,), _ = sites.load(tmp_path)
    assert s.cache is False and s.cache_days == 3
    assert s.collect == {"enabled": True, "every_minutes": 20, "connections": 1, "chunk_rows": 50_000, "quiet_hours": "22-6"}
    (tmp_path / "sites.yaml").write_text("sites:\n  a:\n    host: h\n", encoding="utf-8")
    (s,), _ = sites.load(tmp_path)
    assert s.cache is True and s.collect["enabled"] is False  # cache on, collection off by default
    (tmp_path / "sites.yaml").write_text("sites:\n  a:\n    host: h\n    auto_collect: {quiet_hours: night}\n", encoding="utf-8")
    with pytest.raises(sites.SiteError, match="quiet_hours"):
        sites.load(tmp_path)


# ---------------------------------------------------------------------- through the API (test SQL Server)

from dbtest import needs_db, seeded, site_yaml  # noqa: E402
from test_db_conn import _password  # noqa: E402

HOUR = {"from": "2026-11-02T09:00:00", "to": "2026-11-02T09:59:59"}
TWO = {"from": "2026-11-02T09:00:00", "to": "2026-11-02T10:59:59"}


@pytest.fixture
def client(tmp_path, tmp_path_factory, monkeypatch):
    seeded()
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["plain"] = {**d["sites"]["test"], "cache": False}  # the same table without the cache
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    for sid in ("TEST", "PLAIN"):
        monkeypatch.setenv(f"R2R_DB_PW_{sid}", _password())
    from app import db as dbapi
    from app.main import app
    from app.store import Settings, store
    from conftest import DatasetClient
    old = store.settings
    base = tmp_path_factory.mktemp("cachecase")
    store.settings = Settings(raw_dir=base / "raw", meta_dir=old.meta_dir, datasets_dir=base / "ds", incoming_dir=base / "inc", n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        yield DatasetClient(c), base, tmp_path
    store.settings = old
    store.data = None


def _load(c, site, body, **kw) -> dict:
    job = c.post(f"/sites/{site}/load", json={**body, "new_dataset": True, **kw}).json()["job_id"]
    for _ in range(1200):
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            assert s["status"] == "done", s["error"]
            return s
        time.sleep(0.05)
    raise TimeoutError


def _bf(ds_id: str) -> pd.DataFrame:
    from app.store import store
    from barshape import dataset
    return dataset.load(store.registry.path(ds_id)).bar_features.set_index("uid").sort_index()


@needs_db
def test_second_load_reads_no_db_rows_and_gives_the_same_bars(client):
    c, base, _ = client
    pv = c.post("/sites/test/preview", json=HOUR).json()
    assert pv["cache"]["pct"] == 0 and pv["cache"]["db_rows"] == pv["rows"] > 0
    first = _load(c, "test", HOUR)
    logs = [x["msg"] for x in first["logs"]]
    assert any("= 캐시 0행 + DB" in m and "캐시에 저장" in m for m in logs), logs
    pv2 = c.post("/sites/test/preview", json=HOUR).json()
    assert pv2["cache"]["pct"] == 100 and pv2["cache"]["db_rows"] == 0 and pv2["rows"] == pv["rows"]
    second = _load(c, "test", HOUR)
    assert any(f"캐시 {pv['rows']:,}행 + DB 0행" in x["msg"] for x in second["logs"])
    plain = _load(c, "plain", HOUR)  # the same hour straight from the DB
    a, b, p = _bf(first["summary"]["dataset_id"]), _bf(second["summary"]["dataset_id"]), _bf(plain["summary"]["dataset_id"])
    assert list(a.index) == list(b.index) == list(p.index)
    num = [k for k in a.columns if pd.api.types.is_numeric_dtype(a[k]) and not pd.api.types.is_bool_dtype(a[k])]
    assert ((b[num] - p[num]).abs().fillna(0).to_numpy().max()) <= 1e-9
    import os
    from pathlib import Path
    assert (Path(os.environ["R2R_CACHE_DIR"]) / "test" / "manifest.json").exists()


@needs_db
def test_a_cached_hour_and_the_next_from_the_db(client):
    c, _, _ = client
    _load(c, "test", HOUR)
    pv = c.post("/sites/test/preview", json=TWO).json()
    assert pv["cache"]["pct"] == 50 and pv["cache"]["cached_slices"] == 6 and pv["cache"]["db_rows"] > 0
    two = _load(c, "test", TWO)
    plain = _load(c, "plain", TWO)
    assert list(_bf(two["summary"]["dataset_id"]).index) == list(_bf(plain["summary"]["dataset_id"]).index)


@needs_db
def test_changed_column_mapping_ignores_the_cache_with_one_log_line(client):
    c, _, cfg = client
    _load(c, "test", HOUR)
    d = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["test"]["columns"] = {"same_layer": {"name": "FIRST_LAYER", "type": "bit"}}  # another column read (kept only)
    (cfg / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    s = _load(c, "test", HOUR)
    warn = [x["msg"] for x in s["logs"] if "캐시를 쓰지 않음" in x["msg"]]
    assert len(warn) == 1 and "컬럼 매핑" in warn[0]
    assert any("= 캐시 0행 + DB" in x["msg"] for x in s["logs"])


@needs_db
def test_a_preview_job_through_the_cache_finishes_every_stage(client):
    c, _, _ = client
    _load(c, "test", HOUR)
    job = c.post("/sites/test/preview_jobs", json=HOUR).json()["job_id"]
    for _ in range(400):
        s = c.get(f"/preview_jobs/{job}").json()
        if s["status"] not in ("running", "cancelling"):
            break
        time.sleep(0.05)
    assert s["status"] == "done" and all(x["state"] == "done" for x in s["stages"]), s["stages"]
    r = s["result"]
    assert r["cache"]["pct"] == 100 and r["estimate"]["parts_s"]["download"] == 0  # nothing left to download


@needs_db
def test_cache_status_clear_and_the_load_summary(client):
    c, _, _ = client
    s = _load(c, "test", HOUR)
    assert s["summary"]["cache"]["db_rows"] > 0 and s["summary"]["cache"]["slices_written"] == 6
    st = c.get("/sites/test/cache").json()
    assert st["enabled"] and st["slices"] == 6 and st["rows"] == s["summary"]["cache"]["db_read"] and st["disk_bytes"] > 0
    assert st["first"] == "20261102T0900" and st["last"] == "20261102T0950"
    rec = next(x for x in c.get("/loads").json() if x["job_id"] == s["job_id"])
    assert rec["cache"]["slices_written"] == 6  # ① 최근 로드
    st = c.delete("/sites/test/cache").json()
    assert st["slices"] == 0 and st["disk_bytes"] == 0
    assert c.post("/sites/test/preview", json=HOUR).json()["cache"]["pct"] == 0
    # (시험표 C: a load after the clear reads every row from the DB again — the same bars as before the clear)
    again = _load(c, "test", HOUR)
    assert again["summary"]["cache"]["db_read"] == s["summary"]["cache"]["db_read"] > 0
    assert any("= 캐시 0행 + DB" in x["msg"] for x in again["logs"])
    a, b = _bf(s["summary"]["dataset_id"]), _bf(again["summary"]["dataset_id"])
    assert list(a.index) == list(b.index) and (a["status"] == b["status"]).all()


@needs_db
def test_exact_roll_count_with_the_cache_equals_the_db(client):
    """Cold, half cached and fully cached previews give query.preview's exact roll count (a pause > 180 min
    between two pieces is another roll, also across a cache / DB boundary)."""
    c, _, _ = client
    day = {"from": "2026-11-02T00:00:00", "to": "2026-11-03T23:59:59"}
    ref = c.post("/sites/plain/preview", json=day).json()
    assert ref["n_rolls_exact"]
    cold = c.post("/sites/test/preview", json=day).json()
    assert cold["n_rolls"] == ref["n_rolls"] and cold["n_rolls_exact"] and cold["rows"] == ref["rows"]
    _load(c, "test", {"from": "2026-11-02T06:00:00", "to": "2026-11-02T12:59:59"})  # a block in the middle
    half = c.post("/sites/test/preview", json=day).json()
    assert 0 < half["cache"]["pct"] < 100 and half["n_rolls"] == ref["n_rolls"] and half["rows"] == ref["rows"]
    _load(c, "test", day)
    full = c.post("/sites/test/preview", json=day).json()
    assert full["cache"]["pct"] == 100 and full["n_rolls"] == ref["n_rolls"] and full["rows"] == ref["rows"]
