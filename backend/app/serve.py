"""Launcher (Windows / macOS / Linux). Two modes:

    uv run python -m app.serve                     # split (default): screen :8010, API :8011
    uv run python -m app.serve --mode split --web-port 8010 --api-port 8011 --host 0.0.0.0
    uv run python -m app.serve --mode single --port 8010   # one port: API under /api + screen

split: this process supervises two children — the API (uvicorn app.main:app on --api-host:--api-port,
127.0.0.1 by default = reachable only through the web port) and the web server (app.proxy on
--host:--web-port: frontend/dist + /api/* forwarded to the API). When one child ends the other is
stopped, Ctrl+C stops both, and each child exits by itself when this process disappears (it watches
the supervisor pid), so no orphan keeps a port.

Defaults: ports.json (web 8010 / api 8011, the ports assigned on the production PC), host 127.0.0.1.
Environment: R2R_MODE, R2R_WEB_PORT, R2R_API_PORT, R2R_HOST, R2R_API_HOST (single: R2R_PORT).
"""

from __future__ import annotations

import argparse
import errno
import faulthandler
import os
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

from . import paths, ports, quiet

BACKEND = Path(__file__).resolve().parents[1]
PUBLIC = ("0.0.0.0", "")
STOP_WAIT_S = 5.0
API_READY_S = 120.0
STALL_DUMP_S = 60.0  # a child not listening by then dumps its stacks (diagnosis)
WIN = sys.platform == "win32"



def _display() -> dict:
    """app/display.json (the display name, PLAN N1); empty when unreadable."""
    import json
    from pathlib import Path
    try:
        return json.loads(Path(__file__).with_name("display.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def app_name() -> str:
    return _display().get("app_name") or "Sherlock BARo ANDA"


def app_tagline() -> str:
    return _display().get("app_tagline") or ""

def local_ips() -> list[str]:
    """IPv4 addresses of this PC (best effort, no network traffic)."""
    ips: set[str] = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    try:  # the address of the default route (UDP connect sends nothing)
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            ips.add(s.getsockname()[0])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith("127."))


def port_free(host: str, port: int) -> OSError | None:
    """None when (host, port) can be used, else an error (EADDRINUSE when something already listens).

    A listener is detected by connecting first: with SO_REUSEADDR (macOS / Linux) a bind to
    127.0.0.1:P can succeed even though 0.0.0.0:P is already served by another process."""
    for probe in {"127.0.0.1", host if host not in PUBLIC else "127.0.0.1"}:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as c:
            c.settimeout(0.3)
            if c.connect_ex((probe, port)) == 0:
                return OSError(errno.EADDRINUSE, f"{probe}:{port} 에서 이미 응답 중")
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if not WIN:  # Windows SO_REUSEADDR would allow a double bind
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((host, port))
        except OSError as e:
            return e
    return None


def _in_use(err: OSError) -> bool:
    return err.errno in (errno.EADDRINUSE, getattr(errno, "WSAEADDRINUSE", -1), 10048, 10013)


def parse(argv: list[str] | None = None) -> argparse.Namespace:
    env = os.environ.get
    p = argparse.ArgumentParser(prog="python -m app.serve", description=f"{app_name()} — 화면 + API 실행")
    p.add_argument("--mode", choices=["split", "single"], default=env("R2R_MODE") or "split",
                   help="split = 화면 포트 + API 포트 (기본, 운영 서버 배정 8010/8011), single = 한 포트 (환경변수 R2R_MODE)")
    p.add_argument("--host", default=env("R2R_HOST") or "127.0.0.1",
                   help="화면 접속 허용 주소 (기본 127.0.0.1 = 이 PC만, 0.0.0.0 = 다른 PC 접속 허용; R2R_HOST)")
    p.add_argument("--web-port", type=int, default=ports.web_port(), help="split: 화면 포트 (기본 ports.json web = 8010; R2R_WEB_PORT)")
    p.add_argument("--api-port", type=int, default=ports.api_port(), help="split: API 포트 (기본 ports.json api = 8011; R2R_API_PORT)")
    p.add_argument("--api-host", default=env("R2R_API_HOST") or "127.0.0.1",
                   help="split: API 접속 허용 주소 (기본 127.0.0.1 = 화면 서버 경유만; 0.0.0.0 = 직접 접근 + CORS 허용; R2R_API_HOST)")
    p.add_argument("--port", type=int, default=int(env("R2R_PORT") or ports.web_port()),
                   help="single: 포트 (기본 ports.json web = 8010; R2R_PORT)")
    p.add_argument("--role", choices=["api", "web"], default=None, help=argparse.SUPPRESS)  # child process of split
    p.add_argument("--parent-pid", type=int, default=None, help=argparse.SUPPRESS)
    return p.parse_args(argv)


def _print_no_dist() -> None:
    from . import spa  # late: argument errors stay fast
    if not (spa.DIST / "index.html").exists():
        print(f"\n  [주의] 화면 빌드(frontend/dist)가 없습니다: {spa.DIST}")
        print("  지금은 API 만 동작합니다. 해결 방법 둘 중 하나:")
        print("   ① 릴리스 ZIP(Sherlock_BARo_ANDA_<판>.zip)을 받아 새 폴더에 풀기")
        print("      (자동으로 붙는 'Source code (zip)' 에는 화면 빌드가 없습니다)")
        print("   ② Node.js 설치 후 frontend 폴더에서: npm ci && npm run build\n")


def _print_paths() -> None:
    i = paths.info()
    print(f"  버전: {i['version']} · 프로젝트 폴더: {i['root']}")
    h = paths.home()  # PLAN O1
    print(f"  공용 폴더: {h} (데이터·설정 — 새 버전은 풀고 실행만)" if h else
          f"  공용 폴더: 없음 — 데이터·설정이 프로그램 폴더 안에 있음 (버전 사이에 옮기지 않으려면 {paths.HOME_FILE} 에 경로 한 줄)")
    if h and not (h / "data" / "datasets").is_dir():
        print(f"  [안내] 공용 폴더에 data\\datasets 가 아직 없습니다 — 이전 버전의 data\\ 와 config\\ 를 {h} 로 옮기면 그대로 이어집니다")
    print(f"  데이터 폴더: {i['datasets_dir']}")
    print(f"  설정: {i['settings_dir']} (loader.json · thresholds.json), {i['meta_dir']}")
    print(f"  로그: {Path(i['logs_dir']) / 'api.log'}")


def _addresses(host: str, port: int) -> list[str]:
    if host in PUBLIC:
        return [f"http://{ip}:{port}" for ip in local_ips()] or [f"http://127.0.0.1:{port}"]
    return [f"http://{host}:{port}"]


def cors_origins(host: str, web_port: int) -> list[str]:
    """Origins of the screen, allowed by the API only when --api-host opens it to other PCs."""
    hosts = ["127.0.0.1", "localhost", *(local_ips() if host in PUBLIC else [host])]
    return list(dict.fromkeys(f"http://{h}:{web_port}" for h in hosts))


# ---------------------------------------------------------------- single

def run_single(args: argparse.Namespace) -> int:
    err = port_free(args.host, args.port)
    if err is not None:
        msg = (f"포트 {args.port} 를 이미 다른 프로그램이 쓰고 있습니다. 다른 포트로 실행하세요 "
               f"(예: --mode single --port {args.port + 80}).") if _in_use(err) else \
            f"{args.host}:{args.port} 에 열 수 없습니다: {err}"
        print(f"\n[오류] {msg}\n", file=sys.stderr)
        return 2
    print(f"\n{app_name()} (한 포트 모드)")
    for url in _addresses(args.host, args.port):
        print(f"  화면: {url} (사용자는 이 주소로 접속)")
    if args.host in PUBLIC:
        print("  ※ 같은 네트워크의 다른 PC 가 접속할 수 있습니다. 실데이터 반출 규정을 확인하세요.")
    _print_paths()
    _print_no_dist()
    print("  종료: Ctrl+C\n", flush=True)

    import uvicorn

    uvicorn.run("app.web:app", host=args.host, port=args.port, log_level="warning", loop=quiet.LOOP)
    return 0


# ---------------------------------------------------------------- split: children

def _exit_with_parent(parent: int | None) -> None:
    """Child side: leave at once when the supervisor is gone.

    Watches the pid, not a stdin pipe: on Windows a thread blocked reading a pipe handle stalls other
    calls on it (handle inheritance in CreateProcess, GetFileType), which hung the API start-up."""
    if parent is None:
        return
    if WIN:
        import ctypes

        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(0x00100000, False, parent)  # SYNCHRONIZE
        if not handle:
            os._exit(0)

        def watch():
            kernel32.WaitForSingleObject(handle, 0xFFFFFFFF)  # INFINITE
            os._exit(0)
    else:
        def watch():
            while os.getppid() == parent:
                time.sleep(0.5)
            os._exit(0)
    threading.Thread(target=watch, name="parent-watch", daemon=True).start()


def _dump_if_stalled(port: int) -> None:
    """Print the child's stacks if it is not listening after STALL_DUMP_S (start-up hang diagnosis)."""
    faulthandler.dump_traceback_later(STALL_DUMP_S, exit=False)

    def watch():
        end = time.monotonic() + STALL_DUMP_S
        while time.monotonic() < end:
            with socket.socket() as c:
                c.settimeout(0.3)
                if c.connect_ex(("127.0.0.1", port)) == 0:
                    faulthandler.cancel_dump_traceback_later()
                    return
            time.sleep(0.2)
    threading.Thread(target=watch, name="stall-watch", daemon=True).start()


def run_child(args: argparse.Namespace) -> int:
    _exit_with_parent(args.parent_pid)
    _dump_if_stalled(args.api_port if args.role == "api" else args.web_port)
    import uvicorn

    if args.role == "api":
        uvicorn.run("app.main:app", host=args.api_host, port=args.api_port, log_level="warning", loop=quiet.LOOP)
    else:
        uvicorn.run("app.proxy:app", host=args.host, port=args.web_port, log_level="warning", loop=quiet.LOOP)
    return 0


# ---------------------------------------------------------------- split: supervisor

def _spawn(role: str, args: argparse.Namespace, env: dict[str, str]) -> subprocess.Popen:
    cmd = [sys.executable, "-m", "app.serve", "--role", role, "--host", args.host, "--web-port", str(args.web_port),
           "--api-host", args.api_host, "--api-port", str(args.api_port), "--parent-pid", str(os.getpid())]
    return subprocess.Popen(cmd, cwd=BACKEND, env=env, stdin=subprocess.DEVNULL, **own_group())


def own_group() -> dict:
    """FEEDBACK_1127 F12 (가): the API and the web child in their own process group — a Ctrl+C in the console reaches only
    this supervisor, which stops them (`_stop`); before, it reached every process of the console, and each analysis
    worker of the API printed a KeyboardInterrupt traceback (harmless, read in the field as "many errors"). Windows: a new
    process group has Ctrl+C turned off (as SetConsoleCtrlHandler(NULL, TRUE)) and the processes it starts inherit it;
    elsewhere: a new session. A child whose supervisor dies still leaves (`_exit_with_parent`)."""
    if os.name == "nt":
        return {"creationflags": getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0x200)}
    return {"start_new_session": True}


def _stop(*procs: subprocess.Popen | None) -> None:
    live = [p for p in procs if p is not None and p.poll() is None]
    for p in live:
        p.terminate()
    deadline = time.monotonic() + STOP_WAIT_S
    for p in live:
        try:
            p.wait(timeout=max(0.1, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


# loopback checks never go through the PC's HTTP(S)_PROXY (a site proxy without NO_PROXY would
# make the API look down forever)
_LOCAL = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def _api_ready(port: int) -> bool:
    try:
        with _LOCAL.open(f"http://127.0.0.1:{port}/health", timeout=1) as r:
            return r.status == 200
    except OSError:
        return False


def _interrupt(*_):
    raise KeyboardInterrupt


def _ignore_interrupts() -> None:
    for name in ("SIGINT", "SIGTERM", "SIGBREAK"):
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), signal.SIG_IGN)


def run_split(args: argparse.Namespace) -> int:
    if args.web_port == args.api_port:
        print(f"\n[오류] 화면 포트와 API 포트가 같습니다 ({args.web_port}). 서로 다른 포트를 주세요.\n", file=sys.stderr)
        return 2
    for label, host, port in (("화면", args.host, args.web_port), ("API", args.api_host, args.api_port)):
        err = port_free(host, port)
        if err is not None:
            msg = (f"{label} 포트 {port} 를 이미 다른 프로그램이 쓰고 있습니다 (이미 실행 중인 R2R 이거나 다른 프로그램). "
                   f"그 프로그램을 끄거나 다른 포트로 실행하세요 (예: run.bat {args.web_port + 80} {args.api_port + 80}).") \
                if _in_use(err) else f"{label} {host}:{port} 에 열 수 없습니다: {err}"
            print(f"\n[오류] {msg}\n", file=sys.stderr)
            return 2

    env = {**os.environ, "R2R_API_URL": f"http://127.0.0.1:{args.api_port}", "PYTHONUTF8": "1"}
    env.pop("R2R_CORS_ORIGINS", None)
    origins = cors_origins(args.host, args.web_port) if args.api_host in PUBLIC else []
    if origins:
        env["R2R_CORS_ORIGINS"] = ",".join(origins)

    print(f"\n{app_name()} — {app_tagline()}")
    for url in _addresses(args.host, args.web_port):
        print(f"  화면: {url} (사용자는 이 주소로 접속)")
    if args.api_host in PUBLIC:
        for url in _addresses(args.api_host, args.api_port):
            print(f"  API: {url} (외부 직접 접근 허용 · CORS: {', '.join(origins)})")
    else:
        print(f"  API: http://127.0.0.1:{args.api_port} (내부)")
    if args.host in PUBLIC or args.api_host in PUBLIC:
        print("  ※ 같은 네트워크의 다른 PC 가 접속할 수 있습니다. 실데이터 반출 규정과 방화벽(인바운드 포트)을 확인하세요.")
    _print_paths()
    _print_no_dist()

    # explicit: a process started in the background (nohup, `&`, some task runners) inherits SIGINT ignored
    signal.signal(signal.SIGINT, signal.default_int_handler)
    signal.signal(signal.SIGTERM, _interrupt)
    if hasattr(signal, "SIGBREAK"):  # Windows Ctrl+Break / CTRL_BREAK_EVENT
        signal.signal(signal.SIGBREAK, _interrupt)
    api = web = None
    try:
        api = _spawn("api", args, env)
        deadline = time.monotonic() + API_READY_S
        while not _api_ready(args.api_port):
            if api.poll() is not None:
                print(f"\n[오류] API 서버가 시작 중에 종료되었습니다 (종료 코드 {api.returncode}).\n", file=sys.stderr)
                return api.returncode or 1
            if time.monotonic() > deadline:
                print(f"\n[오류] API 서버가 {API_READY_S:.0f}초 안에 응답하지 않습니다.\n", file=sys.stderr)
                _stop(api)
                return 1
            time.sleep(0.2)
        web = _spawn("web", args, env)
        print(f"  (프로세스: 감독 {os.getpid()} · API {api.pid} · 화면 {web.pid})")
        print("  종료: Ctrl+C (화면·API 함께 종료)\n", flush=True)
        while True:
            for name, p, other in (("API", api, web), ("화면", web, api)):
                if p.poll() is not None:
                    peer = "화면" if name == "API" else "API"
                    print(f"\n[오류] {name} 서버가 종료되었습니다 (종료 코드 {p.returncode}) — {peer} 서버도 종료합니다.\n",
                          file=sys.stderr, flush=True)
                    _stop(other, p)
                    return p.returncode if p.returncode and p.returncode > 0 else 1
            time.sleep(0.2)
    except KeyboardInterrupt:
        _ignore_interrupts()  # a terminal Ctrl+C also reaches us via uv: a 2nd one must not break the clean stop
        print("\n종료 중 … (화면·API)", flush=True)
        _stop(web, api)
        print("종료했습니다.", flush=True)
        return 0
    finally:
        _stop(web, api)


def main(argv: list[str] | None = None) -> int:
    for s in (sys.stdout, sys.stderr):  # a cp1252/cp949 console must not crash on Korean or symbols
        s.reconfigure(errors="backslashreplace")
    args = parse(argv)
    if args.role:
        return run_child(args)
    return run_single(args) if args.mode == "single" else run_split(args)


if __name__ == "__main__":
    sys.exit(main())
