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


# review S5-14c (rc8's field A1 again): the engine's warning in `indices._with_ci` (value 0 · SE 0 → t NaN) stays off the
# server window — in the app's process (warnings raised as errors still pass) and in the workers it spawns (they read
# PYTHONWARNINGS) — while the number is the same (t NaN); other warnings are untouched. Without the filter both fail.
_PROBE = ("import math, app.quiet; from barshape import indices; o = {}; indices._with_ci(o, 'k', 0.0, 0.0); "
          "assert math.isnan(o['k_t']), o; print('ok')")
_PROBE_SPAWN = ("import math, multiprocessing as mp; from concurrent.futures import ProcessPoolExecutor; import app.quiet; "
                "from barshape import indices\n"
                "if __name__ == '__main__':\n"
                "    with ProcessPoolExecutor(1, mp_context=mp.get_context('spawn')) as ex:\n"
                "        ex.submit(indices._with_ci, {}, 'k', 0.0, 0.0).result()\n"
                "    print('ok')")


def _run(code: str, env_extra: dict, args: list[str]) -> "subprocess.CompletedProcess[str]":
    import os
    import subprocess
    import sys
    from pathlib import Path
    env = {**os.environ, **env_extra}
    return subprocess.run([sys.executable, *args, "-c", code], cwd=Path(__file__).resolve().parents[1], env=env,
                          capture_output=True, text=True, encoding="utf-8", timeout=120)


def test_engine_warning_is_off_the_server_window_in_the_app():
    r = _run(_PROBE, {}, ["-W", "error::RuntimeWarning"])
    assert r.returncode == 0 and r.stdout.strip() == "ok", r.stderr[-400:]


def test_engine_warning_is_off_the_server_window_in_the_spawned_workers():
    import pathlib
    import tempfile
    with tempfile.TemporaryDirectory() as d:  # (spawn re-imports the main module: a file, not -c)
        f = pathlib.Path(d) / "probe.py"
        f.write_text(_PROBE_SPAWN, encoding="utf-8")
        r = _run(f"exec(open({str(f)!r}, encoding='utf-8').read())", {"PYTHONWARNINGS": "error::RuntimeWarning"}, [])
    assert r.returncode == 0 and r.stdout.strip() == "ok", r.stderr[-600:]


def test_other_warnings_still_show():
    """The same message from anywhere but barshape.indices still shows (here: raised as the error it was made)."""
    r = _run("import warnings, app.quiet; warnings.warn('invalid value encountered in scalar multiply', RuntimeWarning)", {}, ["-W", "error::RuntimeWarning"])
    assert r.returncode != 0 and "RuntimeWarning" in r.stderr, (r.returncode, r.stderr[-300:])
