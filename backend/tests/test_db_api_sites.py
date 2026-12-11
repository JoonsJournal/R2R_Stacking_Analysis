"""/sites and /sites/{id}/status: settings from config/ (R2R_CONFIG_DIR), status cached 30 s,
nothing secret in the answers. The live status test needs the test SQL Server (make db-up)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from test_db_conn import CAFILE, HOST, PORT, _password, _up


def _config(tmp_path, monkeypatch, pw: str | None):
    (tmp_path / "sites.yaml").write_text(
        f"default_site: test\nsites:\n  test:\n    name: 테스트\n    country: KR\n    tz: Asia/Seoul\n"
        f"    host: {HOST}\n    port: {PORT}\n    database: master\n    user: sa\n    cafile: {CAFILE}\n"
        f"    validate_host: false\n", encoding="utf-8")
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    if pw:
        monkeypatch.setenv("R2R_DB_PW_TEST", pw)
    else:
        monkeypatch.delenv("R2R_DB_PW_TEST", raising=False)
    dbapi._status.clear()


def test_sites_list_has_nothing_secret(tmp_path, monkeypatch):
    _config(tmp_path, monkeypatch, "Secret-Never-Shown-1")
    r = TestClient(app).get("/sites").json()
    assert r["default"] == "test" and r["sites"][0]["name"] == "테스트" and r["sites"][0]["usable"]
    assert "Secret-Never-Shown-1" not in str(r) and "user" not in r["sites"][0]
    # (U-198 ② · 8단계 §3-1: the site's place and make never leave the server — nor its folder)
    assert not {"host", "port", "database", "table", "driver", "encrypt", "has_password"} & set(r["sites"][0]) and "config_dir" not in r
    assert HOST not in str(r) and str(tmp_path) not in str(r) and "master" not in str(r)


def test_status_without_password_explains(tmp_path, monkeypatch):
    _config(tmp_path, monkeypatch, None)
    r = TestClient(app).get("/sites/test/status").json()
    assert not r["ok"] and r["error"] == dbapi.NOT_USABLE and "R2R_DB_PW_TEST" not in str(r)  # (the why is in the server's record)
    assert TestClient(app).get("/sites/nope/status").status_code == 404


def test_live_status_is_cached_for_30_s(tmp_path, monkeypatch):
    import pytest
    if not (_up() and _password()):
        pytest.skip("test SQL Server not running (make db-up)")
    _config(tmp_path, monkeypatch, _password())
    c = TestClient(app)
    first = c.get("/sites/test/status").json()
    assert first["ok"] and not first["cached"] and not set(dbapi.HIDDEN_STATUS) & set(first)  # (U-198 ②: no driver · version · encryption)
    assert HOST not in str(first) and "master" not in str(first)
    assert first["last_ok"] == first["checked_at"]
    # U-133 · review S5-5 B1: the optional column looked at with the test (this site asks `master` — no table there)
    assert first["columns"] == {"ADDITIONAL_DATUM": False} and first["columns_line"] == "ADDITIONAL_DATUM 열: 없음"
    again = c.get("/sites/test/status").json()
    assert again["cached"] and again["checked_at"] == first["checked_at"]
    assert not c.get("/sites/test/status?refresh=true").json()["cached"]
    assert _password() not in str(first)
