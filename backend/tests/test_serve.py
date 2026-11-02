"""app.serve: arguments / environment, busy-port message, IP listing."""

import socket

from app import serve


def test_args_and_env(monkeypatch):
    monkeypatch.setenv("R2R_HOST", "0.0.0.0")
    monkeypatch.setenv("R2R_PORT", "8123")
    a = serve.parse([])
    assert (a.host, a.port) == ("0.0.0.0", 8123)
    a = serve.parse(["--host", "127.0.0.1", "--port", "9000"])
    assert (a.host, a.port) == ("127.0.0.1", 9000)


def test_busy_port_gives_a_clear_message(capsys):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        s.listen()
        port = s.getsockname()[1]
        assert serve.main(["--host", "127.0.0.1", "--port", str(port)]) == 2
    err = capsys.readouterr().err
    assert f"포트 {port} 를 이미 다른 프로그램이 쓰고 있습니다" in err


def test_local_ips_are_ipv4_non_loopback():
    for ip in serve.local_ips():
        assert socket.inet_aton(ip) and not ip.startswith("127.")


def test_port_served_on_all_interfaces_is_busy_for_localhost_too(capsys):
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(("0.0.0.0", 0))
        s.listen()
        port = s.getsockname()[1]
        assert serve.main(["--port", str(port)]) == 2  # default host 127.0.0.1
    assert "이미 다른 프로그램이 쓰고 있습니다" in capsys.readouterr().err


def test_missing_frontend_build_explains_both_fixes(tmp_path, monkeypatch, capsys):
    import app.web as web
    monkeypatch.setattr(web, "DIST", tmp_path / "no_dist")
    import uvicorn
    monkeypatch.setattr(uvicorn, "run", lambda *a, **k: None)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    assert serve.main(["--port", str(port)]) == 0
    out = capsys.readouterr().out
    assert "화면 빌드(frontend/dist)가 없습니다" in out and "bundle_<버전>.zip" in out and "npm ci && npm run build" in out


def test_bundle_check_requires_the_built_screen(tmp_path):
    import importlib.util
    import zipfile
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    spec = importlib.util.spec_from_file_location("make_bundle", root / "scripts" / "make_bundle.py")
    mb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mb)
    good, bad = tmp_path / "good.zip", tmp_path / "bad.zip"
    with zipfile.ZipFile(good, "w") as z:
        for n in ("frontend/dist/index.html", "frontend/dist/assets/index-abc.js", "backend/app/web.py"):
            z.writestr(f"{mb.TOP}/{n}", "x")
    with zipfile.ZipFile(bad, "w") as z:  # e.g. GitHub 'Source code (zip)' or a stripped .js
        z.writestr(f"{mb.TOP}/frontend/dist/index.html", "x")
        z.writestr(f"{mb.TOP}/backend/app/web.py", "x")
    assert mb.check_bundle(good) == []
    assert mb.check_bundle(bad) == ["frontend/dist/assets/*.js 없음"]


def test_make_bundle_fails_without_frontend_build(tmp_path, monkeypatch):
    import importlib.util
    from pathlib import Path
    import pytest
    root = Path(__file__).resolve().parents[2]
    if not (root / "frontend" / "node_modules").is_dir():
        pytest.skip("frontend/node_modules not installed")
    spec = importlib.util.spec_from_file_location("make_bundle", root / "scripts" / "make_bundle.py")
    mb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mb)
    monkeypatch.setattr(mb, "run", lambda cmd, cwd: None)  # the frontend build "produces nothing"
    with pytest.raises(SystemExit, match="dist"):
        mb.build("HEAD", "test", tmp_path)
    assert list(tmp_path.glob("*.zip")) == []
