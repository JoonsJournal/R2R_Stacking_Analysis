"""A least-privilege account like the company one (r2r_reader: SELECT on log.BarsData only, no VIEW
SERVER STATE): connection check, dbcheck, preview, load and merge all work; encryption = unknown."""

from __future__ import annotations

import io
import json
import time
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from barshape import dbcheck
from barshape.dbsource import conn
from dbtest import needs_db, seed_module, seeded, site_yaml

mod = seed_module()
pytestmark = [needs_db, pytest.mark.skipif(not mod.reader_password(), reason="docker/.env has no R2R_READER_PASSWORD (make db-env)")]


def reader_target():
    site, _ = seeded()  # (re)seeds and grants r2r_reader SELECT on log.BarsData
    return replace(site.target, user=mod.READER, password=mod.reader_password())


def test_reader_connects_with_encryption_unknown_and_cannot_see_server_state():
    t = reader_target()
    res = conn.test(t)
    assert res["ok"] and res["encrypted"] is None and res["server_version"].split(".")[0] in ("15", "16")
    c, _ = conn.connect(t)
    try:
        with pytest.raises(Exception, match=r"(?i)permission|VIEW SERVER"):  # 297 / 300 on SQL Server 2019 / 2022
            c.cursor().execute("SELECT encrypt_option FROM sys.dm_exec_connections WHERE session_id = @@SPID")
    finally:
        c.close()
    site, _ = seeded()
    assert conn.test(site.target)["encrypted"] is True  # sa sees it: the forced-TLS test server


def test_reader_cannot_read_other_tables():
    c, _ = conn.connect(reader_target())
    try:
        with pytest.raises(Exception, match=r"(?i)permission|denied"):
            c.cursor().execute(f"SELECT TOP (1) * FROM {mod.MIDNIGHT_TABLE} WITH (NOLOCK)")
    finally:
        c.close()


@pytest.fixture
def reader_cfg(tmp_path, monkeypatch):
    reader_target()
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["test"]["user"] = mod.READER
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    monkeypatch.setenv("R2R_DB_PW_TEST", mod.reader_password())
    return tmp_path


def test_dbcheck_passes_with_the_reader(reader_cfg):
    out = io.StringIO()
    assert dbcheck.check("test", reader_cfg, out) == 0, out.getvalue()
    text = out.getvalue()
    assert "암호화 확인 불가(권한 없음 — 참고)" in text and "log.BarsData 1행 읽기 OK" in text
    assert mod.reader_password() not in text


def test_preview_load_and_merge_with_the_reader(reader_cfg, tmp_path_factory, monkeypatch):
    from app import db as dbapi
    from app.main import app
    from app.store import Settings, store
    from conftest import DatasetClient
    monkeypatch.setenv("R2R_CONFIG_DIR", str(reader_cfg))
    old = store.settings
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw"), meta_dir=old.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    try:
        with TestClient(app) as tc:
            c = DatasetClient(tc)
            st = c.get("/sites/test/status?refresh=true").json()
            assert st["ok"] and "encrypted" not in st  # (U-198 ②: the status says the state only)
            day = {"from": "2026-11-03T00:00:00", "to": "2026-11-03T23:59:59"}
            assert c.post("/sites/test/preview", json=day).json()["rows"] > 0

            def load(body):
                job = c.post("/sites/test/load", json=body).json()["job_id"]
                for _ in range(600):
                    s = c.get(f"/load/{job}").json()
                    if s["status"] in ("done", "failed", "cancelled"):
                        return s
                    time.sleep(0.1)
                raise TimeoutError
            s = load({**day, "new_dataset": True})
            assert s["status"] == "done", s["error"]
            again = load({**day, "dataset": s["summary"]["dataset_id"]})
            assert again["status"] == "done" and not (again["summary"]["merge"] or {}).get("new")  # held whole: nothing read (E6)
    finally:
        store.settings = old
        store.data = None
