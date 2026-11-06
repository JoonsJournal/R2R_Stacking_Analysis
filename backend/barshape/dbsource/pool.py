"""Connections kept per site and reused (a login costs 155 ms at 부산 and ~1 s at 필리핀).

A pooled connection is used by one thread at a time (pymssql / python-tds connections are not
thread-safe). It is dropped when a query on it fails or it was idle longer than IDLE_S; ping() keeps one
alive and measures the round trip (status bar). `last_sql` records the latest query's duration.
"""

from __future__ import annotations

import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass, field

from . import conn

IDLE_S = 600.0
MAX_IDLE = 4  # connections kept per site (downloads use up to 3 at once)


@dataclass
class SitePool:
    target: conn.Target
    free: list = field(default_factory=list)  # [(connection, driver, last_used)]
    lock: threading.Lock = field(default_factory=threading.Lock)
    logins: int = 0
    login_ms: float | None = None  # the latest login's duration (estimate: 부산 155 ms, 필리핀 963 ms)
    last_sql: dict = field(default_factory=dict)  # {"ms", "at", "what"}
    last_ping: dict = field(default_factory=dict)  # {"ok", "rtt_ms", "at", "error"}

    def _take(self):
        with self.lock:
            now = time.monotonic()
            while self.free:
                c, drv, used = self.free.pop()
                if now - used < IDLE_S:
                    return c, drv
                _close(c)
        t0 = time.perf_counter()
        c, drv = conn.connect(self.target)
        with self.lock:
            self.logins += 1
            self.login_ms = round((time.perf_counter() - t0) * 1000, 1)
        return c, drv

    @contextmanager
    def connection(self):
        """A connection for this thread; back to the pool after use, closed when anything failed."""
        c, drv = self._take()
        ok = False
        try:
            yield c
            ok = True
        finally:
            if ok:
                with self.lock:
                    if len(self.free) < MAX_IDLE:
                        self.free.append((c, drv, time.monotonic()))
                        c = None
            if c is not None:
                _close(c)

    @contextmanager
    def cursor(self):
        """A cursor whose statements set `last_sql` (status bar: 마지막 SQL 조회 시간)."""
        with self.connection() as c:
            yield TimedCursor(c.cursor(), self)

    def timed(self, cur, sql: str, params=(), what: str = ""):
        """cur.execute with the duration recorded as the site's last SQL time."""
        t0 = time.perf_counter()
        cur.execute(sql, tuple(params))
        self.last_sql = {"ms": round((time.perf_counter() - t0) * 1000, 1), "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
                         "what": what}

    def ping(self) -> dict:
        """SELECT 1 on a pooled connection (no new login when one is free): round trip in ms."""
        t0 = time.perf_counter()
        try:
            with self.cursor() as cur:
                q0 = time.perf_counter()
                cur.execute("SELECT 1")
                cur.fetchall()
                rtt = (time.perf_counter() - q0) * 1000
            self.last_ping = {"ok": True, "rtt_ms": round(rtt, 1), "at": time.strftime("%Y-%m-%dT%H:%M:%S"), "error": None,
                              "connect_ms": round((q0 - t0) * 1000, 1)}
        except Exception as e:  # noqa: BLE001 — shown as 연결 안 됨 with the class
            self.last_ping = {"ok": False, "rtt_ms": None, "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
                              "error": type(e).__name__}
        return self.last_ping

    def close(self) -> None:
        with self.lock:
            for c, _, _ in self.free:
                _close(c)
            self.free.clear()


class TimedCursor:
    """A driver cursor that records how long each execute took on its pool."""

    def __init__(self, cur, owner: "SitePool"):
        self._cur, self._owner = cur, owner

    def execute(self, sql, params=()):
        t0 = time.perf_counter()
        try:
            return self._cur.execute(sql, params) if params else self._cur.execute(sql)
        finally:
            self._owner.last_sql = {"ms": round((time.perf_counter() - t0) * 1000, 1),
                                    "at": time.strftime("%Y-%m-%dT%H:%M:%S"), "what": sql.split()[0] if sql else ""}

    def __getattr__(self, name):
        return getattr(self._cur, name)


def _close(c) -> None:
    try:
        c.close()
    except Exception:  # noqa: BLE001
        pass


_POOLS: dict[tuple, SitePool] = {}
_LOCK = threading.Lock()


def for_site(site_id: str, target: conn.Target) -> SitePool:
    """The pool of a site (a changed target — password, host, timeout — gets a new pool)."""
    key = (site_id, target)
    with _LOCK:
        p = _POOLS.get(key)
        if p is None:
            for k in [k for k in _POOLS if k[0] == site_id]:
                _POOLS.pop(k).close()
            p = _POOLS[key] = SitePool(target)
        return p


def close_all() -> None:
    with _LOCK:
        for p in _POOLS.values():
            p.close()
        _POOLS.clear()
