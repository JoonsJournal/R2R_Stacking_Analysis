"""Cancel while the DB is answering (PLAN E4, 5.10) on the test SQL Server, for pymssql and python-tds:
every statement of a download / a preview is made slow (WAITFOR DELAY 30 s), then cancelled —
'cancelling' at once, 'cancelled' within 3 s with the time it took, the existing dataset byte for byte the
same, no WAITFOR left running on the server (seen as sa), and a load right after works."""

from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from app.store import Settings, store
from barshape.dbsource import conn, pool, query
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db
SLOW = "WAITFOR DELAY '00:00:30';\n"
BASE = {"from": "2026-11-03T08:00:00", "to": "2026-11-03T08:59:59"}
MORE = {"from": "2026-11-03T09:00:00", "to": "2026-11-03T10:59:59"}
DRIVERS = list(conn.DRIVERS)


@pytest.fixture(scope="module", params=DRIVERS)
def client(request, tmp_path_factory):
    seeded()
    cfg = tmp_path_factory.mktemp(f"cfg-{request.param}")
    site_yaml(cfg)
    y = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    y["sites"]["test"].update(driver=request.param, cache={"enabled": False}, download_connections=2, chunk_rows=2000)
    (cfg / "sites.yaml").write_text(json.dumps(y), encoding="utf-8")
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    pool.close_all()
    with TestClient(app) as c:
        yield DatasetClient(c), request.param
    pool.close_all()
    mp.undo()


def _wait(c, url, until=("done", "failed", "cancelled"), timeout=120):
    t = time.time()
    while time.time() - t < timeout:
        s = c.get(url).json()
        if s["status"] in until:
            return s
        time.sleep(0.05)
    raise TimeoutError(url)


def _digest(folder: Path) -> str:
    h = hashlib.sha256()
    for p in sorted(folder.rglob("*")):
        if p.is_file():
            h.update(p.name.encode() + p.read_bytes())
    return h.hexdigest()


def _precompute_done(timeout: float = 120) -> None:
    """The after-load precompute (U-201 ②) of a load just done — waited for, so a folder's digest is taken after its files."""
    from app.eqview import job as l1
    t = time.time()
    while (j := l1._job()) is not None and j.status in ("running", "queued") and time.time() - t < timeout:
        time.sleep(0.2)
    # (S7-188 §3-10: then the check writes health.json 'prepared' — waited for too)
    p = store.settings.datasets_dir / store.default_id / "health.json" if store.default_id else None
    while p is not None and j is not None and j.status == "done" and not p.exists() and time.time() - t < timeout:
        time.sleep(0.2)
    time.sleep(0.3)


def _waitfor_running(delay: str = "00:00:30") -> int:
    """WAITFOR statements of this test still running on the server (seen as sa, another session)."""
    s, _ = seeded()
    c, _ = conn.connect(s.target)
    try:
        cur = c.cursor()
        cur.execute("SELECT COUNT(*) FROM sys.dm_exec_requests r CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t "
                    f"WHERE r.session_id <> @@SPID AND t.text LIKE '%WAITFOR DELAY ''{delay}''%'")
        return int(cur.fetchall()[0][0])
    finally:
        c.close()


def _gone(timeout=8.0, delay: str = "00:00:30") -> bool:
    t = time.time()
    while time.time() - t < timeout:
        if _waitfor_running(delay) == 0:
            return True
        time.sleep(0.25)
    return False


def _slow(monkeypatch, *names, slow: str = SLOW):
    """Every statement of these builders starts with WAITFOR (the SELECT-only guard sees the SELECT after it)."""
    guard = query.assert_nolock
    monkeypatch.setattr(query, "assert_nolock", lambda sql: guard(sql[len(slow):] if sql.startswith(slow) else sql))
    for n in names:
        f = getattr(query, n)
        monkeypatch.setattr(query, n, lambda *a, _f=f, **k: (lambda r: (slow + r[0], r[1]))(_f(*a, **k)))
    monkeypatch.setenv("R2R_TEST_SLOW_SQL", f"{slow}|{','.join(names)}")  # the same in a load's own process


def test_cancel_a_download_on_two_connections(client, monkeypatch):
    c, drv = client
    base = _wait(c, f"/load/{c.post('/sites/test/load', json={**BASE, 'new_dataset': True}).json()['job_id']}")
    assert base["status"] == "done"
    ds = store.default_id
    _precompute_done()  # (the load's own after-load labels write their files into the folder — S7-186a: now for loads in their own process too)
    before = _digest(store.settings.datasets_dir / ds)
    _slow(monkeypatch, "range_rows_sql", "window_rows_sql", "equip_rows_sql")
    job = c.post("/sites/test/load", json={**MORE, "dataset": ds}).json()["job_id"]
    t = time.time()
    while c.get(f"/load/{job}").json()["stage"] != "fetch" or _waitfor_running() < 2:  # both connections waiting
        assert time.time() - t < 30
        time.sleep(0.1)
    t0 = time.perf_counter()
    r = c.post(f"/load/{job}/cancel").json()
    shown = time.perf_counter() - t0
    assert r["status"] == "cancelling" and shown <= 0.2, (drv, r, shown)
    s = c.get(f"/load/{job}").json()
    if s["status"] == "cancelling":
        assert s["cancel"]["waiting_for"] in ("DB 조회를 멈추는 중", "DB 응답을 기다리는 중")
    s = _wait(c, f"/load/{job}")
    took = time.perf_counter() - t0
    print(f"\n{drv} 다운로드(2연결) 취소: 표시 {shown * 1000:.0f} ms · 취소됨 {took:.2f} s · 강제 정리 {s['cancel']['forced']}")
    assert s["status"] == "cancelled" and took <= 3.0, (drv, took)
    assert "취소됨 — 기존 데이터셋은 그대로입니다 · 취소에" in s["logs"][-1]["msg"]
    assert _gone(), "WAITFOR still running on the server"
    assert _digest(store.settings.datasets_dir / ds) == before
    monkeypatch.undo()
    again = _wait(c, f"/load/{c.post('/sites/test/load', json={**MORE, 'dataset': ds}).json()['job_id']}")
    assert again["status"] == "done", again.get("error")


def test_cancel_a_preview(client, monkeypatch):
    c, drv = client
    _slow(monkeypatch, "count_sql")
    job = c.post("/sites/test/preview_jobs", json=MORE).json()["job_id"]
    t = time.time()
    while _waitfor_running() < 1:
        assert time.time() - t < 30
        time.sleep(0.1)
    t0 = time.perf_counter()
    r = c.post(f"/preview_jobs/{job}/cancel").json()
    shown = time.perf_counter() - t0
    s = _wait(c, f"/preview_jobs/{job}", until=("done", "failed", "cancelled"))
    took = time.perf_counter() - t0
    print(f"\n{drv} 미리보기 취소: 표시 {shown * 1000:.0f} ms · 취소됨 {took:.2f} s · 강제 정리 {s['cancel']['forced']}")
    assert r["status"] in ("cancelling", "cancelled") and shown <= 0.2
    assert s["status"] == "cancelled" and took <= 3.0, (drv, took)
    assert _gone()
    monkeypatch.undo()
    ok = _wait(c, f"/preview_jobs/{c.post('/sites/test/preview_jobs', json=MORE).json()['job_id']}")
    assert ok["status"] == "done"


def test_the_watchdog_ends_a_statement_that_ignores_the_cancel(client, monkeypatch):
    """The driver cancel does nothing (as on a stuck server): after FORCE_S the socket is shut (python-tds) or
    the connection left behind (pymssql), and the job is cancelled within ABANDON_S either way."""
    c, drv = client
    from barshape.dbsource import cancel
    monkeypatch.setattr(cancel, "interrupt", lambda cur: False)
    delay = "00:00:31" if drv == "pymssql" else "00:00:32"  # its own text: a pymssql leftover runs on
    _slow(monkeypatch, "count_sql", slow=SLOW.replace("00:00:30", delay))
    job = c.post("/sites/test/preview_jobs", json=MORE).json()["job_id"]
    t = time.time()
    while _waitfor_running(delay) < 1:
        assert time.time() - t < 30
        time.sleep(0.1)
    t0 = time.perf_counter()
    c.post(f"/preview_jobs/{job}/cancel")
    s = _wait(c, f"/preview_jobs/{job}")
    took = time.perf_counter() - t0
    print(f"\n{drv} 응답 없는 조회 취소(강제): 취소됨 {took:.2f} s · 강제 정리 {s['cancel']['forced']}")
    assert s["status"] == "cancelled" and took <= 3.0
    assert s["cancel"]["forced"] or took < 1.0  # python-tds returns from execute at WAITFOR's DONE: the batch check stops it
    if drv == "pytds":  # the shut socket ends the session; pymssql's abandoned statement may run on (shown to the user)
        assert _gone(delay=delay)


def test_a_load_process_killed_midway_leaves_the_data_set_and_its_leftovers_go(client, monkeypatch):
    """시험표 E: the load's own process killed (SIGKILL — as a crash or a power cut of that process) while it reads rows into an
    existing data set → the job ends failed with its words · the data set the same bytes · what a restart sweeps leaves nothing
    of that load (`recover_leftovers` — as at the server's start)."""
    import multiprocessing as mp
    import os
    import signal

    from app.store import recover_leftovers
    c, _drv = client
    base = _wait(c, f"/load/{c.post('/sites/test/load', json={**BASE, 'new_dataset': True}).json()['job_id']}")
    assert base["status"] == "done", base.get("error")
    ds = base["summary"]["datasets"][0]["id"]
    p = store.registry.path(ds)
    names = ("dataset.json", "bar_features.parquet", "db_rows.parquet")
    before = {n: (p / n).read_bytes() for n in names if (p / n).exists()}
    _slow(monkeypatch, "range_rows_sql", "window_rows_sql", "equip_rows_sql", slow="WAITFOR DELAY '00:00:05';\n")
    job = c.post("/sites/test/load", json={"from": "2026-11-03T09:00:00", "to": "2026-11-03T10:59:59", "dataset": ds}).json()["job_id"]
    t, kid = time.time(), None
    while time.time() - t < 60 and kid is None:
        s = c.get(f"/load/{job}").json()
        if s["status"] not in ("running", "queued"):
            break
        if s["stage"] == "fetch":
            kid = next((x for x in mp.active_children() if x.name == f"load-{job}"), None)
        time.sleep(0.05)
    assert kid is not None, s
    os.kill(kid.pid, signal.SIGKILL)
    s = _wait(c, f"/load/{job}")
    assert s["status"] == "failed" and s.get("error"), (s["status"], s.get("error"))
    assert {n: (p / n).read_bytes() for n in before} == before
    recover_leftovers(store.registry.root, now=time.time() + 10 ** 6)  # (a restart much later: every unfinished copy is old)
    root = store.registry.root
    assert not [x.name for x in root.iterdir() if x.name.startswith(f".{ds}.")]
    assert not list((root / ".staging").glob("*")) if (root / ".staging").exists() else True
