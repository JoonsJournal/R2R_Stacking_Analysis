"""rc4 A (PLAN P9): a DB load in its own process — download, normalise, analyse, save and the summary tables — so the
server process neither runs the heavy steps nor holds the big tables (a site-scale day: 1.3 M rows; freeing or
converting them in the server held every screen request up to ~1 s). The server keeps the Job as a mirror:

  child → server   messages on a queue: log lines, stage changes, steps, and every SYNC_S the job's state
                   (transfer, merge, files, the wait monitor, the cancel token's state, saving, summary, …)
  server → child   events: cancel, force (close the socket), pause (set = paused, clear = resume)

At the end the child has saved the dataset and its summary tables; the server opens it from disk (the bar tables
only, PLAN P2). A child that does not stop after a cancel is ended by the server (the abandon watchdog). File
loads stay in the server (their conflict choices need the files in memory). R2R_LOAD_INPROC=1 runs DB loads in the
server process as before (tests that patch functions in-process)."""

from __future__ import annotations

import multiprocessing as mp
import os
import queue as _queue
import threading
import time

from barshape.dbsource.cancel import CancelToken

CTX = mp.get_context("spawn")
SYNC_S = 0.25
FIELDS = ("transfer", "merge", "files", "files_elsewhere", "expected_s", "summary", "saving", "stage", "stage_state",
          "stage_t0", "stage_s", "stage_n", "stage_total", "current")
DB_KEYS = ("report", "cache", "margin_detail_columns", "main_ds", "plan_used")  # small; never db_rows


def enabled(job) -> bool:
    return job.source == "db" and os.environ.get("R2R_LOAD_INPROC") != "1"


# ---------------------------------------------------------------------------------------------- server side

class RemoteToken(CancelToken):
    """The server's token of a job running in a child: cancel / force / pause go to the child as events; what
    the child's token knows (statements running, the oldest wait, a held reader) comes back with its state."""

    def __init__(self, ctl: dict) -> None:
        super().__init__()
        self.ctl = ctl
        self._running = 0
        self._oldest: dict | None = None

    def cancel(self) -> None:
        self.resume_event.set()
        if self.requested_at is None:
            self.requested_at = time.time()
        self.event.set()
        self.ctl["cancel"].set()

    def force(self) -> None:
        self.forced = True
        self.ctl["force"].set()

    def pause(self) -> None:
        super().pause()
        self.ctl["pause"].set()

    def resume(self) -> None:
        super().resume()
        self.ctl["pause"].clear()

    def running(self) -> int:
        return self._running

    def oldest(self) -> dict | None:
        return self._oldest


class WaitsMirror:
    """job.waits of a remote load: the child's WaitMonitor state and summary."""

    def __init__(self) -> None:
        self.state: dict | None = None
        self._summary: dict | None = None

    def summary(self) -> dict | None:
        return self._summary

    def finish(self) -> None:
        pass


class RemoteFailed(Exception):
    """The child already classified the error (job.error / error_info are set)."""


def run_remote(job, abandoned=lambda: False) -> str:
    """Run the job's DB load in a child process; returns 'done' | 'cancelled' (raises RemoteFailed on an error).
    `abandoned()` true = the server gave up on it (the child is ended)."""
    from ..plans import plans
    from ..store import store
    ctl = {"cancel": CTX.Event(), "force": CTX.Event(), "pause": CTX.Event()}
    q = CTX.Queue()
    if job.token():
        ctl["cancel"].set()
    tok = RemoteToken(ctl)
    tok.requested_at, tok.event = job.token.requested_at, job.token.event  # a cancel already asked stays asked
    job.token = tok
    job.waits = WaitsMirror()
    spec = {"id": job.id, "dataset_id": job.dataset_id, "new_dataset_name": job.new_dataset_name, "force_new": job.force_new, "rebuild_of": job.rebuild_of,
            "overrides": job.overrides, "db": {k: v for k, v in job.db.items() if k != "db_rows"}, "uploaded_at": job.uploaded_at,
            "started": job.started, "settings": dict(store.settings.__dict__), "plan": plans.get(job.db.get("plan"))}
    # not a daemon: a daemonic process may not start the analysis worker pool; it leaves with the server instead
    proc = CTX.Process(target=_child, args=(spec, ctl, q, os.getpid()), name=f"load-{job.id}")
    proc.start()
    end = None
    try:
        while end is None:
            try:
                kind, data = q.get(timeout=0.2)
            except _queue.Empty:
                if abandoned() or not proc.is_alive():
                    break
                continue
            if kind == "end":
                end = data
            _apply(job, kind, data)
    finally:
        proc.join(timeout=10 if end else 0.5)
        if proc.is_alive():
            proc.terminate()
            proc.join(timeout=5)
        # S4-63: the child has ended — its queue and control events let go (each holds a named semaphore on macOS; the job
        # record kept them for the server's life: about 22 per load). A cancel asked after this sets a plain event.
        q.close()
        for k in list(ctl):
            ctl[k] = threading.Event()
    if end is None:
        if job.token():
            return "cancelled"
        raise RemoteFailed("분석 프로세스가 끝났습니다(결과 없음)")
    if end["status"] == "failed":
        with job.lock:
            job.error, job.error_info = end.get("error"), end.get("error_info")
        raise RemoteFailed(end.get("error") or "실패")
    if end["status"] == "done" and job.db.get("main_ds"):
        with job.lock:  # rc4: the summary tables are made here, after the load's process has ended (its memory free)
            job.stage = "prepare"
            job.stage_state["prepare"] = "running"
            job.stage_state["done"] = "pending"
        t = time.perf_counter()
        _open(job)
        took = time.perf_counter() - t
        with job.lock:
            job.stage_state["prepare"] = "done"
            job.stage_s["prepare"] = round(took, 2)
            job.stage = "done"
            job.stage_state["done"] = "done"
        job.log("info", f"화면 준비(요약 표) {took:.1f}초 — 로드 완료 후 화면이 바로 열림")
    return end["status"]


def _apply(job, kind: str, data) -> None:
    with job.lock:
        if kind == "log":
            job.logs.append(data)
        elif kind in ("state", "end"):
            st = data.get("state", data) if kind == "end" else data
            for k in FIELDS:
                if k in st:
                    setattr(job, k, st[k])
            job.db.update({k: v for k, v in st.get("db", {}).items()})
            tk = st.get("token") or {}
            job.token._running, job.token._oldest = tk.get("running", 0), tk.get("oldest")
            job.token.pause_waiting = tk.get("pause_waiting", False)
            job.token.first_rows = tk.get("first_rows", job.token.first_rows)
            job.waits.state, job.waits._summary = st.get("waits"), st.get("waits_summary")


def _open(job) -> None:
    """The server opens the dataset the child saved (bar tables and summary tables, PLAN P2) — the screens of the
    new dataset answer at once."""
    from barshape import dataset

    from .. import summary
    from ..store import store
    p = store.registry.path(job.db["main_ds"])
    if not (p / "dataset.json").exists():
        return
    v = store.activate(dataset.load(p, lazy=True))
    summary.ensure(v, p)


# ---------------------------------------------------------------------------------------------- child side

def _child(spec: dict, ctl: dict, q, ppid: int) -> None:
    from barshape.dataset import exit_with_parent

    from ..plans import plans
    from ..store import Settings, store
    from . import Job, run
    exit_with_parent(ppid)
    _test_slow_sql()
    store.settings = Settings(**spec["settings"])
    if spec.get("plan") is not None:
        plans.plans[spec["plan"].id] = spec["plan"]
    child_job = type("ChildJob", (_ChildJobMixin, Job), {})
    job = child_job(id=spec["id"], uploads=[], dataset_id=spec["dataset_id"], new_dataset_name=spec["new_dataset_name"],
                    force_new=spec["force_new"], rebuild_of=spec.get("rebuild_of"), overrides=spec["overrides"], source="db", db=spec["db"],
                    uploaded_at=spec["uploaded_at"], started=spec["started"])
    job.q = q
    job.status = "running"
    stop = threading.Event()
    threading.Thread(target=_control, args=(job, ctl, stop), daemon=True).start()
    threading.Thread(target=_sync, args=(job, stop), daemon=True).start()
    end = {"status": "done"}
    try:
        run(job, activate=False)
        if job.token() and not job.saving:
            end = {"status": "cancelled"}
    except InterruptedError:
        end = {"status": "cancelled"}
    except Exception as e:  # noqa: BLE001 — classified here, where the driver's exception is
        if job.token():
            end = {"status": "cancelled"}
        else:
            from barshape.dbsource import errors
            title = dict(job.stages).get(job.stage, job.stage)
            err = errors.classify(e, title, time.perf_counter() - (time.time() - job.started))
            errors.record(err, job.id)
            job.log("error", str(err))
            with job.lock:
                job.stage_state[job.stage] = "warn"
            end = {"status": "failed", "error": str(err), "error_info": err.body(job.id)}
    finally:
        stop.set()
        if job.waits is not None:
            job.waits.finish()
        end["state"] = _state(job)
        q.put(("end", end))
        q.close()
        q.join_thread()


def _test_slow_sql() -> None:
    """Tests only (tests/test_cancel_db._slow): R2R_TEST_SLOW_SQL = "<prefix>|<builder>,<builder>" puts the prefix
    (a WAITFOR) before those query builders' statements in this child, as the test does in the server."""
    v = os.environ.get("R2R_TEST_SLOW_SQL")
    if not v:
        return
    from barshape.dbsource import query
    slow, names = v.split("|", 1)
    guard = query.assert_nolock
    query.assert_nolock = lambda sql: guard(sql[len(slow):] if sql.startswith(slow) else sql)
    for n in names.split(","):
        f = getattr(query, n)
        setattr(query, n, lambda *a, _f=f, **k: (lambda r: (slow + r[0], r[1]))(_f(*a, **k)))


class _ChildJobMixin:
    q = None

    def log(self, level, msg, file=None):
        entry = {"t": round(time.time() - self.started, 2), "level": level, "msg": msg, "file": file}
        with self.lock:
            self.logs.append(entry)
        if self.q is not None:
            self.q.put(("log", entry))

    def enter(self, stage, total=0):
        try:
            super().enter(stage, total)
        finally:
            if self.q is not None:
                self.q.put(("state", _state(self)))


def _state(job) -> dict:
    with job.lock:
        st = {k: getattr(job, k) for k in FIELDS}
        st = {k: (dict(v) if isinstance(v, dict) else list(v) if isinstance(v, list) else v) for k, v in st.items()}
        st["db"] = {k: job.db[k] for k in DB_KEYS if k in job.db}
    tok = job.token
    st["token"] = {"running": tok.running(), "oldest": tok.oldest(), "pause_waiting": tok.pause_waiting, "first_rows": list(tok.first_rows)}
    w = job.waits
    st["waits"] = getattr(w, "state", None) if w is not None else None
    try:
        st["waits_summary"] = w.summary() if w is not None else None
    except Exception:  # noqa: BLE001 — a display hint
        st["waits_summary"] = None
    return st


def _control(job, ctl: dict, stop: threading.Event) -> None:
    forced = False
    while not stop.is_set():
        if ctl["cancel"].is_set() and not job.token():
            job.token.cancel()
        if ctl["force"].is_set() and not forced:
            forced = True
            job.token.force()
        paused = ctl["pause"].is_set()
        if paused and not job.token.paused:
            job.token.pause()
        elif not paused and job.token.paused:
            job.token.resume()
        time.sleep(0.05)


def _sync(job, stop: threading.Event) -> None:
    while not stop.wait(SYNC_S):
        try:
            job.q.put(("state", _state(job)))
        except Exception:  # noqa: BLE001
            return
