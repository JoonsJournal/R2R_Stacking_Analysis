"""Single-port app: /api + built frontend with client-side route fallback."""

import importlib

from fastapi.testclient import TestClient

from app.store import Settings, store


def test_single_port_app(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><title>x</title>", encoding="utf-8")
    (dist / "assets" / "a.js").write_text("console.log(1)", encoding="utf-8")
    monkeypatch.setenv("R2R_WEB_DIST", str(dist))
    import app.spa as spa
    import app.web as web
    importlib.reload(spa)  # DIST is read at import
    web = importlib.reload(web)
    store.settings = Settings(raw_dir=tmp_path / "raw", meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path / "ds", incoming_dir=tmp_path / "inc")
    store.data = None
    with TestClient(web.app) as c:
        assert c.get("/api/health").json() == {"status": "ok"}
        assert c.get("/api/datasets").json() == []
        assert c.get("/roll/R2R01").text.startswith("<!doctype html>")
        assert c.get("/assets/a.js").text == "console.log(1)"
