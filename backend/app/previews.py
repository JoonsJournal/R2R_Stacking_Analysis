"""Previews as small background jobs (not queued behind loads): stages DB 연결 → 행 수 집계 → 설비·롤 목록 (≈) →
PK 범위 계산 → 예상 시간 계산 → 롤 수 확인 (exact), with a progress bar and [취소].

The result is usable after 예상 시간 계산 (rows, MB, rolls ≈ n, equipments, expected load time); the exact
roll count follows. Cancel sets a flag checked between statements and asks the driver to cancel the
running statement; the connection of a cancelled preview is dropped, never pooled again.
"""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field

from barshape.dbsource import errors, pool, query

from . import rowcache, site_stats

KEEP = 50  # finished previews kept for polling
# the job's stages: getting a connection first (a login, or up to login_timeout against a dead server), then the queries
STAGES = [("connect", "DB 연결"), *query.PREVIEW_STAGES]


@dataclass
class PreviewJob:
    id: str
    site_id: str
    filter: query.Filter
    status: str = "running"  # running | done | failed | cancelled
    stage: str = "connect"
    stage_t: dict = field(default_factory=dict)  # stage → start (perf_counter)
    done_stages: dict = field(default_factory=dict)  # stage → seconds
    started: float = field(default_factory=time.perf_counter)
    result: dict | None = None
    error_info: dict | None = None
    cancel: bool = False
    conn: object = None
    lock: threading.Lock = field(default_factory=threading.Lock)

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
                    "long": days > 1, "note": "하루를 넘는 범위 — 오래 걸릴 수 있음" if days > 1 else None}


class Previews:
    def __init__(self):
        self.jobs: dict[str, PreviewJob] = {}
        self.lock = threading.Lock()

    def start(self, site, f: query.Filter) -> PreviewJob:
        job = PreviewJob(uuid.uuid4().hex[:12], site.id, f)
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
        job.cancel = True
        c = job.conn
        try:  # ask the server to stop the running statement (pymssql: _conn.cancel(); python-tds: cancel())
            (getattr(getattr(c, "_conn", None), "cancel", None) or getattr(c, "cancel", None) or (lambda: None))()
        except Exception:  # noqa: BLE001 — the flag still stops it at the next statement
            pass
        return job

    def _run(self, job: PreviewJob, site) -> None:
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
                    est = site_stats.estimate(site, pv.rows, agg, sp.login_ms, (pv.cache or {}).get("db_rows"))
                    job.result = {**pv.public(), "estimate": est, "warn_rows": site.warn_rows,
                                  "over_warn": pv.rows > site.warn_rows}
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
                rowcache.preview(pool.TimedCursor(c.cursor(), sp), site, job.filter, on_stage=on_stage, cancelled=lambda: job.cancel)
            except BaseException as e:  # noqa: BLE001
                failed = e
            finally:
                job.conn = None
                if failed is not None or job.cancel:
                    ctx.__exit__(RuntimeError, RuntimeError("dropped"), None)  # never pooled again
                else:
                    ctx.__exit__(None, None, None)
            if job.cancel:
                job.status = "cancelled"
                return
            if failed is not None:
                raise failed
            with job.lock:
                job.status = "done"
                if job.stage in job.stage_t and job.stage not in job.done_stages:
                    job.done_stages[job.stage] = time.perf_counter() - job.stage_t[job.stage]
        except InterruptedError:
            job.status = "cancelled"
        except Exception as e:  # noqa: BLE001
            if job.cancel:
                job.status = "cancelled"
                return
            title = dict(STAGES).get(job.stage, job.stage)
            err = errors.classify(e, f"미리보기 · {title}", t0)
            errors.record(err, job.id)
            job.error_info = err.body(job.id)
            job.status = "failed"


previews = Previews()
