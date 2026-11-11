"""Cancelling a load / preview / collection round while the DB is answering (PLAN E4, 5.10).

A CancelToken is the `cancelled()` callable every DB path already takes, plus the statements running for
that job: `run()` registers the cursor while it executes and fetches in small batches (fetchmany), so
  1. cancel()  sets the flag and asks the server to stop each running statement
               (pymssql: dbcancel on the connection, python-tds: cursor.cancel — an attention packet);
  2. force()   when that did not stop it (the caller's watchdog, 2 s), closes the python-tds socket so the
               blocked read wakes up; a pymssql connection is left to its thread and never pooled again
               (closing a FreeTDS handle from another thread is not safe);
a batch boundary checks the flag, so a statement already returning rows stops within one batch.
"""

from __future__ import annotations

import threading
import time
from contextlib import contextmanager, nullcontext

BATCH = 5000  # rows per fetchmany between two cancel checks


def _driver_cursor(cur):
    """The driver's own cursor under the pool's TimedCursor."""
    return getattr(cur, "_cur", cur)


def interrupt(cur) -> bool:
    """Ask the server to stop the statement running on `cur`; True when a driver call was made."""
    c = _driver_cursor(cur)
    mod = type(c).__module__
    try:
        if mod.startswith("pymssql"):
            c.connection._conn.cancel()  # dbcancel
            return True
        sess = getattr(c, "_session", None)
        if sess is not None and hasattr(sess, "put_cancel"):  # python-tds: send the attention packet only; the
            sess.put_cancel()  # executing thread reads the server's acknowledgement and stops (no second reader)
            return True
    except Exception:  # noqa: BLE001 — the flag still stops it at the next batch / statement
        pass
    return False


def _raw_socket(obj, depth: int = 4):
    """The OS socket under python-tds' transport (TLS wraps it in EncryptedSocket._transport)."""
    import socket
    for _ in range(depth):
        if isinstance(obj, socket.socket) or obj is None:
            return obj
        obj = getattr(obj, "_transport", None) or getattr(obj, "_sock", None) or getattr(obj, "sock", None)
    return obj if isinstance(obj, socket.socket) else None


def hard_close(cur) -> bool:
    """Wake a statement that did not stop: shut the python-tds socket down (a blocked recv returns at once).
    pymssql: nothing (see module doc)."""
    import socket
    c = _driver_cursor(cur)
    if type(c).__module__.startswith("pymssql"):
        return False
    try:
        conn = getattr(c, "connection", None) or getattr(c, "_connection", None)
        raw = _raw_socket(getattr(getattr(conn, "_tds_socket", None), "sock", None))
        if raw is not None:
            raw.shutdown(socket.SHUT_RDWR)
            return True
    except Exception:  # noqa: BLE001
        pass
    return False


class CancelToken:
    """cancelled() for a job, with the cursors executing right now."""

    def __init__(self) -> None:
        self.event = threading.Event()
        self.lock = threading.Lock()
        self.active: dict[int, object] = {}
        self.requested_at: float | None = None
        self.forced = False

    def __call__(self) -> bool:
        return self.event.is_set()

    @contextmanager
    def track(self, cur):
        key = id(cur)
        with self.lock:
            self.active[key] = cur
        try:
            if self.event.is_set():  # cancelled between the check and the registration
                raise InterruptedError
            yield
        finally:
            with self.lock:
                self.active.pop(key, None)

    def running(self) -> int:
        with self.lock:
            return len(self.active)

    def cancel(self) -> None:
        if self.requested_at is None:
            self.requested_at = time.time()
        self.event.set()
        with self.lock:
            curs = list(self.active.values())
        for c in curs:
            interrupt(c)

    def force(self) -> None:
        self.forced = True
        with self.lock:
            curs = list(self.active.values())
        for c in curs:
            hard_close(c)


def run(cur, sql: str, params=(), cancelled=None, batch: int = BATCH) -> list:
    """execute + fetch in batches, the statement registered with a CancelToken so cancel() can stop it;
    InterruptedError when cancelled (also when the driver errors because it was stopped)."""
    tok = cancelled if isinstance(cancelled, CancelToken) else None
    with tok.track(cur) if tok else nullcontext():
        try:
            cur.execute(sql, tuple(params))
            out: list = []
            while True:
                if cancelled and cancelled():
                    raise InterruptedError
                b = cur.fetchmany(batch)
                if not b:
                    return out
                out.extend(b)
        except InterruptedError:
            raise
        except Exception:
            if cancelled and cancelled():  # the server stopped it / the socket was closed on purpose
                raise InterruptedError from None
            raise
