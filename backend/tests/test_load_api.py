"""POST /load jobs: stages, dedup in four directions, conflicts, datasets, cancel, zip slip, SSE (D1 §9–10)."""

import io
import json
import time
import zipfile
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app
from conftest import DatasetClient
from app.store import Settings, store
from stacker_fixtures import fname, stacker_csv

T0 = datetime(2026, 10, 23, 8, 0, 0)


def _csv(bar, start=None, runs=(60,), seed=None, product="P1", equip="EQA"):
    start = start or T0 + timedelta(minutes=10 * bar)
    return fname(equip=equip, product=product, ts=start, bar=bar), stacker_csv(runs=runs, start=start, seed=seed or bar, dt_s=6)


def _zip(members: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for k, v in members.items():
            z.writestr(k, v)
    return buf.getvalue()


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    raw = tmp_path_factory.mktemp("raw_empty")
    store.settings = Settings(raw_dir=raw, meta_dir=store.settings.meta_dir.__class__(__file__).parents[2] / "data" / "meta",
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    with TestClient(app) as c:
        yield DatasetClient(c)


def _post(client, files: list[tuple[str, bytes]], **form):
    r = client.post("/load", files=[("files", (n, b, "application/octet-stream")) for n, b in files], data=form)
    assert r.status_code == 200, r.text
    return r.json()["job_id"]


def _wait(client, job_id, timeout=60):
    t = time.time()
    while time.time() - t < timeout:
        s = client.get(f"/load/{job_id}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            return s
        time.sleep(0.05)
    raise TimeoutError


def test_first_load_with_traps(client):
    n1, b1 = _csv(1)
    n2, b2 = _csv(2)
    n3, b3 = _csv(3, runs=(37, 60))  # restart → NG
    n4, b4 = _csv(4)
    z1 = _zip({f"day/{n1}": b1, f"day/{n2}": b2, "readme.txt": b"x", "../escape.csv": b"x"})
    z2 = _zip({f"other/{n2}": b2, f"nested.zip": _zip({f"deep/{n3}": b3})})  # zip ↔ zip duplicate
    files = [("StackerLayerData_EQA_P1_20261023_FPValue.zip", z1), ("b.zip", z2),
             (f"folder/{n1}", b1),  # zip ↔ csv duplicate
             (n4, b4), (f"copy/{n4}", b4),  # csv ↔ csv duplicate
             (n4.replace("Bar4", "Bar9"), b"LayerNum,Foo\n1,2\n"), ("notes.docx", b"x")]
    s = _wait(client, _post(client, files))
    assert s["status"] == "done", s["error"]
    assert [st["state"] for st in s["stages"]][-1] == "done"
    sm = s["summary"]
    assert sm["n_valid_bars"] == 4 and sm["n_ng_segments"] == 1
    assert sm["uploaded_at"] and sm["dataset_id"]
    assert sm["n_duplicates"] == 3  # zip↔zip, zip↔csv, csv↔csv
    assert sm["n_quarantined"] == 2  # zip slip + broken csv
    reasons = " ".join(f["reason"] for f in sm["quarantined"])
    assert "zip slip" in reasons and "헤더" in reasons
    assert {f["source"] for f in sm["ignored"]} >= {"notes.docx"}
    t = sm["equip_products"][0]
    assert t["equip_id"] == "EQA" and t["product"] == "P1" and t["active_fp"] == ["FP1", "FP2", "FP3", "FP4"]
    assert t["nominal_default"] and t["ref_layers"] == [60]
    ds = client.get("/datasets").json()
    assert len(ds) == 1 and ds[0]["default"] and ds[0]["format"] == "stacker_fpvalue_v1"
    assert ds[0]["name"].startswith("stacker_fpvalue_v1_")
    levels = {l["level"] for l in client.get(f"/load/{s['job_id']}").json()["logs"]}
    assert {"ng", "dup", "error"} <= levels
    # ribbon shows the NG segment next to its bar, excluded from the trend
    rb = client.get("/equipments/EQA/ribbon?metric=Tilt").json()
    labels = [b["label"] for b in rb["bars"]]
    assert labels == ["Bar1", "Bar2", "Bar3-NG1", "Bar3", "Bar4"]
    ng = rb["bars"][2]
    assert ng["status"] == "ng" and rb["trend"][2] is None
    assert next(b for b in rb["bars"] if b["label"] == "Bar3")["restarts"] == 1
    # report downloads
    csv_ = client.get(f"/load/{s['job_id']}/report?fmt=csv").text
    assert csv_.splitlines()[0].startswith("source,status,reason")
    assert json.loads(client.get(f"/load/{s['job_id']}/report").text)["summary"]["n_valid_bars"] == 4


def test_already_loaded_and_incremental(client):
    before = client.get("/datasets").json()[0]
    n1, b1 = _csv(1)
    n5, b5 = _csv(5)
    s = _wait(client, _post(client, [(n1, b1), (n5, b5)], dataset=before["id"]))  # the dataset on screen
    sm = s["summary"]
    assert sm["n_already_loaded"] == 1 and sm["n_valid_bars"] == 1
    compute = next(st for st in s["stages"] if st["key"] == "compute")
    assert compute["state"] == "done"
    after = client.get("/datasets").json()
    assert len(after) == 1 and after[0]["id"] == before["id"] and after[0]["n_bars"] == before["n_bars"] + 1
    assert [u["n_new"] for u in after[0]["uploads"]] == [4, 1] and all(u["at"] for u in after[0]["uploads"])


def test_conflict_default_and_resolve(client):
    start = T0 + timedelta(minutes=60)
    n, long_ = _csv(6, start=start, runs=(60,), seed=11)
    _, short = _csv(6, start=start, runs=(58,), seed=12)
    target = client.get("/datasets").json()[0]["id"]
    s = _wait(client, _post(client, [(n, short), ("again/" + n, long_)], dataset=target))
    sm = s["summary"]
    assert sm["n_conflicts"] == 1
    c = sm["conflicts"][0]
    rows = {o["n_rows"]: o["content_hash"] for o in c["options"]}
    assert c["chosen"] == rows[60]
    bars = client.get("/equipments/EQA/bars").json()["bars"]
    assert next(b for b in bars if b["bar_id"] == 6)["n_layers"] == 60
    r = client.post(f"/load/{s['job_id']}/resolve", json={"choices": {c["identity"]: rows[58]}}).json()
    assert r["changed"] == 1
    bars = client.get("/equipments/EQA/bars").json()["bars"]
    b6 = [b for b in bars if b["bar_id"] == 6]
    assert len(b6) == 1 and b6[0]["n_layers"] == 58 and b6[0]["layer_mismatch"]


def test_other_dataset_notice_and_format_split(client):
    n1, b1 = _csv(1)
    s = _wait(client, _post(client, [(n1, b1)], new_dataset="true", new_dataset_name="두번째"))
    sm = s["summary"]
    assert sm["n_valid_bars"] == 1 and len(sm["also_in_other"]) == 1
    assert sm["also_in_other"][0]["reason"].startswith("다른 데이터셋에도 있음")
    ds = client.get("/datasets").json()
    assert {d["name"] for d in ds} >= {"두번째"} and next(d for d in ds if d["name"] == "두번째")["default"]
    # a synthetic_v0 file never accumulates into a stacker dataset
    syn = "Stacking_num,FP1_X,FP1_Y,FP2_X,FP2_Y,FP3_X,FP3_Y,FP4_X,FP4_Y\n" + "\n".join(
        f"{k},{k * 0.01:.3f},0.5,0.2,{k * 0.02:.3f},-0.3,0.1,0.4,{(k % 3) * 0.1:.3f}" for k in range(1, 41))
    s2 = _wait(client, _post(client, [("EQ09_BAR0001.csv", syn.encode())]))
    assert s2["status"] == "done", s2["error"]
    fmts = {d["format"] for d in client.get("/datasets").json()}
    assert fmts == {"stacker_fpvalue_v1", "synthetic_v0"}
    default = next(d for d in client.get("/datasets").json() if d["default"])
    assert default["format"] == "synthetic_v0"


def test_switch_and_delete(client):
    ds = client.get("/datasets").json()
    first = next(d for d in ds if d["format"] == "stacker_fpvalue_v1" and d["name"] != "두번째")
    assert client.post(f"/datasets/{first['id']}/activate").status_code == 404  # no server-wide switch any more
    assert client.get(f"/equipments?dataset={first['id']}").json()[0]["equip_id"] == "EQA"
    second = next(d for d in ds if d["name"] == "두번째")
    assert client.delete(f"/datasets/{second['id']}").status_code == 200
    assert second["id"] not in {d["id"] for d in client.get("/datasets").json()}
    assert client.patch(f"/datasets/{first['id']}?name=실측1").json()["name"] == "실측1"


def test_delete_while_a_screen_writes_its_cache(client, monkeypatch):
    """Gate u204f: a screen's cache file written into the folder while it is removed made rmtree fail (500 · a half-deleted
    folder with only rolltrend/ · the registry unchanged). The delete tries again; the cache writers never make the folder again."""
    import shutil as sh

    from barshape import dataset as bds

    from app.rolltrend import heavy
    s = _wait(client, _post(client, [_csv(1)], new_dataset="true", new_dataset_name="지울것"))
    ds_id = s["summary"]["dataset_id"]
    path = store.registry.path(ds_id)
    real, calls = sh.rmtree, {"n": 0}

    def racing(p, *a, **k):  # the first try: a file appears in the folder after it was listed — as a screen's write
        calls["n"] += 1
        if calls["n"] == 1:
            (path / "rolltrend").mkdir(exist_ok=True)
            (path / "rolltrend" / "x.json").write_text("{}", encoding="utf-8")
            raise OSError(66, "Directory not empty")
        return real(p, *a, **k)
    monkeypatch.setattr(bds.shutil, "rmtree", racing)
    assert client.delete(f"/datasets/{ds_id}").status_code == 200
    assert calls["n"] == 2 and not path.exists()
    assert ds_id not in {d["id"] for d in client.get("/datasets").json()}
    # a writer that still holds the deleted data set does not bring its folder back
    from types import SimpleNamespace
    monkeypatch.setattr(heavy, "store", SimpleNamespace(data=SimpleNamespace(info={"id": ds_id}), registry=store.registry))
    assert heavy._dir() is None and not path.exists()
    assert client.delete(f"/datasets/{ds_id}").status_code == 404


def test_cancel_keeps_previous_dataset(client):
    active = next(d for d in client.get("/datasets").json() if d["default"])
    files = [_csv(100 + i, start=T0 + timedelta(hours=5, minutes=10 * i), runs=(300,)) for i in range(40)]
    job = _post(client, files, dataset=active["id"])
    client.post(f"/load/{job}/cancel")
    s = _wait(client, job)
    assert s["status"] == "cancelled"
    now = next(d for d in client.get("/datasets").json() if d["id"] == active["id"])
    assert now["id"] == active["id"] and now["n_bars"] == active["n_bars"] and now["updated"] == active["updated"]


def test_sse_stream(client):
    n, b = _csv(7)
    job = _post(client, [(n, b)])
    events = []
    with client.stream("GET", f"/load/{job}/events") as r:
        assert r.headers["content-type"].startswith("text/event-stream")
        for line in r.iter_lines():
            if line.startswith("data: "):
                events.append(json.loads(line[6:]))
    assert events[-1]["status"] == "done" and events[-1]["summary"]["n_valid_bars"] == 1
    assert all(len(e["stages"]) == 10 for e in events)  # … save · prepare (화면 준비, PLAN P1) · done
    assert events[-1]["progress"] == 1.0


def test_fp_varies_warning_text():
    from app.jobs import fp_varies_text
    assert fp_varies_text({"equip_id": "EQ010", "product": "M051", "active_fp": ["FP1", "FP2", "FP3", "FP4", "FP5"]}) == \
        "EQ010·M051 (FP1~FP5)"
    assert fp_varies_text({"equip_id": "E", "product": "P", "active_fp": ["FP1", "FP3", "FP4"]}) == "E·P (FP1,FP3,FP4)"


def test_file_bars_have_no_margin_rates(client):
    c = client
    eq = c.get("/equipments").json()[0]["equip_id"]
    b = next(x for x in c.get(f"/equipments/{eq}/bars").json()["bars"] if x["status"] == "valid")
    assert c.get(f"/bar?uid={b['uid']}").json()["margin"] is None


def test_missing_values_of_any_kind_are_null():
    import numpy as np
    import pandas as pd

    from app.store import _jsonable
    assert [_jsonable(v) for v in (pd.NA, pd.NaT, np.nan, None, np.float64("inf"))] == [None] * 5
    assert _jsonable(np.bool_(True)) is True and _jsonable(np.int64(3)) == 3.0


def test_no_full_gc_while_a_load_runs_and_back_after(monkeypatch):
    """P9: a load suspends the full garbage collection (its pauses stalled every screen request) and the
    thresholds come back after the grace time; nested loads restore once."""
    import gc

    from app import jobs
    monkeypatch.setattr(jobs, "GC_GRACE_S", 0.05)
    before = jobs._GC_SAVED or gc.get_threshold()  # an earlier test's load may still be in its grace time
    with jobs.no_full_gc():
        assert gc.get_threshold()[2] == 1 << 30
        with jobs.no_full_gc():
            assert gc.get_threshold()[2] == 1 << 30
        time.sleep(0.2)
        assert gc.get_threshold()[2] == 1 << 30  # the other load still runs
    time.sleep(0.2)
    assert gc.get_threshold() == before
