"""RC8 묶음 C (RC8_REVIEW 1.5 · E1 ~ E4): the long calculations as server jobs — the stages, the step within the stage
(n of total), the time gone and the time left, and a cancel that stops the work on the server.

A job runs in its own thread with the request's dataset (store view). The same question asked again (the screen came back,
another window asks) finds the running job — leaving a screen does not stop it (회사 A2). A cancel is seen between the
steps (between rolls, between sheets): the engine's own calculation of one roll is not cut (barshape stays as it is), so a
cancel lands within one roll's time. A finished job is kept for KEEP_S seconds (its answer is in the calculation memos;
an xlsx job keeps its file).
"""
from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Callable

KEEP_S = 600


class Cancelled(Exception):
    """The person cancelled: the job stops at the next step."""


@dataclass
class CJob:
    id: str
    kind: str
    key: str
    stages: list[tuple[str, str]]  # (key, words) in order
    weights: list[float] | None = None  # (each stage's share of the work — the time left; equal when not given)
    status: str = "running"  # running · done · failed · cancelled
    stage: str = ""
    n: int = 0
    total: int = 0
    note: str = ""  # what is being done now (a roll's name …)
    started: float = field(default_factory=time.time)
    finished: float | None = None
    stage_t0: dict[str, float] = field(default_factory=dict)
    stage_s: dict[str, float] = field(default_factory=dict)
    error: str | None = None
    file: tuple[bytes, str, str] | None = None  # (body, media type, file name) — an xlsx job
    result: dict | None = None  # (small counts for the screen — [더 계산]'s made · failed)
    cancel_ev: threading.Event = field(default_factory=threading.Event)

    def enter(self, stage: str, total: int = 0) -> None:
        now = time.time()
        if self.stage and self.stage not in self.stage_s:
            self.stage_s[self.stage] = now - self.stage_t0.get(self.stage, now)
        self.stage, self.n, self.total, self.note = stage, 0, total, ""
        self.stage_t0[stage] = now

    def step(self, n: int, note: str = "") -> None:
        self.n, self.note = n, note or self.note
        self.check()

    def check(self) -> None:
        if self.cancel_ev.is_set():
            raise Cancelled()

    def fraction(self) -> float:
        keys = [k for k, _ in self.stages]
        if self.status == "done":
            return 1.0
        if self.stage not in keys:
            return 0.0
        i = keys.index(self.stage)
        w = self.weights if self.weights and len(self.weights) == len(keys) else [1.0] * len(keys)
        within = self.n / self.total if self.total else 0.0
        return (sum(w[:i]) + w[i] * within) / sum(w)

    def snapshot(self) -> dict:
        now = self.finished or time.time()
        elapsed = now - self.started
        p = self.fraction()
        keys = [k for k, _ in self.stages]
        cur = keys.index(self.stage) if self.stage in keys else -1
        eta = elapsed / p * (1 - p) if self.status == "running" and 0.02 < p < 1 else None
        return {
            "job_id": self.id, "kind": self.kind, "status": self.status, "stage": self.stage,
            "stages": [{"key": k, "label": lab, "state": ("done" if i < cur or self.status == "done" else "running" if i == cur and self.status == "running" else "waiting"),
                        "n": self.n if k == self.stage else None, "total": self.total if k == self.stage else None,
                        "s": round(self.stage_s.get(k, (now - self.stage_t0[k]) if k in self.stage_t0 else 0.0), 1)}
                       for i, (k, lab) in enumerate(self.stages)],
            "n": self.n, "total": self.total, "note": self.note, "fraction": round(p, 3),
            "elapsed_s": round(elapsed, 1), "eta_s": None if eta is None else round(eta, 1), "error": self.error,
            "has_file": self.file is not None, "result": self.result,
        }


_jobs: dict[str, CJob] = {}
_by_key: dict[str, str] = {}
_lock = threading.Lock()


def _forget_old() -> None:
    now = time.time()
    for jid in [j for j, x in _jobs.items() if x.finished and now - x.finished > KEEP_S]:
        x = _jobs.pop(jid)
        if _by_key.get(x.key) == jid:
            del _by_key[x.key]


def start(kind: str, key: str, stages: list[tuple[str, str]], fn: Callable[[CJob], None], ctx: Callable[[], object] | None = None,
          weights: list[float] | None = None, reuse_done: bool = True) -> CJob:
    """The job for this question: the running one, a finished one (done, still kept — unless reuse_done is False: [더 계산]
    asks for more each time), or a new one. fn(job) does the work; ctx() is called first in the job's thread (it selects
    the request's dataset)."""
    with _lock:
        _forget_old()
        old = _jobs.get(_by_key.get(key, ""))
        if old is not None and (old.status == "running" or (old.status == "done" and reuse_done)):
            return old
        job = CJob(id=uuid.uuid4().hex[:12], kind=kind, key=key, stages=stages, weights=weights)
        _jobs[job.id] = job
        _by_key[key] = job.id

    def run() -> None:
        try:
            if ctx is not None:
                ctx()
            fn(job)
            job.status = "done"
        except Cancelled:
            job.status = "cancelled"
        except Exception as e:  # noqa: BLE001 — said on the screen, the server goes on
            job.status, job.error = "failed", f"{type(e).__name__}: {e}"[:300]
        finally:
            job.finished = time.time()
            if job.stage and job.stage not in job.stage_s:
                job.stage_s[job.stage] = job.finished - job.stage_t0.get(job.stage, job.finished)
    threading.Thread(target=run, name=f"cjob-{kind}-{job.id}", daemon=True).start()
    return job


def get(job_id: str) -> CJob | None:
    return _jobs.get(job_id)


def running(kind: str | None = None) -> list[CJob]:
    return [j for j in _jobs.values() if j.status == "running" and (kind is None or j.kind == kind)]


def cancel(job_id: str) -> CJob | None:
    j = _jobs.get(job_id)
    if j is not None and j.status == "running":
        j.cancel_ev.set()
    return j


def wait(job: CJob, timeout: float = 60.0) -> CJob:
    """Tests: until the job ends (or the time is up)."""
    t0 = time.time()
    while job.status == "running" and time.time() - t0 < timeout:
        time.sleep(0.02)
    return job
