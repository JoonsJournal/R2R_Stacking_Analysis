"""RC5 6.6 화면 조작 검사 (the release CI's Windows job): requests to the running app that a browser cuts off — sent and
then the connection reset (RST) before or while the answer comes, as when a screen cancels a request or a tab closes —
mixed with whole requests. The job then counts "Exception in callback" in the server's terminal output (must be 0):
on Windows the asyncio Proactor loop printed ConnectionResetError [WinError 10054] for each such connection.

    python scripts/win_noise_check.py http://127.0.0.1:8010 [--n 300]
Standard library only (the company PC and the CI runner have no extra packages)."""

from __future__ import annotations

import argparse
import socket
import struct
import sys
import threading
import time
import urllib.request
from urllib.parse import urlparse

PATHS = ["/api/settings", "/api/datasets", "/api/health", "/", "/api/sites"]


def cut(host: str, port: int, path: str, after: str) -> None:
    """Send a GET, then reset the connection: right away, after a little of the answer, or mid-body."""
    s = socket.create_connection((host, port), timeout=10)
    try:
        s.sendall(f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nAccept: */*\r\nConnection: keep-alive\r\n\r\n".encode())
        if after == "head":
            s.recv(64)
        elif after == "body":
            s.recv(4096)
            time.sleep(0.01)
    except OSError:
        pass
    finally:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))  # close with RST, as a cancelled request
        s.close()


def whole(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            r.read()
            return r.status == 200
    except OSError:
        return False


def main() -> int:
    # the summary is Korean: a Windows console (cp1252 on the CI runner, cp949 at the company) cannot print it as is
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("base")
    ap.add_argument("--n", type=int, default=300)
    a = ap.parse_args()
    u = urlparse(a.base)
    host, port = u.hostname or "127.0.0.1", u.port or 80
    errors = []

    def worker(k: int) -> None:
        for i in range(k, a.n, 8):
            path = PATHS[i % len(PATHS)]
            try:
                if i % 4 == 3:
                    if not whole(a.base + path):
                        errors.append(path)
                else:
                    cut(host, port, path, ("now", "head", "body")[i % 3])
            except OSError as e:
                errors.append(f"{path}: {e}")
            time.sleep(0.005)

    ts = [threading.Thread(target=worker, args=(k,)) for k in range(8)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    time.sleep(2.0)  # the server's clean-up callbacks run after the client is gone
    ok = whole(a.base + "/api/health")
    print(f"화면 조작 검사: 요청 {a.n}개 (끊은 요청 {a.n - a.n // 4}개) · 끝까지 받은 요청 실패 {len(errors)}개 · 그 뒤 health {'ok' if ok else '응답 없음'}")
    return 0 if ok and len(errors) <= a.n // 20 else 1


if __name__ == "__main__":
    sys.exit(main())
