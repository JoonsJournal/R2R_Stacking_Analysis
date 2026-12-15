"""rc9 (8단계 걸음 0 §2-2 · §4): a file load's site — its country · time zone written into the data set as a DB load's · an unknown
site 422 · more files of another site into that data set 409 ('다른 사이트의 자료 — 새 데이터 세트로') · no site: as before."""
from __future__ import annotations

import json
import time
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import db as dbmod
from app.main import app
from app.store import Settings, store
from types import SimpleNamespace as Site  # (the site's screen values only — no server)
from stacker_fixtures import fname, stacker_csv

T0 = datetime(2026, 10, 23, 8, 0, 0)
SITES = [Site(id="kr1", name="한국 1", country="KR", tz="Asia/Seoul"),
         Site(id="ph1", name="필리핀 1", country="PH", tz="Asia/Manila")]


@pytest.fixture()
def client(tmp_path, monkeypatch):
    old = store.settings
    store.settings = Settings(raw_dir=tmp_path / "raw", meta_dir=old.meta_dir, datasets_dir=tmp_path / "ds", incoming_dir=tmp_path / "inc", n_workers=1)
    store.data = None
    monkeypatch.setattr(dbmod, "all_sites", lambda: (SITES, "kr1"))
    with TestClient(app) as c:
        yield c
    store.settings = old
    store.data = None


def _files(b0: int):
    return [("files", (fname(equip="EQA", product="P1", ts=T0 + timedelta(minutes=10 * b), bar=b), stacker_csv(runs=(120,), start=T0 + timedelta(minutes=10 * b), seed=b, dt_s=6), "application/octet-stream"))
            for b in (b0, b0 + 1)]


def _wait(c, jid):
    t = time.time()
    while (s := c.get(f"/load/{jid}").json())["status"] not in ("done", "failed", "cancelled") and time.time() - t < 60:
        time.sleep(0.05)
    return s


def test_the_site_written_and_kept_one(client):
    c = client
    r = c.post("/load", files=_files(1), data={"site": "kr1", "new_dataset": "true"})
    assert r.status_code == 200 and _wait(c, r.json()["job_id"])["status"] == "done"
    ds = c.get("/datasets").json()[0]
    info = json.loads((store.registry.path(ds["id"]) / "dataset.json").read_text(encoding="utf-8"))
    assert (info.get("site"), info.get("country"), info.get("tz")) == ("kr1", "KR", "Asia/Seoul")
    assert c.post("/load", files=_files(3), data={"site": "ph1", "dataset": ds["id"]}).status_code == 409  # (one data set = one site)
    assert c.post("/load", files=_files(3), data={"site": "nope", "new_dataset": "true"}).status_code == 422
    r2 = c.post("/load", files=_files(3), data={"site": "kr1", "dataset": ds["id"]})  # (the same site: added as ever)
    assert r2.status_code == 200 and _wait(c, r2.json()["job_id"])["status"] == "done"
