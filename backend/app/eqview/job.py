"""L1 — the data set's one labelling job (S7_차례1_걸음0 §1-3 · §1-5).

The job belongs to the data set, not to a window: its key has no target in it, and it never puts an answer anywhere — the
windows read the file (their own question's answer). `ensure` starts it when rows are missing (a window's question —
U-126 — always answered at once: the window does not wait), unless the user stopped it (held: no restart by itself;
[이어 하기] = `start`). A job that gave way (yielded), failed or went with the server is taken up again by the next ensure.
The roll's input (main.py's heavy step · light step · layers) is given by the route — this module does no request work.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Callable

import pandas as pd

from .. import compjobs
from ..store import store
from . import phenom

log = logging.getLogger("r2r.eqview")

KIND = "phenom"
STAGES = [("list", "셈할 롤 찾기"), ("prep", "롤 파일 만들기(일꾼 여럿)"), ("rolls", "롤마다 현상 표지"), ("files", "옛 판 롤 파일 다시 셈")]  # (U-201 ⑥: prep — the plan's missing roll files by worker processes)  # (U-194: the last — [계산] only)
# U-194 (검토 S7-135 ②): the rolls whose kept heavy file is of an older features version — (is it stale?, make it again) · main
#  sets them · run only when the user pressed [계산] (start) — never by a window's question (ensure — U-166 ④)
REMAKE: tuple[Callable[[str, str, str], bool], Callable[[str, str, str], None]] | None = None
# rc6 성분 바탕 (걸음 0 §3 ①): what runs when the job ends — main sets it (the bases whose kept files moved · read only)
ON_END: Callable[[], None] | None = None
# (rc6 걸음 3b · 검토 S7-94 §2: a window asks and the labels are all done already — a data set received in rc4 · L1 ended before:
#  the same step as ON_END, once — it must not wait: it starts a job of its own)
ON_DONE: Callable[[], None] | None = None
_hold: set[str] = set()  # data sets whose job the user stopped (server memory — §1-3)
_last: dict[str, str] = {}  # data set → its last job id
_moved = {"n": 0, "at": 0}  # the set stamp's counter (S7_차례1_걸음0 §1-5 · §6 ①): moves every BUMP new rows or at a job's end
BUMP = 20


def moved() -> int:
    """For main._set_stamps' "eqview.map": the maps' answers go stale (and visible windows ask again) only when it moves."""
    return _moved["n"]


def _wrote(rows: int, end: bool = False) -> None:
    if end or rows - _moved["at"] >= BUMP:
        _moved["n"] += 1
        _moved["at"] = rows


def ds_id() -> str | None:
    d = store.data
    return d.info.get("id") if d is not None else None


def ds_path() -> Path | None:
    i = ds_id()
    return store.registry.path(i) if i else None


def stamp() -> str:
    from ..causeanalysis.analyze import settings as csettings
    from ..rolltrend.settings import digest
    p = ds_path()
    try:
        ck = json.loads((p / "dataset.json").read_text(encoding="utf-8")).get("cache_key") or "" if p else ""
    except (OSError, ValueError):
        ck = ""
    return phenom.file_stamp(ck, digest(), csettings())


_memo: dict[tuple, object] = {}  # (step 3-1 — S7_차례1_걸음3_걸음0 §1: measured 0.66 s + 0.88 s a question before)


def _kept(key: tuple, make):
    if key not in _memo:
        if len(_memo) > 64:
            _memo.clear()
        _memo[key] = make()
    return _memo[key]


def rolls() -> pd.DataFrame:
    """The data set's roll table — kept per data set version (store.key)."""
    return _kept(("rolls", ds_id(), store.key), lambda: phenom.roll_table(store.bf))


def _job() -> compjobs.CJob | None:
    i = _last.get(ds_id() or "")
    return compjobs.get(i) if i else None


def status() -> dict:
    """The data set's whole (the window's a / b comes with its map's answer — step 2): done / total of the rolls in reach
    (each cell's latest CAP), the state, the job."""
    p, st = ds_path(), stamp()
    done, reach_n, rows_n, failed = _counts(p, st)
    stale_n, stale_s = _stale(p, st)
    j = _job()
    if j is not None and j.status == "cancelled" and j.why == "stopped":  # (the user's stop — held, said at once)
        _hold.add(ds_id() or "")
    running = j is not None and j.status in ("running", "queued")
    # (U-201 ③-3 · 검토 S7-163a: only families made stale by the settings or a new version left → 'stale' — asked before it
    #  is done again: '롤 n 개를 다시 셈 — 약 m 분 · [지금] [나중에]'; the map shows the old values meanwhile)
    state = ("running" if running else "held" if ds_id() in _hold and done < reach_n else
             "stale" if done >= reach_n and stale_n else "done" if done >= reach_n else "none")
    return {"state": state, "done": done, "total": reach_n, "rows": rows_n, "failed": failed, "stale": stale_n, "stale_s": stale_s, "stamp": str(st),
            "job": j.snapshot() if j is not None else None}


def _stale(p: Path | None, st: str) -> tuple[int, float | None]:
    """The rolls of the same content whose families' stamps are not today's (③) · about how long again (their kept ms ÷ the
    workers — the ms of a full roll: an upper end)."""
    def make():
        kept = phenom.read(p, st) if p is not None else pd.DataFrame()
        fam = getattr(st, "fam", None)
        if kept.empty or not fam:
            return 0, None
        fp = dict(zip(rolls()["roll"], rolls()["row_fp"], strict=True)) if not rolls().empty else {}
        rs = [r for r in kept.to_dict("records") if str(r.get("row_fp")) == str(fp.get(str(r["roll"]))) and phenom.stale_families(r, fam)]
        if not rs:
            return 0, None
        from ..rolltrend import pool  # noqa: PLC0415
        ms = sorted(float(r.get("ms") or 0) for r in rs)
        return len(rs), round(sum(ms) / 1000 / max(1, pool.workers()[0]), 1)
    return _kept(("stale", ds_id(), store.key, st, moved(), _file_mtime(p)), make)


def _counts(p: Path | None, st: str) -> tuple[int, int, int, int]:
    """done (rolls in reach with a current row) · in reach · rows · not computed (review S7-20 ①) — kept per data set version,
    file stamp and moved() (the file is written only between moves · at a job's end)."""
    def make():
        r = rolls()
        kept = phenom.read(p, st) if p is not None else pd.DataFrame()
        have = {} if kept.empty else dict(zip(kept["roll"].astype(str), kept["row_fp"].astype(str), strict=True))
        reach = phenom.todo(r, {})
        fp = dict(zip(r["roll"], r["row_fp"], strict=True)) if not r.empty else {}
        done = sum(1 for _, _, roll in reach if have.get(roll) == fp.get(roll))
        failed = 0 if kept.empty or "err" not in kept else int(kept["err"].notna().sum())
        return done, len(reach), len(kept), failed
    return _kept(("counts", ds_id(), store.key, st, moved(), _file_mtime(p)), make)


def _file_mtime(p: Path | None) -> float:
    try:
        return (p / phenom.FILE).stat().st_mtime if p is not None else 0.0
    except OSError:
        return 0.0


def _run(job: compjobs.CJob, labels_of: Callable, eq_pass: Callable, front: list[str] | None, all_: bool, remake: bool = False) -> None:
    p, st = ds_path(), stamp()
    job.enter("list", 1)
    r = rolls()
    job.step(1)
    plan = phenom.todo(r, {} if p is None else _have(p, st), front, None, all_)
    plan_n = len(plan)
    _prep(job, plan)
    job.enter("rolls", max(1, plan_n))

    def step(i: int, n: int, roll: str) -> None:
        job.note = roll
        job.step(i, roll)
    try:
        out = phenom.run(p, st, r, labels_of, eq_pass, step=step, check=job.check, front=front, all_=all_, on_write=_wrote,
                         many=_many(labels_of))
        _wrote(len(out), end=True)
        if remake and REMAKE is not None:
            _remake(job, r)
        if ON_END is not None:
            try:
                ON_END()
            except Exception as e:  # noqa: BLE001 — the bases are a step after; the map's job is done
                log.warning("성분 바탕을 셈하지 못함 — %s", f"{type(e).__name__}: {e}"[:200])
    finally:
        _moved["at"] = 0
        from ..rolltrend import pool as _pool  # (S7-186a: the workers leave with the job — 10 idle workers held 0.7 ~ 2.5 GB through the next rebuild)
        _pool.shutdown()


def _many(labels_of: Callable):
    """U-201 ⑥ (검토 S7-166a §1-4): the labels by worker processes (app.rolltrend.pool.labels_iter — the very _l1_labels) ·
    one roll in the main process as before when the workers cannot (none · one roll)."""
    import time as _t

    from ..rolltrend import pool

    def go(items: list, only_of: dict):
        def one(it: tuple) -> tuple:
            t, o = _t.time(), only_of.get(it[2])
            try:
                return it, (labels_of(*it, only=o) if o else labels_of(*it)), (_t.time() - t) * 1000
            except Exception as e:  # noqa: BLE001
                return it, e, (_t.time() - t) * 1000
        return pool.labels_iter(ds_id() or "", [(str(e), str(m), str(x)) for e, m, x in items], one, only_of=only_of)
    return go


def _prep(job: compjobs.CJob, plan: list[tuple[str, str, str]]) -> None:
    """U-201 ⑥: the plan's rolls with no roll file made first by worker processes (app.rolltrend.pool — the same heavy.make;
    the files written here) — the labels then read them. Its note: '일꾼 n' (and why fewer). A stop: the waiting ones dropped."""
    from ..rolltrend import heavy, pool
    todo = [(str(e), str(m), str(x)) for e, m, x in plan if not heavy.stored(str(e), str(m), str(x))]
    job.enter("prep", max(1, len(todo)))
    if not todo:
        return
    n, why = pool.workers()
    job.note = f"일꾼 {n}" + (f"({why})" if why else "")

    def step(i: int, total: int, r: tuple) -> None:  # (the count only — the note keeps '일꾼 n' · a stop is the pool's own check)
        job.n = i

    def keep(r: tuple, out: dict) -> None:
        heavy.keep(*r, out)
    res = pool.make_many(ds_id() or "", todo, keep, stop=job.cancel_ev.is_set, step=step)
    if res.get("workers", n) != n or res.get("why"):
        job.note = f"일꾼 {res.get('workers')}" + (f"({res['why']})" if res.get("why") else "")
    job.check()


def _remake(job: compjobs.CJob, r: pd.DataFrame) -> None:
    """U-194: the stale rolls' heavy files made again — one a step · a stop between rolls (the files made stay — [계산] again goes on)."""
    is_stale, make = REMAKE  # type: ignore[misc]
    todo = [(str(x.eq), str(x.product), str(x.roll)) for x in r.itertuples()] if len(r) else []
    todo = [t for t in todo if is_stale(*t)]
    job.enter("files", max(1, len(todo)))
    from ..rolltrend import heavy as _hv  # (U-201 ⑥ ⑤: [계산] — the stale rolls' files by worker processes first · then as before for what is left)
    if make is _hv.remake and len(todo) > 1:  # (the real [계산] only — a test's own remake is left as it is)
        ev = getattr(job, "cancel_ev", None)
        _hv.ensure_many(todo, stop=ev.is_set if ev is not None else None, step=lambda i, n, r: setattr(job, "n", i))
        job.check()
        todo = [t for t in todo if is_stale(*t)]
    for i, t in enumerate(todo, 1):
        job.check()
        job.note = t[2]
        try:
            make(*t)
        except Exception as e:  # noqa: BLE001 — one roll that cannot be made: the next
            log.warning("롤 파일을 다시 셈하지 못함 %s — %s", t[2], f"{type(e).__name__}: {e}"[:200])
        job.step(i, t[2])
        if i % BUMP == 0:
            _moved["n"] += 1  # (the camera table asks again)
    _moved["n"] += 1


def _have(p: Path, st: str) -> dict[str, str]:
    k = phenom.read(p, st)
    return {} if k.empty else {phenom.rkey(e, pr, r): str(f) for e, pr, r, f in zip(k["eq"].astype(str), k["product"].astype(str), k["roll"].astype(str), k["row_fp"], strict=True)}  # (night 1217: keyed by equipment · model · roll)


def _start(labels_of: Callable, eq_pass: Callable, ctx: Callable, front: list[str] | None, waiter: str | None, all_: bool, remake: bool = False) -> dict:
    i = ds_id()
    key = f"{KIND}|{i}|{stamp()}|{'all' if all_ else 'cap'}{'|files' if remake else ''}"
    job = compjobs.start(KIND, key, STAGES, lambda jb: _run(jb, labels_of, eq_pass, front, all_, remake), ctx, [0.02, 0.38, 0.30, 0.30],
                         reuse_done=False, root=i, place=waiter[:80] if waiter else None)
    if waiter:
        compjobs.attach(job, waiter[:80])
    _last[i or ""] = job.id
    return status()


def ensure(labels_of: Callable, eq_pass: Callable, ctx: Callable, front: list[str] | None = None, waiter: str | None = None) -> dict:
    """A window's question: start when rows are missing — not when the user stopped it (held), not twice."""
    j = _job()
    s = status()  # (it marks a user's stop as held)
    if s["state"] in ("running", "held", "done", "stale"):  # (stale: asked first — not started by a window's question)
        if s["state"] == "running" and waiter and j is not None:
            compjobs.attach(j, waiter[:80])
        if s["state"] == "done" and ON_DONE is not None:
            try:
                ON_DONE()
            except Exception as e:  # noqa: BLE001 — the bases are a step after; the map's answer is not held by it
                log.warning("성분 바탕을 시작하지 못함 — %s", f"{type(e).__name__}: {e}"[:200])
        return {"ready": True, **s}
    return {"ready": True, **_start(labels_of, eq_pass, ctx, front, waiter, False)}


def after_load(labels_of: Callable, eq_pass: Callable, ctx: Callable) -> dict | None:
    """U-201 ② (검토 S7-163a): a load (DB · files · add) ended — the new or changed rolls' labels in the background (and the
    older version's roll files, ③-4) · not when the user stopped it (held) · not while one runs. None: not started."""
    if (ds_id() or "") in _hold:
        return None
    j = _job()
    if j is not None and j.status in ("running", "queued"):
        return None
    if status()["state"] == "stale":  # (③-3: nothing new — only families made stale: asked first, not started)
        return None
    return _start(labels_of, eq_pass, ctx, None, None, False, remake=True)


def start(labels_of: Callable, eq_pass: Callable, ctx: Callable, waiter: str | None = None, all_: bool = False) -> dict:
    """[이어 하기] · [모두]: the hold let go — the rolls with no row or another row_fp."""
    _hold.discard(ds_id() or "")
    j = _job()
    if j is not None and j.status in ("running", "queued") and not all_:
        return status()
    return _start(labels_of, eq_pass, ctx, None, waiter, all_, remake=True)
