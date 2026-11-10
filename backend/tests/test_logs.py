"""Unhandled API errors: 500 with a request ID that is also in data/logs/api.log (rotated)."""

from __future__ import annotations

from logging.handlers import RotatingFileHandler

from fastapi.testclient import TestClient

from app import logs, paths
from app.main import app


def _boom():
    raise RuntimeError("deliberate test failure")


def test_unhandled_error_gives_500_with_request_id_in_the_log(tmp_path, monkeypatch):
    monkeypatch.setenv("R2R_LOG_DIR", str(tmp_path))
    for h in list(logs.LOG.handlers):
        logs.LOG.removeHandler(h)
    logs.setup()
    handler = next(h for h in logs.LOG.handlers if isinstance(h, RotatingFileHandler))
    assert handler.maxBytes == logs.MAX_BYTES and handler.backupCount == logs.BACKUPS
    app.add_api_route("/_test_boom", _boom)
    try:
        c = TestClient(app, raise_server_exceptions=False)
        r = c.get("/_test_boom")
        assert r.status_code == 500
        body = r.json()
        rid = body["request_id"]
        assert rid and r.headers["x-request-id"] == rid and body["path"] == "/_test_boom"
        ok = c.get("/health")
        assert ok.headers["x-request-id"] and ok.headers["x-request-id"] != rid
        assert c.get("/health", headers={"X-Request-ID": "abc123"}).headers["x-request-id"] == "abc123"
        handler.flush()
        text = (paths.logs_dir() / "api.log").read_text(encoding="utf-8")
        assert f"request_id={rid}" in text and "RuntimeError: deliberate test failure" in text
    finally:
        app.router.routes[:] = [r for r in app.router.routes if getattr(r, "path", "") != "/_test_boom"]
        logs.LOG.removeHandler(handler)
        handler.close()


def test_server_info_lists_absolute_folders():
    info = TestClient(app).get("/server-info").json()
    assert set(info) >= {"version", "root", "datasets_dir", "logs_dir", "meta_dir"}
    assert all(info[k].startswith(("/", "\\")) or info[k][1:3] == ":\\" for k in ("root", "datasets_dir", "logs_dir"))
