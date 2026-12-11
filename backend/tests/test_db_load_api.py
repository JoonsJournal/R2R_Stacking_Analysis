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
    cat = c.get("/sites/test/catalog").json()  # the hour before the newest row (+ cache): SEQ6's last roll
    assert "SEQ6" in [e["equip"] for e in cat["equipments"]] and cat["until"].startswith("2026-11-04T22:34")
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
    warn = [x["msg"] for x in s["logs"] if "기본 설계값" in x["msg"]]
    assert len(warn) <= 1 and all("기본 설계값 사용 제품 모델" in w for w in warn)  # one line for all models
    sp = s["summary"]["split"]  # where the time went: 다운로드 (connect · preview · fetch) / 분석 (the rest)
    assert sp == s["split"] or sp["download_s"] == s["split"]["download_s"]
    assert sp["download_s"] > 0 and sp["analysis_s"] > 0
    assert sp["download_s"] + sp["analysis_s"] <= s["elapsed_s"] + 0.2
    assert set(s["stage_s"]) >= {"connect", "preview", "fetch", "normalize"}
    fpw = [x["msg"] for x in s["logs"] if "활성 FP 채널" in x["msg"]]
    assert len(fpw) <= 1  # one line for all equipment · model pairs
    mc = s["summary"]["margin_check"]  # company margin rates reproduced (seed = company formula)
    assert mc["median_pp"] <= 0.0005 and mc["grade_match"] == 1.0
    ds_id = s["summary"]["dataset_id"]
    info = next(d for d in c.get("/datasets").json() if d["id"] == ds_id)
    assert info["source"] == "db" and info["site"] == "test" and info["schema_version"] == 3
    assert info["country"] == "KR" and info["tz"] == "Asia/Seoul"  # (8단계 §4: the data set says its country · time zone)
    assert info["name"] == "test 2026-11-03~2026-11-03" and info["uploads"][0]["filter"]["boundary"] == "time"
    # (U-133 · review S5-11 조건 2: the load writes that it split the dummy layers off — this data set is never told to load again)
    assert info["uploads"][0]["dummy_split"] == 1 and info["uploads"][0]["additional_datum"] in (True, False) and info["dummy_reload"] is False
    eqs = c.get(f"/equipments?dataset={ds_id}").json()
    assert sorted(e["equip_id"] for e in eqs) == ["SEQ4", "SEQ5", "SEQ6"]
    m = c.get(f"/equipments/SEQ4/matrix?dataset={ds_id}&product=MODEL-Y").json()
    # time boundary: the roll across midnight is held from 00:00 here (its 11/2 part joins when loaded)
    assert m["roll_source"] == "db" and any(r["roll_id"].startswith("2@20261103T0000") for r in m["rows"])
    # the same period again: the dataset already holds it whole — nothing is read (E6), the dataset unchanged
    again = _wait(c, c.post("/sites/test/load", json={**DAY2, "dataset": ds_id}).json()["job_id"])
    assert again["status"] == "done" and again["summary"]["n_valid_bars"] == 0
    assert any("이미 있는 구간은 받지 않음" in x["msg"] for x in again["logs"]) and not (again["transfer"] or {}).get("rows")


def test_other_site_never_joins_the_dataset(client, monkeypatch):
    c, _, cfg = client
    first = next(d for d in c.get("/datasets").json() if d["source"] == "db")
    d = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["other"] = d["sites"]["test"]  # a second site (same test server)
    (cfg / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_OTHER", _password())
    chk = c.post("/sites/other/merge_check", json={**DAY2, "dataset": first["id"]}).json()
    assert not chk["ok"] and "다른 사이트(test)" in chk["reasons"][0] and chk["target"]["id"] == first["id"]
    r = c.post("/sites/other/load", json={**DAY2, "equips": ["SEQ6"], "dataset": first["id"]})
    assert r.status_code == 409 and "다른 사이트" in r.json()["detail"]
    s = _wait(c, c.post("/sites/other/load", json={**DAY2, "equips": ["SEQ6"], "new_dataset": True}).json()["job_id"])
    assert s["status"] == "done" and s["summary"]["dataset_id"] != first["id"]
    assert next(x for x in c.get("/datasets").json() if x["id"] == s["summary"]["dataset_id"])["site"] == "other"


DAY1 = {"from": "2026-11-02T00:00:00", "to": "2026-11-02T23:59:59"}
DAY3 = {"from": "2026-11-04T00:00:00", "to": "2026-11-04T23:59:59"}


def test_merge_counts_new_updated_skipped_and_checks(client, monkeypatch):
    """11/2 → add 11/3 → 11/3 again → 11/4 → the still-stacking bar grows → 11/4 again = 1 updated."""
    c, truth, cfg = client
    mod = __import__("dbtest").seed_module()
    mod.e2e_reset()
    d = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    # cache off: e2e_append adds rows with old timestamps (a real DB only adds them within the 20-min lag)
    d["sites"]["merge"] = {**d["sites"]["test"], "table": mod.E2E_TABLE, "cache": False}
    (cfg / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_MERGE", _password())
    n_bars = lambda rolls: sum(len(r["bars"]) for r in rolls)  # noqa: E731
    touching = lambda w: [r for r in truth["rolls"] if r["first_time"] <= w["to"] and r["last_time"] >= w["from"]]  # noqa: E731

    def load(w, **kw):  # roll complete: whole rolls on both sides of midnight (the time boundary: test_db_stitch)
        s = _wait(c, c.post("/sites/merge/load", json={**w, "boundary": "roll_complete", **kw}).json()["job_id"])
        assert s["status"] == "done", s["error"]
        return s
    s = load({**DAY1, "models": ["MODEL-Y"]}, new_dataset=True)
    ds = s["summary"]["dataset_id"]
    # a model the dataset does not have → the screen asks; another engine → refused
    chk = c.post("/sites/merge/merge_check", json={**DAY2, "dataset": ds}).json()
    assert chk["ok"] and chk["new_models"] == ["MODEL-X"] and chk["target"]["name"].startswith("merge 2026-11-02")
    s = load(DAY1, dataset=ds)  # MODEL-X rolls of 11/2 join; MODEL-Y ones are skipped
    one = [r for r in touching(DAY1)]
    assert s["summary"]["merge"] == {"new": n_bars([r for r in one if r["equip"] == "SEQ5"]), "updated": 0,
                                     "skipped": n_bars([r for r in one if r["equip"] != "SEQ5"])}
    # 11/3: only the SEQ4 roll across midnight (read whole by both days) is already there
    s = load(DAY2, dataset=ds)
    both = [r for r in touching(DAY2) if r in one]
    assert s["summary"]["merge"] == {"new": n_bars(touching(DAY2)) - n_bars(both), "updated": 0, "skipped": n_bars(both)}
    s = load(DAY2, dataset=ds)
    assert s["summary"]["merge"] == {"new": 0, "updated": 0, "skipped": n_bars(touching(DAY2))}
    load(DAY3, dataset=ds)
    tl = c.get(f"/timeline?dataset={ds}").json()
    assert sum(len(e["rolls"]) for e in tl["equipments"]) == len(truth["rolls"])
    assert mod.e2e_append() == mod.N_LAYERS - 64
    s = load(DAY3, dataset=ds)
    assert s["summary"]["merge"] == {"new": 0, "updated": 1, "skipped": n_bars(touching(DAY3)) - 1}
    # another engine version → refused with the reason
    p = dbapi.jobmod.store.registry.path(ds) / "dataset.json"
    info = json.loads(p.read_text(encoding="utf-8"))
    p.write_text(json.dumps({**info, "cache_key": "old"}), encoding="utf-8")
    chk = c.post("/sites/merge/merge_check", json={**DAY2, "dataset": ds}).json()
    assert not chk["ok"] and "엔진 버전" in chk["reasons"][0]
    assert c.post("/sites/merge/load", json={**DAY2, "dataset": ds}).status_code == 409
    p.write_text(json.dumps(info), encoding="utf-8")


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
    ei = s["error_info"]  # classified: 권한 · DB 연결 stage · error 18456 — no user, host or password in the text
    assert s["status"] == "failed" and ei["kind"] == "permission" and ei["code"] == 18456 and "권한" in s["error"]
    assert "Wrong-Pass-Never-Shown-9" not in str(s) and "sa" not in s["error"].split() and "127.0.0.1" not in str(s["error"])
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
    # roll bar marks (② 확대): bar ticks from the roll start, the restarted bar's restart point, the equipment's model
    assert seq5["bars"][0][0] == 0 and all(b[0] <= b[1] for b in seq5["bars"])
    # a restart (LAYER_NO back to 1 inside a bar → "BarN-NG1" + "BarN") is a mark inside that one bar tick
    restarted = {b["label"].split("-NG")[0] for b in c.get(f"/equipments/SEQ5/bars?dataset={ds}").json()["bars"]
                 if "-NG" in b["label"]}
    assert sum(len(b) == 3 for e in tl["equipments"] if e["equip_id"] == "SEQ5" for r in e["rolls"]
               for b in r["bars"]) == len(restarted)
    e5 = next(e for e in tl["equipments"] if e["equip_id"] == "SEQ5")
    assert e5["n_rolls"] == len(e5["rolls"]) and e5["model"] in e5["models"]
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
    assert m["roll_source"] == "db" and m["gap_db"] == 180.0  # badge: 롤 구분 = DB(롤 코드·연속성)


def test_bar_neighbors_and_margin_rates(client):
    c, _, _ = client
    ds = next(d for d in c.get("/datasets").json() if d["source"] == "db" and d["site"] == "test")["id"]
    bars = c.get(f"/equipments/SEQ4/bars?dataset={ds}").json()["bars"]
    by_roll: dict = {}
    for b in bars:
        by_roll.setdefault(b["roll_id"], []).append(b)
    rid, rb = max(by_roll.items(), key=lambda kv: len(kv[1]))
    assert len(rb) >= 2
    first = c.get(f"/bar/neighbors?dataset={ds}&uid={rb[0]['uid']}").json()
    assert first["index"] == 1 and first["n"] >= 2 and first["next"]["uid"] == rb[1]["uid"] and not first["next"]["crosses_roll"]
    last = c.get(f"/bar/neighbors?dataset={ds}&uid={rb[-1]['uid']}").json()
    assert last["index"] == last["n"] and last["prev"]["uid"] == rb[-2]["uid"]
    assert last["next"] is None or last["next"]["crosses_roll"]  # past the roll's end: the next roll's first bar
    rolls_order = list(dict.fromkeys(b["roll_id"] for b in bars))
    if rolls_order.index(rid) > 0:
        assert first["prev"]["crosses_roll"] and first["prev"]["roll_id"] != rid
    ng = [b for b in bars if b["status"] == "ng"]
    if ng:  # NG / incomplete bars are steps too, with their status
        nb = c.get(f"/bar/neighbors?dataset={ds}&uid={ng[0]['uid']}").json()
        assert nb["n"] >= 1
    # ④ layer detail: the company's point margin rates next to ours (seed = the company formula)
    d = c.get(f"/bar?dataset={ds}&uid={rb[0]['uid']}&ref=datum").json()
    mg = d["margin"]
    assert mg and mg["points"][:4] == ["FP1", "FP2", "FP3", "FP4"] and len(mg["l_db"]) == len(d["layers"]["layer_idx"])
    pairs = [(a, b) for la, lb in zip(mg["l_calc"], mg["l_db"]) for a, b in zip(la, lb) if a is not None and b is not None]
    assert pairs and max(abs(a - b) for a, b in pairs) <= 0.01
    assert all(g in (1, 2, 3, 4) for g in mg["grade_calc"] if g is not None) and mg["L_um"][0] > 0


def test_cams_actual_datum_and_d_per_camera(client):
    """④ coordinate modes (D2 2.3): every used camera, actual = the DB value (Y stacking taken back out),
    d = actual − Datum = the engine's Datum displacement, our L / W from d = the load's at N = 20."""
    import numpy as np
    c, _, _ = client
    ds = next(d for d in c.get("/datasets").json() if d["source"] == "db" and d["site"] == "test")["id"]
    want = {"SEQ4": 4, "SEQ6": 6}
    for eq, k in want.items():
        b = next(b for b in c.get(f"/equipments/{eq}/bars?dataset={ds}").json()["bars"] if b["status"] == "valid")
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        cams = d["cams"]
        assert sorted(p["channel"] for p in cams["points"]) == [f"FP{i}" for i in range(1, k + 1)], eq  # corners first
        assert cams["n"] == 20 and len(cams["points"][0]["x"]) == len(d["layers"]["layer_idx"])
        li = np.array(d["layers"]["layer_idx"])
        for p in cams["points"]:
            x, dx = np.array(p["x"], float), np.array(p["dx"], float)
            datum = np.where(li % 2 == 1, p["datum_odd"][0], p["datum_even"][0])
            assert np.allclose(x - datum, dx, atol=2e-3)
            first = li <= 20
            for par in (0, 1):
                assert abs(dx[first & (li % 2 == par)].mean()) < 1e-3
        # corner cameras: d is the engine's Datum displacement (no outlier in the seed's clean bars)
        corners = {"TL": "l1", "TR": "l2", "BR": "l3", "BL": "l4"}
        oc = np.array(d["layers"]["outlier_corner"])
        for p in cams["points"]:
            if p["corner"] in corners:
                eng = np.array(d["layers"]["d"][corners[p["corner"]] + "_x"])
                assert np.allclose(np.array(p["dx"], float)[oc < 0], eng[oc < 0], atol=2e-3), (eq, p["channel"])
        if eq == "SEQ4":  # Y stacking 1467: the DB values have odd layers low by AB_STACK_Y
            assert cams["fp_raw"]  # rc5: stored as in the DB
            p = cams["points"][0]
            assert p["datum_odd"][1] - p["datum_even"][1] == pytest.approx(-1467, abs=20)
            mg = d["margin"]
            ours = [(a, b) for p in cams["points"] if p["channel"] in mg["points"]
                    for a, b in zip(p["l_pct"], [r[mg["points"].index(p["channel"])] for r in mg["l_calc"]])
                    if a is not None and b is not None]
            assert ours and max(abs(a - b) for a, b in ours) < 1e-3
        else:
            assert {p["channel"]: p["corner"] for p in cams["points"]}["FP2"] == "mid"  # 6 cameras: FP2 left middle
    # another N moves the Datum, not actual
    b = next(b for b in c.get(f"/equipments/SEQ4/bars?dataset={ds}").json()["bars"] if b["status"] == "valid")
    a20 = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()["cams"]["points"][0]
    a40 = c.get(f"/bar?dataset={ds}&uid={b['uid']}&n=40").json()["cams"]["points"][0]
    assert a20["x"] == a40["x"] and a20["datum_odd"] != a40["datum_odd"]


def test_cams_of_a_camera_off_for_the_whole_bar(client):
    """SEQ5 Bar2 (seed): FP2 OFF for the whole bar — it comes with its DB values (junk) and off = True, but
    no Datum, d or margin rates; the other cameras' values are those of a bar without it."""
    c, _, _ = client
    s = _wait(c, c.post("/sites/test/load", json={"from": "2026-11-02T00:00:00", "to": "2026-11-02T23:59:59", "equips": ["SEQ5"],
                                                   "new_dataset": True, "new_dataset_name": "day1-seq5"}).json()["job_id"])
    assert s["status"] == "done", s["error"]
    ds = s["summary"]["dataset_id"]
    try:
        _cams_off_checks(c, ds)
    finally:
        c.delete(f"/datasets/{ds}")


def _cams_off_checks(c, ds):
    cands = [c.get(f"/bar?dataset={ds}&uid={b['uid']}").json() for b in c.get(f"/equipments/SEQ5/bars?dataset={ds}").json()["bars"]
             if b["bar_id"] == 2 and b["status"] == "valid"]
    d = next(x for x in cands if any(p["off"] for p in x["nominal"]["cameras"]["points"]))  # roll R-011
    pts = {p["channel"]: p for p in d["cams"]["points"]}
    assert set(pts) == {"FP1", "FP2", "FP3", "FP4", "FP5"}
    off = pts["FP2"]
    assert off["off"] and not any(p["off"] for ch, p in pts.items() if ch != "FP2")
    assert any(v not in (None, 0) for v in off["x"])  # the DB values (junk), not zeros
    assert off["datum_odd"] == [None, None] and all(v is None for v in off["dx"])
    assert off["l_pct"] is None or all(v is None for v in off["l_pct"])
    assert all(v is not None for v in pts["FP1"]["dx"])


def test_roll_layers_grade_and_margin_min_and_the_margin_box_inputs(client):
    """③ layer heatmap: grade = the DB GRADE (1–5) else ours, margin_min = min DB L / W_Margin_i of the layer;
    the bar's A / B / C for the colours; BarDetail.margin carries L / W and A / B / C for the ④ boxes."""
    import numpy as np
    c, _, _ = client
    ds = next(d for d in c.get("/datasets").json() if d["source"] == "db" and d["site"] == "test")["id"]
    m = c.get(f"/equipments/SEQ4/matrix?dataset={ds}").json()
    roll = m["rows"][0]["roll_id"]
    g = c.get("/equipments/SEQ4/roll_layers", params={"dataset": ds, "roll": roll, "param": "grade"}).json()
    mm = c.get("/equipments/SEQ4/roll_layers", params={"dataset": ds, "roll": roll, "param": "margin_min"}).json()
    assert g["unit"] == "" and mm["unit"] == "%"
    b0 = g["bars"][0]
    assert len(b0["limits"]) == 3 and all(x is not None for x in b0["limits"])
    vals = [v for v in g["values"][0] if v is not None]
    assert vals and set(vals) <= {1, 2, 3, 4, 5}
    d = c.get(f"/bar?dataset={ds}&uid={b0['uid']}").json()
    mg = d["margin"]
    for k in ("L_um", "W_um", "A", "B", "C"):
        assert mg[k] and mg[k][0] is not None, k
    # margin_min of a layer = the smallest DB rate over its points
    j = 29  # layer 30
    k = d["layers"]["layer_idx"].index(30)
    want = np.nanmin(np.array([x for x in mg["l_db"][k] + mg["w_db"][k] if x is not None], float))
    assert mm["values"][0][j] == pytest.approx(want, abs=1e-3)
    assert g["values"][0][j] == int(d["layers"]["grade"][k])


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
    assert r["schema_version"] == 3 and r["n_bars"] == ds["n_bars"]


@needs_db
def test_a_dummy_bars_grade_is_ours_not_the_sites(client, monkeypatch):
    """U-133 (review S5-14b §3 ② — the user 11/25: dummies out of the grades): the site's GRADE of a dummy bar counts its
    dummies (made worse here: E on every row of the dummy bars — ours never says E: A ~ D) — the screens show ours
    (grade_calc) for those bars, the site's for the others (D on every row of them here — the site's own, as before). Through the load and the matrix's final grade (the store's parts — one rule)."""
    from dbtest import seed_module
    from test_db_conn import HOST, PORT
    c, _, cfg = client
    mod = seed_module()
    rows, truth = mod.generate_dummy()
    gi, ri, bi = mod.COLUMNS.index("GRADE"), mod.COLUMNS.index("Roll"), mod.COLUMNS.index("BAR_NO")
    dummy = {(r["roll"], b["bar_no"]) for r in truth["rolls"] for b in r["bars"] if (b.get("dummy") or 0) >= 1}
    rows = [tuple((5 if (row[ri], row[bi]) in dummy else 4) if i == gi else v for i, v in enumerate(row)) for row in rows]
    mod.seed(rows, HOST, PORT, "log.BarsData_dummy_g")
    d = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["dummyg"] = {**d["sites"]["test"], "table": "log.BarsData_dummy_g"}
    (cfg / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_DUMMYG", _password())
    s = _wait(c, c.post("/sites/dummyg/load", json={"from": "2026-11-02T00:00:00", "to": "2026-11-04T23:59:59", "new_dataset": True}).json()["job_id"])
    assert s["status"] == "done", s
    ds = s["summary"]["dataset_id"]
    m = c.get("/equipments/DEQ7/matrix", params={"product": "MODEL-Y", "metric": "final_grade", "col_mode": "bar", "dataset": ds}).json()
    rows_ = {r_i: r["roll_id"].split("@")[0] for r_i, r in enumerate(m["rows"])}
    cl = m["cells"]
    got = {(rows_[cl["row"][i]], int(str(cl["label"][i]).replace("Bar", "").split("-")[0])): cl["final_grade"][i] for i in range(len(cl["uid"]))}
    dum = [g for k, g in got.items() if k in dummy]
    plain = [g for k, g in got.items() if k not in dummy]
    assert len(dum) >= 10 and "E" not in dum and all(g is not None for g in dum), dum  # (ours — never the site's E)
    assert plain and all(g == "D" for g in plain), plain  # (the site's — as before)
    # the bar's own screen (review of the rule: a blanked site rate must not drop the bar's margin — ours stand; the
    # design L · W stay — they are the bar's design, not counted; the layer grades never read "nan")
    uid = next(cl["uid"][i] for i in range(len(cl["uid"])) if (rows_[cl["row"][i]], int(str(cl["label"][i]).replace("Bar", "").split("-")[0])) in dummy)
    rb = c.get("/bar", params={"uid": uid, "dataset": ds})
    assert rb.status_code == 200, rb.text[:300]
    b = rb.json()
    mg = b["margin"]
    assert mg is not None and any(v is not None for v in mg["margin_calc"]) and all(v is None for v in mg["margin_db"]), mg and list(mg)
    assert any(v is not None for v in mg["L_um"]) and any(v is not None for v in mg["W_um"])
    assert all(g is None or g not in ("nan", "None") for g in b["layers"]["grade"])


@needs_db
def test_the_run_charts_dummy_layers_as_the_site_wrote_them(client, monkeypatch):
    """U-136 (S5_U136_걸음0 §1): a dummy bar's dummy layers come from the data set's db_rows (its src.db_index range) —
    the last piece's LAYER_NO ≤ n, per camera; bars without dummies not there; 'rel' less the bar's own parity Datum; the
    run chart's own answer untouched (a separate question)."""
    from dbtest import seed_module
    from test_db_conn import HOST, PORT
    c, _, cfg = client
    mod = seed_module()
    rows, truth = mod.generate_dummy()
    mod.seed(rows, HOST, PORT, "log.BarsData_dummy_r")
    d = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["dummyr"] = {**d["sites"]["test"], "table": "log.BarsData_dummy_r"}
    (cfg / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_DUMMYR", _password())
    s = _wait(c, c.post("/sites/dummyr/load", json={"from": "2026-11-02T00:00:00", "to": "2026-11-04T23:59:59", "new_dataset": True}).json()["job_id"])
    assert s["status"] == "done", s
    ds = s["summary"]["dataset_id"]
    m = c.get("/equipments/DEQ7/matrix", params={"product": "MODEL-Y", "dataset": ds}).json()
    rolls = [r["roll_id"] for r in m["rows"]]
    want = {(r["roll"], b["bar_no"]): b.get("dummy") or 0 for r in truth["rolls"] for b in r["bars"]}
    a = c.get("/equipments/DEQ7/fp-run-dummies", params={"rolls": ",".join(rolls), "product": "MODEL-Y", "dataset": ds})
    assert a.status_code == 200, a.text[:400]
    a = a.json()
    r = c.get("/equipments/DEQ7/fp-run-dummies", params={"rolls": ",".join(rolls), "product": "MODEL-Y", "dataset": ds, "value": "rel"}).json()
    bars = {x["uid"]: x for x in c.get("/equipments/DEQ7/bars", params={"product": "MODEL-Y", "dataset": ds}).json()["bars"]}
    assert a["recorded"] == sum(1 for n in want.values() if n) and a["estimated"] == 0  # (a restart inside the dummies too — its last piece starts with them)
    for uid, b in a["bars"].items():
        key = (bars[uid]["roll_id"].split("@")[0], int(str(bars[uid]["label"]).replace("Bar", "").split("-")[0]))
        assert b["n"] == want[key] and b["layers"] == list(range(1, b["n"] + 1)), (key, b["n"], b["layers"])
        for ch, v in b["cams"].items():
            assert len(v["x"]) == len(v["y"]) == b["n"]
            for ax in ("x", "y"):  # (raw − rel = the bar's Datum of that parity: one value per parity)
                diff = {k % 2: set() for k in b["layers"]}
                for k, p, q in zip(b["layers"], r["bars"][uid]["cams"][ch][ax], v[ax]):
                    if p is not None and q is not None:
                        diff[k % 2].add(round(q - p, 2))
                assert all(len(x) <= 1 for x in diff.values()), (uid, ch, ax, diff)
    # U-136 걸음 1 (§3 · §5 #2 · #3): fp-run?dummy=rec — each dummy bar's n columns in front of its product columns, its
    # values apart (dv); the product's columns · values · averages as without (not one changed); 'est' asks none here
    q = {"rolls": ",".join(rolls), "product": "MODEL-Y", "dataset": ds, "max_points": 100000}
    off = c.get("/equipments/DEQ7/fp-run", params=q).json()
    on = c.get("/equipments/DEQ7/fp-run", params={**q, "dummy": "rec"}).json()
    est = c.get("/equipments/DEQ7/fp-run", params={**q, "dummy": "est"}).json()
    assert "dummy_cols" not in off and on["dummy_have"] == {"rec": a["recorded"], "est": 0}, on.get("dummy_have")
    dc = on["dummy_cols"]
    assert on["x"] == off["x"] + sum(b["n"] for b in a["bars"].values()) and sum(dc) == on["x"] - off["x"]
    assert est["x"] == off["x"] and not any(est["dummy_cols"])
    keep = [i for i, d in enumerate(dc) if not d]
    for s0, s1 in zip(off["series"], on["series"], strict=True):
        assert [s1["v"][i] for i in keep] == s0["v"] and [s1["ma"][i] for i in keep] == s0["ma"], s0["cam"]
        assert all(s1["v"][i] is None for i, d in enumerate(dc) if d)
    for b in on["bars"]:
        if b["uid"] in a["bars"]:
            n = a["bars"][b["uid"]]["n"]
            assert b["dn"] == n and b["i0"] == b["d0"] + n and all(dc[b["d0"]:b["i0"]])
            s1 = next(x for x in on["series"] if x["cam"] == "FP1" and x["axis"] == "x")
            assert s1["dv"][b["d0"]:b["i0"]] == a["bars"][b["uid"]]["cams"]["FP1"]["x"]
            assert on["layer_of"]["layer"][b["d0"]:b["i0"]] == [-k for k in range(1, n + 1)]
        else:
            assert "dn" not in b
    # S5-21b 경과 시간: a dummy bar's band starts at its dummies' first row (src.dummy.t_from) — before its product start
    t = c.get("/equipments/DEQ7/matrix", params={"product": "MODEL-Y", "dataset": ds, "col_mode": "time"}).json()["cells"]
    dum = [i for i, n in enumerate(t["dummy"]) if n]
    assert dum and all(t["d0"][i] is not None and t["d0"][i] < t["x0"][i] for i in dum), [(t["d0"][i], t["x0"][i]) for i in dum[:3]]
    assert all(t["d0"][i] is None for i, n in enumerate(t["dummy"]) if not n)


def test_adding_a_range_already_loaded_never_reads_the_whole_data_set(client, monkeypatch):
    """FEEDBACK_1127 F11 (나): the duplicate check of a DB load added to a data set reads its segments only, and the
    whole data set (its layer tables — 3.46 GB in the field) only when there is something to add."""
    from barshape import dataset
    monkeypatch.setenv("R2R_LOAD_INPROC", "1")  # (in this process: the reads are seen)
    c = client[0]
    first = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True}).json()["job_id"])
    assert first["status"] == "done", first.get("error")
    ds = first["summary"]["dataset_id"]
    from app import plans
    monkeypatch.setattr(plans, "held", lambda *a, **k: [])  # (E6 off: the rows are read, so the duplicate check runs — all already loaded)
    calls, orig = [], dataset.load
    monkeypatch.setattr(dataset, "load", lambda p, lazy=False, **kw: (calls.append(lazy), orig(p, lazy=lazy, **kw))[1])
    again = _wait(c, c.post("/sites/test/load", json={**DAY2, "dataset": ds}).json()["job_id"])
    assert again["status"] == "done", again.get("error")
    assert calls and False not in calls, calls  # (rc2: dataset.load(p) — every layer read — before the check)
    # F11 (가): one line for the bars already loaded, not one per bar (the file table keeps every row)
    n_al = again["summary"]["n_already_loaded"]
    dup = [x for x in again["logs"] if x["level"] == "dup"]
    assert n_al > 1 and len(dup) == 1 and f"{n_al:,}개" in dup[0]["msg"], (n_al, [x["msg"][:60] for x in dup])


def test_stacking_time_of_the_rolls_and_of_a_bar(client):
    """U-130 (5단계 차례 7 걸음 1): a DB data set's bars have a stacking cycle (s/layer) from the layer times — the
    seeded day; one bar's layers carry their interval from the layer before."""
    c = client[0]
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True}).json()["job_id"])
    assert s["status"] == "done", s.get("error")
    ds = s["summary"]["dataset_id"]
    m = c.get("/equipments/SEQ4/matrix", params={"product": "MODEL-Y", "dataset": ds}).json()
    rolls = [r["roll_id"] for r in m["rows"]]
    a = c.get("/equipments/SEQ4/stacktime", params={"rolls": ",".join(rolls), "product": "MODEL-Y", "dataset": ds}).json()
    assert a["has_times"] and a["bars"] and all(b["cycle_s"] and b["cycle_s"] > 0 for b in a["bars"]), a["bars"][:3]
    assert set(a["per_roll"]) == set(rolls) and all(v["cycle_s"] for v in a["per_roll"].values())
    b = c.get(f"/bars/u/{a['bars'][0]['uid']}/stacktime", params={"dataset": ds}).json()
    assert len(b["layers"]) > 10 and b["dt_s"][0] is None and b["median_s"] and len(b["dt_s"]) == len(b["late"])


def test_the_matrix_by_elapsed_time(client, monkeypatch):
    """S5-21b 경과 시간 (5단계 차례 7 걸음 3): col_mode=time — a cell from its bar's start to its end in minutes from the roll's
    start · pauses are gaps · no column means (said why) · the other modes answer as before (no d0, the profile)."""
    import pandas as pd
    c = client[0]
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True}).json()["job_id"])
    ds = s["summary"]["dataset_id"]
    q = {"product": "MODEL-Y", "dataset": ds}
    t = c.get("/equipments/SEQ4/matrix", params={**q, "col_mode": "time"}).json()
    b = c.get("/equipments/SEQ4/matrix", params={**q, "col_mode": "bar"}).json()
    assert t["axis"]["unit"] == "min" and t["axis"]["profile_off"] and t["profile"] == []
    assert "d0" not in b["cells"] and "profile_off" not in b["axis"] and b["axis"]["unit"] == "bar"
    cl = t["cells"]
    for r in range(len(t["rows"])):
        idx = [i for i, x in enumerate(cl["row"]) if x == r]
        t0 = min(pd.Timestamp(cl["time"][i]) for i in idx)
        for i in idx:  # (a bar's start, minutes from the roll's first)
            assert abs(cl["x0"][i] - (pd.Timestamp(cl["time"][i]) - t0).total_seconds() / 60) < 0.02
        xs = sorted((cl["x0"][i], cl["x1"][i]) for i in idx)
        assert all(a[1] <= b_[0] + 1e-6 for a, b_ in zip(xs, xs[1:]))  # (no overlap — a pause is a gap)
    # S5-27 §3: a bar without a start time has no place on this axis — not drawn, its roll counts it
    from app import aggregate as aggmod
    from app.store import store as st
    many = max(range(len(t["rows"])), key=lambda r: cl["row"].count(r))  # (a roll of several bars — it stays on the matrix)
    uid = cl["uid"][cl["row"].index(many)]
    orig = aggmod.ordered
    def blanked(eq, product):
        g = orig(eq, product).copy()
        g.loc[g["uid"] == uid, "start_time"] = pd.NaT
        return g
    monkeypatch.setattr(aggmod, "ordered", blanked)
    for v_ in st.views.values():  # (the matrix is kept per data set view)
        v_.agg = {}
    t2 = c.get("/equipments/SEQ4/matrix", params={**q, "col_mode": "time"}).json()
    assert uid not in t2["cells"]["uid"] and sum(r.get("no_time", 0) for r in t2["rows"]) == 1


def test_the_load_says_what_the_dummy_estimate_did(client, monkeypatch):
    """U-135 · review S5-30 §4: bars with no dummy record (ADDITIONAL_DATUM NULL on every row) whose dummies were found from
    the FP — the load's log says how many bars · layers (the user checks it against the site's record in rc3)."""
    from dbtest import seed_module
    from test_db_conn import HOST, PORT
    from app.jobs import dummy_estimated_line
    c, _, cfg = client
    mod = seed_module()
    rows, truth = mod.generate_dummy(null=True)
    mod.seed(rows, HOST, PORT, "log.BarsData_dummy_nl")
    d = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["dummynl"] = {**d["sites"]["test"], "table": "log.BarsData_dummy_nl"}
    (cfg / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_DUMMYNL", _password())
    s = _wait(c, c.post("/sites/dummynl/load", json={"from": "2026-11-02T00:00:00", "to": "2026-11-04T23:59:59", "new_dataset": True}).json()["job_id"])
    assert s["status"] == "done", s
    ms = [b["dummy"] - (1 if b["dummy"] % 2 == 0 else 0) for r in truth["rolls"] for b in r["bars"] if (b.get("dummy") or 0) >= 1]
    ms = [m for m in ms if m]
    line = [x["msg"] for x in s["logs"] if x["msg"].startswith("더미(추정)")]
    assert line and line[0].startswith(f"더미(추정): 기록이 없는 bar {len(ms):,}개에서 더미 층 "), (line, len(ms))
    assert dummy_estimated_line(3, 1200, 0) == "더미(추정): 기록이 없는 bar 3개에서 더미 층 1,200개를 FP 로 찾아 가름"
    assert dummy_estimated_line(3, 12, 2).endswith(" · 찾았으나 확인되지 않아 두지 않은 bar 2개")
