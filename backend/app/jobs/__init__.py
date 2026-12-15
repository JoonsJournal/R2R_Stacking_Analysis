"""Load jobs: uploaded .zip/.csv → active dataset, in nine reported stages (D1 §10).

A job never modifies the dataset in place: the new dataset version is built in memory and saved
atomically at stage 8, so a cancel or failure leaves the previous version active.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import contextlib
import csv
import gc
import io as _io
import json
import logging
import shutil
import threading
import time
import uuid
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path, PurePosixPath

import pandas as pd

from barshape import dataset, dedup, formats, segments
from barshape.dbsource.cancel import CancelToken

from .. import aggregate, layer_name
from ..store import save_keeping, store

_log = logging.getLogger(__name__)  # (the server's own log: folders · file names · whole errors — the screen's lines carry none, S7-178 ①)

STAGES = [
    ("upload", "업로드 수신"),
    ("extract", "zip 해제"),
    ("parse", "형식 판별·파싱·검증"),
    ("segments", "재시작 분할·NG 판정"),
    ("dedup", "중복 검사"),
    ("compute", "bar 지수 계산 (홀/짝/전체)"),
    ("group", "설비·제품 모델 단위 계산"),
    ("save", "캐시 저장·메모리 적재"),
    ("prepare", "화면 준비 (요약 표)"),
    ("done", "완료 요약"),
]
# DB source (dbsource): the first four stages replace upload / extract / parse
DOWNLOAD_STAGES = ("connect", "preview", "fetch")  # the DB part of a DB load (the rest = 분석)
DB_STAGES = [
    ("connect", "DB 연결"),
    ("preview", "조회 미리보기 (행 수·기간·롤)"),
    ("fetch", "조회·다운로드"),
    ("normalize", "정규화 (롤·bar·카메라·AB 보정)"),
    *STAGES[3:],
]
WEIGHTS = {"upload": 5, "extract": 4, "parse": 16, "segments": 3, "dedup": 2, "compute": 55, "group": 10, "save": 4, "prepare": 3, "done": 1,
           "connect": 2, "preview": 3, "fetch": 22, "normalize": 4}


@dataclass
class Job:
    id: str
    uploads: list[dict]  # {name (relative path as sent), path (saved file), size}
    dataset_id: str | None = None  # explicit target dataset
    new_dataset_name: str | None = None
    force_new: bool = False
    rebuild_of: str | None = None  # (U-204 차례 4: made again from this data set's kept rows — same id · name · history)
    overrides: dict = field(default_factory=dict)
    source: str = "file"  # file | db
    db: dict = field(default_factory=dict)  # DB load: {site, filter (json-able), …}
    transfer: dict = field(default_factory=dict)  # DB fetch: rows, rows_total, bytes, bytes_total, rate_bps, eta_s
    status: str = "queued"  # queued | running | cancelling | done | failed | cancelled
    stage: str = "upload"
    stage_state: dict = field(default_factory=dict)
    stage_t0: dict = field(default_factory=dict)  # stage → start (epoch s)
    stage_s: dict = field(default_factory=dict)  # finished stage → seconds
    stage_n: int = 0
    stage_total: int = 0
    current: str = ""
    logs: list = field(default_factory=list)
    started: float = field(default_factory=time.time)
    finished: float | None = None
    summary: dict = field(default_factory=dict)
    files: list = field(default_factory=list)  # per-file report rows
    merge: dict = field(default_factory=dict)  # {new, updated, skipped} once duplicates are checked
    error_info: dict | None = None  # DB load: classified error (category, stage, elapsed_s, …)
    expected_s: float | None = None  # DB load: login + aggregation + rows ÷ site rows/s
    files_elsewhere: list = field(default_factory=list)  # loaded files also present in other datasets
    token: CancelToken = field(default_factory=CancelToken)  # cancelled() of every step; stops running SQL (E4)
    cancel_s: float | None = None  # request → cancelled (seconds)
    abandoned: bool = False  # the watchdog finished the job while its thread was still blocked
    saving: bool = False  # the save stage passed its last cancel check
    cancel_refused: str | None = None  # FEEDBACK_1127 F10 (가): a cancel asked while saving — refused, and said so
    waits: object = None  # E5a: WaitMonitor of a DB load (app/jobs/waitmon.py)
    done_event: threading.Event = field(default_factory=threading.Event)  # the job's thread has returned
    raws: dict = field(default_factory=dict)  # content_hash -> RawFile (for conflict resolution)
    error: str | None = None
    uploaded_at: str = field(default_factory=lambda: datetime.now().isoformat(timespec="seconds"))
    lock: threading.Lock = field(default_factory=threading.Lock)

    def __post_init__(self):
        if not self.stage_state:
            self.stage_state = {k: "pending" for k, _ in self.stages}
        if self.source == "db":
            self.stage = "connect"

    @property
    def cancel(self) -> bool:
        return self.token()

    @cancel.setter
    def cancel(self, value: bool) -> None:
        if value:
            self.token.cancel()

    def waiting_for(self) -> str:
        """What a cancel waits for now (the 취소 중… line) — the stage's own words (F10 (나) · F11 (다): "DB 조회를 멈추는
        중" only while the DB is asked)."""
        if self.stage in DOWNLOAD_STAGES:
            return "DB 조회를 멈추는 중" if self.token.running() else "DB 응답을 기다리는 중"
        return {"save": "저장을 마치는 중", "dedup": "중복 검사를 멈추는 중", "normalize": "정규화를 멈추는 중",
                "group": "설비·제품 모델 단위 계산을 멈추는 중", "prepare": "화면 준비를 멈추는 중"}.get(self.stage, "분석을 bar 단위로 멈추는 중")

    @property
    def stages(self) -> list[tuple[str, str]]:
        return DB_STAGES if self.source == "db" else STAGES

    # ---------------------------------------------------------------- progress / log
    def log(self, level: str, msg: str, file: str | None = None) -> None:
        with self.lock:
            self.logs.append({"t": round(time.time() - self.started, 2), "level": level, "msg": msg, "file": file})

    def enter(self, stage: str, total: int = 0) -> None:
        with self.lock:
            now = time.time()
            if self.stage_state.get(self.stage) in ("running", "warn") and self.stage not in self.stage_s:
                self.stage_s[self.stage] = now - self.stage_t0.get(self.stage, self.started)
            if self.stage_state.get(self.stage) == "running":
                self.stage_state[self.stage] = "done"
            self.stage, self.stage_n, self.stage_total, self.current = stage, 0, total, ""
            self.stage_state[stage] = "running"
            self.stage_t0[stage] = now
        if self.cancel:
            raise InterruptedError

    def step(self, n: int, total: int | None = None, current: str = "") -> None:
        with self.lock:
            self.stage_n = n
            if total is not None:
                self.stage_total = total
            self.current = current

    def warn_stage(self) -> None:
        with self.lock:
            self.stage_state[self.stage] = "warn"

    def progress(self) -> float:
        done = sum(WEIGHTS[k] for k, _ in self.stages if self.stage_state[k] in ("done", "warn") and k != self.stage)
        frac = (self.stage_n / self.stage_total) if self.stage_total else 0.0
        cur = WEIGHTS[self.stage] * (1.0 if self.stage_state[self.stage] in ("done", "warn") else frac)
        return min((done + cur) / sum(WEIGHTS[k] for k, _ in self.stages), 1.0)

    def durations(self) -> dict:
        """stage → seconds, the running (or last) stage up to now (or the end)."""
        out = dict(self.stage_s)
        if self.stage in self.stage_t0 and self.stage not in out:
            out[self.stage] = (self.finished or time.time()) - self.stage_t0[self.stage]
        return out

    def split(self) -> dict | None:
        """DB load: where the time went — 다운로드 (connect · preview · fetch) vs 분석 (everything after)."""
        if self.source != "db":
            return None
        d = self.durations()
        dl = sum(v for k, v in d.items() if k in DOWNLOAD_STAGES)
        return {"download_s": round(dl, 1), "analysis_s": round(sum(d.values()) - dl, 1)}

    def snapshot(self, since: int = 0) -> dict:
        with self.lock:
            p = 1.0 if self.status == "done" else self.progress()
            elapsed = (self.finished or time.time()) - self.started
            stopped = bool(self.waits is not None and self.waits.state and self.waits.state.get("cause"))
            eta = elapsed / p * (1 - p) if 0.02 < p < 1 and self.status == "running" and not stopped else None  # E5a: 계산 중지
            return {
                "job_id": self.id, "status": self.status, "stage": self.stage,
                "stages": [{"key": k, "title": t, "state": self.stage_state[k],
                            "n": self.stage_n if k == self.stage else None,
                            "total": self.stage_total if k == self.stage else None} for k, t in self.stages],
                "source": self.source, "site": self.db.get("site"), "filter": self.db.get("filter"), "transfer": dict(self.transfer) or None,
                "merge": dict(self.merge) or None,
                "progress": round(p, 4), "stage_progress": (self.stage_n / self.stage_total) if self.stage_total else None,
                "current": self.current, "n": self.stage_n, "total": self.stage_total,
                "elapsed_s": round(elapsed, 1), "eta_s": None if eta is None else round(eta, 1),
                "logs": self.logs[since:], "log_count": len(self.logs), "error": self.error, "error_info": self.error_info,
                "expected_s": self.expected_s, "split": self.split(),
                "stage_s": {k: round(v, 2) for k, v in self.durations().items()},
                "uploaded_at": self.uploaded_at, "queue_position": jobs.position(self.id),
                "summary": self.summary if self.status in ("done", "cancelled", "failed") else None,
                "wait": self.waits.state if self.waits is not None and self.status == "running" else None,
                "eta_stopped": bool(self.waits is not None and self.waits.state and (self.waits.state.get("cause") or self.waits.state.get("phase") == "paused")),
                "pause": None if self.token.paused_at is None or self.status != "running" else {  # E5b
                    "paused_s": round(time.time() - self.token.paused_at, 1), "holding": self.token.pause_waiting,
                    "pages": (self.transfer or {}).get("pages", 0), "rows": (self.transfer or {}).get("rows", 0)},
                "cancel": None if self.token.requested_at is None else {
                    "elapsed_s": round(((self.finished if self.status == "cancelled" else None) or time.time()) - self.token.requested_at, 1),
                    "waiting_for": self.waiting_for() if self.status == "cancelling" else None,
                    "cancel_s": self.cancel_s, "forced": self.token.forced},
                "not_cancellable": self.cancel_refused if self.status == "running" else None,  # F10 (가)
            }


# S7-31a ②: a cancel never queues behind the pool's threads (the DB-bound sync routes hold them while the DB does not answer)
# and is answered within 2 s whatever the driver does — on its own small pool; what it started goes on in its thread.
CANCEL_POOL = ThreadPoolExecutor(4, thread_name_prefix="cancel")


async def answer_soon(fn, *args, timeout: float = 2.0):
    """Run `fn(*args)` on the cancel pool; its result, or None when it has not answered in `timeout` s (it goes on)."""
    import asyncio
    fut = asyncio.get_running_loop().run_in_executor(CANCEL_POOL, fn, *args)
    try:
        return await asyncio.wait_for(asyncio.shield(fut), timeout)
    except asyncio.TimeoutError:
        return None


class JobManager:
    """Loads run one at a time per server, in the order they were sent (FIFO queue)."""

    def __init__(self):
        self.jobs: dict[str, Job] = {}
        self.queue: list[str] = []  # job ids waiting or running, oldest first
        self.cond = threading.Condition()

    def create(self, uploads, **kw) -> Job:
        job = Job(id=uuid.uuid4().hex[:12], uploads=uploads, **kw)
        self.jobs[job.id] = job
        return job

    def start(self, job: Job) -> None:
        with self.cond:
            self.queue.append(job.id)
        from ..collector import collector
        collector.interrupt()  # a user load comes first (E4: same cancel path)
        threading.Thread(target=self._run, args=(job,), daemon=True, name=f"load-{job.id}").start()

    def position(self, job_id: str) -> int | None:
        """0 = running, n = n loads ahead of this one, None = finished."""
        with self.cond:
            return self.queue.index(job_id) if job_id in self.queue else None

    # E4: a cancel stops running SQL at once (CancelToken); the socket is closed after FORCE_S, and the job
    # is finished after ABANDON_S whatever its thread does (its late result is never saved)
    FORCE_S = 2.0
    ABANDON_S = 2.8

    def cancel(self, job: Job) -> str | None:
        """None: the cancel goes on (or nothing to cancel); "saving": refused — the data set is being written (F10 (가):
        rc2 ignored it without a word, and the screen said 취소 중… until the end)."""
        with job.lock:
            if job.status in ("done", "failed", "cancelled"):
                return None
            if job.saving:
                if job.cancel_refused is None:
                    job.cancel_refused = "saving"
                    job.logs.append({"t": round(time.time() - job.started, 2), "level": "info", "file": None,
                                     "msg": "저장 중이라 취소할 수 없음 — 데이터 세트를 다 쓰면 끝남"})
                return "saving"
            if job.status == "running":
                job.status = "cancelling"
        job.token.cancel()  # (S7-31a: outside the job's lock — an interrupt may wait on a DB that does not answer; the snapshot never waits for it)
        with self.cond:
            self.cond.notify_all()  # a queued job leaves the queue now
        threading.Thread(target=self._watch, args=(job,), daemon=True, name=f"cancel-{job.id}").start()

    def abandon(self, job: Job) -> str | None:
        """S7-31a ④ (나): '이 로드를 버리고 새로 시작' — the job ends now as cancelled (abandoned: its statement is cut, its
        process ended by the runner, the queue moves on, the data sets as they were). Refused only while it writes the
        data set (the same rule as a cancel)."""
        refused = self.cancel(job)
        if refused:
            return refused
        job.token.force()
        self._cancelled(job, abandoned=True)
        job.done_event.set()
        return None

    def _watch(self, job: Job) -> None:
        if job.done_event.wait(self.FORCE_S):
            return
        job.token.force()
        if job.done_event.wait(self.ABANDON_S - self.FORCE_S):
            return
        self._cancelled(job, abandoned=True)

    def _cancelled(self, job: Job, abandoned: bool = False) -> None:
        """Finish a job as cancelled (once): the message with the time it took, the queue moves on."""
        with job.lock:
            if job.status in ("cancelled", "done", "failed"):
                return
            job.abandoned = abandoned
            job.finished = time.time()
            job.cancel_s = round(job.finished - (job.token.requested_at or job.finished), 1)
            job.summary = {**job.summary, "cancelled": True, "cancel_s": job.cancel_s, "forced": job.token.forced,
                           "waits": job.waits.summary() if job.waits is not None else None}
            job.status = "cancelled"
        msg = f"취소됨 — 기존 데이터셋은 그대로입니다 · 취소에 {job.cancel_s:g}초"
        if job.token.forced:
            msg += " · DB 쪽 조회가 잠시 더 돌 수 있음(결과는 쓰지 않음)"
        job.log("warn", msg)
        with self.cond:
            if job.id in self.queue:
                self.queue.remove(job.id)
            self.cond.notify_all()

    def _run(self, job: Job) -> None:
        with self.cond:
            self.cond.wait_for(lambda: job.id not in self.queue or self.queue[0] == job.id or job.cancel)
        if job.cancel and (job.id not in self.queue or self.queue[0] != job.id):  # cancelled while queued
            self._cancelled(job)
            job.done_event.set()
            return
        try:
            job.status = "running"
            try:
                from . import remote
                if remote.enabled(job):  # rc4 A: the DB load in its own process (the server keeps a mirror)
                    if remote.run_remote(job, abandoned=lambda: job.abandoned) == "cancelled":
                        raise InterruptedError
                    _after(job)  # (S7-186a: the load in its own process never started the labels — only the in-process path did)
                else:
                    run(job)
                with job.lock:
                    if job.status in ("running", "cancelling") and (job.saving or not job.cancel):
                        job.stage_state["done"] = "done"
                        job.status = "done"
                if job.cancel and not job.saving:
                    raise InterruptedError
            except InterruptedError:
                self._cancelled(job)
            except remote.RemoteFailed as e:  # classified in the load's process (job.error · error_info set)
                with job.lock:
                    if not job.error:  # (시험표 E: the load's process died — no classified error came back; its own words)
                        job.error = str(e)
                    job.stage_state[job.stage] = "warn"
                    job.status = "failed"
            except Exception as e:  # noqa: BLE001 — reported to the user, previous dataset stays active
                if job.cancel:  # the driver error of a statement stopped on purpose
                    self._cancelled(job)
                    return
                # the reason first, the status last: a poll never sees "failed" without its error (race seen in CI)
                error, info = f"{type(e).__name__}: {e}", None
                if job.source == "db":  # class · stage · time (no values, host, user or SQL in the text)
                    from barshape.dbsource import errors
                    title = dict(job.stages).get(job.stage, job.stage)
                    err = errors.classify(e, title, time.perf_counter() - (time.time() - job.started))
                    errors.record(err, job.id)
                    error, info = str(err), err.body(job.id)
                job.log("error", error)
                with job.lock:
                    job.error, job.error_info = error, info
                    job.stage_state[job.stage] = "warn"
                    job.status = "failed"
            finally:
                if not job.abandoned:
                    job.finished = job.finished or time.time()
                if not dataset.loader_settings().get("keep_raw", False):
                    shutil.rmtree(store.settings.incoming_dir / job.id, ignore_errors=True)
        finally:
            if job.waits is not None:
                job.waits.finish()
            job.done_event.set()
            with self.cond:
                if job.id in self.queue:
                    self.queue.remove(job.id)
                self.cond.notify_all()


jobs = JobManager()


# ---------------------------------------------------------------- the nine stages

class MergeRefused(ValueError):
    pass


# U-201 ② (검토 S7-163a): called when a load ended and its data set is the current one (set by app.main — the phenomena job)
ON_LOADED = None


def _after(job: "Job") -> None:
    """U-201 ② on the server after a load in its own process (the in-process path calls ON_LOADED in `common`): the labels of
    the data set just opened — not for a rebuild the align job runs (its own step ③ makes them: once, after the load's process
    has ended — S7-186a §2-2)."""
    ds = job.db.get("main_ds")
    if ON_LOADED is None or not ds or job.db.get("from_align") or job.status not in ("running", "done"):
        return
    try:
        ON_LOADED(ds)
    except Exception as e:  # noqa: BLE001 — the load is done whatever this does
        _log.warning("phenomena labels not started: %r", e)
        job.log("warning", f"현상 표지 미리 셈을 시작하지 못함 — {type(e).__name__}")

def merge_problems(ds_id: str, site_id: str) -> tuple[dict | None, list[str]]:
    """(dataset info, reasons a DB load of `site_id` may not be added to it). New equipments are fine
    (camera layouts are per equipment); a model the dataset lacks is asked about by the caller."""
    p = store.registry.path(ds_id)
    if not (p / "dataset.json").exists():
        return None, [f"데이터셋 {ds_id} 가 없습니다"]
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    why = []
    if info.get("source") != "db":
        why.append("파일로 만든 데이터셋입니다 — DB 데이터는 DB 데이터셋에만 추가할 수 있습니다")
    elif info.get("site") != site_id:
        why.append(f"다른 사이트({info.get('site')}) 의 데이터셋입니다 — 사이트마다 데이터셋을 나눕니다")
    if int(info.get("schema_version") or 1) < dataset.SCHEMA_VERSION:
        why.append("이전 버전 데이터셋입니다 — ① 목록에서 [재계산] 후 추가하세요")
    elif info.get("needs_reload"):
        why.append("rc5 계산 규칙 이전에 로드한 데이터셋입니다 — 새 데이터셋으로 다시 로드하세요 (서버 캐시가 있으면 DB 를 다시 읽지 않음)")
    elif info.get("cache_key") != dataset.engine_key(store.load_meta(), info.get("format", "")):
        why.append("분석 엔진 버전이 다릅니다 — ① 목록에서 [재계산] 후 추가하세요")
    return info, why


def dataset_products(ds_id: str) -> set[str]:
    f = store.registry.path(ds_id) / "segments.parquet"
    if not f.exists():
        return set()
    import pandas as pd
    return {str(x) for x in pd.read_parquet(f, columns=["product"])["product"].dropna().unique()}


def _file_row(source: str, status: str, reason: str = "", raw: formats.RawFile | None = None, **kw) -> dict:
    row = {"source": source, "status": status, "reason": reason, "format": "", "equip": "", "product": "", "bar": "",
           "segments": "", "ng": "", "layers": "", "encoding": "", "active_fp": ""}
    if raw is not None:
        row.update(format=raw.fmt, equip=raw.equip, product=raw.product, bar=raw.bar_no, encoding=raw.encoding,
                   active_fp="+".join(raw.active))
    row.update(kw)
    return row


def cache_lag():
    from barshape.dbsource import cache
    return cache.LAG


_GC_LOCK = threading.Lock()
_GC_JOBS = 0
_GC_SAVED: tuple[int, int, int] | None = None


@contextmanager
def no_full_gc():
    """P9: while a load runs, no full (generation 2) garbage collection. A load holds millions of live objects and
    each full pass scans them all with the interpreter held — measured 0.3 … 2.2 s pauses of every screen request
    (freeing nothing). The young generations still run; the full pass comes back GC_GRACE_S after the last load,
    when what it still held for a moment (the new dataset before it is read lazily, 4.5 M objects measured) is gone."""
    global _GC_JOBS, _GC_SAVED
    with _GC_LOCK:
        if _GC_JOBS == 0 and _GC_SAVED is None:
            _GC_SAVED = gc.get_threshold()
            gc.set_threshold(_GC_SAVED[0], _GC_SAVED[1], 1 << 30)
        _GC_JOBS += 1
    try:
        yield
    finally:
        with _GC_LOCK:
            _GC_JOBS -= 1
        t = threading.Timer(GC_GRACE_S, _gc_restore)
        t.daemon = True
        t.start()


GC_GRACE_S = 60.0


def _gc_restore() -> None:
    global _GC_SAVED
    with _GC_LOCK:
        if _GC_JOBS == 0 and _GC_SAVED is not None:
            gc.set_threshold(*_GC_SAVED)
            _GC_SAVED = None


def run(job: Job, activate: bool = True) -> None:
    """activate=False (a load in its own process, app/jobs/remote.py): save and make the summary tables here, the
    server opens the saved dataset afterwards."""
    # the full garbage collection is held only for a load in the server's own process (its pauses stop the
    # screens' requests); a load in its own process collects as usual — what a piece left behind is given back
    with no_full_gc() if activate else contextlib.nullcontext():
        meta = store.load_meta()
        reg = store.registry
        try:
            raws = rows_source(job) if job.rebuild_of else db_source(job) if job.source == "db" else file_source(job)
            fmts = sorted({r.fmt for r in raws})
            common(job, raws, fmts, meta, reg, activate)
            del raws
            if job.rebuild_of and job.db.get("rebuild_t0"):
                from .. import eta
                eta.record("rebuild", job.db.get("rebuild_rows") or 0, time.time() - job.db["rebuild_t0"], job.db.get("eta_s"))
        finally:
            f = job.db.pop("db_rows_file", None) if isinstance(job.db, dict) else None
            if f:  # a load that stopped before its save: no staging file left behind
                Path(f).unlink(missing_ok=True)
            d = job.db.pop("spill_dir", None) if isinstance(job.db, dict) else None
            if d:
                shutil.rmtree(d, ignore_errors=True)


def db_source(job: Job) -> list[formats.RawFile]:
    """Stages connect → preview → fetch → normalize of a DB load (job.db: site + filter)."""
    from barshape.dbsource import conn, fetch, normalize, query, sites, stitch, timing

    from .. import paths
    site = sites.with_password(next(s for s in sites.load(paths.config_dir())[0] if s.id == job.db["site"]),
                               paths.config_dir())
    from .. import site_columns
    site_columns.ensure(site)  # (U-133 · review S5-5 B1: the optional columns known before the first read)
    flt = job.db["filter"]
    job.db["tz"] = site.tz
    job.db["country"] = site.country  # (8단계 §4: the data set says where its data came from — its country · time zone)
    f = query.Filter(t_from=datetime.fromisoformat(flt["from"]), t_to=datetime.fromisoformat(flt["to"]),
                     equips=tuple(flt.get("equips") or ()), models=tuple(flt.get("models") or ()),
                     boundary=flt.get("boundary", "time"))
    job.enter("connect", 1)
    job.step(0, current=site.name)  # (U-198: the snapshot's `current` reaches the screen — no address · port)
    from barshape.dbsource import errors, pool
    sp = pool.for_site(site.id, site.target)
    from .waitmon import WaitMonitor
    job.waits = WaitMonitor(job, site, sp, DOWNLOAD_STAGES).start()  # E5a: why it waits, while it waits
    t_conn = time.perf_counter()
    try:
        with sp.connection():  # a pooled login (reused by the preview, the pages and the status pings)
            pass
    except Exception as e:  # noqa: BLE001 — unreachable port = 연결 끊김 whatever the driver text says
        raise errors.classify(e, "1) DB 연결", t_conn, reachable=conn.reachable(site.target)) from None
    job.log("info", f"{site.name} 연결 (연결 풀, 로그인 {sp.logins}회)")
    job.step(1)
    job.enter("preview", 1)
    from .. import rowcache, site_stats
    cached = rowcache.used(site, f)
    rc = rowcache.open_(site) if cached else None
    if rc is not None and rc.ignored:
        job.log("warn", rc.ignored)  # settings changed since the cache was written: this load reads the DB
    from .. import plans
    mode, plan, why = plans.decide(job.db.get("plan"), site, f, timing.site_now(site.tz))
    if why:
        job.log("info", why)
    t_pv = time.perf_counter()
    with sp.cursor() as cur:
        if mode == "reuse":  # E6: the preview's 조회 계획 as it is — no preview queries
            import copy
            pv = copy.deepcopy(plan.pv)
        elif mode == "tail":  # the period reaches the last 20 minutes: the rows past the plan's largest PK only
            pv = plans.tail(cur, site, f, plan, cancelled=job.token)
        else:
            pv = rowcache.preview(cur, site, f, cancelled=job.token)
    if plan is not None:
        job.db["reuse"] = {"mode": mode, "age_min": round(plan.age_s / 60, 1), "preview_s": round(time.perf_counter() - t_pv, 2)}
        job.step(0, current=f"재사용({plan.age_s / 60:.0f}분 전){' · 최근 구간 끝 조각만 다시 셈' if mode == 'tail' else ''}")
        job.log("info", f"미리보기 재사용({plan.age_s / 60:.0f}분 전){' — 최근 20분 구간이라 끝 조각만 다시 셈' if mode == 'tail' else ''} · "
                        f"{time.perf_counter() - t_pv:.2f}초")
    # E6: what the target dataset already holds whole is not read again (Time cut and the merge's de-duplication stay)
    parts = [(f.t_from, f.t_to)]
    if job.dataset_id and not job.force_new and f.boundary == "time":
        have = plans.held(store.registry.path(job.dataset_id), site.id, f)
        parts = plans.gaps(f, have)
        if parts != [(f.t_from, f.t_to)]:
            job.log("info", "이미 있는 구간은 받지 않음: " + (" · ".join(f"{a:%m-%d %H:%M}~{b:%m-%d %H:%M}" for a, b in parts) or "없음(모두 있음)"))
    est = site_stats.estimate(site, pv.rows, sum(pv.timings.values()), sp.login_ms, (pv.cache or {}).get("db_rows"), (pv.cache or {}).get("cache_rows"))
    job.db["preview"] = pv.public()
    job.expected_s = est["expected_s"]
    if pv.cache:
        job.log("info", f"캐시 {pv.cache['pct']:g}% ({pv.cache['cached_slices']}/{pv.cache['slices']} 조각, {pv.cache['cache_rows']:,}행) · "
                        f"DB 조회 필요 {pv.cache['db_rows']:,}행")
    job.log("info", f"미리보기: {pv.rows:,}행 · 롤 {pv.n_rolls} · 설비 {pv.n_equips} · 약 {pv.est_bytes / 1e6:.1f} MB · "
                    f"예상 {est['expected_s']:.0f}초 ({est['rows_per_s']:,}행/s {est['rows_per_s_source']})")
    job.step(1)
    job.enter("fetch", max(pv.rows, 1))

    def prog(p):
        with job.lock:
            job.transfer = {"rows": p.rows, "rows_total": p.rows_total, "bytes": p.bytes, "bytes_total": p.bytes_total,
                            "rate_bps": round(p.rate_bps), "rows_per_s": round(p.rows_per_s),
                            "eta_s": None if p.eta_s is None else round(p.eta_s, 1), "method": p.method, "pages": p.pages}
        job.step(p.rows, p.rows_total, p.current)

    t_fetch = time.perf_counter()
    from .. import catalog as _catalog
    n_all = len(_catalog.cached(site.id).get("equipments", {})) or None  # seek when the chosen ones are < 10 %
    subs = [query.Filter(t_from=a, t_to=b, equips=f.equips, models=f.models, boundary=f.boundary) for a, b in parts]
    if rc is not None:  # only the slices the cache lacks come from the DB; complete ones are kept
        from barshape.dbsource import cache as rcache
        frames, cst = [], {}
        for fs in subs:
            names, nr, c1 = rcache.load_rows(sp, site, fs, rc, timing.site_now(site.tz), progress=prog,
                                             cancelled=job.token, n_equips_all=n_all)
            frames.append(nr)
            cst = {k: (cst.get(k, 0) + v if isinstance(v, (int, float)) and not isinstance(v, bool) else v) for k, v in c1.items()} if cst else c1
        if not subs:
            names = [k for k, _ in query.select_columns(site)]
            cst = {"cache_rows": 0, "db_rows": 0, "db_read": 0, "slices_written": 0}
        new_rows = pd.concat(frames, ignore_index=True) if frames else stitch.rows_frame(names, [])
        job.db["cache"] = cst
        if cst["db_read"]:
            site_stats.record_load(site.id, cst["db_read"], time.perf_counter() - t_fetch, sp.login_ms)
        elif cst["cache_rows"]:  # (RC8 I9: all from the cache — its reading speed for the next estimate)
            site_stats.record_cache(site.id, cst["cache_rows"], time.perf_counter() - t_fetch)
        n_rows = len(new_rows)
        kept = f" · 조각 {cst['slices_written']}개 캐시에 저장" if cst["slices_written"] else ""
        job.log("info", f"조회 {n_rows:,}행 = 캐시 {cst['cache_rows']:,}행 + DB {cst['db_rows']:,}행{kept} · "
                        f"{(job.transfer or {}).get('method', '') or '캐시만'}")
    else:
        frames = []
        names = [k for k, _ in query.select_columns(site)]
        for fs in subs:  # the period, or the parts the dataset lacks (same plan: the Time condition narrows the read)
            # rc4: each page a frame as it arrives — the rows of a day are never held as Python tuples (≈ 2 GB)
            names, fr = fetch.fetch(sp, site, fs, pv, progress=prog, cancelled=job.token, n_equips_all=n_all, as_frame=True)
            frames.append(fr)
        new_rows = pd.concat(frames, ignore_index=True) if len(frames) > 1 else frames[0] if frames else stitch.rows_frame(names, [])
        del frames
        n_rows = len(new_rows)
        site_stats.record_load(site.id, n_rows, time.perf_counter() - t_fetch, sp.login_ms)  # next estimates
        job.log("info", f"조회 {n_rows:,}행 · {(job.transfer or {}).get('method', '')}")
    if n_rows == 0 and f.t_to >= timing.site_now(site.tz).replace(tzinfo=None) - cache_lag():
        from barshape.dbsource import waitcause
        lag = waitcause.classify("done", 0, None, {}, rows=0, recent=True)
        job.log("warn", f"{lag['title']} — {lag['text']}")
    job.db["process_t0"], job.db["process_rows"] = time.perf_counter(), n_rows
    job.db["margin_detail_columns"] = None
    job.enter("normalize", 1)
    # join with the bars the target dataset already holds (same equipment · roll code · BAR_NO): a bar cut
    # at a load boundary becomes one bar again, whatever the order the periods were loaded in
    held = None
    if job.dataset_id and not job.force_new and (store.registry.path(job.dataset_id) / "dataset.json").exists():
        held = stitch.held_rows(store.registry.path(job.dataset_id))
    work, rest = stitch.union(new_rows, held)
    if held is not None and len(work) > len(new_rows):
        job.log("info", f"이어 붙이기: 데이터셋에 있던 같은 bar 의 {len(work) - len(new_rows):,}행과 합쳐 정규화")
    job.db["db_rows"] = pd.concat([rest, work], ignore_index=True) if held is not None else work
    del new_rows, held, rest
    from ..dbrows import drop_repeated
    work, dup = drop_repeated(work)  # (U-177 · S7-87c: rows the DB holds twice — before the bars are made)
    raws, rep = normalize.normalize(names, work, site.id, f, tz=site.tz)
    rep.update(dup)
    del work
    gc.collect()
    _spill_db_rows(job)  # rc4: written now, moved in at save — not held through the computation
    from .. import catalog
    seen = {(r.equip, r.product): r.time.max() for r in raws}
    catalog.remember(site.id, [(e, m, str(t)[:19]) for (e, m), t in seen.items()], "로드")  # the ① lists remember them
    job.db["report"] = rep
    if rep.get("dummy_estimated") or rep.get("dummy_estimate_unconfirmed"):  # (U-135 · S5-30 §4: what the estimate did, said)
        job.log("info", dummy_estimated_line(rep.get("dummy_estimated", 0), rep.get("dummy_estimated_rows", 0), rep.get("dummy_estimate_unconfirmed", 0)))
    if rep.get("dummy_unknown"):  # (review S5-13 §3: NULL is "not written then", never "no dummy")
        job.log("info", dummy_unknown_line(rep["dummy_unknown"]))
    if rep.get("duplicate_rows"):  # (U-177 · S7-87c: said)
        job.log("warn", f"DB 에 두 번 들어간 행 {rep['duplicate_rows']}개를 뺌(모두 같음 {rep.get('dup_a', 0)} · 측정값이 같고 다른 열만 다름 {rep.get('dup_b', 0)}"
                        f"{f' — 그 가운데 끝자리만 다름 {rep["dup_b_rounded"]}' if rep.get('dup_b_rounded') else ''}) — bar {rep.get('duplicate_bars', 0)}개")
    if rep.get("dup_c"):  # (걸음 0-b §9-3 다: counted only — the site's numbers decide later)
        job.log("warn", f"측정값은 같고 시각만 다른 행 {rep['dup_c']}개 — 빼지 않음(셈만)")
    if rep.get("same_place_other_values"):
        job.log("warn", f"같은 때 · 같은 층에 값이 다른 행 {rep['same_place_other_values']}개 — 다시 시작으로 셈함")
    job.log("info", f"롤 {rep['rolls']} · bar {rep['bars']} · 카메라 배치 {rep['layouts']} · 적층 {rep['stacking']}")
    for k, msg in (("head_cut", "앞 잘림 롤"), ("in_progress", "진행 중 롤")):
        if rep[k]:
            job.log("warn", f"{msg} {len(rep[k])}개: {', '.join(str(r).split('@')[0] for r in rep[k][:5])}")  # (the roll as the screen names it — no '@start')
    if rep["cam_off_bars"] or rep["cam_off_layers"]:
        job.log("warn", f"카메라 꺼짐: bar {rep['cam_off_bars']}개 전체, {rep['cam_off_layers']}개 층 계산 제외")
    if rep["parity_name_disagrees"]:
        job.log("warn", f"LAYER_NAME 과 LAYER_NO 홀짝이 다른 층 {rep['parity_name_disagrees']}개 (LAYER_NAME 사용)")
    for r in raws:
        for w in r.warnings:
            job.log("warn", w, r.source)
    job.step(1)
    return raws


REBUILD_BATCH_ROWS = 2_000_000  # (U-204 · S7-182a §1: the kept rows read in equipment groups of about this many rows — measured, then set)


def _merge_rep(acc: dict, rep: dict) -> None:
    for k, v in rep.items():
        if isinstance(v, bool) or v is None:
            acc[k] = acc.get(k) or v
        elif isinstance(v, (int, float)):
            acc[k] = (acc.get(k) or 0) + v if k != "rule" else v
        elif isinstance(v, list):
            acc[k] = [*(acc.get(k) or []), *v]
        else:
            acc[k] = v


def rows_source(job: Job) -> list[formats.RawFile]:
    """U-204 차례 4 (걸음 0-b §2 · S7-182a §1): a DB data set made again from the rows it keeps (`db_rows.parquet` — every row the
    loads read, repeats and all) through the load's own steps — the repeats (`app.dbrows` — today's rule) → `normalize` — without
    asking the DB, **in equipment groups** (≈ REBUILD_BATCH_ROWS rows · an equipment never split · one larger alone): only the
    group's rows are in memory, the made bars go on to the load's piece computation (`ingest_stream`) and the save is one, at
    the end — the old data set is the same until then (stopped · died: as it was). The kept rows file is carried as it was
    (copied to the staging place the load uses — never cut, never held in memory). The period: every load's range together."""
    import shutil
    import uuid

    import pyarrow.parquet as pq
    from barshape.dbsource import normalize, query

    from ..dbrows import drop_repeated
    p = store.registry.path(job.rebuild_of)
    src = p / "db_rows.parquet"
    info = json.loads((p / "dataset.json").read_text(encoding="utf-8"))
    ups = [u for u in info.get("uploads") or [] if u.get("source") == "db" and u.get("filter")]
    job.db.update(site=info.get("site"), tz=info.get("tz"), country=info.get("country"))
    names = list(pq.ParquetFile(src).schema_arrow.names)
    n_rows = pq.ParquetFile(src).metadata.num_rows
    counts = pq.read_table(src, columns=["equip_name"]).column("equip_name").to_pandas().value_counts(dropna=False)
    lost = int(counts[counts.index.isna()].sum()) if counts.index.isna().any() else 0
    counts = counts[~counts.index.isna()]
    groups, cur, n_cur = [], [], 0
    for eq, n in counts.sort_index().items():
        if cur and n_cur + int(n) > REBUILD_BATCH_ROWS:
            groups.append(cur)
            cur, n_cur = [], 0
        cur.append(eq)
        n_cur += int(n)
    if cur:
        groups.append(cur)
    if ups:
        t_from = min(datetime.fromisoformat(u["filter"]["from"]) for u in ups)
        t_to = max(datetime.fromisoformat(u["filter"]["to"]) for u in ups)
        boundary = ups[-1]["filter"].get("boundary", "time")
    else:
        t = pq.read_table(src, columns=["time"]).column("time").to_pandas()
        t_from, t_to, boundary = pd.Timestamp(t.min()).to_pydatetime(), pd.Timestamp(t.max()).to_pydatetime(), "time"
    job.db["filter"] = {"from": t_from.isoformat(sep=" "), "to": t_to.isoformat(sep=" "), "equips": [], "models": [], "boundary": boundary}
    f = query.Filter(t_from=t_from, t_to=t_to, equips=(), models=(), boundary=boundary)
    job.db["process_t0"], job.db["process_rows"] = time.perf_counter(), n_rows
    job.db["rebuild_t0"], job.db["rebuild_rows"] = time.time(), n_rows  # (U-204 차례 6: the actual time recorded at the end)
    job.enter("normalize", len(groups))
    raws: list = []
    rep: dict = {}
    dup: dict = {}
    for gi, eqs in enumerate(groups):
        if job.cancel:
            raise InterruptedError
        job.step(gi, current=f"설비 묶음 {gi + 1} / {len(groups)}")
        rows = pq.read_table(src, filters=[("equip_name", "in", list(eqs))]).to_pandas()
        work, d = drop_repeated(rows)
        r, rp = normalize.normalize(names, work, str(info.get("site") or "?"), f, tz=info.get("tz"))
        raws.extend(r)
        _merge_rep(rep, rp)
        _merge_rep(dup, d)
        del rows, work, r
        gc.collect()
    rep.update(dup)
    job.db["batches"] = {"groups": len(groups), "rows": n_rows, "largest": int(max((counts[list(g)].sum() for g in groups), default=0)), "no_equipment_rows": lost}
    stage = Path(store.settings.datasets_dir) / ".staging"
    stage.mkdir(parents=True, exist_ok=True)
    staged = stage / f"db_rows-{job.id}-{uuid.uuid4().hex[:6]}.parquet"
    shutil.copy2(src, staged)  # (the kept rows as they were — moved into the new folder at the one save)
    job.db["db_rows_file"] = str(staged)
    job.db["report"] = rep
    job.db["before"] = {"bars": info.get("n_bars"), "dup": dup}
    if lost:
        job.log("warn", f"설비 이름이 빈 행 {lost:,}개는 다시 만들 때 쓰지 않음")
    if rep.get("duplicate_rows"):
        job.log("warn", f"두 번 들어간 행 {rep['duplicate_rows']}개를 뺌(모두 같음 {rep.get('dup_a', 0)} · 측정값이 같고 다른 열만 다름 {rep.get('dup_b', 0)})")
    job.log("info", f"받은 행 {n_rows:,} 에서 다시(설비 묶음 {len(groups)} · 가장 큰 묶음 {job.db['batches']['largest']:,}행): 롤 {rep.get('rolls')} · bar {rep.get('bars')}")
    job.step(len(groups))
    return raws


def _spill_db_rows(job: Job) -> None:
    """The DB rows of the load (stitched into the dataset as db_rows.parquet) written to a staging file next to the
    datasets and dropped from memory (a site-scale day: ≈ 0.5 GB the computation does not need)."""
    df = job.db.get("db_rows")
    if df is None or not len(df):
        return
    import uuid
    stage = Path(store.settings.datasets_dir) / ".staging"
    stage.mkdir(parents=True, exist_ok=True)
    f = stage / f"db_rows-{job.id}-{uuid.uuid4().hex[:6]}.parquet"
    dataset._for_parquet(df).to_parquet(f, index=False)
    job.db["db_rows"] = None
    job.db["db_rows_file"] = str(f)


def file_source(job: Job) -> list[formats.RawFile]:
    """Stages upload → extract → parse of a file load."""
    # 1) upload — already received by the request handler
    job.enter("upload", len(job.uploads))
    job.step(len(job.uploads), current=f"{sum(u['size'] for u in job.uploads) / 1e6:.1f} MB")
    job.log("info", f"업로드 {len(job.uploads)}개 수신 ({sum(u['size'] for u in job.uploads) / 1e6:.1f} MB)")

    # 2) extract
    job.enter("extract", len(job.uploads))
    entries: list[tuple[str, bytes]] = []
    for i, up in enumerate(job.uploads, 1):
        name = up["name"]
        job.step(i - 1, current=name)
        data = Path(up["path"]).read_bytes()
        if formats.is_container(name):
            for member, blob, note in formats.walk_zip(data, f"{name}!/"):
                if blob is None:
                    lvl = "error" if note.startswith(("차단", "zip")) else "info"
                    job.log(lvl, note, member)
                    job.files.append(_file_row(member, "quarantined" if lvl == "error" else "ignored", note))
                else:
                    entries.append((member, blob))
        elif name.lower().endswith(".csv"):
            entries.append((name, data))
        else:
            job.log("info", "무시: csv/zip 아님", name)
            job.files.append(_file_row(name, "ignored", "csv/zip 아님"))
        job.step(i)
    job.log("info", f"csv {len(entries)}개")

    # 3) parse
    job.enter("parse", len(entries))
    raws: list[formats.RawFile] = []
    for i, (src, blob) in enumerate(entries, 1):
        job.step(i - 1, current=src)
        try:
            raw = formats.read_bytes(PurePosixPath(src).name, blob, source=src)
        except formats.QuarantineError as e:
            job.log("error", f"격리: {e}", src)
            job.files.append(_file_row(src, "quarantined", str(e)))
            continue
        for w in raw.warnings:
            job.log("warn", w, src)
        raws.append(raw)
        job.step(i)
    if any(f["status"] == "quarantined" for f in job.files):
        job.warn_stage()
    return raws


class _Beat:
    """검토 S7-70 §2 (현장 rc3 — '7) bar 지수 계산' 이 375 초 넘게 진행 0): while a step stays at 0 the line says what it is
    doing and for how long (the engine tells nothing before its first bar); no bar in 60 s — one line in the log. Only the
    words change (stage_n is never touched — the engine's own progress takes the line as soon as it moves)."""

    def __init__(self, job: "Job", every: float = 2.0, first_bar_s: float = 60.0):
        self.job, self.every, self.first_bar_s = job, every, first_bar_s
        self.what, self.t0, self.since = "", time.time(), time.time()
        self.warned, self.stop = False, threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)

    def doing(self, what: str) -> None:
        self.what, self.since = what, time.time()
        self._say()

    def _say(self) -> None:
        j = self.job
        with j.lock:
            if j.stage == "compute" and j.stage_n == 0 and self.what:  # (grouping has its own line — not touched)
                j.current = f"{self.what} · 경과 {int(time.time() - self.since)}초"

    def _run(self) -> None:
        while not self.stop.wait(self.every):
            self._say()
            j = self.job
            if not self.warned and j.stage == "compute" and j.stage_n == 0 and time.time() - self.t0 >= self.first_bar_s:
                self.warned = True
                nw = store.settings.n_workers
                j.log("warn", f"bar 지수 계산: {int(time.time() - self.t0)}초 동안 첫 bar 가 끝나지 않음 — 지금: {self.what or '-'}"
                              f" · 계산 일꾼 {nw if nw else '자동'}개 (작업 관리자에서 python 의 CPU · 메모리를 보세요)")

    def __enter__(self) -> "_Beat":
        self.th.start()
        return self

    def __exit__(self, *exc) -> None:
        self.stop.set()


def common(job: Job, raws: list[formats.RawFile], fmts: list[str], meta, reg, activate: bool = True) -> None:
    """Stages shared by every source: restart split → duplicates → indices → grouping → save → summary."""
    # 4) restart split / NG
    job.enter("segments", len(raws))
    n_ng = 0
    seg_info = {}
    for i, raw in enumerate(raws, 1):
        spec = formats.formats()[raw.fmt]
        segs = segments.split(raw, spec.get("restart_policy", "last_valid"), spec.get("min_segment_layers", 20))
        ng = [s for s in segs if s.status == "ng"]
        n_ng += len(ng)
        seg_info[raw.content_hash] = (len(segs), len(ng), "+".join(str(s.n_layers) for s in segs))
        if len(segs) > 1:
            job.log("ng", f"재시작 {len(segs) - 1}회 → {', '.join(s.label for s in segs)} ({seg_info[raw.content_hash][2]}층)",
                    raw.source)
        job.step(i, current=raw.source)

    # 5) dedup — per target dataset (one per format; formats never mix). The target is the dataset the
    # uploader is looking at (sent by the client) or a new one — never a server-wide "active" dataset.
    job.enter("dedup", len(fmts))
    targets = []
    for fmt in fmts:
        cand = [r for r in raws if r.fmt == fmt]
        base = None
        if job.dataset_id and not job.force_new:
            p = reg.path(job.dataset_id)
            if (p / "dataset.json").exists() and job.source == "db":
                job.step(0, current="추가 대상 데이터 세트의 bar 목록 읽는 중")  # (F11 (나): segments only — not the layers)
                base = _SegmentsOnly(p)
            else:
                base = dataset.load(p) if (p / "dataset.json").exists() else None
            if job.cancel:
                raise InterruptedError
            if base is not None and base.fmt != fmt:
                job.log("info", f"선택한 데이터셋 '{base.info['name']}' 은 형식이 {base.fmt} 라서 {fmt} 파일은 새 데이터셋으로")
                base = None
            elif base is not None and job.source == "db":
                # D0 decision 2 (11/7): another site / a file dataset / another engine is refused, never mixed
                _, why = merge_problems(job.dataset_id, job.db.get("site"))
                if why:
                    raise MergeRefused(f"'{base.info['name']}' 에 추가할 수 없습니다 — {'; '.join(why)}")
        if base is None and job.rebuild_of:  # (U-204: the same data set made again — its id · name · history; the folder replaced by save_keeping)
            old = json.loads((reg.path(job.rebuild_of) / "dataset.json").read_text(encoding="utf-8"))
            base = dataset.empty(old["name"], fmt, ds_id=job.rebuild_of)
            base.info["uploads"] = list(old.get("uploads") or [])
            for k in ("created",):
                if old.get(k):
                    base.info[k] = old[k]
            ro = reg.path(job.rebuild_of) / dataset.ROLLS_OVERRIDE  # (S7-188 §2-1: the user's roll split corrections go with it — the grouping applies them)
            if ro.exists():
                try:
                    base.rolls_override = json.loads(ro.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    job.log("warning", "롤 나눔 고침 파일을 읽지 못해 다시 만들기에 옮기지 못함 — 옛 파일은 그대로")
        if base is None:
            if job.source == "db":
                flt = job.db["filter"]
                default = f"{job.db['site']} {flt['from'][:10]}~{flt['to'][:10]}"
            else:
                default = f"{fmt}_{date.today().isoformat()}"
            name = job.new_dataset_name or default
            if job.new_dataset_name and len(fmts) > 1:
                name = f"{job.new_dataset_name}_{fmt}"
            base = dataset.empty(name, fmt)
            job.log("info", f"새 데이터셋 '{name}' ({fmt})")
        if job.source == "db":
            from barshape.dbsource import normalize as db_normalize
            from barshape.dbsource import stitch
            res = stitch.dedup_db(cand, base.segments, db_normalize.gap_minutes())
        else:
            res = dedup.dedup(cand, base.existing_files(), reg.hashes_elsewhere(base.info["id"]), job.overrides)
        # (FEEDBACK_1127 F11 (가): one line per kind, not one per file — the same range added again made tens of
        #  thousands of lines, each sent to the page, which drew them all; the file table keeps every row)
        for d in res.duplicates:
            job.files.append(_file_row(d["source"], "duplicate", f"같은 내용: {d['same_as']}"))
        for d in res.already_loaded:
            job.files.append(_file_row(d["source"], "already_loaded", f"데이터셋에 있음: {d['existing']}"))
        for kind, rows in (("중복 — 같은 내용은 하나만 사용", res.duplicates), ("이미 로드됨 (대상 데이터셋)", res.already_loaded)):
            if rows:
                eg = ", ".join(str(d["source"]) for d in rows[:3])
                job.log("dup", f"{kind} {len(rows):,}개 — 예: {eg}{' …' if len(rows) > 3 else ''}")
        for c in res.conflicts:
            job.log("warn", f"충돌 — 같은 identity 다른 내용 {len(c['options'])}개, 행 수 많은 쪽 채택", c["identity"])
        elsewhere: dict[str, int] = {}
        for d in res.also_in_other:
            for name in d["datasets"]:
                elsewhere[name] = elsewhere.get(name, 0) + 1
            job.files_elsewhere.append({"source": d["source"], "status": "also_in_other",
                                        "reason": f"다른 데이터셋에도 있음: {', '.join(d['datasets'])}"})
        for name, n in elsewhere.items():
            job.log("info", f"파일 {n}개가 다른 데이터셋 '{name}' 에도 있음 (그대로 로드)")
        accepted = {r.content_hash for r in res.accepted}
        for r in cand:
            job.raws[r.content_hash] = r
            if r.content_hash in accepted:
                n, ng, lay = seg_info[r.content_hash]
                job.files.append(_file_row(r.source, "loaded", "", r, segments=n, ng=ng, layers=lay))
            elif any(r.content_hash in {o["content_hash"] for o in c["options"]} for c in res.conflicts):
                job.files.append(_file_row(r.source, "conflict_dropped", "충돌: 다른 버전 채택", r))
        targets.append((base, res))
        n_upd = getattr(res, "n_updated", len(res.replace_hashes))
        job.merge = {"new": len(res.accepted) - n_upd, "updated": n_upd,
                     "skipped": len(res.already_loaded) + len(res.duplicates)}
        if base.info.get("files") and job.source == "db":
            have = set(base.segments["product"].astype(str)) if len(base.segments) else set()
            new_models = sorted({r.product for r in res.accepted} - have)
            if new_models:  # not blocked: one warning (lever arms may differ per model)
                job.log("warn", f"데이터셋에 없던 제품 모델 {len(new_models)}종 추가 — 레버 암이 다를 수 있어 제품 모델별로 보세요: "
                                f"{', '.join(new_models[:8])}{' …' if len(new_models) > 8 else ''}")
        if base.info.get("files"):
            job.log("info", f"추가 대상 '{base.info['name']}': 신규 {job.merge['new']} / 갱신 {n_upd} / "
                            f"중복 건너뜀 {job.merge['skipped']}")
        job.step(len(targets))
    if any(res.conflicts for _, res in targets):
        job.warn_stage()

    # 6) compute + 7) group (dataset.ingest reports both)
    total_new = sum(len(res.accepted) for _, res in targets)
    results = []
    job.enter("compute", 0)
    with _Beat(job) as beat:  # (검토 S7-70 §2: what it does while the count stays 0)
        for k, (base, res) in enumerate(targets):
            if isinstance(base, _SegmentsOnly):  # (F11 (나): read whole only to add to it; nothing new — its bar tables only)
                nothing = not res.accepted and not res.replace_hashes
                beat.doing(f"추가 대상 '{base.info.get('name')}' 읽는 중" + ("" if nothing else " (층 표 포함)"))
                base = dataset.load(base.path, lazy=nothing)
                targets[k] = (base, res)
                if job.cancel:
                    raise InterruptedError
            if not res.accepted and not res.replace_hashes:
                if base.info.get("files"):
                    results.append((base, res, base, False))
                continue

            def prog(i, n, label, _b=base):
                job.step(i, n, f"{_b.info['name']} · {label}")

            def stage(name):
                job.enter("group", 1)
                job.step(0, current="롤 추정 · 층수 일관성 · epoch · R1")

            beat.doing(f"{base.info['name']} · bar 나누기 · 계산 일꾼 {store.settings.n_workers or '자동'}개 띄우는 중 (첫 bar 가 끝나면 수가 오름)")
            if job.source == "db" and not base.info.get("files") and not res.replace_hashes and len(targets) == 1:
                # rc4 memory: a new DB dataset is computed in equipment pieces, each piece's layer tables written at
                # once (the day's layer tables are never held); the normalised files are released as they are done
                acc, res.accepted = res.accepted, [_Done(r.content_hash) for r in res.accepted]
                job.raws.clear()
                raws.clear()
                cand = None  # noqa: F841 — (the dedup loop's last list)
                spill = Path(store.settings.datasets_dir) / ".staging" / f"stream-{job.id}-{uuid.uuid4().hex[:6]}"
                job.db["spill_dir"] = str(spill)
                new = dataset.ingest_stream(base, acc, meta, spill, n_workers=store.settings.n_workers, progress=prog,
                                            stage=stage, cancelled=lambda: job.cancel)
                del acc
            else:
                new = dataset.ingest(base, res.accepted, meta, remove_hashes=res.replace_hashes,
                                     n_workers=store.settings.n_workers, progress=prog, stage=stage,
                                     cancelled=lambda: job.cancel)
            results.append((base, res, new, True))
    if job.stage == "compute":
        job.enter("group", 1)
    job.log("info", f"신규 파일 {total_new}개 계산")
    if job.source == "db":  # rc4 memory: the normalised files are in the new dataset now (no conflict choice for DB loads)
        job.raws.clear()
        raws.clear()
        cand = None  # noqa: F841 — (the dedup loop's last list)
        for _, res in targets:
            res.accepted = [r if isinstance(r, _Done) else _Done(r.content_hash) for r in res.accepted]

    # 8) save + activate + pre-aggregate
    job.enter("save", len(results))
    if job.cancel:
        raise InterruptedError
    job.saving = True  # from here the load completes (a cancel no longer applies: the dataset is being written)
    main_ds = None
    for i, (base, res, new, changed) in enumerate(results, 1):
        if changed:
            entry = {"at": job.uploaded_at, "n_files": len(job.uploads) if job.source == "file" else len(res.accepted),
                     "n_new": len(res.accepted), "source": job.source, **({"rebuild": True} if job.rebuild_of else {}),
                     **({"rule": (job.db.get("report") or {}).get("rule")} if job.source == "db" else {})}  # (the duplicate rule its rows went through — the check reads it)
            if job.rebuild_of and (job.db.get("batches") or {}).get("no_equipment_rows"):  # (S7-188 §3-12: rows with no equipment name — not used · counted)
                entry["no_equipment_rows"] = int(job.db["batches"]["no_equipment_rows"])
            if job.rebuild_of and new.rolls_override:  # (S7-188 §2-1: the roll split corrections carried — those whose bar is gone kept aside in the file · counted)
                from barshape.rolls import override_status
                st = override_status(new.bar_features, new.rolls_override)
                gone = sum(1 for x in st if x["reason"] == "데이터에 없음")
                entry["rolls_override"] = {"n": len(st), "not_carried": gone}
                job.log("info" if not gone else "warning", f"롤 나눔 고침 {len(st)} 개 옮김" + (f" — {gone} 개는 다시 만든 bar 에 자리가 없어 옮기지 못함(고침은 파일에 남음)" if gone else ""))
            if job.source != "db" and job.db.get("file_site"):  # (rc9 · 8단계 걸음 0 §2-2: a file load's site — where its data came from)
                new.info.update(site=job.db["file_site"], tz=job.db.get("tz"), country=job.db.get("country"))
            if job.source == "db":
                new.info.update(source="db", site=job.db["site"], tz=job.db.get("tz"), country=job.db.get("country"))
                dataset.mark_reload(new)
                if job.db.get("db_rows_file"):
                    new.db_rows, new.db_rows_file = new.db_rows.iloc[0:0], job.db.pop("db_rows_file")
                else:
                    new.db_rows = job.db.get("db_rows", new.db_rows)
                # 마진율 재현 per segment (the analysis core's values next to the DB's, after the restart split)
                fresh = set(new.bar_features.uid) - set(base.bar_features.uid) if len(base.bar_features) else set(new.bar_features.uid)
                # (U-133 · NOTE_1125d §9.4: a dummy bar's site MARGIN · GRADE count its dummy layers — left out of the match, said)
                uids, n_dummy = margin_uids(fresh, new.bar_features)
                mg = new.spill_margin if new.spill_dir is not None else (dataset.margin_summary(new, uids or None) if uids or not fresh else None)
                if mg is not None and n_dummy and new.spill_dir is None:
                    mg = {**mg, "dummy_bars_out": n_dummy}
                # (review S5-11 (가): a new DB data set's 마진율 재현 is made inside dataset.py (not edited) — the dummy bars are in it, said)
                n_mixed = margin_uids(fresh, new.bar_features)[1] if new.spill_dir is not None else 0
                (job.db.setdefault("report", {}))["margin"] = mg
                if mg:
                    job.log("info", margin_line(mg, n_dummy if new.spill_dir is None else 0, n_mixed))
                # (U-133 · review S5-11 조건 2: this load split the dummy layers off — a data set without it, reaching past
                #  2026-11-25, is told to load those bars again; whether the column was read, so n 0 is known from n missing)
                entry.update(filter=job.db["filter"], rows=(job.db.get("preview") or {}).get("rows"), dummy_split=DUMMY_SPLIT,
                             additional_datum=bool((job.db.get("report") or {}).get("additional_datum_read")))
                if job.db.get("margin_detail_columns") is not None:
                    new.info["margin_detail_columns"] = job.db["margin_detail_columns"]
            else:
                new.info.setdefault("source", "file")
            new.info.setdefault("uploads", []).append(entry)
            save_keeping(new, reg.root)
        main_ds = new
        job.step(i, current=new.info["name"])
    job.db.pop("db_rows", None)  # saved with the dataset; not kept in the job
    if job.source == "db" and job.db.get("process_t0"):
        from .. import site_stats
        site_stats.record_process(job.db["site"], job.db.get("process_rows", 0), time.perf_counter() - job.db.pop("process_t0"))
    if main_ds is not None and main_ds.info.get("files"):
        if (reg.path(main_ds.info["id"]) / "dataset.json").exists():
            if not job.rebuild_of:  # (a data set made again does not become the first-visit default)
                reg.activate(main_ds.info["id"])  # first-visit default = the dataset loaded last
        # no pre-aggregation of every equipment (PLAN P0: 76 s of a site-scale day, competing with the
        # first screens for the GIL): the screens read the summary tables, made now in a worker process (화면 준비)
        job.enter("prepare", 1)
        from .. import summary  # noqa: PLC0415
        p = reg.path(main_ds.info["id"])
        job.db["main_ds"] = main_ds.info["id"]
        if not activate and (p / "dataset.json").exists():  # in the load's own process: the server makes the tables
            took = None  # after this process ends (rc4 memory: never the load's tables and the dataset read again at once)
        else:
            # PLAN P2: the server keeps the bar tables only — the layer tables stay on disk (storage 3, just saved)
            v = store.activate(dataset.load(p, lazy=True) if (p / "dataset.json").exists() else main_ds)
            took = summary.ensure(v, p)
        if took is not None:
            job.log("info", f"화면 준비(요약 표) {took:.1f}초 — 로드 완료 후 화면이 바로 열림")
        job.step(1)
        if activate and ON_LOADED is not None and not job.db.get("from_align"):  # (U-201 ②: the phenomena labels of the new · changed rolls, in the background; the align job makes them itself — once)
            try:
                ON_LOADED(main_ds.info["id"])
            except Exception as e:  # noqa: BLE001 — the load is done whatever this does
                _log.warning("phenomena labels not started: %r", e)
                job.log("warning", f"현상 표지 미리 셈을 시작하지 못함 — {type(e).__name__}")

    # 9) summary
    job.enter("done", 1)
    job.summary = summarize(job, results, n_ng)
    if main_ds is not None:
        record_load(reg.path(main_ds.info["id"]), job)
    job.step(1)


class _SegmentsOnly:
    """FEEDBACK_1127 F11 (나): the data set a DB load is added to, as the duplicate check needs it — its record and its
    segments table only (rc2 read the whole data set — 3.46 GB in the field — before the check, with no step and no
    cancel; the page then stood still). The whole data set is read only when there is something to add."""

    def __init__(self, path: Path):
        import json as _json

        import pandas as _pd
        self.path = path
        self.info = _json.loads((path / "dataset.json").read_text(encoding="utf-8"))
        self.fmt = self.info.get("format")
        f = path / "segments.parquet"
        self.segments = _pd.read_parquet(f) if f.exists() else _pd.DataFrame(columns=["uid", "product", "content_hash"])


class _Done:
    """What is kept of an accepted raw file once computed (its identity)."""
    __slots__ = ("content_hash",)

    def __init__(self, h: str) -> None:
        self.content_hash = h


LOADS_KEPT = 50  # per dataset, in <dataset>/loads.json


def load_record(job: Job) -> dict:
    """A finished load in a few fields (① 최근 로드): what came in, how long it took, its warnings."""
    s = job.summary
    warns = [x["msg"] for x in job.logs if x["level"] == "warn"]
    return {"job_id": job.id, "uploaded_at": job.uploaded_at, "finished_at": datetime.now().isoformat(timespec="seconds"),
            "dataset_id": s.get("dataset_id"), "dataset_name": (s.get("datasets") or [{}])[-1].get("name"),
            "source": job.source, "site": job.db.get("site"), "filter": job.db.get("filter"),
            "merge": s.get("merge"), "elapsed_s": s.get("elapsed_s"), "split": s.get("split"),
            "n_valid_bars": s.get("n_valid_bars"), "n_ng_segments": s.get("n_ng_segments"),
            "n_layer_mismatch": s.get("n_layer_mismatch"), "n_duplicates": s.get("n_duplicates"),
            "n_already_loaded": s.get("n_already_loaded"), "n_equipments": len({t["equip_id"] for t in s.get("equip_products", [])}),
            "margin_check": s.get("margin_check"), "cache": s.get("cache"), "waits": s.get("waits"),
            "n_warnings": len(warns), "warnings": warns[:30], "peak_mb": _peak_mb()}


def _peak_mb():
    """The peak memory of the process that ran the load (its own process: the load's peak; analysis 통계)."""
    from ..ops import peak_mb  # noqa: PLC0415
    return peak_mb()


def record_load(ds_dir, job: Job) -> None:
    """Append this load to <dataset>/loads.json (the last LOADS_KEPT); a failure never fails the load."""
    dm = None
    try:  # (검토 S8-13a §2-3 · S8-13b §2-3: the equipments with layer values and no displacement table — said in the load's report)
        from ..store import disp_missing  # noqa: PLC0415
        dm = disp_missing(ds_dir)
        if dm["nousable"]:
            job.log("warn", f"쓸 수 있는 bar 가 없는 설비 {len(dm['nousable'])} — 층 변위 표를 만들지 않음(자료를 잃은 것 아님): "
                            + ", ".join(x["eq"] for x in dm["nousable"][:8]) + (" …" if len(dm["nousable"]) > 8 else ""))
        if dm["n"]:
            job.log("warn", f"층 값은 있는데 층 변위 표가 없는 설비 {dm['n']}: " + ", ".join(dm["eqs"][:8]) + (" …" if dm["n"] > 8 else "") + " — 설비 지도 위 [다시 셈 ▸]")
    except Exception:  # noqa: BLE001 — never fails the load
        dm = None
    try:
        f = ds_dir / "loads.json"
        old = json.loads(f.read_text(encoding="utf-8")) if f.exists() else []
        rec = load_record(job)
        if dm is not None:
            rec["disp_nousable"], rec["disp_lost"] = len(dm["nousable"]), dm["n"]
        f.write_text(json.dumps([*old, rec][-LOADS_KEPT:], ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    except Exception as e:  # noqa: BLE001
        job.log("warn", f"최근 로드 기록 실패: {type(e).__name__}")


def _affected(results) -> list[str] | None:
    """Equipments a merge touched (new or replaced bars); None = a new dataset (all)."""
    eqs: set[str] = set()
    for base, res, _, changed in results:
        if not base.info.get("files"):
            return None
        if changed:
            eqs |= {r.equip for r in res.accepted}
    return sorted(eqs)


def fp_varies_text(t: dict) -> str:
    """'EQ010·M051 (FP1~FP5)' — the channels seen across the files of one equipment · model."""
    fp = t["active_fp"]
    nums = [int(x[2:]) for x in fp if x[:2] == "FP" and x[2:].isdigit()]
    rng = f"FP{nums[0]}~FP{nums[-1]}" if nums and len(nums) == len(fp) and nums == list(range(nums[0], nums[-1] + 1)) \
        else ",".join(fp)
    return f"{t['equip_id']}·{t['product']} ({rng})"


def summarize(job: Job, results, n_ng: int) -> dict:
    st = {}
    for f in job.files:
        st[f["status"]] = st.get(f["status"], 0) + 1
    tables, conflicts, datasets_ = [], [], []
    loaded_hashes = {h for _, res, _, _ in results for h in (r.content_hash for r in res.accepted)}
    for base, res, new, _ in results:
        bf = new.bar_features
        datasets_.append({"id": new.info["id"], "name": new.info["name"], "format": new.fmt,
                          "n_bars": new.info.get("n_bars", 0), "period": new.info.get("period")})
        for c in res.conflicts:
            conflicts.append({**c, "dataset_id": new.info["id"]})
        if bf is None or bf.empty:
            continue
        for (eq, product), g in bf.groupby(["equip_id", "product"]):
            valid = g[g.status == "valid"]
            st_t = valid.start_time.dropna()
            tables.append({
                "dataset": new.info["name"], "equip_id": eq, "product": product, "n_bars": int(len(valid)),
                "n_ng": int((g.status == "ng").sum()), "n_layer_mismatch": int(g.layer_mismatch.sum()),
                "period": [str(st_t.min()), str(st_t.max())] if len(st_t) else None,
                "active_fp": sorted({a for s in g.active_fp.dropna() for a in s.split(",") if a}),
                "active_fp_varies": bool(g.active_fp.nunique() > 1),
                "ref_layers": sorted({int(x) for x in g.ref_layers.dropna()}),
                "nominal": sorted(set(g.nominal.dropna())),
                "nominal_default": bool(g.nominal_default.fillna(False).any()),
                "n_rolls": int(g.roll_id.nunique()), "rolls_estimated": bool(g.roll_estimated.any()),
                "n_epochs": int(g.epoch_id.nunique()),
            })
    new_bf = [new.bar_features[new.bar_features.content_hash.isin(loaded_hashes)]
              for _, _, new, _ in results if new.bar_features is not None and not new.bar_features.empty]
    import pandas as pd
    nb = pd.concat(new_bf) if new_bf else None
    varies = [t for t in tables if t["active_fp_varies"]]
    if varies:  # one line for all of them (14 equipment · model pairs in an hour of the site-scale seed)
        job.log("warn", f"파일마다 활성 FP 채널이 다른 설비·제품 모델 {len(varies)}쌍 — 표의 '(파일마다 다름)' 참고: "
                        f"{', '.join(fp_varies_text(t) for t in varies[:6])}{' …' if len(varies) > 6 else ''}")
    defaults = sorted({t["product"] for t in tables if t["nominal_default"]})
    if defaults:  # one line for all of them (91 models at 부산)
        _log.info("pattern_nominal/default.json used for %d models: %s", len(defaults), ", ".join(defaults))
        job.log("warn", f"기본 설계값 사용 제품 모델 {len(defaults)}종 — 그 제품 모델의 설계값이 서버에 없음: "
                        f"{', '.join(defaults[:8])}{' …' if len(defaults) > 8 else ''}")
    main = datasets_[-1]["id"] if datasets_ else None
    return {
        "uploaded_at": job.uploaded_at, "dataset_id": main, "merge": dict(job.merge) or None,
        "margin_check": (job.db.get("report") or {}).get("margin") if job.source == "db" else None,
        "cache": job.db.get("cache") if job.source == "db" else None,
        "waits": job.waits.summary() if job.waits is not None else None,  # E5a: 대기 n회 · 총 n초 · 주된 원인
        "elapsed_s": round(time.time() - job.started, 2), "split": job.split(),
        "files": st,
        "n_valid_bars": int((nb.status == "valid").sum()) if nb is not None else 0,
        "n_ng_segments": int((nb.status == "ng").sum()) if nb is not None else 0,
        "n_layer_mismatch": int(nb.layer_mismatch.sum()) if nb is not None else 0,
        "n_quarantined": st.get("quarantined", 0), "n_duplicates": st.get("duplicate", 0),
        "n_already_loaded": st.get("already_loaded", 0), "n_conflicts": len(conflicts),
        "also_in_other": job.files_elsewhere,
        "datasets": datasets_, "equip_products": tables, "conflicts": conflicts,
        "quarantined": [f for f in job.files if f["status"] == "quarantined"],
        "duplicates": [f for f in job.files if f["status"] in ("duplicate", "already_loaded")],
        "ignored": [f for f in job.files if f["status"] == "ignored"],
    }


def resolve(job: Job, choices: dict[str, str]) -> dict:
    """Apply user conflict choices {identity: content_hash} to the dataset the job loaded into."""
    meta = store.load_meta()
    reg = store.registry
    changed = 0
    for c in job.summary.get("conflicts", []):
        want = choices.get(c["identity"])
        if not want or want == c["chosen"]:
            continue
        data = dataset.load(reg.path(c["dataset_id"]))
        present = {f["content_hash"] for f in data.info["files"]}
        add = [job.raws[want]] if want not in present and want in job.raws else []
        remove = {o["content_hash"] for o in c["options"] if o["content_hash"] != want and o["content_hash"] in present}
        new = dataset.ingest(data, add, meta, remove_hashes=remove, n_workers=store.settings.n_workers)
        save_keeping(new, reg.root)
        if new.info["id"] in store.views:
            from .. import summary  # noqa: PLC0415
            p = reg.path(new.info["id"])
            summary.ensure(store.put(dataset.load(p, lazy=True)), p)
        c["chosen"] = want
        changed += 1
        job.log("info", f"충돌 해결: {c['identity']} → {want[:10]}")
    return {"changed": changed, "conflicts": job.summary.get("conflicts", [])}


def report_csv(job: Job) -> str:
    buf = _io.StringIO()
    cols = ["source", "status", "reason", "format", "equip", "product", "bar", "segments", "ng", "layers",
            "encoding", "active_fp"]
    w = csv.DictWriter(buf, fieldnames=cols, extrasaction="ignore")
    w.writeheader()
    for f in job.files:
        w.writerow(f)
    return buf.getvalue()


def report_json(job: Job) -> str:
    return json.dumps({"job_id": job.id, "summary": job.summary, "files": job.files, "logs": job.logs},
                      ensure_ascii=False, indent=1, default=str)


DUMMY_SPLIT = 1  # (U-133: the receiving code's version that splits the dummy layers off — a DB load writes it in its upload entry)
DUMMY_FROM = "2026-11-25"  # (the site writes ADDITIONAL_DATUM from this day — a load reaching it before the split mixed them in)


def dummy_reload(d: dict) -> bool:
    """U-133 (review S5-11 조건 2): a data set loaded from the DB, one of its loads reaching 2026-11-25 or later, made before the
    receiving code split the dummy layers off — those bars carry their dummies (the receiving code is outside the engine key:
    opening it again does not recompute them). Load those bars again."""
    ups = list(d.get("uploads", []) or [])
    last = max((i for i, u in enumerate(ups) if u.get("rebuild")), default=-1)  # (U-204: a rebuild made every earlier load's rows again with today's split)
    for u in ups[last + 1:]:
        if u.get("source") == "db" and not u.get("dummy_split") and str((u.get("filter") or {}).get("to") or "") >= DUMMY_FROM:
            return True
    return False


def dummy_estimated_line(k: int, rows: int, unconfirmed: int) -> str:
    """U-135 (review S5-30 §4): bars without a dummy record whose dummy layers were found from the FP and split off."""
    return (f"더미(추정): 기록이 없는 bar {k:,}개에서 더미 층 {rows:,}개를 FP 로 찾아 가름"
            + (f" · 찾았으나 확인되지 않아 두지 않은 bar {unconfirmed:,}개" if unconfirmed else ""))


def dummy_unknown_line(k: int) -> str:
    """U-133 (review S5-13 §3): bars whose ADDITIONAL_DATUM is empty on every row (written before the site recorded it)."""
    return f"더미 기록이 없는 bar {k}개(기록 앞의 자료) — 더미 층이 섞였을 수 있음"


def margin_line(mg: dict, n_out: int = 0, n_mixed: int = 0) -> str:
    """The load's 마진율 재현 line — with the dummy bars left out (n_out — a load added to a data set) or mixed in (n_mixed — a new
    DB data set: computed in equipment pieces, its summary made inside dataset.py, which is not edited)."""
    return (f"마진율 재현(표준 공식, 세그먼트 단위): 오차 중앙값 {mg['median_pp']} %p · p95 {mg['p95_pp']} %p"
            + (f" · GRADE 일치율 {mg['grade_match'] * 100:.1f}%" if mg.get("grade_match") is not None else "")
            + (f" · 더미 bar {n_out}개는 현장 값이 더미를 넣고 세어 맞춤에서 뺌" if n_out else "")
            + (f" · 더미 bar {n_mixed}개가 맞춤에 섞임(현장 값이 더미를 넣고 셈)" if n_mixed else ""))


def margin_uids(fresh: set, bf: pd.DataFrame) -> tuple[list[str], int]:
    """U-133 (NOTE_1125d §9.4): the bars the 마진율 재현 weighs — the fresh ones less the dummy bars (their site MARGIN ·
    GRADE count the dummy layers: another range than ours, not an error) — and how many were left out."""
    if "src" not in getattr(bf, "columns", ()) or not fresh:
        return sorted(fresh), 0
    dummies = {str(u) for u, src in zip(bf["uid"], bf["src"]) if u in fresh and layer_name.dummy_of(src) > 0}
    return sorted(fresh - dummies), len(dummies)

