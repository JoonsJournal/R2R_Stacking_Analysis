"""RC5 6.6 the Windows terminal noise: when a browser cancels a request or a tab closes, the client resets the
connection first, and Windows' asyncio Proactor loop then prints "Exception in callback
_ProactorBasePipeTransport._call_connection_lost(None)" with ConnectionResetError [WinError 10054] (or
ConnectionAbortedError [WinError 10053]) for each such connection — harmless (the answer was not wanted any more),
but it fills the window the site watches. Only that clean-up failure is kept off the terminal; it is counted and
the count goes to the log file (logs/api.log: 1st, 10th, 100th … — the diagnostic bundle has the log's end). Every
other exception goes to asyncio's own handler as before.

The same check found a worse one (CI 43905877619): a connection reset before the Proactor loop accepted it fails the
accept with [WinError 64], and asyncio then closes the listening socket ("Accept failed on a socket") — the server
stays up but refuses every connection after it. The selector loop skips such a connection and keeps listening, and
the servers need nothing only the Proactor loop has (no asyncio subprocesses), so on Windows uvicorn runs on it
(LOOP). Its limit of 512 sockets at once is far above a few browsers' connections.

v0.7 (review S5-14c — rc8's field A1 again, another message): the engine's warnings that carry no wrong number are kept
off the server window — listed with their reason (ENGINE_WARNINGS), each by its message, category and module only (every
other warning still shows). The engine is not touched (its bytes are its fingerprint). Set once when this module is
imported (both servers import it): the process' filter list (one for every thread — `catch_warnings` around the callers
would not be thread-safe) and PYTHONWARNINGS, which the spawned workers (the analysis pool · the summary · the jobs)
read when they start."""

from __future__ import annotations

import asyncio
import logging
import os
import re
import sys
import warnings

from . import logs

# (message start, category, module, why — never a wrong number)
ENGINE_WARNINGS: list[tuple[str, type[Warning], str, str]] = [
    ("invalid value encountered in scalar multiply", RuntimeWarning, "barshape.indices",
     "indices._with_ci: a value of exactly 0 with an SE of 0 gives t = inf × 0 = NaN — the index has no t, as before"),
]


def engine_warnings() -> None:
    """The listed engine warnings off the server window — this process and the workers it spawns (idempotent)."""
    for msg, cat, mod, _why in ENGINE_WARNINGS:
        warnings.filterwarnings("ignore", message=re.escape(msg), category=cat, module=re.escape(mod) + r"\Z")
    have = os.environ.get("PYTHONWARNINGS", "")
    add = [f"ignore:{msg}:{cat.__name__}:{mod}" for msg, cat, mod, _why in ENGINE_WARNINGS]
    os.environ["PYTHONWARNINGS"] = ",".join([*(x for x in have.split(",") if x and x not in add), *add])  # (last wins)


engine_warnings()

QUIET = (ConnectionResetError, ConnectionAbortedError)
LOOP = "app.quiet:selector_loop" if sys.platform == "win32" else "auto"  # uvicorn.run(loop=…)
_count = 0


def count() -> int:
    return _count


def _is_noise(ctx: dict) -> bool:
    exc = ctx.get("exception")
    if not isinstance(exc, QUIET):
        return False
    where = f"{ctx.get('message', '')} {ctx.get('handle', '')}"
    return "_call_connection_lost" in where or "connection_lost" in where


def handler(loop: asyncio.AbstractEventLoop, ctx: dict) -> None:
    global _count
    if _is_noise(ctx):
        _count += 1
        if _count in (1, 10, 100, 1000) or _count % 10000 == 0:
            logs.LOG.info("연결이 이미 끊긴 뒤의 정리 실패 %d건 (브라우저가 요청을 취소하거나 창을 닫음 — 동작에는 영향 없음, 터미널에는 찍지 않음)", _count)
        return
    loop.default_exception_handler(ctx)


def install(loop: asyncio.AbstractEventLoop | None = None) -> None:
    """At a server's start (inside its running loop): the noise handler and the log file."""
    logs.setup()
    (loop or asyncio.get_running_loop()).set_exception_handler(handler)
    logging.getLogger("asyncio").setLevel(logging.WARNING)


def selector_loop() -> asyncio.AbstractEventLoop:
    """uvicorn's loop factory on Windows (LOOP): a selector loop instead of the Proactor loop."""
    return asyncio.SelectorEventLoop()
