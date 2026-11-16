"""PLAN O6 자동 누적 (rc4 D-3): every day at a set time (site local), the set equipments' rows since the last success are
added to one dataset — the same DB load as ① [추가] (a job: queued, cancellable, in its own process), on top of the
row cache that auto_collect fills. Off by default.

  config/accumulate.json   {"enabled", "site", "at" ("07:30"), "dataset", "equips", "boundary", "max_days"}
  <data>/accumulate_state.json   last run, last success (and the period it reached), last error, the job

A round: due once per day from `at`; skipped while a user load runs or is queued (tried again next tick); the period
= from the last success's end (else `at` − 24 h) to now − LAG, at most `max_days` back. GET /accumulate shows the
setting, the state and the next run; PUT /accumulate sets it; POST /accumulate/run runs a round now.
"""

from __future__ import annotations

import json
import threading
from datetime import datetime, timedelta
from pathlib import Path

from barshape.dbsource import cache, timing

from . import paths

TICK_S = 30.0
DEFAULT = {"enabled": False, "site": None, "at": "07:30", "dataset": None, "equips": [], "boundary": "time", "max_days": 3}


def config_path() -> Path:
    return paths.config_dir() / "accumulate.json"


def state_path() -> Path:
    from .store import store
    return Path(store.settings.datasets_dir).parent / "accumulate_state.json"


def _read(p: Path, default: dict) -> dict:
    try:
        return {**default, **json.loads(p.read_text(encoding="utf-8"))}
    except (OSError, ValueError):
        return dict(default)


def _write(p: Path, d: dict) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(p)


def config() -> dict:
    return _read(config_path(), DEFAULT)


def validate(c: dict) -> dict:
    out = {**DEFAULT, **{k: v for k, v in c.items() if k in DEFAULT}}
    try:
        h, m = (int(x) for x in str(out["at"]).split(":"))
        assert 0 <= h < 24 and 0 <= m < 60
    except (ValueError, AssertionError):
        raise ValueError(f"at: {out['at']!r} — '07:30' 처럼 시:분") from None
    out["at"] = f"{h:02d}:{m:02d}"
    if out["enabled"] and (not out["site"] or not out["dataset"]):
        raise ValueError("켜려면 사이트와 데이터셋을 고르세요")
    out["equips"] = [str(e).strip() for e in out["equips"] if str(e).strip()]
    out["max_days"] = max(1, min(14, int(out["max_days"])))
    if out["boundary"] not in ("time", "roll_complete"):
        raise ValueError("boundary: time | roll_complete")
    return out


def set_config(c: dict) -> dict:
    v = validate(c)
    _write(config_path(), v)
    return v


def _due_at(now: datetime, at: str) -> datetime:
    h, m = (int(x) for x in at.split(":"))
    return now.replace(hour=h, minute=m, second=0, microsecond=0)


class Accumulator:
    def __init__(self):
        self.lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def state(self) -> dict:
        return _read(state_path(), {})

    def _set(self, **kw) -> dict:
        with self.lock:
            st = {**self.state(), **kw}
            _write(state_path(), st)
            return st

    def public(self) -> dict:
        c, st = config(), self.state()
        nxt = None
        if c["enabled"] and c["site"]:
            try:
                now = self._now(c)
                due = _due_at(now, c["at"])
                nxt = (due if st.get("last_day") != now.date().isoformat() and now < due else due + timedelta(days=1)).isoformat(timespec="minutes")
            except Exception:  # noqa: BLE001 — a display hint
                nxt = None
        return {"config": c, "state": st, "next": nxt}

    def _now(self, c: dict) -> datetime:
        from barshape.dbsource import sites
        all_sites, _ = sites.load(paths.config_dir())
        s = next((x for x in all_sites if x.id == c["site"]), None)
        return timing.site_now(s.tz if s else None)

    def window(self, c: dict, now: datetime) -> tuple[datetime, datetime]:
        st = self.state()
        end = cache.floor(now - cache.LAG)
        start = datetime.fromisoformat(st["last_to"]) if st.get("last_to") else _due_at(now, c["at"]) - timedelta(days=1)
        start = max(start, end - timedelta(days=int(c["max_days"])))
        return start, end

    def run_once(self, now: datetime | None = None, force: bool = False) -> dict:
        """One round (also the tests' and [지금 실행]'s entry): submit the load, or record why not."""
        from . import jobs as jobmod
        c = config()
        if not c["enabled"] and not force:
            return self._set(last_result="꺼짐")
        if not c["site"] or not c["dataset"]:
            return self._set(last_result="사이트·데이터셋 미설정")
        now = now or self._now(c)
        at = now.isoformat(timespec="seconds")
        st = self.state()
        if st.get("job") and st.get("job_status") in ("queued", "running"):
            return self._set(last_round=at, last_result="이전 회차가 아직 진행 중")
        if jobmod.jobs.queue:
            return self._set(last_round=at, last_result="사용자 로드 중이라 잠시 뒤 다시 시도")
        _, why = jobmod.merge_problems(c["dataset"], c["site"])
        if why:
            return self._set(last_round=at, last_day=now.date().isoformat(), last_result="추가할 수 없음", error="; ".join(why))
        start, end = self.window(c, now)
        if end <= start:
            return self._set(last_round=at, last_day=now.date().isoformat(), last_result="새로 받을 기간 없음", error=None)
        f = {"from": start.isoformat(), "to": (end - timedelta(microseconds=1)).isoformat(), "equips": c["equips"], "models": [],
             "boundary": c["boundary"]}
        job = jobmod.jobs.create([], source="db", db={"site": c["site"], "filter": f, "plan": None, "auto": "accumulate"},
                                 dataset_id=c["dataset"], force_new=False, new_dataset_name=None)
        jobmod.jobs.start(job)
        return self._set(last_round=at, last_day=now.date().isoformat(), job=job.id, job_status="queued", job_to=end.isoformat(),
                         last_result=f"로드 시작 — {start:%m-%d %H:%M} ~ {end:%m-%d %H:%M}", error=None)

    def follow(self) -> dict | None:
        """The submitted job's end → last success (and the period reached) or the error."""
        from . import jobs as jobmod
        st = self.state()
        jid = st.get("job")
        if not jid or st.get("job_status") not in ("queued", "running"):
            return None
        job = jobmod.jobs.jobs.get(jid)
        if job is None:
            return self._set(job_status="lost", last_result="작업을 찾을 수 없음 (서버 재시작?) — 다음 회차에 같은 기간부터")
        if job.status in ("queued", "running"):
            return self._set(job_status=job.status) if job.status != st.get("job_status") else None
        if job.status == "done":
            return self._set(job_status="done", last_ok=datetime.now().isoformat(timespec="seconds"), last_to=st.get("job_to"),
                             last_result="완료", error=None)
        return self._set(job_status=job.status, last_result="취소됨" if job.status == "cancelled" else "실패 — 다음 날 같은 기간부터 다시",
                         error=job.error)

    def _loop(self) -> None:
        while not self._stop.wait(TICK_S):
            try:
                self.follow()
                c = config()
                if not (c["enabled"] and c["site"]):
                    continue
                now = self._now(c)
                st = self.state()
                if now >= _due_at(now, c["at"]) and st.get("last_day") != now.date().isoformat():
                    self.run_once(now)  # (skipped for a user load: last_day stays, the next tick tries again)
            except Exception:  # noqa: BLE001 — never stops the server; the next tick tries again
                continue

    def start(self) -> None:
        if self._thread is None:
            self._thread = threading.Thread(target=self._loop, daemon=True, name="auto-accumulate")
            self._thread.start()

    def stop(self) -> None:
        self._stop.set()


accumulator = Accumulator()
