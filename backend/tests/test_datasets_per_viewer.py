"""Datasets are shared on the server; which one a screen shows is the viewer's choice (D1 §14).

Every content query names its dataset (?dataset=), two viewers on two datasets never see each other's
data (also concurrently and after a dataset left memory), loads queue in order with their position,
and a roll correction made over someone else's later one is reported.
"""

from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import jobs as jobmod
from app import store as store_mod
from app.main import app
from app.store import Settings, store
from barshape import dataset, io
from test_dataset import _ingest, _series

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def two(tmp_path_factory):
    meta_dir = ROOT / "data" / "meta"
    ds_dir = tmp_path_factory.mktemp("ds")
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw_empty"), meta_dir=meta_dir, datasets_dir=ds_dir,
                              incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    meta = io.load_meta(meta_dir)
    a = _ingest(_series("EQA", "P1", 5), meta, data=dataset.empty("A", "stacker_fpvalue_v1"))
    b = _ingest(_series("EQB", "P2", 3), meta, data=dataset.empty("B", "stacker_fpvalue_v1"))
    for d in (a, b):
        dataset.save(d, ds_dir)
    dataset.Registry(ds_dir).activate(a.info["id"])
    store.data = None
    with TestClient(app) as c:
        yield c, a.info["id"], b.info["id"]


def _eqs(c, ds):
    r = c.get("/equipments", params={"dataset": ds})
    assert r.status_code == 200, r.text
    return [e["equip_id"] for e in r.json()]


def test_dataset_is_required_and_checked(two):
    c, a, _ = two
    assert c.get("/equipments").status_code == 422
    assert c.get("/equipments/EQA/bars").status_code == 422
    r = c.get("/equipments", params={"dataset": "nope"})
    assert r.status_code == 404 and "삭제" in r.json()["detail"]
    assert c.post(f"/datasets/{a}/activate").status_code == 404  # no server-wide active dataset
    ds = {d["id"]: d for d in c.get("/datasets").json()}
    assert ds[a]["default"] and not next(d for i, d in ds.items() if i != a)["default"]


def test_two_viewers_never_mix(two):
    c, a, b = two
    for _ in range(3):
        assert _eqs(c, a) == ["EQA"] and _eqs(c, b) == ["EQB"]
    assert len(c.get("/equipments/EQA/bars", params={"dataset": a}).json()["bars"]) == 5
    assert c.get("/equipments/EQA/bars", params={"dataset": b}).status_code == 404  # EQA is not in B


def test_concurrent_viewers_on_two_datasets(two):
    c, a, b = two

    def one(i):
        ds, want = (a, "EQA") if i % 2 else (b, "EQB")
        return _eqs(c, ds) == [want]

    with ThreadPoolExecutor(8) as ex:
        assert all(ex.map(one, range(40)))


def test_dataset_reloaded_after_leaving_memory(two, monkeypatch):
    c, a, b = two
    monkeypatch.setattr(store_mod, "MAX_VIEWS", 1)
    store.views.clear()
    assert _eqs(c, a) == ["EQA"]
    assert _eqs(c, b) == ["EQB"] and list(store.views) == [b]
    assert _eqs(c, a) == ["EQA"] and list(store.views) == [a]


def test_later_roll_correction_wins_and_reports_the_one_it_replaced(two):
    c, a, _ = two
    first = c.post(f"/datasets/{a}/rolls", json={"gap_minutes": 30}).json()
    assert first["overwrote"] is None and first["version"]
    seen = first["version"]
    second = c.post(f"/datasets/{a}/rolls", json={"gap_minutes": 45, "base_version": seen}).json()
    assert second["overwrote"] is None  # based on the latest: nothing replaced
    stale = c.post(f"/datasets/{a}/rolls", json={"gap_minutes": 50, "base_version": seen}).json()
    assert stale["overwrote"]["version"] == second["version"] and stale["overwrote"]["by"] == "testclient"
    m = c.get("/equipments/EQA/matrix", params={"dataset": a}).json()
    assert m["rolls_version"] == stale["version"] and m["gap_minutes"] == 50
    c.post(f"/datasets/{a}/rolls", json={"reset": True})


def test_loads_queue_in_order_with_their_position(monkeypatch):
    gate = threading.Event()
    started = []

    def fake_run(job):
        started.append(job.id)
        gate.wait(10)

    monkeypatch.setattr(jobmod, "run", fake_run)
    mgr = jobmod.JobManager()
    monkeypatch.setattr(jobmod, "jobs", mgr)
    j1, j2, j3 = (mgr.create([]) for _ in range(3))
    for j in (j1, j2, j3):
        mgr.start(j)
    deadline = threading.Event()
    for _ in range(100):
        if started:
            break
        deadline.wait(0.02)
    assert [j.snapshot()["queue_position"] for j in (j1, j2, j3)] == [0, 1, 2]
    assert j1.status == "running" and j2.status == j3.status == "queued"
    gate.set()
    for _ in range(200):
        if all(j.status == "done" for j in (j1, j2, j3)):
            break
        deadline.wait(0.02)
    assert started == [j1.id, j2.id, j3.id]
    assert [j.snapshot()["queue_position"] for j in (j1, j2, j3)] == [None, None, None]
    assert j1.snapshot()["uploaded_at"]


def test_deleting_the_default_hands_it_to_the_dataset_changed_last(tmp_path):
    meta = io.load_meta(ROOT / "data" / "meta")
    reg = dataset.Registry(tmp_path)
    made = []
    for name, eq in (("old", "EQO"), ("new", "EQN"), ("tmp", "EQT")):
        d = _ingest(_series(eq, "P1", 2), meta, data=dataset.empty(name, "stacker_fpvalue_v1"))
        d.info["uploads"] = [{"at": f"2026-11-0{len(made) + 1}T10:00:00", "n_files": 2, "n_new": 2}]
        dataset.save(d, tmp_path)
        made.append(d.info["id"])
    reg.activate(made[2])
    reg.delete(made[2])
    assert reg.active == made[1]  # 'new' (uploaded after 'old'), whatever the id order


def test_deleting_the_default_returns_to_the_previous_default(tmp_path):
    meta = io.load_meta(ROOT / "data" / "meta")
    reg = dataset.Registry(tmp_path)
    ids = []
    for name, eq in (("a", "EQA"), ("b", "EQB"), ("c", "EQC")):
        d = _ingest(_series(eq, "P1", 2), meta, data=dataset.empty(name, "stacker_fpvalue_v1"))
        dataset.save(d, tmp_path)
        ids.append(d.info["id"])
    reg.activate(ids[0])
    reg.activate(ids[2])  # c loaded after a; b never was the default
    reg.delete(ids[2])
    assert reg.active == ids[0]
