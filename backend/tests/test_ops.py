"""PLAN O2 · O3: 모두 다시 계산 takes only the datasets not ready for this version, in the background, one at a time,
and a second start is refused while it runs; the dataset list shows size, rows and whether the engine is current;
the disk answer has its free space and warning; the row cache is emptied without touching the datasets."""

from __future__ import annotations

import json
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import Settings, store
from barshape import dataset, io
from test_dataset import _ingest, _series

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture()
def client(tmp_path, monkeypatch):
    meta = io.load_meta(ROOT / "data" / "meta")
    root = tmp_path / "ds"
    store.settings = Settings(raw_dir=tmp_path / "raw", meta_dir=ROOT / "data" / "meta", datasets_dir=root, incoming_dir=tmp_path / "inc", n_workers=1)
    monkeypatch.setenv("R2R_CACHE_DIR", str(tmp_path / "cache"))
    ids = []
    for name in ("A", "B"):
        d = _ingest(_series("EQA", "P1", 3), meta, data=dataset.empty(name, "stacker_fpvalue_v1"))
        dataset.save(d, root)
        ids.append(d.info["id"])
    store.data = None
    with TestClient(app) as c:
        yield c, ids, root
    store.data = None


def _wait(c, timeout=120):
    t = time.time()
    while time.time() - t < timeout:
        s = c.get("/datasets/recompute-all").json()
        if s["status"] != "running":
            return s
        time.sleep(0.2)
    raise AssertionError("recompute-all did not finish")


def test_recompute_all_takes_only_what_is_stale(client):
    c, (a, b), root = client
    c.get(f"/datasets/{a}/view_settings")  # open A once: ready (summary tables)
    _wait(c) if c.get("/datasets/recompute-all").json()["status"] == "running" else None
    info = json.loads((root / b / "dataset.json").read_text(encoding="utf-8"))
    info["cache_key"] = "an older engine"
    (root / b / "dataset.json").write_text(json.dumps(info), encoding="utf-8")
    lst = {d["id"]: d for d in c.get("/datasets").json()}
    assert lst[b]["engine_current"] is False and lst[a]["engine_current"] is True
    assert lst[a]["size_bytes"] > 0 and lst[a]["n_rows"] > 0
    s = c.post("/datasets/recompute-all").json()
    assert s["status"] == "running" and s["total"] >= 1
    s = _wait(c)
    assert s["status"] == "done" and s["done"] == s["total"]
    done = {r["id"]: r for r in s["results"]}
    assert done[b]["ok"] and done[b]["recomputed"]
    assert c.get("/datasets").json() and {d["id"]: d for d in c.get("/datasets").json()}[b]["engine_current"] is True
    s2 = c.post("/datasets/recompute-all").json()  # nothing left to do
    assert _wait(c)["total"] == 0 or s2["total"] == 0


def test_disk_and_cache(client, tmp_path):
    c, _, _ = client
    cache = tmp_path / "cache" / "site1"
    cache.mkdir(parents=True)
    (cache / "slice.parquet").write_bytes(b"x" * 2048)
    d = c.get("/datasets/disk").json()
    assert d["free_bytes"] > 0 and d["total_bytes"] >= d["free_bytes"] and d["datasets_bytes"] > 0 and d["cache_bytes"] == 2048
    assert isinstance(d["warn"], bool)
    r = c.post("/datasets/cache/clear").json()
    assert r["cleared_bytes"] == 2048 and c.get("/datasets/disk").json()["cache_bytes"] == 0
    assert len(c.get("/datasets").json()) == 2  # the datasets are untouched


def test_load_guard_warns_by_memory(monkeypatch):
    """O7: a load's memory estimate (the process + rows × the measured bytes per row) against the PC's memory — over
    half of the available (else 60 % of the total) → warn and how many parts to split into."""
    from app import ops
    monkeypatch.setattr(ops, "memory", lambda: {"total_bytes": 16 * 2**30, "avail_bytes": 8 * 2**30})
    small = ops.load_guard(100_000)
    assert not small["warn"] and small["parts"] == 1 and small["est_bytes"] == ops.LOAD_BASE_BYTES + 100_000 * ops.LOAD_BYTES_PER_ROW
    assert not ops.load_guard(1_340_000)["warn"]  # a day ≈ 2.1 GB against half of 8 GB
    monkeypatch.setattr(ops, "memory", lambda: {"total_bytes": 8 * 2**30, "avail_bytes": 3 * 2**30})
    day = ops.load_guard(1_340_000)  # ≈ 2.1 GB against half of 3 GB
    assert day["warn"] and day["parts"] == 2
    monkeypatch.setattr(ops, "memory", lambda: {"total_bytes": 4 * 2**30, "avail_bytes": None})
    assert ops.load_guard(1_340_000)["parts"] == 2  # half of 60 % of 4 GB ≈ 1.2 GB
    monkeypatch.setattr(ops, "memory", lambda: {"total_bytes": None, "avail_bytes": None})
    assert ops.load_guard(10**9)["warn"] is False  # unknown: no guess
