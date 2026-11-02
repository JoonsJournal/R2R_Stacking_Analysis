"""One-port launcher (Windows / macOS / Linux): API under /api + the built frontend (frontend/dist).

    uv run python -m app.serve [--host 127.0.0.1] [--port N]

Defaults come from the environment variables R2R_HOST / R2R_PORT, then 127.0.0.1 and ports.json web (8010).
--host 0.0.0.0 lets other PCs on the network connect; the addresses of this PC are printed.
"""

from __future__ import annotations

import argparse
import errno
import os
import socket
import sys

from . import ports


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
    for probe in {"127.0.0.1", host if host not in ("0.0.0.0", "") else "127.0.0.1"}:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as c:
            c.settimeout(0.3)
            if c.connect_ex((probe, port)) == 0:
                return OSError(errno.EADDRINUSE, f"{probe}:{port} 에서 이미 응답 중")
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if sys.platform != "win32":  # Windows SO_REUSEADDR would allow a double bind
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((host, port))
        except OSError as e:
            return e
    return None


def parse(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="python -m app.serve", description="R2R Bar Shape Analyzer — API + 화면을 한 포트로 실행")
    p.add_argument("--host", default=os.environ.get("R2R_HOST", "127.0.0.1"),
                   help="접속 허용 주소 (기본 127.0.0.1 = 이 PC만, 0.0.0.0 = 다른 PC 접속 허용; 환경변수 R2R_HOST)")
    p.add_argument("--port", type=int, default=int(os.environ.get("R2R_PORT") or ports.web_port()),
                   help="포트 (기본 ports.json web = 8010; 환경변수 R2R_PORT)")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    for s in (sys.stdout, sys.stderr):  # a cp1252/cp949 console must not crash on Korean or symbols
        s.reconfigure(errors="backslashreplace")
    args = parse(argv)
    err = port_free(args.host, args.port)
    if err is not None:
        in_use = err.errno in (errno.EADDRINUSE, getattr(errno, "WSAEADDRINUSE", -1), 10048, 10013)
        msg = (f"포트 {args.port} 를 이미 다른 프로그램이 쓰고 있습니다. 다른 포트로 실행하세요 "
               f"(예: run.bat {args.port + 80} 또는 --port {args.port + 80}).") if in_use else \
            f"{args.host}:{args.port} 에 열 수 없습니다: {err}"
        print(f"\n[오류] {msg}\n", file=sys.stderr)
        return 2

    from .web import DIST  # imported late: argument errors stay fast

    shown = "127.0.0.1" if args.host in ("0.0.0.0", "") else args.host
    print("\nR2R Bar Shape Analyzer")
    print(f"  열 주소: http://{shown}:{args.port}")
    if args.host in ("0.0.0.0", ""):
        ips = local_ips()
        for ip in ips:
            print(f"  다른 PC 에서: http://{ip}:{args.port}")
        if not ips:
            print("  (이 PC 의 IP 주소를 찾지 못했습니다 — ipconfig / ifconfig 로 확인)")
        print("  ※ 같은 네트워크의 다른 PC 가 접속할 수 있습니다. 실데이터 반출 규정을 확인하세요.")
    if not (DIST / "index.html").exists():
        print(f"\n  [주의] 화면 빌드(frontend/dist)가 없습니다: {DIST}")
        print("  지금은 API 만 동작합니다. 해결 방법 둘 중 하나:")
        print("   ① GitHub 릴리스 Assets 의 R2R_Stacking_Analysis_bundle_<버전>.zip 을 받아 새 폴더에 풀기")
        print("      (자동으로 붙는 'Source code (zip)' 에는 화면 빌드가 없습니다)")
        print("   ② Node.js 설치 후 frontend 폴더에서: npm ci && npm run build\n")
    print("  종료: Ctrl+C\n", flush=True)

    import uvicorn

    uvicorn.run("app.web:app", host=args.host, port=args.port, log_level="warning")
    return 0


if __name__ == "__main__":
    sys.exit(main())
