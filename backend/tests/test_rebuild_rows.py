"""U-204 차례 4 (걸음 0-b §2 · §2-4): a DB data set made again from the rows it keeps — through the load's own steps, without the
DB: the same id · name · history (+ one entry marked rebuild · rule 2) · the kept rows file as it was · the user's own files kept;
rows put in again with other columns (kind 나 — the DB moved twice) break bars into NG pieces on the old rule and do not on
today's: the made-again data set has the clean load's bars. No rows kept → 409."""

from __future__ import annotations

import json
import time

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db
DAY2 = {"from": "2026-11-03T00:00:00", "to": "2026-11-03T23:59:59"}


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    seeded()
    cfg = tmp_path_factory.mktemp("cfg")
    site_yaml(cfg)
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        yield DatasetClient(c)
    mp.undo()


def _wait(c, job, timeout=180):
    t = time.time()
    while time.time() - t < timeout:
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            return s
        time.sleep(0.1)
    raise TimeoutError


def _bars(p):
    bf = pd.read_parquet(p / "bar_features.parquet", columns=["status"])
    return dict(bf["status"].value_counts())


def test_made_again_from_the_kept_rows(client):
    c = client
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True}).json()["job_id"])
    assert s["status"] == "done", s["error"]
    ds = s["summary"]["datasets"][0]["id"]
    p = store.registry.path(ds)
    clean, info0 = _bars(p), json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    rows = pd.read_parquet(p / "db_rows.parquet")
    extra = rows[rows["bar_no"] == rows["bar_no"].iloc[0]].copy()
    extra["index"] = extra["index"] + 10_000_000  # (put in again by the move — new numbers, another EquipmentId: kind 나)
    extra["equip_id"] = extra["equip_id"] + 1000
    pd.concat([rows, extra], ignore_index=True).to_parquet(p / "db_rows.parquet", index=False)
    n_rows = len(rows) + len(extra)
    (p / "cause_cases.json").write_text(json.dumps([{"id": "c1", "memo": "확정"}], ensure_ascii=False), encoding="utf-8")
    r = c.post(f"/datasets/{ds}/rebuild")
    assert r.status_code == 200, r.text
    s2 = _wait(c, r.json()["job_id"])
    assert s2["status"] == "done", s2["error"]
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    assert info["id"] == ds and info["name"] == info0["name"] and len(info["uploads"]) == len(info0["uploads"]) + 1
    assert info["uploads"][-1].get("rebuild") is True and info["uploads"][-1].get("rule") == 2
    assert _bars(p) == clean  # (the 나 rows dropped by today's rule — no NG pieces)
    assert len(pd.read_parquet(p / "db_rows.parquet", columns=["index"])) == n_rows  # (the kept rows as they were — never cut)
    assert json.loads((p / "cause_cases.json").read_text(encoding="utf-8")) == [{"id": "c1", "memo": "확정"}]
    assert any("측정값이 같고 다른 열만 다름" in x["msg"] for x in s2["logs"])


def test_unknown_is_404_and_no_rows_kept_is_409(client):
    c = client
    assert c.post("/datasets/nosuchset/rebuild").status_code == 404
    ds = next(d["id"] for d in c.get("/datasets").json())
    f = store.registry.path(ds) / "db_rows.parquet"
    f.rename(f.with_suffix(".aside"))
    try:
        r = c.post(f"/datasets/{ds}/rebuild")
        assert r.status_code == 409 and "받은 행이 없는" in r.json()["detail"]
    finally:
        f.with_suffix(".aside").rename(f)


def test_recompute_is_a_job_with_stages(client):
    """U-204 차례 3: [다시 계산] as a job — stages · n / N while it runs · done with the bar count · the same set."""
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    r = c.post(f"/datasets/{ds['id']}/recompute/job")
    assert r.status_code == 200, r.text
    jid = r.json()["job_id"]
    seen, t = set(), time.time()
    while time.time() - t < 180:
        s = c.get(f"/q/jobs/{jid}?waiter=t").json()
        seen.add(s.get("stage"))
        if s["status"] in ("done", "failed", "cancelled"):
            break
        time.sleep(0.05)
    assert s["status"] == "done", s
    assert [x["label"] for x in s["stages"]] == ["읽기", "지수 계산", "묶음", "저장", "열기"] and s["elapsedS"] > 0
    assert next(d for d in c.get("/datasets").json() if d["id"] == ds["id"])["n_bars"] == ds["n_bars"]
    assert c.post("/datasets/nosuchset/recompute/job").status_code == 404


USER4 = {"cause_cases.json": [{"id": "c1"}], "equip_records.json": [{"id": "r1"}], "roll_history.json": {"E|R": {"memo": "m"}},
         "view_settings.json": {"metric": "Bow"}}


def _plant(p):
    for n, v in USER4.items():
        (p / n).write_text(json.dumps(v, ensure_ascii=False), encoding="utf-8")


def _kept(p):
    return {n: json.loads((p / n).read_text(encoding="utf-8")) for n in USER4 if (p / n).exists()} == USER4


def test_the_users_files_survive_every_save_path(client):
    """S7-182 §3 ①: the four through the real paths — a load into the same set (더 받기) · the recompute job · the roll split
    saved and reset · the rebuild — each by its name."""
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    p = store.registry.path(ds["id"])
    _plant(p)
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "dataset": ds["id"]}).json()["job_id"])
    assert s["status"] == "done", s["error"]
    assert _kept(p), "더 받기"
    s = None
    jid = c.post(f"/datasets/{ds['id']}/recompute/job").json()["job_id"]
    t = time.time()
    while time.time() - t < 180:
        s = c.get(f"/q/jobs/{jid}?waiter=t").json()
        if s["status"] in ("done", "failed", "cancelled"):
            break
        time.sleep(0.1)
    assert s and s["status"] == "done" and _kept(p), "다시 계산"
    # (시험표 I: the roll split saved · the rebuild — the four each time)
    r = c.post(f"/datasets/{ds['id']}/rolls", json={"gap_minutes": 30})
    assert r.status_code == 200, r.text
    assert _kept(p), "롤 나눔 저장"
    c.post(f"/datasets/{ds['id']}/rolls", json={"reset": True})
    assert _kept(p), "롤 나눔 되돌림"
    s = _wait(c, c.post(f"/datasets/{ds['id']}/rebuild").json()["job_id"])
    assert s["status"] == "done" and _kept(p), "다시 만들기"


def test_every_name_in_a_real_folder_is_classified(client):
    """S7-182 §3 ②: what the regex of test_user_files_kept may miss — the names really in a data set's folder after a load and
    a recompute are each in one place (the engine's own · the app's lists)."""
    from app import store as S
    from test_user_files_kept import ENGINE
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    names = {x.name for x in store.registry.path(ds["id"]).iterdir()}
    engine_more = {"parts", "segments", "barnorm.parquet", "epoch_table.parquet", "rolls_override.json", "layer_trend.parquet",
                   "partsbase.parquet", "bar_trend.parquet", "summary_progress.json"}  # (the engine's own folder and tables)
    known = ENGINE | engine_more | set(S.USER_FILES) | set(S.DERIVED) | set(S.REMADE)
    assert names <= known, sorted(names - known)


def test_in_equipment_groups_the_same_as_at_once(client, monkeypatch):
    """S7-182a §1 ④: made again in equipment groups = made at once — the bar table (uid · status · roll) the same."""
    from app import jobs as J
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    p = store.registry.path(ds["id"])
    monkeypatch.setenv("R2R_LOAD_INPROC", "1")  # (the module's batch size seen — the job in this process)

    def made(batch):
        monkeypatch.setattr(J, "REBUILD_BATCH_ROWS", batch)
        s = _wait(c, c.post(f"/datasets/{ds['id']}/rebuild").json()["job_id"])
        assert s["status"] == "done", s["error"]
        return pd.read_parquet(p / "bar_features.parquet", columns=["uid", "status", "roll_id"]).sort_values("uid").reset_index(drop=True)
    once, grouped = made(10**9), made(50)
    assert len(once) and once.equals(grouped)


def _cjob(c, jid, timeout=300):
    t, s = time.time(), None
    while time.time() - t < timeout:
        s = c.get(f"/q/jobs/{jid}?waiter=t").json()
        if s["status"] in ("done", "failed", "cancelled"):
            return s
        time.sleep(0.2)
    raise TimeoutError(s)


def test_the_plan_then_align_one_data_set(client, monkeypatch):
    """U-204 [모두 이 판에 맞추기] (S7-182a §2): the plan's check as a job · its lines (what to do · size · time · basis) · the run:
    each line's step · done · the list's health 'none' and prepared afterwards (written again after the save)."""
    from app import compjobs
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    s = _cjob(c, c.post(f"/align/plan?ids={ds['id']}").json()["job_id"])
    assert s["status"] == "done", s
    row = compjobs.get(s["id"]).result["rows"][0]
    assert row["id"] == ds["id"] and row["todo"] in ("rebuild", "recompute", "none") and row["basis"] in ("기록", "어림") and row["eta_s"] is not None
    # (S7-182b §3 · S7-186a: the rebuild's memory ∝ rows — 10 M rows ≈ 7.4 GB; with 6 GB free the line cannot start and says so)
    from app import main as M
    from app import ops
    monkeypatch.setattr(ops, "memory", lambda: {"total_bytes": 16e9, "avail_bytes": 6e9})
    big = M._plan_row(ds["id"], {"todo": "rebuild", "dup": {"rows": 10_000_000}, "bars": {"valid": 1, "ng": 0}})
    small = M._plan_row(ds["id"], {"todo": "rebuild", "dup": {"rows": 1_000_000}, "bars": {"valid": 1, "ng": 0}})
    assert big["mem_ok"] is False and 7.2 < big["mem_need_gb"] < 7.6 and small["mem_ok"] is True
    # (S7-187 §4: the precompute's estimate by the workers this PC can give the set — 2 instead of 10: five times as long)
    from app.rolltrend import pool as P
    one = {"todo": "none", "bars": {"valid": 27_749, "ng": 0}}
    monkeypatch.setattr(P, "workers", lambda rows=None: (10, None))
    ten = M._plan_row(ds["id"], one)
    monkeypatch.setattr(P, "workers", lambda rows=None: (2, None))
    two = M._plan_row(ds["id"], one)
    assert ten["workers"] == 10 and two["workers"] == 2 and 4.9 < two["eta_s"] / ten["eta_s"] < 5.1, (ten["eta_s"], two["eta_s"])
    monkeypatch.undo()
    s = _cjob(c, c.post(f"/align/run?ids={ds['id']}").json()["job_id"])
    assert s["status"] == "done", s
    line = compjobs.get(s["id"]).result["rows"][0]
    assert line["state"] == "done" and line["elapsed_s"] > 0, line
    h = json.loads((store.registry.path(ds["id"]) / "health.json").read_text(encoding="utf-8"))
    assert h["todo"] == "none" and h.get("prepared") is True
    assert c.post("/align/run?ids=").status_code == 422


def test_the_align_and_its_inner_jobs_do_not_wait_on_each_other(client, monkeypatch):
    """S7-182a §2-2: the align job waits on its inner jobs (the load · the labels) — with the 2판 limit at one they still run (the
    align job is steady · its inner jobs have no place, so neither queues), and a window's job started meanwhile runs after."""
    from app import compjobs
    c = client
    monkeypatch.setattr(compjobs, "LIMIT", 1)
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    run = c.post(f"/align/run?ids={ds['id']}").json()["job_id"]
    win = compjobs.start("t_window", f"t_window|{time.time()}", [("a", "a")], lambda jb: time.sleep(0.05), place="w-test")
    s = _cjob(c, run, timeout=300)
    assert s["status"] == "done", s
    t = time.time()
    while win.status in ("running", "queued") and time.time() - t < 60:
        time.sleep(0.2)
    assert win.status == "done", win.status


def test_a_rebuild_stopped_or_failing_midway_leaves_the_old_data_set(client, monkeypatch):
    """S7-182a §1 · 시험표 G: a rebuild stopped between equipment batches, or one that fails in a batch, leaves the old data set as
    it was (the save is once at the end) — dataset.json · the bar table · the kept rows the same bytes."""
    from app import dbrows
    from app import jobs as J
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    p = store.registry.path(ds["id"])
    monkeypatch.setenv("R2R_LOAD_INPROC", "1")
    monkeypatch.setattr(J, "REBUILD_BATCH_ROWS", 50)  # (many batches)
    names = ("dataset.json", "bar_features.parquet", "db_rows.parquet")
    before = {n: (p / n).read_bytes() for n in names}
    real = dbrows.drop_repeated
    for how in ("stop", "fail"):
        calls = {"n": 0}

        def second(df, *a, _how=how, **k):
            calls["n"] += 1
            if calls["n"] == 2:
                if _how == "fail":
                    raise RuntimeError("batch failed (test)")
                for j in list(J.jobs.jobs.values()):
                    if j.rebuild_of == ds["id"] and j.status not in ("done", "failed", "cancelled"):
                        j.cancel = True
            return real(df, *a, **k)
        monkeypatch.setattr(dbrows, "drop_repeated", second)
        s = _wait(c, c.post(f"/datasets/{ds['id']}/rebuild").json()["job_id"])
        assert s["status"] == ("cancelled" if how == "stop" else "failed"), (how, s["status"], s.get("error"))
        assert calls["n"] >= 2
        assert {n: (p / n).read_bytes() for n in names} == before, how
    monkeypatch.setattr(dbrows, "drop_repeated", real)


def test_the_db_going_away_while_adding_leaves_the_data_set(client, monkeypatch):
    """시험표 D: the DB goes away while rows are being read into an existing data set (every page breaks like a dropped session)
    → the load fails with its kind said, and the data set is the same bytes as before."""
    import pymssql

    from barshape.dbsource import fetch
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    p = store.registry.path(ds["id"])
    names = ("dataset.json", "bar_features.parquet", "db_rows.parquet")
    before = {n: (p / n).read_bytes() for n in names}
    calls = {"n": 0}

    def gone(*a, **k):
        calls["n"] += 1
        raise pymssql.OperationalError(20006, b"Write to the server failed")
    monkeypatch.setattr(fetch, "fetch", gone)
    monkeypatch.setenv("R2R_LOAD_INPROC", "1")
    s = _wait(c, c.post("/sites/test/load", json={"from": "2026-11-04T00:00:00", "to": "2026-11-04T23:59:59", "dataset": ds["id"]}).json()["job_id"])
    assert calls["n"] >= 1 and s["status"] == "failed", (calls, s["status"])
    assert s.get("error")
    assert {n: (p / n).read_bytes() for n in names} == before


def test_a_recompute_stopped_midway_leaves_the_data_set(client, monkeypatch):
    """시험표 G: [다시 계산] (the indices) stopped while it computes → the job ends cancelled before the save and the data set is the
    same bytes (the stop is asked from inside the computation — the engine's own progress — so it is truly midway)."""
    from barshape import dataset as bds

    from app import compjobs
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    p = store.registry.path(ds["id"])
    names = ("dataset.json", "bar_features.parquet")
    before = {n: (p / n).read_bytes() for n in names}
    real, asked = bds.ingest, {"n": 0}

    def stopping(*a, progress=None, **k):
        def prog(*x, **y):
            if not asked["n"]:
                asked["n"] += 1
                compjobs.cancel(compjobs._by_key[f"recompute|{ds['id']}"], "stopped")
            if progress:
                progress(*x, **y)
        return real(*a, progress=prog, **k)
    monkeypatch.setattr(bds, "ingest", stopping)
    jid = c.post(f"/datasets/{ds['id']}/recompute/job").json()["job_id"]
    s = _cjob(c, jid)
    assert asked["n"] == 1 and s["status"] == "cancelled", (asked, s["status"])
    assert {n: (p / n).read_bytes() for n in names} == before


def test_screens_and_the_precompute_go_on_while_rows_are_added(client):
    """시험표 N: rows added to a data set while (1) another viewer reads its screens and (2) its precompute (the labels · roll files)
    runs — every screen answer 200 during the load, the precompute ends without failing, the load is done with more bars."""
    from app import main as M
    from app.eqview import job as l1
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    n0 = ds["n_bars"]
    from app.store import _current
    v = store.get(ds["id"])
    tok = _current.set(v)  # (this context only — reset below: the next modules' tests run in the same context; gate u204l)
    try:
        l1._start(M._l1_labels, M._l1_eq_pass, (lambda vv=v: store.select(vv)), None, None, True, True)
        lab = l1._job()
    finally:
        _current.reset(tok)
    job = c.post("/sites/test/load", json={"from": "2026-11-02T00:00:00", "to": "2026-11-02T23:59:59", "dataset": ds["id"]}).json()["job_id"]
    codes, t, s = [], time.time(), None
    while time.time() - t < 180:
        codes += [c.get(f"/equipments?dataset={ds['id']}").status_code, c.get("/datasets").status_code]
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            break
        time.sleep(0.05)
    assert s and s["status"] == "done", s.get("error")
    assert codes and set(codes) == {200}, set(codes)
    t = time.time()
    while lab is not None and lab.status in ("running", "queued") and time.time() - t < 120:
        time.sleep(0.2)
    assert lab is None or lab.status in ("done", "cancelled"), (lab.status, lab.error)
    assert next(d for d in c.get("/datasets").json() if d["id"] == ds["id"])["n_bars"] > n0


def test_hold_lets_the_one_running_finish_and_starts_no_next(client, monkeypatch):
    """S7-184 §2-4 (§9-4 ③): [이것 끝나면 멈춤] — the data set being aligned goes to its end, the next lines say 'held'."""
    import threading

    from app import compjobs
    from app import main as M
    c = client
    if len(c.get("/datasets").json()) < 2:  # (a second data set of its own — never skipped)
        assert _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True, "new_dataset_name": "둘째"}).json()["job_id"])["status"] == "done"
    ids = [d["id"] for d in c.get("/datasets").json()][:2]
    go, seen = threading.Event(), []

    def one(job, row, ds):
        seen.append(ds)
        go.wait(10)
        row.update(state="done", step="done")
    monkeypatch.setattr(M, "_align_one", one)
    jid = c.post(f"/align/run?ids={','.join(ids)}").json()["job_id"]
    t = time.time()
    while not seen and time.time() - t < 10:
        time.sleep(0.05)
    assert c.post(f"/align/job/{jid}/hold").json()["hold"] is True
    go.set()
    s = _cjob(c, jid)
    rows = compjobs.get(jid).result["rows"]
    assert s["status"] == "done" and seen == ids[:1] and [r["state"] for r in rows] == ["done", "held"], (s["status"], rows)
    assert c.post("/align/job/nope/hold").status_code == 404


def test_one_precompute_per_align_and_no_workers_during_the_rebuild(client, monkeypatch):
    """S7-186a §2 (the big copy's 8.75 GB): a load in its own process starts the after-load labels once (it never did); the
    align job's rebuild starts none — its step ③ is the one; when the rebuild starts no precompute worker is alive (the pool
    leaves with its job)."""
    from app import align as A
    from app import jobs as J
    from app.eqview import job as l1
    from app.rolltrend import pool as P
    c = client
    monkeypatch.delenv("R2R_LOAD_INPROC", raising=False)  # (the server's way: the load in its own process)
    hooks, starts, at_rebuild = [], [], []
    monkeypatch.setattr(J, "ON_LOADED", lambda ds: hooks.append(ds))
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True, "new_dataset_name": "훅"}).json()["job_id"])
    assert s["status"] == "done" and hooks == [s["summary"]["datasets"][0]["id"]], hooks
    ds = hooks[0]
    real_start, real_check = l1._start, A.check
    monkeypatch.setattr(l1, "_start", lambda *a, **k: starts.append(1) or real_start(*a, **k))
    real_jstart = J.jobs.start
    monkeypatch.setattr(J.jobs, "start", lambda job: at_rebuild.append(P._pool is None) or real_jstart(job))
    monkeypatch.setattr(A, "check", lambda p, key=None, progress=None, again=False: {**real_check(p, key, progress, again), **({} if again else {"todo": "rebuild"})})
    P._get(2)  # (a pool left from before — the precompute's end lets it go; the rebuild must not start beside it)
    P.shutdown()
    hooks.clear()
    s = _cjob(c, c.post(f"/align/run?ids={ds}").json()["job_id"], timeout=600)
    from app import compjobs
    line = compjobs.get(s["id"]).result["rows"][0]
    assert s["status"] == "done" and line["state"] == "done", (s["status"], line)
    assert hooks == [] and starts == [1] and at_rebuild == [True], (hooks, starts, at_rebuild)
    assert P._pool is None  # (the precompute's workers left with its job)
    from barshape import dataset as bds
    assert not bds._POOLS  # (nor the engine's — they held the big set's memory while idle)


def test_a_rebuild_keeps_the_users_roll_split(client):
    """S7-188 §2-1: the user's roll split corrections (rolls_override.json) go through the rebuild — the file as it was, the plan
    says how many go with it, the rebuild's record counts them. (A DB data set's rolls are the DB's recorded codes — never
    corrected, barshape/rolls.py — so a correction there is kept, not applied; a file data set has no rows to rebuild from.)"""
    from app import main as M
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    p = store.registry.path(ds["id"])
    u = pd.read_parquet(p / "bar_features.parquet", columns=["uid"])["uid"].iloc[1]
    assert c.post(f"/datasets/{ds['id']}/rolls", json={"split_before": u}).status_code == 200
    ov0 = json.loads((p / "rolls_override.json").read_text(encoding="utf-8"))
    assert ov0.get("split_before") == [u]
    h = json.loads((p / "health.json").read_text(encoding="utf-8")) if (p / "health.json").exists() else {"todo": "rebuild", "bars": {"valid": 1, "ng": 0}}
    assert M._plan_row(ds["id"], {**h, "todo": "rebuild"})["roll_fixes"] == 1
    s = _wait(c, c.post(f"/datasets/{ds['id']}/rebuild").json()["job_id"])
    assert s["status"] == "done", s.get("error")
    assert json.loads((p / "rolls_override.json").read_text(encoding="utf-8")) == ov0
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    assert info["uploads"][-1].get("rolls_override") == {"n": 1, "not_carried": 0}
    c.post(f"/datasets/{ds['id']}/rolls", json={"reset": True})


def test_a_precompute_that_fails_is_not_prepared(client, monkeypatch, caplog):
    """S7-188 §2-2: the precompute's job failed — the line says 'fixed · the precompute did not finish', health.json is not
    'prepared', and no speed is recorded from it."""
    from app import compjobs, eta
    from app.eqview import job as l1
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    holder = {}

    def bad(*a, **k):
        def fn(jb):
            raise RuntimeError("labels broke (test)")
        holder["j"] = compjobs.start("t_labels", f"t_labels|{time.time()}", [("a", "a")], fn, root=ds["id"])
        return {}
    monkeypatch.setattr(l1, "_start", bad)
    monkeypatch.setattr(l1, "_job", lambda: holder.get("j"))
    recorded = []
    monkeypatch.setattr(eta, "record", lambda *a, **k: recorded.append(a[0]))
    s = _cjob(c, c.post(f"/align/run?ids={ds['id']}").json()["job_id"])
    line = compjobs.get(s["id"]).result["rows"][0]
    # (S7-191 ④ -2: the exception's words in the log only — the line carries no exception text)
    assert s["status"] == "done" and line["state"] == "partial" and line["note"] == "prep" and not line["error"], line
    assert any("RuntimeError" in r.getMessage() and r.name == "r2r.align" for r in caplog.records), [r.getMessage() for r in caplog.records][-5:]
    h = json.loads((store.registry.path(ds["id"]) / "health.json").read_text(encoding="utf-8"))
    assert h["prepared"] is False and "prep_per_worker" not in recorded, (h.get("prepared"), recorded)


def test_the_server_refuses_a_line_only_a_new_load_fixes(client):
    """S7-188 §2-3 · §3-6: a plan line 'reload' (broken, no rows kept) is not started by the server whatever the screen sent —
    its line says why; the run goes on to the next."""
    from app import compjobs
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")
    p = store.registry.path(ds["id"])
    h = json.loads((p / "health.json").read_text(encoding="utf-8")) if (p / "health.json").exists() else {"bars": {"valid": 1, "ng": 0}}
    (p / "health.json").write_text(json.dumps({**h, "todo": "reload", "why": ["pre_rc5"]}), encoding="utf-8")
    s = _cjob(c, c.post(f"/align/run?ids={ds['id']}").json()["job_id"])
    line = compjobs.get(s["id"]).result["rows"][0]
    (p / "health.json").write_text(json.dumps(h), encoding="utf-8")  # (as it was — the next tests align this set)
    assert line["state"] == "failed" and "새로 받음" in line["error"], line


def test_a_set_loaded_by_this_version_is_prepared_after_its_labels(client, monkeypatch):
    """S7-188 §3-10: a DB load by this version — its after-load labels end → health.json 'none' · prepared (no band in the list)."""
    c = client
    monkeypatch.delenv("R2R_LOAD_INPROC", raising=False)
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True, "new_dataset_name": "새 판"}).json()["job_id"])
    assert s["status"] == "done", s.get("error")
    ds = s["summary"]["datasets"][0]["id"]
    t = time.time()
    while time.time() - t < 120:
        h = next(d for d in c.get("/datasets").json() if d["id"] == ds).get("health")
        if h and h.get("prepared"):
            break
        time.sleep(0.5)
    assert h and h["todo"] == "none" and h["prepared"] is True, h


def test_one_align_at_a_time_and_its_set_is_left_alone(client, monkeypatch):
    """S7-188 §3-7: while an align runs, a second [시작] is shown the running job; the set being aligned refuses a delete · a roll
    save · a load into it (409 — said), and takes them again after."""
    import threading

    from app import main as M
    c = client
    ds = next(d for d in c.get("/datasets").json() if d.get("source") == "db")["id"]
    go, seen = threading.Event(), []
    real = M._align_steps

    def slow(job, row, d):
        seen.append(d)
        go.wait(20)
        return real(job, row, d)
    monkeypatch.setattr(M, "_align_steps", slow)
    first = c.post(f"/align/run?ids={ds}").json()
    t = time.time()
    while not seen and time.time() - t < 10:
        time.sleep(0.05)
    second = c.post(f"/align/run?ids={ds}").json()
    assert second == {"job_id": first["job_id"], "attached": True}
    assert c.delete(f"/datasets/{ds}").status_code == 409
    assert c.post(f"/datasets/{ds}/rolls", json={"gap_minutes": 30}).status_code == 409
    assert c.post("/sites/test/load", json={**DAY2, "dataset": ds}).status_code == 409
    go.set()
    assert _cjob(c, first["job_id"])["status"] == "done"
    assert c.post(f"/datasets/{ds}/rolls", json={"reset": True}).status_code == 200


def test_a_set_made_of_two_loads_is_rebuilt_the_same(client, monkeypatch):
    """S7-188 §3-11: the sameness on a set loaded twice (11-03, then 11-02 added) — the rebuild reads the union of the loads'
    ranges and their kept rows: the same bars (uid · status · roll) as the two loads made."""
    c = client
    monkeypatch.setenv("R2R_LOAD_INPROC", "1")
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True, "new_dataset_name": "둘로 받은"}).json()["job_id"])
    assert s["status"] == "done", s.get("error")
    ds = s["summary"]["datasets"][0]["id"]
    s = _wait(c, c.post("/sites/test/load", json={"from": "2026-11-02T00:00:00", "to": "2026-11-02T23:59:59", "dataset": ds}).json()["job_id"])
    assert s["status"] == "done", s.get("error")
    p = store.registry.path(ds)
    cols = ["uid", "status", "roll_id"]
    before = pd.read_parquet(p / "bar_features.parquet", columns=cols).sort_values("uid").reset_index(drop=True)
    s = _wait(c, c.post(f"/datasets/{ds}/rebuild").json()["job_id"])
    assert s["status"] == "done", s.get("error")
    after = pd.read_parquet(p / "bar_features.parquet", columns=cols).sort_values("uid").reset_index(drop=True)
    assert len(before) and before.equals(after), (len(before), len(after))


def test_after_a_rebuild_the_labels_are_the_new_bars(client):
    """S7-188 §3-9: the files carried over a rebuild (labels · roll files · what-if) are kept by their content — after aligning a
    set whose bars changed (rows put in again, made again), no roll's labels are of the old bars: the plan of labels to do is
    empty (each roll's row fingerprint in the labels file = its bars now)."""
    from app import compjobs
    from app.eqview import job as l1
    from app.eqview import phenom
    from app.store import _current
    c = client
    s = _wait(c, c.post("/sites/test/load", json={**DAY2, "new_dataset": True, "new_dataset_name": "표지 새것"}).json()["job_id"])
    ds = s["summary"]["datasets"][0]["id"]
    p = store.registry.path(ds)
    rows = pd.read_parquet(p / "db_rows.parquet")
    extra = rows[rows["bar_no"] == rows["bar_no"].iloc[0]].copy()
    extra["index"] = extra["index"] + 10_000_000
    pd.concat([rows, extra], ignore_index=True).to_parquet(p / "db_rows.parquet", index=False)
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    info["uploads"][-1]["rule"] = 1  # (as an older version's load — the check asks for the rebuild)
    (p / "dataset.json").write_text(json.dumps(info, ensure_ascii=False), encoding="utf-8")
    run = _cjob(c, c.post(f"/align/run?ids={ds}").json()["job_id"], timeout=600)
    assert run["status"] == "done" and compjobs.get(run["id"]).result["rows"][0]["state"] in ("done", "partial"), run
    tok = _current.set(store.get(ds))
    try:
        plan = phenom.todo(l1.rolls(), l1._have(p, l1.stamp()), None, None, True)
    finally:
        _current.reset(tok)
    assert plan == [], plan[:3]
