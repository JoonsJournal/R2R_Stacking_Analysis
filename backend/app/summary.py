"""Summary tables of a dataset (PLAN 16차 P1, common 5.4): made once after a dataset is saved — the last step of a
load or a recompute, "화면 준비" — in a worker process, and read by the screens instead of the layer tables.

  bar_summary    one row per bar segment (uid): final grade, layer-grade shares, first drop, final MARGIN and the
                 layer-grade bands (② 층 등급 띠) — what quality.bar_quality / bar_bands answered from every layer
  roll_summary   one row per roll: the ② roll record (time span, counts, marks of its bars, grade distribution,
                 main factor group, the roll mean of every index, mean layer-grade shares)
  equip_summary  one row per equipment: models, roll / bar counts, grade distribution, B- / C-or-worse shares

Same analysis core: the tables are made by the very functions the screens used before (quality.bar_quality_table,
final_margins, layer_bands, aggregate.timeline_base), so the numbers cannot drift. A value that depends on a setting
(the quality score: weights) is kept as its material (layer-grade shares) and finished per answer.

The files sit in the dataset folder with summary.json = {version, id, updated, cache_key}. A save rewrites the
folder (they are gone), a definition change bumps VERSION: either way they are made again — without recomputing
the analysis. The dataset's own tables are not changed (stage B: files added only).
"""

from __future__ import annotations

import json
import logging
import multiprocessing
import os
import shutil
import threading
import time
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from pathlib import Path

import pandas as pd

from barshape import dataset

from . import quality, site_values
from .store import View, store

LOG = logging.getLogger("r2r.api")

VERSION = 2  # bump when a table's definition changes
META = "summary.json"
FILES = {"bar": "bar_summary.parquet", "roll": "roll_summary.parquet", "equip": "equip_summary.parquet"}
BAR_COLS = ["final", "n", *[f"r_{g}" for g in quality.GRADES], "r_le_b", "r_le_c", "first_drop", "final_margin"]


def signature(info: dict, path: Path | None = None) -> dict:
    out = {"version": VERSION, "id": info.get("id"), "updated": info.get("updated"), "cache_key": info.get("cache_key")}
    if path is not None and _split_loads(Path(path)):  # (U-133: a dummy bar's grade · margin are ours — made again once)
        out["site_rule"] = site_values.RULE
    return out


def _split_loads(path: Path) -> bool:
    """Whether a DB load of this data set split dummy layers off (its loads.json — U-133's upload entry)."""
    try:
        return any(isinstance(u, dict) and u.get("dummy_split") for u in json.loads((path / "loads.json").read_text(encoding="utf-8")))
    except (OSError, ValueError, TypeError):
        return False


# ---------------------------------------------------------------- make (worker process)

def make(data: dataset.Data, parts: tuple[pd.DataFrame, dict] | None = None) -> dict[str, pd.DataFrame]:
    """The three tables of a dataset in memory (the analysis core's functions on all of its layers); `parts` = the
    bar quality and bands already made part by part (_per_part)."""
    v = View(data=data)  # no per-bar layer split: the tables are made from the frames
    with store.using(v):
        if parts is not None:
            v.agg[("quality-bars", store.key)], v.agg[("quality-bands", store.key)] = parts
        q = quality.bar_quality()  # computed from the layers (no summary yet)
        bands = quality.bar_bands()
        from . import aggregate  # noqa: PLC0415
        from .main import _equipments  # noqa: PLC0415 (the /equipments answer, ③'s first request)
        base = aggregate.timeline_base()
        eqs = [e.model_dump(mode="json") for e in _equipments()] if len(data.bar_features) else []
    bar = q.reindex(columns=BAR_COLS).copy()
    bar.index.name = "uid"
    bar["bands"] = [json.dumps(bands.get(str(u))) if bands.get(str(u)) is not None else None for u in bar.index]
    for u in set(bands) - {str(x) for x in bar.index}:  # (a band always comes with a graded layer; kept safe)
        bar.loc[u, "bands"] = json.dumps(bands[u])
    bar = bar.reset_index()
    rolls, equips = [], []
    for e in base["equipments"]:
        for r in e["rolls"]:
            d = r["grade_dist"]
            rolls.append({"equip_id": e["equip_id"], "product": r["product"], "roll_id": r["roll_id"], "start": r["start"],
                          "end": r["end"], "n_bars": r["n_bars"], "n_ng": r["n_ng"], "p_le_b": d.get("p_le_b"),
                          "p_le_c": d.get("p_le_c"), "main_group": r["main_group"], "rec": json.dumps(r, ensure_ascii=False)})
        rec = {k: x for k, x in e.items() if k != "rolls"}
        equips.append({"equip_id": e["equip_id"], "model": e["model"], "n_rolls": e["n_rolls"],
                       "n_bars": int(sum(r["n_bars"] for r in e["rolls"])), "le_b": e["le_b"], "le_c": e["le_c"],
                       "rec": json.dumps(rec, ensure_ascii=False)})
    roll = pd.DataFrame(rolls, columns=["equip_id", "product", "roll_id", "start", "end", "n_bars", "n_ng", "p_le_b", "p_le_c",
                                        "main_group", "rec"])
    equip = pd.DataFrame(equips, columns=["equip_id", "model", "n_rolls", "n_bars", "le_b", "le_c", "rec"])
    equip.attrs["base"] = json.dumps({"period": base["period"], "site": base["site"], "equipments": eqs}, ensure_ascii=False)
    return {"bar": bar, "roll": roll, "equip": equip}


def write(path: Path, info: dict, tables: dict[str, pd.DataFrame], seconds: float) -> None:
    path = Path(path)
    for k, f in FILES.items():
        tmp = path / f".{f}.tmp"
        tables[k].to_parquet(tmp, index=False)
        tmp.replace(path / f)
    meta = {**signature(info, path), "base": json.loads(tables["equip"].attrs.get("base") or "{}"), "seconds": round(seconds, 2)}
    tmp = path / f".{META}.tmp"
    tmp.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path / META)  # last: the tables are complete when this matches


def _per_part(data: dataset.Data) -> tuple[pd.DataFrame, dict]:
    """bar_quality and bar_bands of a lazily read dataset, one equipment's layer tables at a time (rc4 memory: a
    site-scale day is never read whole) — the same per-bar functions, so the same values."""
    qs, bands = [], {}
    uids = site_values.dummy_uids(getattr(data, "segments", None))
    for d in sorted((Path(data.lazy_path) / dataset.PARTS).iterdir()):
        if not (d / "layer_disp.parquet").exists():
            continue
        ld = site_values.mask(pd.read_parquet(d / "layer_disp.parquet"), uids)  # (U-133: a dummy bar's — ours)
        lt = site_values.mask(pd.read_parquet(d / "layers.parquet"), uids) if (d / "layers.parquet").exists() else None
        t = quality.bar_quality_table(ld)
        if len(t):
            t["final_margin"] = quality.final_margins(ld, lt).reindex(t.index)
            qs.append(t)
        bands.update(quality.layer_bands(ld, lt))
        del ld, lt
    q = pd.concat(qs) if qs else pd.DataFrame(columns=[*BAR_COLS, "score"])
    return q, bands


def build_at(path: str) -> float:
    """Worker process entry: read the saved dataset, make and write its summary tables; seconds taken."""
    t = time.perf_counter()
    p = Path(path)
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    if info.get("storage") == dataset.STORAGE:  # storage 3: the bar tables only, the layer tables part by part
        data = dataset.load(p, lazy=True)
        tables = make(data, _per_part(data))
    else:
        data = dataset.load(p)
        tables = make(data)
    write(Path(path), data.info, tables, time.perf_counter() - t)
    return time.perf_counter() - t


# ---------------------------------------------------------------- read / ensure (server)

def read(path: Path, info: dict) -> dict | None:
    """The tables if they match the dataset as saved (signature), else None."""
    path = Path(path)
    try:
        meta = json.loads((path / META).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    sig = signature(info, path)
    if {k: meta.get(k) for k in sig} != sig:
        return None
    try:
        t = {k: pd.read_parquet(path / f) for k, f in FILES.items()}
    except (OSError, ValueError):
        return None
    bar = t["bar"].set_index("uid")
    bands = {str(u): json.loads(b) for u, b in zip(bar.index, bar["bands"]) if isinstance(b, str)}
    return {"bar": bar[BAR_COLS], "bands": bands, "roll": t["roll"], "equip": t["equip"], "base": meta.get("base") or {},
            "seconds": meta.get("seconds")}


_POOL: ProcessPoolExecutor | None = None
_POOL_LOCK = threading.Lock()
_RUN_LOCK = threading.Lock()


def _pool() -> ProcessPoolExecutor:
    """One worker process for the heavy screen preparation (approval #3: never a thread of the server, which
    would compete with the screens' requests for the interpreter)."""
    global _POOL
    with _POOL_LOCK:
        if _POOL is None:
            _POOL = ProcessPoolExecutor(max_workers=1, mp_context=multiprocessing.get_context("spawn"),
                                        initializer=dataset.exit_with_parent, initargs=(os.getpid(),))
        return _POOL


DISK_FACTOR = 1.5  # approval #2: free space before a conversion ≥ this × the dataset's size


def _size(path: Path) -> int:
    return sum(f.stat().st_size for f in Path(path).rglob("*") if f.is_file())


def progress_file(path: Path | str) -> Path:
    """Where the worker says how far a preparation of `path` is (v0.7 2판 S4-24 — the rebuild job reads it): a small
    JSON {stage, n, total, at} in the system's temp folder, one per dataset folder AND per server (its process id — two
    servers on one data folder each read their own worker's, review S4-13 b)."""
    import hashlib  # noqa: PLC0415
    import tempfile  # noqa: PLC0415
    key = hashlib.sha1(f"{Path(path).resolve()}|{os.getpid()}".encode()).hexdigest()[:16]
    return Path(tempfile.gettempdir()) / f"anda_prepare_{key}.json"


def read_progress(path: Path | str) -> dict | None:
    try:
        return json.loads(progress_file(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


class _Say:
    """The worker's side of progress_file: the stage at once, the steps at most every 0.4 s (atomic writes)."""

    def __init__(self, target: str | None):
        self.f = Path(target) if target else None
        self.last = 0.0
        self.cur = {"stage": "", "n": 0, "total": 0}

    def _write(self) -> None:
        if self.f is None:
            return
        try:
            tmp = self.f.with_suffix(".tmp")
            tmp.write_text(json.dumps({**self.cur, "at": time.time()}), encoding="utf-8")
            os.replace(tmp, self.f)
        except OSError:
            pass  # (progress is a courtesy — never a reason to fail the preparation)
        self.last = time.time()

    def stage(self, name: str, total: int = 0) -> None:
        self.cur = {"stage": name, "n": 0, "total": total}
        self._write()

    def step(self, n: int, total: int, _label: str = "") -> None:
        self.cur = {"stage": self.cur["stage"], "n": int(n), "total": int(total)}
        if time.time() - self.last >= 0.4 or n >= total:
            self._write()


def prepare_at(path: str, meta_dir: str, n_workers: int | None, progress: str | None = None) -> dict:
    """Worker process entry: _prepare_at, and the engine's pools closed whatever happens (review S4-30 — a preparation
    that fails half way left the same five idle processes)."""
    try:
        return _prepare_at(path, meta_dir, n_workers, progress)
    finally:
        _leave_engine_pools()


def _prepare_at(path: str, meta_dir: str, n_workers: int | None, progress: str | None = None) -> dict:
    """Worker process entry (opening a dataset, PLAN P2 · P7): recompute it when the engine changed, convert an
    older one to storage 3 (verified, the old files go only after the check; skipped when the disk is short), make
    its summary tables. → {storage, converted, recomputed, seconds, notice}. `progress`: a file to say the stage and
    the step in (v0.7 2판 S4-24 — read · calc n/N · group · save · tables)."""
    from barshape import io  # noqa: PLC0415
    t = time.perf_counter()
    p = Path(path)
    say = _Say(progress)
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    meta = io.load_meta(Path(meta_dir))
    out = {"storage": info.get("storage"), "converted": False, "recomputed": False, "notice": None}
    old = info.get("storage") != dataset.STORAGE
    stale = info.get("cache_key") != dataset.engine_key(meta, info["format"])
    if old or stale:
        need, free = _size(p) * DISK_FACTOR, shutil.disk_usage(p.parent).free
        if free < need:
            out["notice"] = (f"디스크 여유가 부족해 저장 형식 변환{'·재계산 저장' if stale else ''}을 하지 않았습니다 "
                             f"(필요 {need / 2**30:.1f} GB, 남음 {free / 2**30:.1f} GB) — 이전 형식으로 엽니다")
            return out
        say.stage("read")
        data = dataset.load(p)
        say.stage("calc")
        fresh = dataset.refresh(data, meta, n_workers=n_workers, progress=say.step,
                                stage=lambda name: say.stage(name))
        out["recomputed"] = fresh is not data
        say.stage("save")
        from .store import save_keeping  # (검토 S7-164 ⑤ ①: the derived files keyed by content carried into the new folder)
        save_keeping(fresh, p.parent, verify=old)
        out["converted"], out["storage"] = old, dataset.STORAGE
        info = fresh.info
    if read(p, info) is None:
        say.stage("tables")
        build_at(str(p))
    out["seconds"] = round(time.perf_counter() - t, 2)
    return out


def _leave_engine_pools() -> None:
    """This worker leaves when it is done (_in_worker): the engine's process pools it kept for the recompute go first.
    Kept, they made the worker's own exit wait for them now and then — an idle worker and its four processes left
    behind after a rebuild, and the server's exit waiting for it (seen in v0.7 2판 S4-24's tests: 1 run of 3 hung)."""
    pools = getattr(dataset, "_POOLS", None)
    if not isinstance(pools, dict):
        return
    for ex in list(pools.values()):
        ex.shutdown(wait=True, cancel_futures=True)
    pools.clear()


PREPARE_TIMEOUT_S = 1800  # a site-scale day: recompute ≈ 1 min, conversion ≈ 15 s; a stuck worker is replaced


def _reset_pool() -> None:
    global _POOL
    with _POOL_LOCK:
        ex, _POOL = _POOL, None
    if ex is not None:
        for p in list(getattr(ex, "_processes", {}).values()):  # a stuck worker (and its own pool, by exit_with_parent)
            p.terminate()
        ex.shutdown(wait=False, cancel_futures=True)


def ready(path: Path, meta) -> bool:
    """Nothing to prepare (checked here, no worker process): storage 3, this engine, summary tables that match."""
    try:
        info = json.loads((Path(path) / "dataset.json").read_text(encoding="utf-8"))
        meta_s = json.loads((Path(path) / META).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return (info.get("storage") == dataset.STORAGE and info.get("cache_key") == dataset.engine_key(meta, info["format"])
            and {k: meta_s.get(k) for k in signature(info)} == signature(info))


def _in_worker(fn, *args):
    """fn(*args) in the worker process (waits for it, at most PREPARE_TIMEOUT_S). The worker leaves when it is done
    (rc4 memory: a day's tables took ≈ 1 GB that an idle process would keep from the PC) — the next call starts a
    new one (≈ 1 s). One more try in a new worker when it died."""
    with _RUN_LOCK:  # one preparation at a time, as with the one-worker pool before
        for attempt in (0, 1):
            try:
                return _pool().submit(fn, *args).result(timeout=PREPARE_TIMEOUT_S)
            except BrokenProcessPool:
                _reset_pool()
                if attempt:
                    raise
            except TimeoutError:
                _reset_pool()
                raise
            finally:
                _close_pool()


def _close_pool() -> None:
    global _POOL
    with _POOL_LOCK:
        ex, _POOL = _POOL, None
    if ex is not None:
        ex.shutdown(wait=False)


def prepare(path: Path, meta_dir: Path, n_workers: int | None) -> dict:
    """prepare_at in the worker process (at most PREPARE_TIMEOUT_S: then the worker is stopped and the caller opens
    the dataset the old way)."""
    f = progress_file(path)
    try:
        return _in_worker(prepare_at, str(path), str(meta_dir), n_workers, str(f))
    finally:
        f.unlink(missing_ok=True)


def build(path: Path) -> float:
    """Make the tables of the saved dataset at `path` in the worker process (waits for it)."""
    return _in_worker(build_at, str(path))


def ensure(view: View, path: Path | None) -> float | None:
    """Attach the summary tables to a View: read them, or make them first (worker process) when missing or stale.
    Seconds spent making them (None = read as they were). A dataset not on disk (tests) gets none: the screens
    then compute from the layers as before."""
    if path is None or not (Path(path) / "dataset.json").exists():
        view.summary = None
        return None
    s = read(path, view.data.info)
    took = None
    if s is None:
        try:
            took = build(path)
        except Exception as e:  # noqa: BLE001 — the screens still work from the layers
            LOG.warning("summary tables of %s not made: %s: %s", view.data.info.get("id"), type(e).__name__, e)
            view.summary = None
            return None
        s = read(path, view.data.info)
    view.summary = s
    view.agg = {}
    return took


def timeline_base() -> dict | None:
    """aggregate.timeline_base answered from the summary tables of the current dataset (None = it has none)."""
    v = store.view
    s = getattr(v, "summary", None) if v is not None else None
    if not s:
        return None
    rolls: dict[str, list] = {}
    for eq, rec in zip(s["roll"]["equip_id"], s["roll"]["rec"]):
        rolls.setdefault(eq, []).append(json.loads(rec))
    out = []
    for eq, rec in zip(s["equip"]["equip_id"], s["equip"]["rec"]):
        out.append({**json.loads(rec), "rolls": rolls.get(eq, [])})
    return {"equipments": out, "period": s["base"].get("period"), "site": s["base"].get("site")}
