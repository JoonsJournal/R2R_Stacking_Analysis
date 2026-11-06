"""DB check CLI (barshape.dbcheck): each step reports OK / 실패 with what to do; the exit code is the
first failed step; the password never appears in the output."""

from __future__ import annotations

import io
import json
import socket

import pytest

from barshape import dbcheck
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password


def _cfg(tmp_path, **site) -> None:
    (tmp_path / "sites.yaml").write_text(json.dumps({"sites": {"x": {"name": "점검", "host": "127.0.0.1", "port": 1,
                                                                     "database": "D", "user": "u", **site}}}),
                                         encoding="utf-8")


def _run(site_id, cfg) -> tuple[int, str]:
    out = io.StringIO()
    return dbcheck.check(site_id, cfg, out), out.getvalue()


def test_type_families():  # 참고 = readable, only text/time ↔ number fails
    assert dbcheck.compatible("int", "bigint") and dbcheck.compatible("nvarchar(100)", "varchar")
    assert dbcheck.compatible("bit", "tinyint") and dbcheck.compatible("datetime2", "datetime")
    assert not dbcheck.compatible("float", "nvarchar") and not dbcheck.compatible("datetime2", "int")


def test_unknown_site_and_unreachable_port_say_what_to_do(tmp_path):
    _cfg(tmp_path)
    code, out = _run("nope", tmp_path)
    assert code == dbcheck.CONFIG and "[설정] 설정 읽기 … 실패" in out and "있는 사이트: x" in out
    with socket.socket() as s:  # a port nobody listens on
        s.bind(("127.0.0.1", 0))
        free = s.getsockname()[1]
    _cfg(tmp_path, port=free)
    code, out = _run("x", tmp_path)
    assert code == 1 and "[1] TCP 도달 … 실패" in out and f"Test-NetConnection 127.0.0.1 -Port {free}" in out
    assert "방화벽" in out


@needs_db
def test_seed_db_passes_every_step_and_never_prints_the_password(tmp_path, monkeypatch):
    seeded()
    site_yaml(tmp_path)
    monkeypatch.setenv("R2R_DB_PW_TEST", _password())
    code, out = _run("test", tmp_path)
    assert code == 0, out
    for n in range(1, 6):
        assert f"[{n}]" in out and "OK" in out.split(f"[{n}]")[1].split("\n")[0]
    assert "카메라 6대" in out and "AB_STACK_X/Y = 0 / 1467 → Y 적층" in out and _password() not in out
    assert "마진율 재현(회사 공식, Y 방향)" in out and "GRADE 일치율 100.0%" in out


@needs_db
@pytest.mark.parametrize("case", ["no_password", "wrong_password", "bad_column", "bad_table"])
def test_seed_db_failures_name_the_step_and_the_fix(tmp_path, monkeypatch, case):
    seeded()
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    pw = "Wrong-Pass-Never-Shown-7" if case == "wrong_password" else _password()
    if case != "no_password":
        monkeypatch.setenv("R2R_DB_PW_TEST", pw)
    else:
        monkeypatch.delenv("R2R_DB_PW_TEST", raising=False)
    if case == "bad_column":
        d["sites"]["test"]["columns"] = {"model": "ModelName", "bar_no": {"name": "Model", "type": "int"}}
    if case == "bad_table":
        d["sites"]["test"]["table"] = "log.NoSuchTable"
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    code, out = _run("test", tmp_path)
    # required at [2]: login + one NOLOCK row of the table → a wrong table name stops there
    want = {"no_password": 2, "wrong_password": 2, "bad_column": 3, "bad_table": 2}[case]
    assert code == want, out
    assert pw not in out and "조치:" in out
    if case == "no_password":
        assert "secrets.yaml" in out
    if case == "bad_table":
        assert "log.NoSuchTable 을 읽을 수 없음" in out and "sites.test.table" in out
    if case == "wrong_password":
        assert "Login failed" in out and "계정" in out
    if case == "bad_column":
        assert "없는 컬럼: model → ModelName" in out and "자료형 불일치: bar_no → Model: 테이블 nvarchar" in out
        assert "columns:" in out
