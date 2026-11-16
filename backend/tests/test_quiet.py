"""RC5 6.6: only the clean-up failure of a connection the client already reset is kept off the terminal (counted);
every other loop exception reaches asyncio's own handler."""

from __future__ import annotations

import asyncio

from app import quiet


class Loop:
    def __init__(self):
        self.seen = []

    def default_exception_handler(self, ctx):
        self.seen.append(ctx)


def test_the_reset_connection_noise_is_counted_not_printed(tmp_path, monkeypatch):
    monkeypatch.setattr(quiet, "_count", 0)
    loop = Loop()
    for exc in (ConnectionResetError(10054, "원격 호스트에 의해 강제로 끊겼습니다"), ConnectionAbortedError(10053, "aborted")):
        quiet.handler(loop, {"message": "Exception in callback _ProactorBasePipeTransport._call_connection_lost(None)", "exception": exc,
                             "handle": "<Handle _ProactorBasePipeTransport._call_connection_lost(None)>"})
    assert loop.seen == [] and quiet.count() == 2


def test_other_exceptions_still_reach_asyncio():
    loop = Loop()
    other = [{"message": "Exception in callback something_else()", "exception": ValueError("x")},
             {"message": "Task exception was never retrieved", "exception": ConnectionResetError(10054, "x"), "handle": "<Handle read()>"},
             {"message": "no exception at all"}]
    for ctx in other:
        quiet.handler(loop, ctx)
    assert loop.seen == other


def test_windows_runs_on_the_selector_loop(monkeypatch):
    """[WinError 64] on accept closes the Proactor loop's listening socket (CI 43905877619) — Windows uses a selector
    loop for all three servers; elsewhere uvicorn's own choice."""
    import importlib
    import sys

    import uvicorn.config

    monkeypatch.setattr(sys, "platform", "win32")
    q = importlib.reload(quiet)
    try:
        assert q.LOOP == "app.quiet:selector_loop"
        factory = uvicorn.config.Config("app.web:app", loop=q.LOOP).get_loop_factory()
        loop = factory()
        try:
            assert isinstance(loop, asyncio.SelectorEventLoop)
        finally:
            loop.close()
    finally:
        monkeypatch.undo()
        importlib.reload(quiet)
    assert quiet.LOOP == ("app.quiet:selector_loop" if sys.platform == "win32" else "auto")  # restored (CI also runs on Windows)


def test_serve_passes_the_loop_to_every_server():
    import inspect

    from app import serve

    src = inspect.getsource(serve)
    assert src.count("uvicorn.run(") == 3 and src.count("loop=quiet.LOOP") == 3
