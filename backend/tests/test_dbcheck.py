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
    for n in range(1, 7):
        assert f"[{n}]" in out and "OK" in out.split(f"[{n}]")[1].split("\n")[0]
    assert "카메라 OFF 패턴" in out and "마지막 행 기준" in out  # the seed's last hour is in the past
    assert "카메라 6대" in out and "AB_STACK_X/Y = 0 / 1467 → Y 적층" in out and _password() not in out
    assert "마진율 재현(표준 공식, Y 방향)" in out and "GRADE 일치율 100.0%" in out  # (backend/barshape/dbcheck.py — its words changed in v0.7 0-가, its calculation did not)
    # 2: the server version by name, the encryption policy; 3: every index, the three the loader leans on
    assert ("SQL Server 2019 (15." in out or "SQL Server 2022 (16." in out) and "(encrypt: prefer)" in out
    assert "인덱스 5개:" in out and out.count("필요 인덱스") == 3 and "필요 인덱스 설비·롤 seek (설비 선택·롤 완결): 있음" in out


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


@needs_db
def test_a_table_without_indexes_warns_and_still_passes(tmp_path, monkeypatch):
    site, _ = seeded()
    from barshape.dbsource import conn
    c, _ = conn.connect(site.target)
    try:
        cur = c.cursor()
        cur.execute("IF OBJECT_ID('log.BarsData_noix') IS NOT NULL DROP TABLE log.BarsData_noix")
        cur.execute("SELECT * INTO log.BarsData_noix FROM log.BarsData")  # a heap: no PK, no index
        c.commit()
        site_yaml(tmp_path)
        d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
        d["sites"]["test"]["table"] = "log.BarsData_noix"
        (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
        monkeypatch.setenv("R2R_DB_PW_TEST", _password())
        code, out = _run("test", tmp_path)
        assert code == 0, out  # informative only: a missing index slows a load, it does not stop it
        assert "인덱스: 확인 불가 (보이는 인덱스 없음" in out
    finally:
        cur = c.cursor()
        cur.execute("IF OBJECT_ID('log.BarsData_noix') IS NOT NULL DROP TABLE log.BarsData_noix")
        c.commit()
        c.close()


def test_needed_indexes_judged_by_key_order():
    out = io.StringIO()
    r = dbcheck.Report(out)

    class Cur:
        def execute(self, *_a):
            pass

        def fetchall(self):  # another site's names, same keys; no EquipmentName + Roll index
            return [("PK_X", "CLUSTERED", True, 1, False, "BarsDataIndex"),
                    ("IX_time", "NONCLUSTERED", False, 1, False, "Time"), ("IX_time", "NONCLUSTERED", False, 2, False, "EquipmentName"),
                    ("IX_eq", "NONCLUSTERED", False, 1, False, "EquipmentName"), ("IX_eq", "NONCLUSTERED", False, 2, False, "Model")]
    from barshape.dbsource import sites
    dbcheck.indexes(Cur(), sites.Site(id="s", name="s", country="", tz="Asia/Seoul", target=None, table="log.BarsData"), r)
    text = out.getvalue()
    assert "PK 범위 읽기 (로드 다운로드): 있음 (PK_X)" in text and "기간 조회 (미리보기·설비 목록): 있음 (IX_time)" in text
    assert "주의: 필요 인덱스 설비·롤 seek (설비 선택·롤 완결): 없음" in text


@needs_db
def test_columns_proposes_a_mapping_without_secrets(tmp_path, monkeypatch):
    seeded()
    site_yaml(tmp_path)
    monkeypatch.setenv("R2R_DB_PW_TEST", _password())
    out = io.StringIO()
    assert dbcheck.columns_report("test", tmp_path, out) == 0
    text = out.getvalue()
    assert "log.BarsData 컬럼 53개:" in text and "      index:        {name: BarsDataIndex, type: bigint}" in text  # (53: ADDITIONAL_DATUM — U-133)
    leaked = _password() in text  # a bool: a failing assert must not print the password either
    assert "L_Margin1: decimal(7,3)" in text and "fp: {count: 6}" in text and not leaked and "{name: ??" not in text


@needs_db
def test_the_read_account_sees_the_indexes_of_its_table(tmp_path, monkeypatch):
    from dbtest import seed_module
    mod = seed_module()
    if not mod.reader_password():
        pytest.skip("no reader account")
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["reader"] = {**d["sites"]["test"], "user": mod.READER}
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_READER", mod.reader_password())
    code, out = _run("reader", tmp_path)
    assert code == 0, out
    assert "암호화 확인 불가(권한 없음 — 참고)" in out and "인덱스 5개:" in out and out.count(": 있음 (") == 3


@needs_db
def test_off_patterns_count_whole_and_partial_bars_per_channel(tmp_path, monkeypatch):
    """Seed: SEQ5 roll R-011 bar 2 has FP2 OFF for the whole bar, R-013 bar 3 FP4 OFF for layers 51–60;
    4-camera units have no FP5 / FP6 (not counted as OFF). Counts only — no measured value."""
    from datetime import datetime
    from barshape.dbsource import conn, sites
    seeded()
    site_yaml(tmp_path)
    monkeypatch.setenv("R2R_DB_PW_TEST", _password())
    s = sites.with_password(next(x for x in sites.load(tmp_path)[0] if x.id == "test"), tmp_path)
    c, _ = conn.connect(s.target)
    try:
        cur = c.cursor()
        o = dbcheck.off_patterns(cur, s, datetime(2026, 11, 2), datetime(2026, 11, 5))
        day2 = dbcheck.off_patterns(cur, s, datetime(2026, 11, 3), datetime(2026, 11, 4))
    finally:
        c.close()
    assert o["channels"]["FP2"][0] == 1 and o["channels"]["FP4"][1] == 1
    assert o["whole"] == 1 and o["partial"] == 1 and o["none"] == o["bars"] - 2
    assert o["channels"]["FP5"] == [0, 0] and o["channels"]["FP6"] == [0, 0]
    assert day2["whole"] == day2["partial"] == 0 and day2["none"] == day2["bars"] > 0
