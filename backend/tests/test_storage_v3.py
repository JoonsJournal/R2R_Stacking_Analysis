"""Storage 3 (PLAN 16차 P2, approval #2): the layer-level tables per equipment, read in part; older datasets are
converted when first opened — verified before the old files go, skipped when the disk is short, opened the old way
when it fails; the server keeps the layer tables of a few equipments only."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import summary
from app.main import app
from app.store import Settings, store
from barshape import dataset, io
from test_dataset import _ingest, _series

ROOT = Path(__file__).resolve().parents[2]


def _data(meta):
    d = _ingest([*_series("EQA", "P1", 5), *_series("EQB", "P1", 4), *_series("EQC", "P2", 3)], meta,
                data=dataset.empty("S", "stacker_fpvalue_v1"))
    return d


def _save_flat(data: dataset.Data, root: Path) -> Path:
    """A dataset as rc4 stage B and before wrote it: every table one parquet, no 'storage'."""
    p = root / data.info["id"]
    p.mkdir(parents=True)
    for name in dataset.TABLES:
        df = getattr(data, name)
        if df is not None and len(df.columns):
            dataset._for_parquet(df).to_parquet(p / f"{name}.parquet", index=False)
    info = {k: v for k, v in data.info.items() if k != "storage"}
    (p / "dataset.json").write_text(json.dumps(info, ensure_ascii=False, default=str), encoding="utf-8")
    return p


@pytest.fixture(scope="module")
def meta():
    return io.load_meta(ROOT / "data" / "meta")


def test_round_trip_and_parts(tmp_path, meta):
    d = _data(meta)
    dataset.save(d, tmp_path)
    p = tmp_path / d.info["id"]
    assert json.loads((p / "dataset.json").read_text(encoding="utf-8"))["storage"] == dataset.STORAGE
    assert not (p / "layers.parquet").exists() and (p / "parts" / "EQA" / "layer_disp.parquet").exists()
    back = dataset.load(p)
    for name in dataset.TABLES:
        a = getattr(d, name)
        if len(a.columns):
            pd.testing.assert_frame_equal(dataset._for_parquet(a).reset_index(drop=True), getattr(back, name).reset_index(drop=True),
                                          check_dtype=False)
    lazy = dataset.load(p, lazy=True)
    assert lazy.lazy_path == p and lazy.layers.empty and lazy.layer_disp.empty and len(lazy.bar_features) == len(d.bar_features)
    part = dataset.read_part(p, "EQB", "layer_disp")
    want = back.layer_disp[back.layer_disp.equip_id == "EQB"].reset_index(drop=True)
    pd.testing.assert_frame_equal(part, want, check_dtype=False)
    with pytest.raises(ValueError):
        dataset.save(lazy, tmp_path)  # a lazily read dataset is never written back (it would lose its layers)


def test_a_failed_check_leaves_the_dataset_as_it_was(tmp_path, meta, monkeypatch):
    d = _data(meta)
    p = _save_flat(d, tmp_path)
    before = sorted(x.name for x in p.iterdir())
    real = dataset._read_parts
    monkeypatch.setattr(dataset, "_read_parts", lambda path, name: real(path, name).iloc[1:])
    with pytest.raises(dataset.StorageMismatch):
        dataset.save(dataset.load(p), tmp_path, verify=True)
    assert sorted(x.name for x in p.iterdir()) == before and not any(x.name.startswith(".") for x in tmp_path.iterdir())


@pytest.fixture()
def server(tmp_path):
    store.settings = Settings(raw_dir=tmp_path / "raw", meta_dir=ROOT / "data" / "meta", datasets_dir=tmp_path / "ds",
                              incoming_dir=tmp_path / "inc", n_workers=1)
    (tmp_path / "ds").mkdir()
    store.data = None
    with TestClient(app) as c:
        yield c, tmp_path / "ds"
    store.data = None


def _answers(c, ds):
    eqs = c.get(f"/equipments?dataset={ds}").json()
    out = {"equipments": eqs, "timeline": c.get(f"/timeline?metric=Tilt&dataset={ds}").json()}
    for e in eqs:
        for p in e["products"]:
            out[("matrix", e["equip_id"], p["product"])] = c.get(
                f"/equipments/{e['equip_id']}/matrix?product={p['product']}&metric=Tilt&dataset={ds}").json()
            bars = c.get(f"/equipments/{e['equip_id']}/bars?product={p['product']}&dataset={ds}").json()["bars"]
            for b in bars[:2]:
                out[("bar", b["uid"])] = c.get(f"/bar?uid={b['uid']}&dataset={ds}").json()
    for v in out.values():
        if isinstance(v, dict):
            v.pop("now", None)
    return out


def test_an_older_dataset_is_converted_once_with_the_same_answers(server, meta):
    c, root = server
    d = _data(meta)
    ref = dataset.refresh(d, meta)  # the engine of this version (no recompute at the open)
    p = _save_flat(ref, root)
    dataset.Registry(root).activate(ref.info["id"])
    ds = ref.info["id"]
    # the old way (as rc4 stage B opened it): every table in memory
    store.data = None
    old_v = store.put(dataset.load(p))
    summary.ensure(old_v, None)
    before = _answers(c, ds)
    store.data = None
    after = _answers(c, ds)  # first open: converted in the worker process, then read in part
    v = store.views[ds]
    assert v.data.lazy_path == p and v.summary is not None and v.notice is None
    assert json.loads((p / "dataset.json").read_text(encoding="utf-8"))["storage"] == dataset.STORAGE
    assert not (p / "layers.parquet").exists() and not (p / "layer_disp.parquet").exists()
    assert after == before
    info = next(x for x in c.get("/datasets").json() if x["id"] == ds)
    assert info["storage"] == dataset.STORAGE and info["notice"] is None


def test_short_disk_or_a_failure_opens_the_old_way_with_a_notice(server, meta, monkeypatch):
    c, root = server
    d = dataset.refresh(_data(meta), meta)
    p = _save_flat(d, root)
    ds = d.info["id"]
    # the worker's own check (called here in process): the disk is short → nothing converted
    monkeypatch.setattr(summary.shutil, "disk_usage", lambda _: type("U", (), {"free": 10})())
    r = summary.prepare_at(str(p), str(ROOT / "data" / "meta"), 1)
    assert r["storage"] is None and "디스크 여유" in r["notice"] and (p / "layers.parquet").exists()
    monkeypatch.setattr(summary, "prepare", lambda *a: r)
    store.data = None
    assert c.get(f"/equipments?dataset={ds}").status_code == 200
    v = store.views[ds]
    assert v.data.lazy_path is None and len(v.data.layer_disp) and "디스크 여유" in v.notice
    assert "디스크 여유" in next(x for x in c.get("/datasets").json() if x["id"] == ds)["notice"]

    def boom(*a):
        raise RuntimeError("worker died")
    monkeypatch.setattr(summary, "prepare", boom)
    store.data = None
    assert c.get(f"/timeline?metric=Tilt&dataset={ds}").status_code == 200  # still works
    assert "변환에 실패" in store.views[ds].notice and (p / "layers.parquet").exists()


def test_the_server_keeps_a_few_equipments_layers(server, meta, monkeypatch):
    c, root = server
    d = dataset.refresh(_data(meta), meta)
    dataset.save(d, root)
    ds = d.info["id"]
    monkeypatch.setattr(dataset, "loader_settings", lambda: {**json.loads(dataset.LOADER_SETTINGS_PATH.read_text(encoding="utf-8")),
                                                             "layer_cache_equips": 2})
    for e in ("EQA", "EQB", "EQC"):
        b = c.get(f"/equipments/{e}/bars?dataset={ds}").json()["bars"][0]
        assert c.get(f"/bar?uid={b['uid']}&dataset={ds}").status_code == 200
    v = store.views[ds]
    assert v.data.lazy_path is not None and v.data.layer_disp.empty
    assert {k[0] for k in v.parts} <= {"EQB", "EQC"} and len({k[0] for k in v.parts}) <= 2


def test_stream_ingest_same_as_whole(tmp_path, meta):
    """rc4 memory: a new dataset computed in equipment pieces (each piece's layer tables written at once) is the
    same dataset as the one computed whole."""
    def raws():
        return [*_series("EQA", "P1", 5), *_series("EQB", "P1", 4), *_series("EQC", "P2", 3)]
    whole = dataset.ingest(dataset.empty("S", "stacker_fpvalue_v1", ds_id="w0"), raws(), meta, n_workers=1)
    rs = raws()
    st = dataset.ingest_stream(dataset.empty("S", "stacker_fpvalue_v1", ds_id="s0"), rs, meta, tmp_path / "spill",
                               n_workers=1, piece_layers=1)
    assert all(r is None for r in rs) and st.layers.empty and st.spill_dir is not None
    dataset.save(whole, tmp_path)
    dataset.save(st, tmp_path)
    assert not (tmp_path / "spill" / "parts").exists()
    a, b = dataset.load(tmp_path / "w0"), dataset.load(tmp_path / "s0")
    for name in dataset.TABLES:
        x, y = getattr(a, name), getattr(b, name)
        if name == "segments" or len(x.columns):
            pd.testing.assert_frame_equal(x.reset_index(drop=True), y.reset_index(drop=True), check_dtype=False)
    assert sorted(p.name for p in (tmp_path / "s0" / "parts").iterdir()) == ["EQA", "EQB", "EQC"]
