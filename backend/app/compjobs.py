"""RC8 묶음 C (RC8_REVIEW 1.5 · E1 ~ E4): the long calculations as server jobs — the stages, the step within the stage
(n of total), the time gone and the time left, and a cancel that stops the work on the server.

A job runs in its own thread with the request's dataset (store view). The same question asked again (the screen came back,
another window asks) finds the running job — leaving a screen does not stop it (현장 A2). A cancel is seen between the
steps (between rolls, between sheets): the engine's own calculation of one roll is not cut (barshape stays as it is), so a
cancel lands within one roll's time. A finished job is kept for KEEP_S seconds (its answer is in the calculation memos;
an xlsx job keeps its file).

v0.7 2판 4단계 차례 3 (docs/v070/arch/ARCH_04 6.5 · 6.6 — the server adapter): a job a 2판 place starts runs when fewer
than LIMIT run (every job counts), else queues in arrival order (`ahead`). The old frames' jobs run at once, as in rc8
(review S4-18 — no queue for them until a limit for all is decided with the user). The values: app/jobs.json. The 2판 frame's places (a browser window's id) attach to a job by asking it; [취소] is
"I stop waiting" (`leave`) — the job stops only when no place waits any more; a stop for everyone is `stop`. A job no
place waits for gives way after YIELD_S — only when others queue (else it runs to its end); a silent place is let go
after WAITER_TTL. The old frames' jobs have no places (`watched` False): these rules leave them as they were, and
their snapshot still says "running" while queued (their screens poll while it says so).
"""
from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Callable

KEEP_S = 600


def _settings() -> dict:
    import json
    from pathlib import Path
    try:
        return json.loads((Path(__file__).parent / "jobs.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


_S = _settings()
LIMIT = int(_S.get("limit", 2))  # 2판 jobs run while fewer than this run (ARCH_04 6.5 · D-26 — app/jobs.json)
YIELD_S = float(_S.get("yield_s", 30))  # a job no place waits for gives way after this — only while others queue (6.6)
LEAVE_GRACE = float(_S.get("leave_grace_s", 30))  # (review S5-17: a page that goes says it leaves — a reload asks again within this)
WAITER_TTL = float(_S.get("waiter_ttl_s", 600))  # a place not heard of for this long is let go (6.6 — a reload is not a leave)


class Cancelled(Exception):
    """The person cancelled (or the job gave way): the job stops at the next step."""


@dataclass
class CJob:
    id: str
    kind: str
    key: str
    stages: list[tuple[str, str]]  # (key, words) in order
    weights: list[float] | None = None  # (each stage's share of the work — the time left; equal when not given)
    status: str = "running"  # queued · running · done · failed · cancelled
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
    root: str | None = None  # the dataset of the question (the 2판 list)
    waiters: dict[str, float] = field(default_factory=dict)  # place -> last heard of
    watched: bool = False  # a 2판 place attached once (the rules of 6.6 apply)
    lonely_since: float | None = None
    leaving: dict[str, float] = field(default_factory=dict)  # place -> when its page said it went (a grace before it counts)
    why: str | None = None  # cancelled: left (nobody waits) · stopped (for everyone) · yielded (gave way)
    steady: bool = False  # S4-24: a job that goes on with nobody waiting and cannot be stopped (a dataset rebuilt) —
    # places attach to see it (the waiters) but leaving never stops it; it never queues but counts in LIMIT (S4-13 c)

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
        if self.watched:  # 6.6: nobody waits and others queue → give way after YIELD_S (the steps done stay kept)
            now = time.time()
            if live(self, now) == 0:
                self.lonely_since = self.lonely_since or now
                if _queue and now - self.lonely_since >= YIELD_S:
                    self.why = "yielded"
                    raise Cancelled()
            else:
                self.lonely_since = None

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
        return {  # (the old frames' shape: a queued job says "running" — their screens poll while it does)
            "job_id": self.id, "kind": self.kind, "status": "running" if self.status == "queued" else self.status, "stage": self.stage,
            "queued": self.status == "queued", "ahead": ahead(self),
            "stages": [{"key": k, "label": lab, "state": ("done" if i < cur or self.status == "done" else "running" if i == cur and self.status == "running" else "waiting"),
                        "n": self.n if k == self.stage else None, "total": self.total if k == self.stage else None,
                        "s": round(self.stage_s.get(k, (now - self.stage_t0[k]) if k in self.stage_t0 else 0.0), 1)}
                       for i, (k, lab) in enumerate(self.stages)],
            "n": self.n, "total": self.total, "note": self.note, "fraction": round(p, 3),
            "elapsed_s": round(elapsed, 1), "eta_s": None if eta is None else round(eta, 1), "error": self.error,
            "has_file": self.file is not None, "result": self.result,
        }


    def public(self) -> dict:
        """The 2판 shape (frontend core/results `Job`)."""
        sn = self.snapshot()
        lab = dict(self.stages).get(self.stage, self.stage)
        return {"id": self.id, "kind": self.kind, "status": self.status, "ahead": ahead(self), "stage": lab or None,
                "n": self.n, "total": self.total, "etaS": sn["eta_s"], "waiters": live(self), "error": self.error, "why": self.why,
                "root": self.root, "steady": self.steady,
                # (F4 · S5_진행_걸음0 §4: the frame draws a bar and the stages — the first poll's shape onward, not the prepare's only)
                "stages": [{"label": s["label"], "state": s["state"], "n": s["n"], "total": s["total"]} for s in sn["stages"]],
                "fraction": sn["fraction"], "elapsedS": sn["elapsed_s"]}


_jobs: dict[str, CJob] = {}
_by_key: dict[str, str] = {}
_lock = threading.Lock()
_gate = threading.Condition(_lock)
_queue: list[str] = []  # queued job ids, first come first


def live(job: CJob, now: float | None = None) -> int:
    """The places waiting for it (silent ones let go — 6.6)."""
    now = now or time.time()
    for w in [w for w, t in job.waiters.items() if now - t > WAITER_TTL]:
        del job.waiters[w]
    return len(job.waiters)


def ahead(job: CJob) -> int | None:
    return _queue.index(job.id) if job.id in _queue else None


def _running_n() -> int:
    return sum(1 for j in _jobs.values() if j.status == "running")


def _forget_old() -> None:
    now = time.time()
    for jid in [j for j, x in _jobs.items() if x.finished and now - x.finished > KEEP_S]:
        x = _jobs.pop(jid)
        if _by_key.get(x.key) == jid:
            del _by_key[x.key]


def start(kind: str, key: str, stages: list[tuple[str, str]], fn: Callable[[CJob], None], ctx: Callable[[], object] | None = None,
          weights: list[float] | None = None, reuse_done: bool = True, root: str | None = None, place: str | None = None,
          steady: bool = False) -> CJob:
    """The job for this question: the running one, a finished one (done, still kept — unless reuse_done is False: [더 계산]
    asks for more each time), or a new one. fn(job) does the work; ctx() is called first in the job's thread (it selects
    the request's dataset)."""
    with _lock:
        _forget_old()
        old = _jobs.get(_by_key.get(key, ""))
        if old is not None and (old.status in ("running", "queued") or (old.status == "done" and reuse_done)):
            return old
        job = CJob(id=uuid.uuid4().hex[:12], kind=kind, key=key, stages=stages, weights=weights, root=root, steady=steady)
        # (6.5: a 2판 place's job queues when LIMIT run or others wait — first come first; the old frames' jobs run at once)
        if place is not None and not steady and (_running_n() >= LIMIT or _queue):
            job.status = "queued"
            _queue.append(job.id)
        _jobs[job.id] = job
        _by_key[key] = job.id
        if place is not None:
            attach(job, place)

    def run() -> None:
        try:
            with _gate:  # wait for a turn
                while job.status == "queued":
                    if job.cancel_ev.is_set():
                        _queue.remove(job.id)
                        raise Cancelled()
                    if _queue and _queue[0] == job.id and _running_n() < LIMIT:
                        _queue.pop(0)
                        job.status = "running"
                        job.started = time.time()
                        break
                    _gate.wait(0.25)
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
            with _gate:
                _gate.notify_all()  # (the next in the queue)
    threading.Thread(target=run, name=f"cjob-{kind}-{job.id}", daemon=True).start()
    return job


def get(job_id: str) -> CJob | None:
    return _jobs.get(job_id)


def running(kind: str | None = None) -> list[CJob]:
    return [j for j in _jobs.values() if j.status in ("running", "queued") and (kind is None or j.kind == kind)]


def cancel(job_id: str, why: str | None = None) -> CJob | None:
    j = _jobs.get(job_id)
    if j is not None and j.status in ("running", "queued"):
        j.why = j.why or why
        j.cancel_ev.set()
        with _gate:
            _gate.notify_all()
    return j


def attach(job: CJob, place: str) -> None:
    """A 2판 place waits for this job (asking it again keeps it attached — 6.6)."""
    job.waiters[place] = time.time()
    job.leaving.pop(place, None)  # (back within the grace — a reload: the job goes on)
    job.watched = not job.steady
    job.lonely_since = None


def leave(job_id: str, place: str, grace: bool = False) -> CJob | None:
    """[취소] — this place stops waiting; the job stops only when no place waits any more (6.6). `grace`: the page went
    (pagehide — a reload too): the place is let go only if it has not asked again within LEAVE_GRACE (review S5-17)."""
    j = _jobs.get(job_id)
    if j is None:
        return None
    if grace and place in j.waiters:
        at = j.leaving[place] = time.time()

        def later() -> None:  # (no lock — as leave itself; cancel takes what it needs)
            if j.leaving.get(place) == at:  # (not asked again since)
                j.leaving.pop(place, None)
                j.waiters.pop(place, None)
                if j.watched and live(j) == 0:
                    cancel(job_id, "left")
        t = threading.Timer(LEAVE_GRACE, later)
        t.daemon = True
        t.start()
        return j
    j.waiters.pop(place, None)
    if j.watched and live(j) == 0:
        cancel(job_id, "left")
    return j


def stop(job_id: str) -> CJob | None:
    """Stop for everyone (after the confirmation in the status line — 6.6 꼭 멈춤). A steady job is not stopped."""
    j = _jobs.get(job_id)
    if j is not None and j.steady:
        return j
    return cancel(job_id, "stopped")


def wait(job: CJob, timeout: float = 60.0) -> CJob:
    """Tests: until the job ends (or the time is up)."""
    t0 = time.time()
    while job.status == "running" and time.time() - t0 < timeout:
        time.sleep(0.02)
    return job
