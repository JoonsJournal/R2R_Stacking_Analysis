"""시험표 K · J (S8 걸음 0-b §5 · S7-182a §3): a data set made by the last 0.6 release (tag v0.6.0-rc8 — its own code loaded one day of
the test DB's seed: 15 bars · schema 3 · storage 3 · the received rows kept; tests/fixtures/v06_rc8_day) opened by this version —
it opens with its bars as stored, the check says what to do, and the rebuild from its kept rows makes it this version's (no DB
needed: the rows are in the folder). The fixture is never changed — a copy per test."""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db as dbtest_needs

SRC = Path(__file__).parent / "fixtures" / "v06_rc8_day"
ID = "63c9398e2f"


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    ds = tmp_path_factory.mktemp("ds")
    shutil.copytree(SRC / ID, ds / ID)
    (ds / "registry.json").write_text(json.dumps({"active": ID, "history": [ID]}), encoding="utf-8")
    mp = pytest.MonkeyPatch()
    cfg = tmp_path_factory.mktemp("cfg")
    import dbtest
    if dbtest._up() and dbtest._password():  # (the append test reads the seeded server; the rest need no DB)
        from test_db_conn import _password
        dbtest.seeded()
        dbtest.site_yaml(cfg)
        mp.setenv("R2R_DB_PW_TEST", _password())
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    old = store.settings
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=old.meta_dir, datasets_dir=ds,
                              incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    store.data = None
    with TestClient(app) as c:
        yield DatasetClient(c)
    mp.undo()


def _bars(p: Path) -> dict:
    return dict(pd.read_parquet(p / "bar_features.parquet", columns=["status"])["status"].value_counts())


def test_a_v06_data_set_opens_with_its_bars(client):
    c = client
    ds = next(d for d in c.get("/datasets").json() if d["id"] == ID)
    assert ds["n_bars"] == 15 and ds.get("source") == "db"
    eqs = c.get(f"/equipments?dataset={ID}").json()
    assert sorted(e["equip_id"] for e in eqs) == ["SEQ4", "SEQ5", "SEQ6"]
    assert sum(_bars(store.registry.path(ID)).values()) >= 15


def test_the_check_then_the_rebuild_makes_it_this_versions(client, monkeypatch):
    from app import align
    c = client
    p = store.registry.path(ID)
    h = align.check(p, key=None, again=True)
    assert h["rows_kept"] and h["todo"] in ("rebuild", "recompute", "none")
    before = _bars(p)
    monkeypatch.setenv("R2R_LOAD_INPROC", "1")
    r = c.post(f"/datasets/{ID}/rebuild")
    assert r.status_code == 200, r.text
    t, s = time.time(), None
    while time.time() - t < 180:
        s = c.get(f"/load/{r.json()['job_id']}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            break
        time.sleep(0.1)
    assert s and s["status"] == "done", s
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    assert info["id"] == ID and info["name"] == "v06-day2" and info["uploads"][-1].get("rebuild") is True
    assert _bars(p) == before  # (the seed has no duplicates — the same bars, made by today's rules)
    h2 = align.check(p, key=None, again=True)
    assert h2["todo"] == "none" and h2["why"] == [], h2["why"]


@dbtest_needs
def test_more_rows_load_into_the_v06_data_set(client):
    """시험표 J: the old version's data set takes more rows (the seed's 11-02 beside its 11-03) — its uploads kept, more bars."""
    c = client
    n0 = next(d for d in c.get("/datasets").json() if d["id"] == ID)["n_bars"]
    job = c.post("/sites/test/load", json={"from": "2026-11-02T00:00:00", "to": "2026-11-02T23:59:59", "dataset": ID}).json()["job_id"]
    t, s = time.time(), None
    while time.time() - t < 180:
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            break
        time.sleep(0.1)
    assert s and s["status"] == "done", s.get("error")
    info = json.loads((store.registry.path(ID) / "dataset.json").read_text(encoding="utf-8"))
    assert info["id"] == ID and info["uploads"][0]["filter"]["from"].startswith("2026-11-03") and info["uploads"][-1]["filter"]["from"].startswith("2026-11-02")
    assert next(d for d in c.get("/datasets").json() if d["id"] == ID)["n_bars"] > n0


@dbtest_needs
def test_the_same_day_loaded_by_this_version_gives_the_v06_bars(client):
    """시험표 A: the seed's 11-03 loaded by this version into a new data set → the same bars as the 0.6 release made of that day
    (the fixture): uid · status · roll, and every number column both have equal (NaN where NaN)."""
    import numpy as np
    c = client
    job = c.post("/sites/test/load", json={"from": "2026-11-03T00:00:00", "to": "2026-11-03T23:59:59", "new_dataset": True,
                                           "new_dataset_name": "rc7-day2"}).json()["job_id"]
    t, s = time.time(), None
    while time.time() - t < 180:
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            break
        time.sleep(0.1)
    assert s and s["status"] == "done", s.get("error")
    new = s["summary"]["datasets"][0]["id"]
    a = pd.read_parquet(SRC / ID / "bar_features.parquet").set_index("uid").sort_index()
    b = pd.read_parquet(store.registry.path(new) / "bar_features.parquet").set_index("uid").sort_index()
    assert list(a.index) == list(b.index)
    assert (a["status"] == b["status"]).all() and (a["roll_id"].astype(str) == b["roll_id"].astype(str)).all()
    nums = [k for k in a.columns if k in b.columns and pd.api.types.is_numeric_dtype(a[k]) and pd.api.types.is_numeric_dtype(b[k])]
    off = [k for k in nums if not np.allclose(a[k].to_numpy(float), b[k].to_numpy(float), rtol=1e-9, atol=1e-9, equal_nan=True)]
    assert len(nums) > 20 and off == [], off
