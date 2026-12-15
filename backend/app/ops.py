"""PLAN O2 · O3 (운영 1차): recompute every dataset at once, and what the datasets take on disk.

O2 모두 다시 계산: one background job walks the datasets that are not ready for this version (engine changed,
an older storage, no summary tables — summary.ready) and prepares each in the worker process (summary.prepare:
recompute · convert · summary tables, the same as opening it), under that dataset's open lock, then drops it from
memory so the next request reads the new files. Progress (n / total, the current one, seconds per dataset) and a
cancel that stops before the next dataset. One job at a time.

O3 디스크: per dataset its size on disk and layer rows; the free space of the data folder's disk with a warning
under FREE_WARN_RATIO or FREE_WARN_BYTES; the DB row cache's size and its cleanup (the cache only — it is read
again from the DB when needed).
"""

from __future__ import annotations

import shutil
import threading
import time
from pathlib import Path

from . import rowcache, summary
from .logs import LOG
from .store import store

FREE_WARN_RATIO = 0.10
FREE_WARN_BYTES = 5 * 1024**3

_LOCK = threading.Lock()
_JOB: dict = {"status": "idle"}


def size_of(path: Path) -> int:
    total = 0
    for p in Path(path).rglob("*"):
        try:
            if p.is_file():
                total += p.stat().st_size
        except OSError:
            continue
    return total


def disk() -> dict:
    root = Path(store.settings.datasets_dir)
    root.mkdir(parents=True, exist_ok=True)
    u = shutil.disk_usage(root)
    cache = rowcache.root()
    ds = sum(size_of(root / d["id"]) for d in store.registry.list())
    warn = u.free < FREE_WARN_BYTES or u.free / u.total < FREE_WARN_RATIO
    return {"free_bytes": u.free, "total_bytes": u.total, "datasets_bytes": ds, "cache_bytes": size_of(cache) if cache.exists() else 0,
            "warn": bool(warn),  # (S7-182 §2-3: no server folder in the answer — U-198)
            "warning": f"디스크 여유 {u.free / 1024**3:.1f} GB ({u.free / u.total * 100:.0f} %) — 오래된 데이터 세트나 캐시를 정리하세요" if warn else None}


def clear_cache() -> dict:
    """The DB row cache only (data/cache): what it held, then empty."""
    cache = rowcache.root()
    before = size_of(cache) if cache.exists() else 0
    if cache.exists():
        for p in cache.iterdir():
            if p.is_dir():
                shutil.rmtree(p, ignore_errors=True)
            else:
                p.unlink(missing_ok=True)
    LOG.info("row cache cleared: %d bytes", before)
    return {"cleared_bytes": before}


def status() -> dict:
    with _LOCK:
        return dict(_JOB)


def start() -> dict:
    with _LOCK:
        if _JOB.get("status") == "running":
            raise RuntimeError("이미 다시 계산하는 중입니다")
        meta = store.load_meta()
        todo = [d for d in store.registry.list() if not summary.ready(store.registry.path(d["id"]), meta)]
        _JOB.clear()
        _JOB.update(status="running", total=len(todo), done=0, current=None, results=[], cancel=False, started=time.time(),
                    finished=None, skipped=len(store.registry.list()) - len(todo))
    threading.Thread(target=_run, args=([d["id"] for d in todo], {d["id"]: d["name"] for d in todo}), daemon=True,
                     name="recompute-all").start()
    return status()


def cancel() -> dict:
    with _LOCK:
        if _JOB.get("status") == "running":
            _JOB["cancel"] = True
    return status()


def _run(ids: list[str], names: dict[str, str]) -> None:
    for ds_id in ids:
        with _LOCK:
            if _JOB["cancel"]:
                _JOB.update(status="cancelled", current=None, finished=time.time())
                return
            _JOB["current"] = names.get(ds_id, ds_id)
        t = time.perf_counter()
        res = {"id": ds_id, "name": names.get(ds_id, ds_id)}
        try:
            with store.lock:
                gate = store.opening.setdefault(ds_id, threading.Lock())
            with gate:  # the same lock as opening it: a screen asking for it waits, others do not
                r = summary.prepare(store.registry.path(ds_id), store.settings.meta_dir, store.settings.n_workers)
                store.drop(ds_id)
            res.update(ok=True, recomputed=bool(r.get("recomputed")), converted=bool(r.get("converted")), notice=r.get("notice"))
        except Exception as e:  # noqa: BLE001 — one dataset failing does not stop the others
            res.update(ok=False, error=f"{type(e).__name__}: {e}")
            LOG.warning("recompute-all %s: %s", ds_id, res["error"])
        res["seconds"] = round(time.perf_counter() - t, 1)
        with _LOCK:
            _JOB["results"].append(res)
            _JOB["done"] += 1
    with _LOCK:
        _JOB.update(status="done", current=None, finished=time.time())


# ---------------------------------------------------------------------- O7 대용량 가드

# measured (rc4, the load in equipment pieces): a site-scale day, 1.34 M layer rows → the load process peaks at
# 1.5 … 2.0 GB (the fetched rows and their normalisation; the computation is held to one piece at a time)
LOAD_BYTES_PER_ROW = 1500
LOAD_BASE_BYTES = 200 * 2**20  # the process itself (Python, numpy, pandas, the pool)
LOAD_SHARE = 0.5  # warn above half of the free (else 60 % of the total) memory


def memory() -> dict:
    """The PC's physical memory: total and available bytes (available None where the OS does not say)."""
    import os
    import sys
    total = avail = None
    try:
        if sys.platform.startswith("win"):
            import ctypes

            class MS(ctypes.Structure):
                _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong), ("ullTotalPhys", ctypes.c_ulonglong),
                            ("ullAvailPhys", ctypes.c_ulonglong), ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                            ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong), ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
            m = MS()
            m.dwLength = ctypes.sizeof(MS)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):  # type: ignore[attr-defined]
                total, avail = int(m.ullTotalPhys), int(m.ullAvailPhys)
        elif Path("/proc/meminfo").exists():
            info = {ln.split(":")[0]: int(ln.split()[1]) * 1024 for ln in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines() if ln.split()[1:]}
            total, avail = info.get("MemTotal"), info.get("MemAvailable")
        else:
            total = int(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES"))
    except (OSError, ValueError, AttributeError):
        pass
    return {"total_bytes": total, "avail_bytes": avail}


def dataset_rows(path) -> int:
    """FEEDBACK_1127 F9 (가): the layer rows a data set holds (layers + layer_disp — what adding to it brings into memory),
    counted from the parquet files' metadata — nothing read (a 3.46 GB data set: some milliseconds)."""
    from pathlib import Path

    import pyarrow.parquet as pq
    p = Path(path)
    n = 0
    for name in ("layers", "layer_disp"):
        for f in [*p.glob(f"parts/*/{name}.parquet"), *([p / f"{name}.parquet"] if (p / f"{name}.parquet").exists() else [])]:
            try:
                n += pq.ParquetFile(f).metadata.num_rows
            except Exception:  # noqa: BLE001 — a broken file: not counted (the load says so itself)
                continue
    return n


def load_guard(rows: int, add_rows: int = 0) -> dict:
    """O7: the memory a load of `rows` layer rows needs (estimate) against the PC's; over LOAD_SHARE → warn and the
    number of parts to split the period into (E5b 범위 나누기). add_rows (F9 (가)): the rows of the data set it is
    added to — the adding path holds them all in memory too (a new data set is computed in equipment pieces)."""
    import math
    est = LOAD_BASE_BYTES + (int(rows) + int(add_rows)) * LOAD_BYTES_PER_ROW
    m = memory()
    base = m["avail_bytes"] or (m["total_bytes"] * 0.6 if m["total_bytes"] else None)
    extra = {"new_rows": int(rows), "add_rows": int(add_rows)}
    if not base:
        return {"est_bytes": est, **m, **extra, "warn": False, "parts": 1, "add_warn": False}
    lim = base * LOAD_SHARE
    new_only = LOAD_BASE_BYTES + int(rows) * LOAD_BYTES_PER_ROW
    # add_warn: it is the data set added to that makes it too much — a new data set would do (F9 (가))
    return {"est_bytes": est, **m, **extra, "warn": est > lim, "parts": max(1, math.ceil(est / lim)) if lim > 0 else 1,
            "add_warn": bool(add_rows) and est > lim and new_only <= lim}


# ---------------------------------------------------------------------- 분석 통계: response times, peak memory

REQ_KEEP = 300  # the last requests kept per route
_REQ: dict[str, "collections.deque"] = {}
_REQ_LOCK = threading.Lock()


def record_request(path: str, seconds: float) -> None:
    """One answered request of a route template (`/bars/u/{uid}/results`, never the values in it)."""
    import collections
    with _REQ_LOCK:
        q = _REQ.get(path)
        if q is None:
            q = _REQ[path] = collections.deque(maxlen=REQ_KEEP)
        q.append(seconds)


def request_times() -> dict[str, dict]:
    import numpy as np
    with _REQ_LOCK:
        snap = {k: list(v) for k, v in _REQ.items()}
    return {k: {"n": len(v), "p50_s": round(float(np.percentile(v, 50)), 3), "p95_s": round(float(np.percentile(v, 95)), 3),
                "max_s": round(max(v), 3)} for k, v in snap.items() if v}


SCREENS = (("/timeline", "② 설비"), ("/compare", "② 설비"), ("/bars/", "④ Bar"), ("/equipments/", "③ 롤"),
           ("/datasets", "① 데이터"), ("/sites", "① 데이터"), ("/load", "① 데이터"))


def screen_of(path: str) -> str:
    return next((s for p, s in SCREENS if path.startswith(p)), "기타")


def peak_mb() -> float | None:
    """This process's peak memory (MB): getrusage where there is one, the peak working set on Windows."""
    import sys
    try:
        import resource
        r = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return round(r / (2**20 if sys.platform == "darwin" else 1024))
    except ImportError:
        pass
    try:
        import ctypes
        from ctypes import wintypes

        class PMC(ctypes.Structure):
            _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD), ("PeakWorkingSetSize", ctypes.c_size_t),
                        ("WorkingSetSize", ctypes.c_size_t), ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                        ("QuotaPagedPoolUsage", ctypes.c_size_t), ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                        ("QuotaNonPagedPoolUsage", ctypes.c_size_t), ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]
        c = PMC()
        c.cb = ctypes.sizeof(PMC)
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.GetCurrentProcess.restype = wintypes.HANDLE  # (검토 S8-13a §6: the field's record said None — without these the 64-bit
        # pseudo-handle went over as a 32-bit int and the call failed)
        for fn in (getattr(k32, "K32GetProcessMemoryInfo", None), getattr(ctypes.WinDLL("psapi"), "GetProcessMemoryInfo", None)):
            if fn is None:
                continue
            fn.argtypes = [wintypes.HANDLE, ctypes.POINTER(PMC), wintypes.DWORD]
            fn.restype = wintypes.BOOL
            if fn(k32.GetCurrentProcess(), ctypes.byref(c), c.cb):
                return round(c.PeakWorkingSetSize / 2**20)
    except Exception:  # noqa: BLE001
        return None
    return None
