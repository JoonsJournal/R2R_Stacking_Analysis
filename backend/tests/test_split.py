"""Split mode end to end: real processes (supervisor + API + web proxy) on free ports.

Screen pages and /api through the web port, upload + progress stream (SSE) through the proxy without
buffering, a large upload arriving intact, busy-port messages, one side dying, the supervisor dying,
Ctrl+C, and CORS only when the API is opened.
"""

from __future__ import annotations

import importlib.util
import io
import json
import os
import re
import signal
import socket
import subprocess
import sys
import threading
import time
import zipfile
from pathlib import Path

import httpx
import pytest

from app import serve

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
WIN = sys.platform == "win32"


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def listening(port: int) -> bool:
    with socket.socket() as c:
        c.settimeout(0.3)
        return c.connect_ex(("127.0.0.1", port)) == 0


def wait_until(cond, timeout: float) -> bool:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if cond():
            return True
        time.sleep(0.1)
    return cond()


class Split:
    """One `python -m app.serve --mode split` with its own data dirs and a tiny frontend build."""

    def __init__(self, tmp: Path, *extra: str, env_extra: dict | None = None):
        self.web, self.api = free_port(), free_port()
        dist = tmp / "dist"
        (dist / "assets").mkdir(parents=True, exist_ok=True)
        (dist / "index.html").write_text('<!doctype html><div id="root"></div>', encoding="utf-8")
        (dist / "assets" / "x.js").write_text("console.log(1)", encoding="utf-8")
        env = {**os.environ, "PYTHONUNBUFFERED": "1", "PYTHONIOENCODING": "utf-8", "R2R_WEB_DIST": str(dist),
               "R2R_DATASETS_DIR": str(tmp / "ds"), "R2R_RAW_DIR": str(tmp / "raw"), "R2R_INCOMING_DIR": str(tmp / "inc")}
        for k in ("R2R_MODE", "R2R_HOST", "R2R_API_HOST", "R2R_WEB_PORT", "R2R_API_PORT", "R2R_CORS_ORIGINS"):
            env.pop(k, None)
        env.update(env_extra or {})
        self.proc = subprocess.Popen(
            [sys.executable, "-m", "app.serve", "--web-port", str(self.web), "--api-port", str(self.api), *extra],
            cwd=BACKEND, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if WIN else 0)
        self.lines: list[str] = []
        threading.Thread(target=self._read, daemon=True).start()
        if not wait_until(lambda: self.proc.poll() is not None or self.pids() is not None and listening(self.web), 90):
            self.stop()
            raise AssertionError("split mode did not start:\n" + self.out)
        assert self.proc.poll() is None, self.out

    def _read(self):
        for raw in self.proc.stdout:
            self.lines.append(raw.decode("utf-8", "replace"))

    @property
    def out(self) -> str:
        return "".join(self.lines)

    def pids(self) -> dict[str, int] | None:
        m = re.search(r"감독 (\d+) · API (\d+) · 화면 (\d+)", self.out)
        return None if m is None else dict(zip(("supervisor", "api", "web"), map(int, m.groups())))

    def url(self, path: str) -> str:
        return f"http://127.0.0.1:{self.web}{path}"

    def stop(self):
        if self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(15)
            except subprocess.TimeoutExpired:
                self.proc.kill()
        wait_until(lambda: not listening(self.web) and not listening(self.api), 10)


@pytest.fixture(scope="module")
def split(tmp_path_factory):
    s = Split(tmp_path_factory.mktemp("split"))
    yield s
    s.stop()


@pytest.fixture(scope="module")
def company(tmp_path_factory):
    spec = importlib.util.spec_from_file_location("gen_company_like", ROOT / "scripts" / "gen_company_like.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    out = tmp_path_factory.mktemp("company_split")
    return out, mod.generate(out)


def test_screen_routes_and_api_through_the_web_port(split):
    out = split.out
    assert f"화면: http://127.0.0.1:{split.web} (사용자는 이 주소로 접속)" in out
    assert f"API: http://127.0.0.1:{split.api} (내부)" in out
    for path in ("/", "/roll/EQ01", "/bar/u/x"):
        r = httpx.get(split.url(path))
        assert r.status_code == 200 and '<div id="root">' in r.text, path
    assert httpx.get(split.url("/assets/x.js")).text == "console.log(1)"
    via = httpx.get(split.url("/api/health"))
    direct = httpx.get(f"http://127.0.0.1:{split.api}/health")
    assert via.status_code == direct.status_code == 200 and via.json() == direct.json() == {"status": "ok"}
    assert httpx.get(split.url("/api/datasets")).json() == []


def test_no_cors_by_default(split):
    h = {"Origin": "http://elsewhere.example"}
    for url in (split.url("/api/health"), f"http://127.0.0.1:{split.api}/health"):
        assert "access-control-allow-origin" not in httpx.get(url, headers=h).headers


def test_upload_and_progress_stream_arrive_in_order_unbuffered(split, company):
    out, manifest = company
    zips = sorted(out.glob("*.zip"))
    files = [("files", (z.name, z.read_bytes(), "application/zip")) for z in zips]
    r = httpx.post(split.url("/api/load"), files=files, data={"new_dataset": "true"}, timeout=120)
    assert r.status_code == 200, r.text
    job = r.json()["job_id"]
    events: list[tuple[float, dict]] = []
    with httpx.stream("GET", split.url(f"/api/load/{job}/events"), timeout=httpx.Timeout(10, read=120)) as s:
        assert s.headers["content-type"].startswith("text/event-stream")
        for line in s.iter_lines():
            if line.startswith("data: "):
                events.append((time.monotonic(), json.loads(line[6:])))
    counts = [e["log_count"] for _, e in events]
    assert len(events) >= 3 and counts == sorted(counts), counts
    first_t, first = events[0]
    last_t, last = events[-1]
    assert last["status"] == "done", last.get("error")
    # unbuffered: the first event arrives while the job still runs, well before the last one
    assert first["status"] != "done" and last_t - first_t >= 0.5, (first["status"], last_t - first_t)
    e, sm = manifest["expected"], last["summary"]
    assert (sm["n_valid_bars"], sm["n_duplicates"], sm["n_ng_segments"]) == \
        (e["valid_bars"], e["duplicates_identical"], e["ng_segments"])
    assert httpx.get(split.url(f"/api/load/{job}")).json()["summary"] == \
        httpx.get(f"http://127.0.0.1:{split.api}/load/{job}").json()["summary"]


def test_large_upload_streams_through_intact(split, company):
    out, manifest = company
    src = next(z for z in sorted(out.glob("*.zip")) if "_3E19_" in z.name)
    buf = io.BytesIO()
    with zipfile.ZipFile(src) as a, zipfile.ZipFile(buf, "w") as b:
        for info in a.infolist():
            b.writestr(info, a.read(info))
        b.writestr(zipfile.ZipInfo("padding.bin"), os.urandom(64 << 20), compress_type=zipfile.ZIP_STORED)
    body = buf.getvalue()  # the central directory sits at the very end: a cut body cannot be opened
    assert len(body) > 64 << 20
    r = httpx.post(split.url("/api/load"), files=[("files", (src.name, body, "application/zip"))],
                   data={"new_dataset": "true"}, timeout=300)
    assert r.status_code == 200, r.text
    job = r.json()["job_id"]
    assert wait_until(lambda: httpx.get(split.url(f"/api/load/{job}")).json()["status"] != "running", 120)
    s = httpx.get(split.url(f"/api/load/{job}")).json()
    assert s["status"] == "done", s["error"]
    assert s["summary"]["n_valid_bars"] == manifest["expected"]["by_equip_product"][next(
        k for k in manifest["expected"]["by_equip_product"] if k.startswith("3E19"))]


@pytest.mark.parametrize("side", ["화면", "API"])
def test_busy_port_names_which_one(side, capsys):
    web, api = free_port(), free_port()
    with socket.socket() as s:
        s.bind(("127.0.0.1", web if side == "화면" else api))
        s.listen()
        assert serve.main(["--web-port", str(web), "--api-port", str(api)]) == 2
    err = capsys.readouterr().err
    port = web if side == "화면" else api
    assert f"{side} 포트 {port} 를 이미 다른 프로그램이 쓰고 있습니다" in err


def test_api_dying_stops_the_web_server(tmp_path):
    s = Split(tmp_path)
    try:
        os.kill(s.pids()["api"], signal.SIGTERM)
        assert wait_until(lambda: s.proc.poll() is not None, 20), s.out
        assert s.proc.returncode != 0
        assert "API 서버가 종료되었습니다" in s.out and "화면 서버도 종료합니다" in s.out
        assert wait_until(lambda: not listening(s.web) and not listening(s.api), 10)
    finally:
        s.stop()


def test_web_dying_stops_the_api(tmp_path):
    s = Split(tmp_path)
    try:
        os.kill(s.pids()["web"], signal.SIGTERM)
        assert wait_until(lambda: s.proc.poll() is not None, 20), s.out
        assert "화면 서버가 종료되었습니다" in s.out
        assert wait_until(lambda: not listening(s.web) and not listening(s.api), 10)
    finally:
        s.stop()


def test_killed_supervisor_leaves_no_orphans(tmp_path):
    s = Split(tmp_path)
    try:
        s.proc.kill()  # no cleanup code runs: the children notice the supervisor pid is gone
        assert wait_until(lambda: not listening(s.web) and not listening(s.api), 15), "orphan keeps a port"
    finally:
        s.stop()


def test_ctrl_c_stops_both(tmp_path):
    s = Split(tmp_path)
    try:
        s.proc.send_signal(signal.CTRL_BREAK_EVENT if WIN else signal.SIGINT)
        assert wait_until(lambda: s.proc.poll() is not None, 20), s.out
        assert s.proc.returncode == 0 and "종료했습니다" in s.out
        assert wait_until(lambda: not listening(s.web) and not listening(s.api), 10)
    finally:
        s.stop()


@pytest.mark.skipif(WIN, reason="POSIX: a terminal Ctrl+C reaches the supervisor twice (directly and via uv)")
def test_second_ctrl_c_during_stop_is_ignored(tmp_path):
    s = Split(tmp_path)
    try:
        s.proc.send_signal(signal.SIGINT)
        assert wait_until(lambda: "종료 중" in s.out, 10), s.out
        s.proc.send_signal(signal.SIGINT)
        assert wait_until(lambda: s.proc.poll() is not None, 20), s.out
        assert s.proc.returncode == 0 and "종료했습니다" in s.out and "Traceback" not in s.out, s.out
    finally:
        s.stop()


def test_cors_only_for_the_screen_origin_when_the_api_is_opened(tmp_path):
    s = Split(tmp_path, "--api-host", "0.0.0.0")
    try:
        assert "외부 직접 접근 허용" in s.out
        origin = f"http://127.0.0.1:{s.web}"
        r = httpx.get(f"http://127.0.0.1:{s.api}/health", headers={"Origin": origin})
        assert r.headers.get("access-control-allow-origin") == origin
        r = httpx.get(f"http://127.0.0.1:{s.api}/health", headers={"Origin": "http://elsewhere.example"})
        assert "access-control-allow-origin" not in r.headers
    finally:
        s.stop()


def test_environment_variables(monkeypatch):
    for k, v in {"R2R_MODE": "single", "R2R_WEB_PORT": "9010", "R2R_API_PORT": "9011", "R2R_HOST": "0.0.0.0",
                 "R2R_API_HOST": "0.0.0.0"}.items():
        monkeypatch.setenv(k, v)
    a = serve.parse([])
    assert (a.mode, a.web_port, a.api_port, a.host, a.api_host) == ("single", 9010, 9011, "0.0.0.0", "0.0.0.0")
    for k in ("R2R_MODE", "R2R_WEB_PORT", "R2R_API_PORT", "R2R_HOST", "R2R_API_HOST", "R2R_PORT"):
        monkeypatch.delenv(k, raising=False)
    a = serve.parse([])
    assert (a.mode, a.web_port, a.api_port, a.host, a.api_host, a.port) == ("split", 8010, 8011, "127.0.0.1", "127.0.0.1", 8010)


def test_a_pc_proxy_setting_never_carries_the_screen_to_api_hop(tmp_path):
    """Company PCs may set HTTP(S)_PROXY without NO_PROXY: the loopback hop must not go through it."""
    dead = f"http://127.0.0.1:{free_port()}"
    env = {"HTTP_PROXY": dead, "HTTPS_PROXY": dead, "ALL_PROXY": dead, "http_proxy": dead, "https_proxy": dead,
           "NO_PROXY": "", "no_proxy": ""}
    s = Split(tmp_path, env_extra=env)
    try:
        r = httpx.get(s.url("/api/health"), trust_env=False)
        assert r.status_code == 200 and r.json() == {"status": "ok"}
    finally:
        s.stop()
