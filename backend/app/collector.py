"""Periodic collection into the DB row cache (5-2, minimal): for each site with `auto_collect.enabled`
(off by default — agree the load with IT / DBA first), every `every_minutes` (10) read the slices of
"now − 20 min − N min ~ now − 20 min" (site local, whole 10-min slices) into the cache. It makes no
dataset: a later load of that period reads the cache instead of the DB.

- missing slices of the last COLLECT_BACKFILL slices before the window are read too, so a failed or
  skipped round is filled in by the next one (the rows are de-duplicated by BarsDataIndex in the slice)
- light on the production server: its own connection count (1) and page size (50 000), none in quiet hours
  ("22-06"), and a round is skipped while a user load is running or queued
- the state per site (last done, rows, slices, last error with its class) is in GET /sites/{id}/collect
  and in the status line ("자동 수집 n분 전 완료")
"""

from __future__ import annotations

import threading
import time
from dataclasses import replace
from datetime import datetime, timedelta

from barshape.dbsource import cache, errors, pool, query, sites, timing
from barshape.dbsource.cancel import CancelToken

from . import paths, rowcache

TICK_S = 30.0
COLLECT_BACKFILL = 6  # earlier slices looked at for gaps each round (one hour)


def quiet(now: datetime, hours: str | None) -> bool:
    """'22-6' → 22:00 … 05:59 is quiet (site local); '1-5' → 01:00 … 04:59."""
    if not hours:
        return False
    a, b = (int(x) for x in hours.split("-"))
    h = now.hour
    return (h >= a or h < b) if a > b else (a <= h < b)


class Collector:
    def __init__(self):
        self.state: dict[str, dict] = {}
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self.lock = threading.Lock()

    def public(self, site_id: str) -> dict | None:
        with self.lock:
            st = self.state.get(site_id)
            return dict(st) if st else None

    def _set(self, site_id: str, **kw) -> dict:
        with self.lock:
            st = self.state.setdefault(site_id, {})
            st.update(kw)
            return dict(st)

    def run_once(self, site: sites.Site, now: datetime | None = None) -> dict:
        """One round for one site (also the tests' entry). Returns the state."""
        from .jobs import jobs
        cfg = site.collect
        now = now or timing.site_now(site.tz)
        at = now.isoformat(timespec="seconds")
        if quiet(now, cfg.get("quiet_hours")):
            return self._set(site.id, last_round=at, last_result="야간 제외 시간이라 건너뜀")
        if jobs.queue:
            return self._set(site.id, last_round=at, last_result="사용자 로드 중이라 건너뜀 (다음 회차)")
        end = cache.floor(now - cache.LAG)
        start = end - timedelta(minutes=int(cfg["every_minutes"])) - cache.SLICE * COLLECT_BACKFILL
        light = replace(site, connections=int(cfg["connections"]), chunk_rows=int(cfg["chunk_rows"]))
        t0 = time.perf_counter()
        try:
            full = sites.with_password(light, paths.config_dir())
            from . import site_columns
            site_columns.ensure(full)  # (U-133 · review S5-5 B1: the same columns as a load)
            c = rowcache.open_(full)
            f = query.Filter(t_from=start, t_to=end - timedelta(microseconds=1))
            if not c.plan(f.t_from, f.t_to, (), (), now).runs:
                return self._set(site.id, last_round=at, last_ok=at, last_result="새로 받을 조각 없음", error=None)
            sp = pool.for_site(full.id, full.target)
            self._token = CancelToken()  # a user load stops this round at once (interrupt, E4)
            _, _, st = cache.load_rows(sp, full, f, c, now, cancelled=self._token)
        except InterruptedError:
            return self._set(site.id, last_round=at, last_result="사용자 로드가 시작되어 중단 — 다음 회차에 이어 받음")
        except Exception as e:  # noqa: BLE001 — classified, retried next round (the slices are still missing)
            err = errors.classify(e, "자동 수집", t0)
            errors.record(err, f"collect-{site.id}")
            return self._set(site.id, last_round=at, last_result="실패 — 다음 회차에 다시 시도", error=err.body(None))
        return self._set(site.id, last_round=at, last_ok=at, error=None,
                         last_result=f"조각 {st['slices_written']}개 · DB {st['db_read']:,}행",
                         rows=st["db_read"], slices=st["slices_written"], seconds=round(time.perf_counter() - t0, 2))

    def _due(self, site: sites.Site, now: datetime) -> bool:
        st = self.state.get(site.id) or {}
        last = st.get("last_round")
        return not last or now - datetime.fromisoformat(last) >= timedelta(minutes=int(site.collect["every_minutes"]))

    def _loop(self) -> None:
        while not self._stop.wait(TICK_S):
            try:
                all_sites, _ = sites.load(paths.config_dir())  # settings changes apply without a restart
            except sites.SiteError:
                continue
            for s in all_sites:
                if not (s.collect.get("enabled") and s.cache):
                    continue
                now = timing.site_now(s.tz)
                if self._due(s, now):
                    self.run_once(s, now)

    def interrupt(self) -> None:
        """A user load starts: stop the running round (its complete slices are kept, the rest next round)."""
        tok = getattr(self, "_token", None)
        if tok is not None:
            tok.cancel()

    def start(self) -> None:
        if self._thread is None:
            self._thread = threading.Thread(target=self._loop, daemon=True, name="auto-collect")
            self._thread.start()

    def stop(self) -> None:
        self._stop.set()


collector = Collector()
