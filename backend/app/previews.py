"""Previews as small background jobs (not queued behind loads): stages DB 연결 → 행 수 집계 → 설비·롤 목록 (≈) →
PK 범위 계산 → 예상 시간 계산 → 롤 수 확인 (exact), with a progress bar and [취소].

The result is usable after 예상 시간 계산 (rows, MB, rolls ≈ n, equipments, expected load time); the exact
roll count follows. Cancel (E4, dbsource.cancel) stops the running statement at once (driver cancel, then
the socket after FORCE_S) and ends the job within ABANDON_S; the connection of a cancelled preview is
dropped, never pooled again.
"""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field

from barshape.dbsource import errors, pool, query
from barshape.dbsource.cancel import CancelToken

from . import rowcache, site_stats

KEEP = 50  # finished previews kept for polling
# the job's stages: getting a connection first (a login, or up to login_timeout against a dead server), then the queries
STAGES = [("connect", "DB 연결"), *query.PREVIEW_STAGES]


@dataclass
class PreviewJob:
    id: str
    site_id: str
    filter: query.Filter
    status: str = "running"  # running | cancelling | done | failed | cancelled
    stage: str = "connect"
    stage_t: dict = field(default_factory=dict)  # stage → start (perf_counter)
    done_stages: dict = field(default_factory=dict)  # stage → seconds
    started: float = field(default_factory=time.perf_counter)
    result: dict | None = None
    error_info: dict | None = None
    token: CancelToken = field(default_factory=CancelToken)
    cancel_s: float | None = None
    done_event: threading.Event = field(default_factory=threading.Event)
    conn: object = None
    lock: threading.Lock = field(default_factory=threading.Lock)

    @property
    def cancel(self) -> bool:
        return self.token()

    def finish_cancelled(self) -> None:
        with self.lock:
            if self.status in ("cancelled", "done", "failed"):
                return
            self.cancel_s = round(time.time() - (self.token.requested_at or time.time()), 1)
            self.status = "cancelled"

    def snapshot(self) -> dict:
        with self.lock:
            now = time.perf_counter()
            stages = []
            for key, title in STAGES:
                if key in self.done_stages:
                    st, el = "done", self.done_stages[key]
                elif key == self.stage and self.status == "running":
                    st, el = "running", now - self.stage_t.get(key, now)
                else:
                    st, el = "pending", None
                stages.append({"key": key, "title": title, "state": st, "elapsed_s": None if el is None else round(el, 2)})
            n_done = sum(s["state"] == "done" for s in stages)
            days = (self.filter.t_to - self.filter.t_from).total_seconds() / 86400
            return {"job_id": self.id, "status": self.status, "stage": self.stage, "stages": stages,
                    "progress": 1.0 if self.status == "done" else round(n_done / len(stages), 3),
                    "elapsed_s": round(now - self.started, 2), "result": self.result, "error_info": self.error_info,
                    "cancel": None if self.token.requested_at is None else {
                        "elapsed_s": round(time.time() - self.token.requested_at, 1), "cancel_s": self.cancel_s,
                        "forced": self.token.forced, "waiting_for": "DB 조회를 멈추는 중" if self.status == "cancelling" else None},
                    "long": days > 1, "note": "하루를 넘는 범위 — 오래 걸릴 수 있음" if days > 1 else None}


class Previews:
    def __init__(self):
        self.jobs: dict[str, PreviewJob] = {}
        self.lock = threading.Lock()

    def start(self, site, f: query.Filter, ds_path=None) -> PreviewJob:
        job = PreviewJob(uuid.uuid4().hex[:12], site.id, f)
        job.ds_path = ds_path  # E6: the dataset a load would add to (what it already holds)
        with self.lock:
            self.jobs[job.id] = job
            for old in list(self.jobs)[:-KEEP]:
                if self.jobs[old].status != "running":
                    self.jobs.pop(old)
        threading.Thread(target=self._run, args=(job, site), daemon=True).start()
        return job

    def get(self, job_id: str) -> PreviewJob | None:
        return self.jobs.get(job_id)

    def cancel(self, job_id: str) -> PreviewJob | None:
        job = self.jobs.get(job_id)
        if job is None:
            return None
        with job.lock:
            if job.status != "running":
                return job
            job.status = "cancelling"
        # (S7-31a: the driver's cancel outside the job's lock — it may wait on a DB that does not answer, and the
        #  snapshot · its async route must never wait for it)
        job.token.cancel()  # driver cancel of the running statement (dbsource.cancel)
        threading.Thread(target=self._watch, args=(job,), daemon=True).start()
        return job

    def _watch(self, job: PreviewJob) -> None:
        from .jobs import JobManager
        if not job.done_event.wait(JobManager.FORCE_S):
            job.token.force()
            job.done_event.wait(JobManager.ABANDON_S - JobManager.FORCE_S)
        job.finish_cancelled()

    def _run(self, job: PreviewJob, site) -> None:
        try:
            self._run_body(job, site)
        finally:
            job.done_event.set()

    def _run_body(self, job: PreviewJob, site) -> None:
        sp = pool.for_site(site.id, site.target)
        t0 = time.perf_counter()
        with job.lock:
            job.stage_t["connect"] = t0

        def on_stage(key, pv):
            with job.lock:
                if job.stage in job.stage_t and job.stage not in job.done_stages:
                    job.done_stages[job.stage] = time.perf_counter() - job.stage_t[job.stage]
                if key == "estimate" or key == "done":
                    agg = sum(pv.timings.values())
                    est = site_stats.estimate(site, pv.rows, agg, sp.login_ms, (pv.cache or {}).get("db_rows"), (pv.cache or {}).get("cache_rows"))
                    from .ops import load_guard  # noqa: PLC0415
                    from .ops import dataset_rows  # noqa: PLC0415
                    add = dataset_rows(job.ds_path) if job.ds_path else 0  # (F9 (가): adding brings the data set's rows into memory)
                    job.result = {**pv.public(), "estimate": est, "warn_rows": site.warn_rows,
                                  "over_warn": pv.rows > site.warn_rows, "memory": load_guard(pv.rows, add)}  # O7
                if key != "done":
                    job.stage, job.stage_t[key] = key, time.perf_counter()

        try:
            try:
                ctx = sp.connection()
                c = ctx.__enter__()
            except Exception as e:  # noqa: BLE001
                from barshape.dbsource import conn as dbconn
                raise errors.classify(e, "DB 연결", t0, reachable=dbconn.reachable(site.target)) from None
            job.conn = c
            failed: BaseException | None = None
            try:
                from barshape.dbsource import timing
                made_site = timing.site_now(site.tz)
                pv = rowcache.preview(pool.TimedCursor(c.cursor(), sp), site, job.filter, on_stage=on_stage, cancelled=job.token)
                from . import plans  # E6: kept 30 min as the load's 조회 계획
                pid = plans.plans.put(site, job.filter, pv, made_site)
                reuse = plans.reuse_info(site, job.filter, pv, getattr(job, "ds_path", None), sp.login_ms)
                with job.lock:
                    if job.result is not None:
                        job.result = {**job.result, "plan_id": pid, "reuse": reuse}
            except BaseException as e:  # noqa: BLE001
                failed = e
            finally:
                job.conn = None
                if failed is not None or job.cancel:
                    ctx.__exit__(RuntimeError, RuntimeError("dropped"), None)  # never pooled again
                else:
                    ctx.__exit__(None, None, None)
            if job.cancel:
                job.finish_cancelled()
                return
            if failed is not None:
                raise failed
            with job.lock:
                if job.status != "running":  # cancelled meanwhile: the watchdog's answer stands
                    return
                job.status = "done"
                if job.stage in job.stage_t and job.stage not in job.done_stages:
                    job.done_stages[job.stage] = time.perf_counter() - job.stage_t[job.stage]
        except InterruptedError:
            job.finish_cancelled()
        except Exception as e:  # noqa: BLE001
            if job.cancel:
                job.finish_cancelled()
                return
            title = dict(STAGES).get(job.stage, job.stage)
            err = errors.classify(e, f"미리보기 · {title}", t0)
            errors.record(err, job.id)
            job.error_info = err.body(job.id)
            with job.lock:
                if job.status == "running":
                    job.status = "failed"


previews = Previews()
