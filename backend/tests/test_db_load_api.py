"""DB load through the API against the seeded server: preview, catalogue, a load job with the DB
stages and transfer progress, a dataset per site, duplicates on a repeated load, cancel and a
failing login (no password in any answer)."""

from __future__ import annotations

import json
import time

import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    _, truth = seeded()
    cfg = tmp_path_factory.mktemp("cfg")
    site_yaml(cfg)
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        yield DatasetClient(c), truth, cfg
    mp.undo()


def _wait(c, job, timeout=120):
    t = time.time()
    while time.time() - t < timeout:
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            return s
        time.sleep(0.1)
    raise TimeoutError


DAY2 = {"from": "2026-11-03T00:00:00", "to": "2026-11-03T23:59:59"}


def test_preview_and_catalog(client):
    c, truth, _ = client
    pv = c.post("/sites/test/preview", json=DAY2).json()
    assert pv["n_rolls"] >= len(truth["window_day2"]["rolls_complete"]) and pv["rows"] > 0 and pv["est_bytes"] > 0
    cat = c.get("/sites/test/catalog?days=30").json()
    assert [e["equip"] for e in cat["equipments"]] == ["SEQ4", "SEQ5", "SEQ6"] and cat["models"] == ["MODEL-X", "MODEL-Y"]
    only = c.post("/sites/test/preview", json={**DAY2, "equips": ["SEQ5"], "models": ["DEL-X"]}).json()
    assert 0 < only["rows"] < pv["rows"] and only["n_equips"] == 1
    assert c.post("/sites/test/preview", json={**DAY2, "boundary": "nope"}).status_code == 422
    assert c.post("/sites/nope/preview", json=DAY2).status_code == 404


def test_db_load_makes_a_site_dataset_with_db_rolls(client):
    c, truth, _ = client
    job = c.post("/sites/test/load", json={**DAY2, "new_dataset": True}).json()["job_id"]
    s = _wait(c, job)
    assert s["status"] == "done", s["error"]
    assert [st["key"] for st in s["stages"]][:4] == ["connect", "preview", "fetch", "normalize"]
    assert s["source"] == "db" and s["transfer"]["rows"] == s["transfer"]["rows_total"] > 0
    ds_id = s["summary"]["dataset_id"]
    info = next(d for d in c.get("/datasets").json() if d["id"] == ds_id)
    assert info["source"] == "db" and info["site"] == "test" and info["schema_version"] == 2
    assert info["name"] == "test 2026-11-03~2026-11-03" and info["uploads"][0]["filter"]["boundary"] == "roll_complete"
    eqs = c.get(f"/equipments?dataset={ds_id}").json()
    assert sorted(e["equip_id"] for e in eqs) == ["SEQ4", "SEQ5", "SEQ6"]
    m = c.get(f"/equipments/SEQ4/matrix?dataset={ds_id}&product=MODEL-Y").json()
    assert m["roll_source"] == "db" and any(r["roll_id"].startswith("2@20261102T2310") for r in m["rows"])
    # the same period again: nothing new (duplicates by content), the dataset unchanged
    again = _wait(c, c.post("/sites/test/load", json={**DAY2, "dataset": ds_id}).json()["job_id"])
    assert again["status"] == "done" and again["summary"]["n_valid_bars"] == 0 and again["summary"]["n_already_loaded"] > 0


def test_other_site_never_joins_the_dataset(client, monkeypatch):
    c, _, cfg = client
    first = next(d for d in c.get("/datasets").json() if d["source"] == "db")
    d = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["other"] = d["sites"]["test"]  # a second site (same test server)
    (cfg / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_OTHER", _password())
    s = _wait(c, c.post("/sites/other/load", json={**DAY2, "equips": ["SEQ6"], "dataset": first["id"]}).json()["job_id"])
    assert s["status"] == "done" and s["summary"]["dataset_id"] != first["id"]
    assert next(x for x in c.get("/datasets").json() if x["id"] == s["summary"]["dataset_id"])["site"] == "other"


def test_cancel_and_failed_login_say_why_without_the_password(client, monkeypatch):
    c, _, _ = client
    real = dbapi.jobmod.jobs.start

    def start_cancelled(job):
        job.cancel = True
        real(job)
    monkeypatch.setattr(dbapi.jobmod.jobs, "start", start_cancelled)
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True}).json()["job_id"])
    assert s["status"] == "cancelled"
    monkeypatch.setattr(dbapi.jobmod.jobs, "start", real)
    monkeypatch.setenv("R2R_DB_PW_TEST", "Wrong-Pass-Never-Shown-9")
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True}).json()["job_id"])
    assert s["status"] == "failed" and "Login failed" in s["error"] and "Wrong-Pass-Never-Shown-9" not in str(s)
    monkeypatch.delenv("R2R_DB_PW_TEST")
    assert c.post("/sites/test/load", json=DAY2).status_code == 422  # no password: refused before queueing


def test_timeline_bar_cameras_and_roll_pick(client):
    c, truth, _ = client
    ds = next(d for d in c.get("/datasets").json() if d["source"] == "db" and d["site"] == "test")["id"]
    tl = c.get(f"/timeline?dataset={ds}").json()
    got = sorted(f"{e['equip_id']}|{r['roll_id'].split('@')[0]}" for e in tl["equipments"] for r in e["rolls"])
    assert got == sorted("|".join(k.split("|")[:2]) for k in truth["window_day2"]["rolls_complete"])
    seq5 = next(e for e in tl["equipments"] if e["equip_id"] == "SEQ5")["rolls"][0]
    assert seq5["layouts"] == [5] and seq5["n_ng"] == 1 and seq5["start"] < seq5["end"] and seq5["mean"] is not None
    assert tl["site"] == "test" and tl["unit"] == "µm/100층"
    # ④ camera drawing data: the 5-camera layout with the left-middle FP2
    bars = c.get(f"/equipments/SEQ5/bars?dataset={ds}").json()["bars"]
    b = next(x for x in bars if x["status"] == "valid")
    d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
    cams = d["nominal"]["cameras"]
    assert cams["layout"] == 5 and cams["stacking"] == "X" and len(cams["points"]) == 5
    fp2 = next(p for p in cams["points"] if p["channel"] == "FP2")
    assert fp2["pos"] == "mid" and fp2["xy_um"][1] == 0 and fp2["xy_um"][0] < 0
    y = next(x for x in c.get(f"/equipments/SEQ4/bars?dataset={ds}").json()["bars"] if x["status"] == "valid")
    dy = c.get(f"/bar?dataset={ds}&uid={y['uid']}").json()["nominal"]
    assert dy["cameras"]["stacking"] == "Y" and dy["parity_offset_um"]["odd"][1] == -1467.0
    # ③ only the rolls picked in ②
    m = c.get(f"/equipments/SEQ4/matrix?dataset={ds}&product=MODEL-Y").json()
    one = m["rows"][0]["roll_id"]
    picked = c.get(f"/equipments/SEQ4/matrix?dataset={ds}&product=MODEL-Y&only={one}").json()
    assert [r["roll_id"] for r in picked["rows"]] == [one] and len(m["rows"]) > 1


def test_old_schema_dataset_recomputes_to_schema_2(client):
    import json as _json
    c, _, _ = client
    from app.store import store as st
    ds = next(d for d in c.get("/datasets").json() if d["source"] == "db" and d["site"] == "test")
    assert ds["tz"] == "Asia/Seoul"
    f = st.registry.path(ds["id"]) / "dataset.json"
    info = _json.loads(f.read_text(encoding="utf-8"))
    info.pop("schema_version")  # as written before v0.5
    f.write_text(_json.dumps(info), encoding="utf-8")
    st.drop(ds["id"])
    assert next(d for d in c.get("/datasets").json() if d["id"] == ds["id"])["schema_version"] == 1
    r = c.post(f"/datasets/{ds['id']}/recompute").json()
    assert r["schema_version"] == 2 and r["n_bars"] == ds["n_bars"]
