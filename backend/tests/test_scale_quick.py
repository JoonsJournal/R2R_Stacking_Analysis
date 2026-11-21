"""Large-data quick measures (PLAN 16차 P, stage A; common 5.2 · 5.8): the server starts without reading a
dataset (read on its first request), no pre-aggregation of every equipment, one computation per key while
several requests ask for it (single flight), one dataset being read does not hold the others up, compressed
answers."""

from __future__ import annotations

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import aggregate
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
    store.data = None


def test_start_reads_no_dataset_and_no_equipment_is_pre_aggregated(two):
    c, a, _ = two
    assert not store.views  # start-up: metadata only
    r = c.get(f"/equipments?dataset={a}")
    assert r.status_code == 200 and [e["equip_id"] for e in r.json()] == ["EQA"]
    v = store.views[a]
    assert not any(k[0] in ("ribbon", "pooled", "matrix-cells") for k in v.agg)  # nothing for unseen screens
    assert v.summary is not None  # summary tables made in the worker process at the first open (화면 준비)
    assert v.summary["base"]["equipments"] == r.json()


def test_single_flight_one_computation_for_concurrent_requests(two, monkeypatch):
    c, a, _ = two
    c.get(f"/equipments?dataset={a}")
    calls = []
    real = aggregate._timeline

    def slow(metric):
        calls.append(metric)
        time.sleep(0.3)
        return real(metric)
    monkeypatch.setattr(aggregate, "_timeline", slow)
    with ThreadPoolExecutor(4) as ex:
        rs = list(ex.map(lambda _: c.get(f"/timeline?metric=Bow&dataset={a}"), range(4)))
    assert all(r.status_code == 200 for r in rs)
    assert calls == ["Bow"]  # the other three waited for the first
    assert len({r.text.split('"now"')[0] for r in rs}) == 1


def test_a_failed_computation_is_retried_by_the_waiting_request(two):
    c, a, _ = two
    c.get(f"/equipments?dataset={a}")
    v = store.views[a]
    n = {"i": 0}
    started = threading.Event()

    def flaky():
        n["i"] += 1
        if n["i"] == 1:
            started.set()
            time.sleep(0.2)
            raise RuntimeError("boom")
        return 42
    out = {}

    def second():
        started.wait()
        with store.using(v):
            out["b"] = store.memo(("t-flaky",), flaky)
    t = threading.Thread(target=second)
    t.start()
    with store.using(v), pytest.raises(RuntimeError):
        store.memo(("t-flaky",), flaky)
    t.join()
    assert out["b"] == 42 and n["i"] == 2


def test_reading_one_dataset_does_not_hold_up_another(two, monkeypatch):
    c, a, b = two
    c.get(f"/equipments?dataset={a}")
    store.drop(b)
    real = dataset.load
    gate = threading.Event()

    def slow_load(path, lazy=False):
        gate.wait(5)
        return real(path, lazy=lazy)
    monkeypatch.setattr(dataset, "load", slow_load)
    with ThreadPoolExecutor(2) as ex:
        fb = ex.submit(c.get, f"/equipments?dataset={b}")  # B is read from disk (held)
        time.sleep(0.2)
        t = time.perf_counter()
        ra = c.get(f"/equipments?dataset={a}")  # A answers meanwhile
        took = time.perf_counter() - t
        gate.set()
        assert fb.result().status_code == 200
    assert ra.status_code == 200 and took < 1.0


def test_answers_are_compressed(two):
    c, a, _ = two
    r = c.get(f"/timeline?metric=Tilt&dataset={a}", headers={"Accept-Encoding": "gzip"})
    assert r.status_code == 200
    if len(r.content) >= 1024:
        assert r.headers.get("content-encoding") == "gzip"


def test_timeline_rows_first_then_the_bar_marks_of_some_equipments(two):
    """PLAN P3: detail=roll = every equipment's rolls without the bar marks; eqs= only those equipments; the
    rows of both together = the full answer."""
    c, a, _ = two
    full = c.get(f"/timeline?metric=final_grade&dataset={a}").json()
    rows = c.get(f"/timeline?metric=final_grade&detail=roll&dataset={a}").json()
    assert rows["detail"] == "roll" and [e["equip_id"] for e in rows["equipments"]] == [e["equip_id"] for e in full["equipments"]]
    for e in rows["equipments"]:
        for r in e["rolls"]:
            assert r["partial"] and r["bars"] == [] and r["gaps"] == [] and "grades" not in r and "bands" not in r
    eq = full["equipments"][0]["equip_id"]
    part = c.get(f"/timeline?metric=final_grade&eqs={eq}&dataset={a}").json()
    assert [e["equip_id"] for e in part["equipments"]] == [eq]
    strip = lambda e: {**e, "rolls": [{k: v for k, v in r.items() if k != "in_progress"} for r in e["rolls"]]}  # noqa: E731
    assert strip(part["equipments"][0]) == strip(full["equipments"][0])
    assert c.get(f"/timeline?metric=Tilt&detail=x&dataset={a}").status_code == 422
