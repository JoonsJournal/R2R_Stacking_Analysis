"""U-201 ⑥ (검토 S7-163b · S7-164 §4): roll files made by worker PROCESSES — threads made it slower (GIL: 30 rolls ×0.66 at 10
threads, NOW 12/10). Each worker opens the same data set itself (the app's store, lazily — only the rolls it is given) and calls
the very heavy.make (ⓐ one calculation — no second copy); it returns the JSON, and the main process writes the file (one place,
the atomic write as before). spawn (as Windows) · BLAS threads 1 (ⓒ) · a lower priority (ⓓ) · the count = min(cores − 2,
free memory ÷ a worker's, `R2R_CALC_WORKERS`) (ⓔ) · a worker that cannot start or dies: that roll in the main process, said (ⓕ) ·
[멈춤]: the waiting ones dropped (ⓖ) · a roll asked again while a worker makes it waits for that one (ⓗ — heavy._making)."""
from __future__ import annotations

import logging
import os
import threading
from concurrent.futures import Future, ProcessPoolExecutor
from typing import Callable

log = logging.getLogger("r2r.pool")
WORKER_MB = 2560  # (S7-186a · 12/12: a worker's peak in the align's precompute on the big copy — 5.12 GB for 2 workers)
WORKER_ROWS = 30_362  # (… for a bar table of this many rows — 검토 S7-166 §1: the estimate scales with the data set's)
WORKER_BASE_MB = 1254  # (… and what one holds whatever the size — a worker grows through the job: at 4,788 rows 786 MB in the labels, 1,460 MB in
#  the older version's roll files; the line through the peaks: 1,460 MB at 4,788 rows · 2,560 MB at 30,362)
_pool: ProcessPoolExecutor | None = None
_pool_key: tuple | None = None
_lock = threading.Lock()
_said = {"why": None}


def _free_mb() -> float:
    """Memory free now (MB) — no extra package (the offline ZIP's wheels stay as they are): Windows GlobalMemoryStatusEx ·
    macOS vm_stat (free + inactive pages) · Linux sysconf. Unknown: no limit (the cores decide)."""
    try:
        if os.name == "nt":
            import ctypes  # noqa: PLC0415

            class MS(ctypes.Structure):
                _fields_ = [("len", ctypes.c_ulong), ("load", ctypes.c_ulong), ("total", ctypes.c_ulonglong), ("avail", ctypes.c_ulonglong),
                            ("tp", ctypes.c_ulonglong), ("ap", ctypes.c_ulonglong), ("tv", ctypes.c_ulonglong), ("av", ctypes.c_ulonglong), ("ex", ctypes.c_ulonglong)]
            m = MS(); m.len = ctypes.sizeof(MS)
            return ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)) and m.avail / 2**20 or float("inf")
        if hasattr(os, "sysconf") and "SC_AVPHYS_PAGES" in os.sysconf_names:
            return os.sysconf("SC_AVPHYS_PAGES") * os.sysconf("SC_PAGE_SIZE") / 2**20
        import re, subprocess  # noqa: E401, PLC0415 — (macOS)
        out = subprocess.run(["vm_stat"], capture_output=True, text=True, timeout=2).stdout
        page = int(re.search(r"page size of (\d+)", out).group(1))
        pages = sum(int(re.search(rf"{k}:\s+(\d+)", out).group(1)) for k in ("Pages free", "Pages inactive"))
        return pages * page / 2**20
    except Exception:  # noqa: BLE001
        return float("inf")


def worker_mb(rows: int | None = None) -> float:
    """A worker's memory, estimated — WORKER_BASE_MB plus the bar rows' share (WORKER_MB at WORKER_ROWS rows)."""
    if not rows:
        try:
            from ..store import store  # noqa: PLC0415
            rows = len(store.bf) if store.data is not None else None
        except Exception:  # noqa: BLE001
            rows = None
    return WORKER_BASE_MB + (WORKER_MB - WORKER_BASE_MB) * (rows / WORKER_ROWS) if rows else float(WORKER_MB)


MEM_SHARE = 0.5


def workers(rows: int | None = None) -> tuple[int, str | None]:
    """(how many, why fewer than cores − 2 — None: as many as that). `rows`: the data set's bar rows (else the one selected)."""
    env = os.environ.get("R2R_CALC_WORKERS", "0")
    want = max(1, (os.cpu_count() or 2) - 2)
    try:
        if int(env) > 0:
            return int(env), "설정"
    except ValueError:
        pass
    by_mem = int(_free_mb() * MEM_SHARE // worker_mb(rows))  # (S7-186a: half of the free memory — the server and a load keep the rest)
    if by_mem < want:
        return max(1, by_mem), "메모리"
    return want, None


_EARLY = {"numpy": None}


def _parent_alive(pid: int) -> bool:
    if os.name == "nt":
        import ctypes  # noqa: PLC0415
        h = ctypes.windll.kernel32.OpenProcess(0x00100000, False, pid)  # (SYNCHRONIZE)
        if not h:
            return False
        try:
            return ctypes.windll.kernel32.WaitForSingleObject(h, 0) == 0x102  # (WAIT_TIMEOUT: still running)
        finally:
            ctypes.windll.kernel32.CloseHandle(h)
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return os.getppid() == pid


def _watch(parent: int) -> None:
    """검토 S7-165 ⑥ ③: a worker whose server was killed (run.bat's window closed · SIGKILL) ends by itself — on 12/10 four
    workers lived on under pid 1 for ten minutes after their parent was killed."""
    import threading  # noqa: PLC0415
    import time  # noqa: PLC0415

    def run() -> None:
        while True:
            time.sleep(2)
            if not _parent_alive(parent):
                os._exit(0)
    threading.Thread(target=run, daemon=True, name="parent-watch").start()


def _init(env: dict, parent: int | None = None) -> None:  # (in the worker — before numpy)
    import sys  # noqa: PLC0415
    _EARLY["numpy"] = "numpy" in sys.modules  # (검토 S7-165 ⑥ ④: was numpy in before the threads were set?)
    if parent:
        _watch(parent)
    for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "VECLIB_MAXIMUM_THREADS"):
        os.environ[k] = "1"
    os.environ.update(env)
    os.environ["R2R_WORKER"] = "1"  # (heavy._write: a worker never writes — the main process does)
    try:
        if hasattr(os, "nice"):
            os.nice(5)
        else:  # (Windows: BELOW_NORMAL_PRIORITY_CLASS)
            import ctypes  # noqa: PLC0415
            ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x4000)
    except Exception:  # noqa: BLE001 — the priority is a courtesy
        pass


class NotReady(RuntimeError):
    """The data set is not ready to be only read (it would be converted · its summary tables made) — the main process does it."""


def _ready(ds: str) -> bool:
    """검토 S7-165 ⑥ ②: a worker only reads — the data set opens with nothing to convert, recompute or make (store.get would
    otherwise do it, in every worker, on the same folder)."""
    import json  # noqa: PLC0415
    from .. import store as st, summary  # noqa: PLC0415
    path = st.store.registry.path(ds)
    if not (path / "dataset.json").exists():
        return False
    meta = st.store.meta or st.store.load_meta()
    if not summary.ready(path, meta):
        return False
    return summary.read(path, json.loads((path / "dataset.json").read_text(encoding="utf-8"))) is not None


def _probe() -> dict:  # (in the worker — what it started with)
    import sys  # noqa: PLC0415
    return {"numpy_before_init": _EARLY["numpy"], "numpy_now": "numpy" in sys.modules, "OPENBLAS_NUM_THREADS": os.environ.get("OPENBLAS_NUM_THREADS")}


def _make(ds: str, eq: str, product: str, roll: str) -> dict:  # (in the worker)
    from .. import store as st  # noqa: PLC0415
    from . import heavy  # noqa: PLC0415
    if st.store.views.get(ds) is None and not _ready(ds):
        raise NotReady(ds)
    st._current.set(st.store.get(ds))
    return heavy.make(eq, product, roll)


def _get(n: int) -> ProcessPoolExecutor | None:
    global _pool, _pool_key
    import multiprocessing as mp  # noqa: PLC0415
    key = (n, os.environ.get("R2R_DATASETS_DIR"), os.environ.get("R2R_CACHE_DIR"))
    with _lock:
        if _pool is not None and _pool_key == key:
            return _pool
        if _pool is not None:
            _pool.shutdown(wait=False, cancel_futures=True)
        env = {k: v for k, v in os.environ.items() if k.startswith("R2R_")}
        try:
            _pool = ProcessPoolExecutor(n, mp_context=mp.get_context("spawn"), initializer=_init, initargs=(env, os.getpid()))
            _pool_key = key
        except Exception as e:  # noqa: BLE001 — (ⓕ) no workers: the main process makes them
            _pool, _pool_key, _said["why"] = None, None, f"{type(e).__name__}"
            log.warning("롤 파일 일꾼을 띄우지 못함 — 하나로 셈: %s", e)
        return _pool


def _label(ds: str, eq: str, product: str, roll: str, only: frozenset | None = None) -> dict:  # (in the worker — one roll's labels, the very _l1_labels)
    from .. import store as st  # noqa: PLC0415
    if st.store.views.get(ds) is None and not _ready(ds):
        raise NotReady(ds)
    st._current.set(st.store.get(ds))
    from .. import main as m  # noqa: PLC0415
    return m._l1_labels(eq, product, roll, only)


def labels_iter(ds: str, items: list[tuple[str, str, str]], one: Callable[[tuple], tuple], n: int | None = None,
                only_of: dict | None = None):
    """U-201 ⑥ (검토 S7-166a §1-4): the rolls' labels by n workers → (item, labels | the exception, ms) in the items' order;
    a worker that cannot start · a data set not to be only read: `one(item)` in the main process. Closing it (a stop) drops the
    waiting ones."""
    import time  # noqa: PLC0415
    n = n or workers()[0]
    pool = _get(n) if n > 1 else None
    if pool is None:
        for it in items:
            yield one(it)
        return
    t0 = time.time()
    try:
        futs = [(it, pool.submit(_label, ds, *it, (only_of or {}).get(it[2]))) for it in items]
    except Exception as e:  # noqa: BLE001 — (시험표 L: the kept pool's workers died before — submit refuses at once) → let it go · the main process
        if "BrokenProcessPool" not in type(e).__name__:
            raise
        shutdown()
        for it in items:
            yield one(it)
        return
    try:
        for it, f in futs:
            try:
                lab = f.result()
                yield it, lab, (time.time() - t0) * 1000 / max(1, n)
            except NotReady:
                yield one(it)
            except Exception as e:  # noqa: BLE001 — that roll here (as a worker that died — ⓕ)
                if "BrokenProcessPool" in type(e).__name__:
                    shutdown()
                    yield one(it)
                else:
                    yield it, e, 0.0
    finally:
        for _, f in futs:
            f.cancel()


def shutdown() -> None:
    global _pool, _pool_key
    with _lock:
        if _pool is not None:
            _pool.shutdown(wait=False, cancel_futures=True)
        _pool, _pool_key = None, None


def make_many(ds: str, rolls: list[tuple[str, str, str]], keep: Callable[[tuple, dict], None], stop: Callable[[], bool] | None = None,
              step: Callable[[int, int, tuple], None] | None = None, n: int | None = None) -> dict:
    """Make the roll files of `rolls` (those not made — the caller's list) by n workers; `keep(roll, out)` writes one (main process).
    → {made, failed, workers, why}. stop() between rolls drops the waiting ones (ⓖ)."""
    from . import heavy  # noqa: PLC0415
    n0, why = workers()
    n = n or n0
    if n <= 1 or len(rolls) <= 1:
        done = 0
        for i, r in enumerate(rolls):
            if stop and stop():
                break
            keep(r, heavy.make(*r))
            done += 1
            if step:
                step(i + 1, len(rolls), r)
        return {"made": done, "failed": 0, "workers": 1, "why": why}
    pool = _get(n)
    if pool is None:
        return {**make_many(ds, rolls, keep, stop, step, 1), "why": _said["why"] or "띄우지 못함"}
    try:
        futs: list[tuple[tuple, Future]] = [(r, pool.submit(_make, ds, *r)) for r in rolls]
    except Exception as e:  # noqa: BLE001 — (시험표 L: the kept pool's workers died before — submit refuses) → let it go · one process
        if "BrokenProcessPool" not in type(e).__name__:
            raise
        shutdown()
        return {**make_many(ds, rolls, keep, stop, step, 1), "why": "일꾼이 꺼짐"}
    made = failed = 0
    for i, (r, f) in enumerate(futs):
        if stop and stop():
            for _, g in futs[i:]:
                g.cancel()
            break
        try:
            out = f.result()
        except Exception as e:  # noqa: BLE001 — (ⓕ) a worker died · failed: that roll here
            log.warning("일꾼이 롤 %s 를 못 셈(%s) — 본 프로세스에서", r[2], f"{type(e).__name__}: {e}"[:160])
            try:
                out = heavy.make(*r)
            except Exception:  # noqa: BLE001
                failed += 1
                continue
            if "BrokenProcessPool" in type(e).__name__:
                shutdown()
        keep(r, out)
        made += 1
        if step:
            step(i + 1, len(rolls), r)
    return {"made": made, "failed": failed, "workers": n, "why": why}
