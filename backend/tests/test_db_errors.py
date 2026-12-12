"""DB errors are classified (504 시간 초과 · 403 권한 · 422 입력 · 503 연결 끊김 · 500 내부 오류) and the body
always carries class · stage · elapsed · request ID — never measured values, SQL parameters, host or user."""

from __future__ import annotations

import json
from dataclasses import replace

import pymssql
import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from barshape.dbsource import conn, errors, query
from dbtest import needs_db, seed_module, seeded, site_yaml
from test_db_conn import _password


@pytest.mark.parametrize("exc, kind", [
    (pymssql.OperationalError(20003, b"Adaptive Server connection timed out"), "timeout"),
    (pymssql.OperationalError(18456, b"Login failed for user 'someone'."), "permission"),
    (pymssql.ProgrammingError(229, b"The SELECT permission was denied on the object 'BarsData'"), "permission"),
    (pymssql.OperationalError(20009, b"Unable to connect: Adaptive Server is unavailable or does not exist (10.1.2.3)"), "connection"),
    (conn.ConnectError("pymssql: OperationalError: (20009, b'Unable to connect') | pytds: OSError: refused"), "connection"),
    # FreeTDS carries an older "Login failed" message along: the leading number (20009) decides
    (conn.ConnectError("pymssql: OperationalError: (20009, b'Unable to connect ... Login failed for user (18456)') | pytds: x"), "connection"),
    (conn.ConnectError("pymssql: OperationalError: (18456, b'Login failed for user') | pytds: y"), "permission"),
    (ValueError("기간의 끝이 시작보다 앞입니다"), "input"),
    (ZeroDivisionError("division by zero"), "internal"),
])
def test_classes_and_safe_text(exc, kind):
    import time
    err = errors.classify(exc, "미리보기", time.perf_counter())
    body = err.body("rid1")
    assert err.kind == kind and body["kind"] == kind and body["stage"] == "미리보기"
    assert body["request_id"] == "rid1" and body["category"] == errors.KINDS[kind][1] and err.status == errors.KINDS[kind][0]
    for secret in ("someone", "10.1.2.3", "object 'BarsData'", "Adaptive Server"):
        assert secret not in json.dumps(body, ensure_ascii=False)  # the driver text is reduced to its number


@pytest.fixture
def client(tmp_path, monkeypatch):
    seeded()
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["test"]["cache"] = False  # these tests swap query.preview to drive the job; the cache path is test_cache.py
    mod = seed_module()
    # (a table the reader has no grant on: since 508b7d3c (11/29) the scale seed grants it log.BarsData_scale, so the release
    #  CI's DB jobs read 200 here — red since; the midnight table is seeded every time and never granted)
    d["sites"]["reader"] = {**d["sites"]["test"], "user": mod.READER, "table": mod.MIDNIGHT_TABLE}
    d["sites"]["closed"] = {**d["sites"]["test"], "port": 1}
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    monkeypatch.setenv("R2R_LOG_DIR", str(tmp_path / "logs"))
    for sid, pw in (("TEST", _password()), ("CLOSED", _password()), ("READER", mod.reader_password() or "x")):
        monkeypatch.setenv(f"R2R_DB_PW_{sid}", pw)
    dbapi._status.clear()
    with TestClient(app) as c:
        yield c, tmp_path


DAY = {"from": "2026-11-03T00:00:00", "to": "2026-11-03T00:59:59"}


@needs_db
def test_end_before_start_is_422_next_to_the_field(client):
    c, _ = client
    r = c.post("/sites/test/preview", json={"from": "2026-11-03T08:00:00", "to": "2026-11-03T00:01:00"})
    b = r.json()
    assert r.status_code == 422 and b["kind"] == "input" and b["field"] == "to" and "끝 시각" in b["detail"]
    assert b["request_id"] == r.headers["X-Request-ID"]
    assert c.post("/sites/test/load", json={"from": "2026-11-03T08:00:00", "to": "2026-11-03T00:01:00"}).status_code == 422


@needs_db
def test_permission_connection_and_internal(client, monkeypatch):
    c, tmp = client
    if seed_module().reader_password():
        r = c.post("/sites/reader/preview", json=DAY)  # r2r_reader may read log.BarsData only
        assert r.status_code == 403 and r.json()["kind"] == "permission" and r.json()["stage"] == "미리보기"
    r = c.post("/sites/closed/preview", json=DAY)
    assert r.status_code == 503 and r.json()["kind"] == "connection" and r.json()["stage"] == "DB 연결"
    # [연결 테스트]: the class and the error number, not the driver's message
    st = c.get("/sites/closed/status", params={"refresh": True}).json()
    assert not st["ok"] and st["error"].startswith("연결 끊김 · 연결 테스트") and "오류 번호" in st["error"]
    assert st["error_info"]["kind"] == "connection" and "pymssql" not in st["error"] and "OperationalError" not in st["error"]
    # a preview job against a dead server stays in, and fails at, its first stage "DB 연결"
    job = c.post("/sites/closed/preview_jobs", json=DAY).json()["job_id"]
    seen = set()
    for _ in range(400):
        s = c.get(f"/preview_jobs/{job}").json()
        seen.add(s["stage"])
        if s["status"] not in ("running", "cancelling"):
            break
        __import__("time").sleep(0.05)
    assert s["status"] == "failed" and seen == {"connect"} and s["error_info"]["stage"] == "DB 연결"
    assert s["stages"][0] == {"key": "connect", "title": "DB 연결", "state": "pending", "elapsed_s": None}

    def boom(*_a, **_k):
        raise ZeroDivisionError("bug")
    monkeypatch.setattr(query, "preview", boom)
    r = c.post("/sites/test/preview", json=DAY)
    b = r.json()
    assert r.status_code == 500 and b["kind"] == "internal" and b["category"] == "내부 오류" and b["stage"] == "미리보기"
    assert b["request_id"] and "elapsed_s" in b
    lines = [json.loads(x) for x in (tmp / "logs" / "errors.jsonl").read_text(encoding="utf-8").splitlines()]
    last = lines[-1]
    assert last["kind"] == "internal" and last["exc"] == "ZeroDivisionError" and last["where"].startswith(("app/", "dbsource/", "barshape/")) and ":" in last["where"]
    assert all("127.0.0.1" not in json.dumps(x) for x in lines)


@needs_db
def test_a_query_over_the_time_limit_is_a_timeout():
    site, _ = seeded()
    import time
    t = replace(site.target, query_timeout=1)
    c, _ = conn.connect(t)
    t0 = time.perf_counter()
    try:
        with pytest.raises(Exception) as ei:
            c.cursor().execute("WAITFOR DELAY '00:00:03'")
    finally:
        c.close()
    err = errors.classify(ei.value, "조회·다운로드", t0)
    assert err.kind == "timeout" and err.status == 504 and 0.5 < err.elapsed_s < 3.5


# FEEDBACK_1127 F9 ② · ③ · (나): rc2's field load said "내부 오류 · … (오류 번호 1)" for a MemoryError
@pytest.mark.parametrize("exc", [KeyError(1), OSError(1, "x"), IndexError(1), MemoryError((1, 2))])
def test_only_a_driver_error_has_a_number(exc):
    assert errors.error_code(exc) is None


def test_a_driver_error_keeps_its_number():
    assert errors.error_code(pymssql.OperationalError(20009, b"Unable to connect")) == 20009


def test_memory_is_its_own_kind_without_a_number():
    import time

    import numpy as np
    try:
        np.empty((1, 10**15), dtype=np.float64)  # numpy's _ArrayMemoryError (args: shape, dtype)
        pytest.skip("this machine gave 8 PB")
    except MemoryError as e:
        err = errors.classify(e, "설비·제품 모델 단위 계산", time.perf_counter())
    assert err.kind == "memory" and err.code is None and err.status == 507
    body = err.body("r1")
    assert body["category"] == "메모리 부족" and "오류 번호" not in body["detail"] and "새 데이터 세트" in body["detail"]


def _raise_inside(exc):
    def deep():
        raise exc
    try:
        deep()
    except BaseException as e:  # noqa: BLE001
        return e


def test_internal_says_its_type_and_place_and_logs_its_frames(tmp_path):
    import time
    e = _raise_inside(KeyError("MODEL-Y secret"))
    err = errors.classify(e, "설비·제품 모델 단위 계산", time.perf_counter())
    assert err.kind == "internal" and err.code is None
    detail = err.body("r2")["detail"]
    assert "KeyError" in detail and "test_db_errors.py:" in detail and "MODEL-Y" not in detail and "오류 번호" not in detail
    errors.record(err, "r2", tmp_path)
    line = (tmp_path / "errors.jsonl").read_text(encoding="utf-8")
    rec = json.loads(line)
    import re
    assert rec["frames"] and all(re.fullmatch(r"\S+\.py:\d+ \w+", f) for f in rec["frames"]), rec["frames"]
    assert rec["frames"][-1].endswith(" deep") and len(rec["frames"]) <= errors.FRAMES_MAX
    assert "MODEL-Y" not in line and "secret" not in line


def test_app_diag_reads_the_servers_log_folder_and_prints_frames(tmp_path, monkeypatch, capsys):
    import time

    from app import diag
    monkeypatch.setenv("R2R_LOG_DIR", str(tmp_path / "moved_logs"))
    err = errors.classify(_raise_inside(ZeroDivisionError("x")), "묶음", time.perf_counter())
    from app import paths
    errors.record(err, "r3", paths.logs_dir())
    diag.main(["-n", "5"])
    out = capsys.readouterr().out
    assert "내부 오류" in out and "ZeroDivisionError" in out and "↳" in out and " deep" in out


def test_the_internal_errors_command_is_the_install_guides():
    """S5-24 §2: the screen names the same diag command as 설치와_실행 (app.diag — the server's log folder)."""
    import re
    from pathlib import Path
    guide = (Path(__file__).resolve().parents[2] / "packaging" / "INSTALL_AND_RUN.txt").read_text(encoding="utf-8")
    cmd = re.search(r"\.venv\\Scripts\\python -m [\w.]+ -n 5", guide).group(0)
    assert cmd in errors.KINDS["internal"][2] and "barshape.diag" not in errors.KINDS["internal"][2]


def test_596_the_server_killed_the_session_is_a_connection_with_its_own_words():
    """검토 S7-143a (현장 12/8): 596 'session is in the kill state' — the server cut the query (a DBA · a watchdog · a restart),
    not our stop: 연결 끊김 with its own words and what to do (not 'dbcheck · 방화벽')."""
    import time
    import pymssql
    from barshape.dbsource import errors as E
    e = pymssql.OperationalError(596, b"Cannot continue the execution because the session is in the kill state.")
    assert E.kind_of(e) == "connection"
    d = E.classify(e, "preview", time.perf_counter()).body(None)
    assert "596" in d["detail"] and "끊었음" in d["detail"] and "DBA" in d["detail"] and "방화벽" not in d["detail"]
