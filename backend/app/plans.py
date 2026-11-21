"""Preview result reuse (PLAN E6, 5.12): a preview is kept in memory as a "조회 계획" for 30 minutes and a load
that names it skips the preview queries.

  fingerprint   site · table · column mapping · period · equipments · models · boundary (a hash)
  kept          the Preview (rows, times, equipments, rolls, PK range, roll pieces), when it was made (wall
                clock and the site's clock), the largest PK of the period then

Rules of a load with `plan` (decide()):
  same fingerprint, ≤ 30 min, period end < site now − 20 min   → the plan as it is (preview 0 s)
  same fingerprint, ≤ 30 min, period end ≥ site now − 20 min   → the plan + one count of the rows past its
                                                                  largest PK (the tail, clustered range)
  older, other conditions, unknown id                           → preview again (the reason in the load log)

What a dataset already holds (held()): the periods its earlier DB loads of this site read in full (loads.json
entries, time cut, the same or wider equipments / models, up to the load time − 20 min) — a load into it reads
only the rest (gaps()). Rows are still cut by Time and de-duplicated by BarsDataIndex on merge (both kept).
Lost on a server restart; dropped 30 minutes after they were made."""

from __future__ import annotations

import copy
import hashlib
import json
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

from barshape.dbsource import query

TTL_S = 30 * 60
RECENT = timedelta(minutes=20)  # rows of the last 20 minutes may still arrive (반영 지연)


def fingerprint(site, f: query.Filter) -> str:
    cols = query.select_columns(site)
    raw = json.dumps({"site": site.id, "table": query.table(site), "cols": cols, "from": f.t_from.isoformat(),
                      "to": f.t_to.isoformat(), "equips": sorted(e.upper() for e in f.equips),
                      "models": sorted(m.upper() for m in f.models), "boundary": f.boundary}, sort_keys=True)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


@dataclass
class Plan:
    id: str
    site: str
    fp: str
    pv: query.Preview
    made: float  # time.time()
    made_site: datetime  # the site's clock then (naive local)

    @property
    def age_s(self) -> float:
        return time.time() - self.made


class PlanStore:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.plans: dict[str, Plan] = {}

    def put(self, site, f: query.Filter, pv: query.Preview, site_now: datetime) -> str:
        pid = uuid.uuid4().hex[:12]
        with self.lock:
            self._prune()
            self.plans[pid] = Plan(pid, site.id, fingerprint(site, f), copy.deepcopy(pv), time.time(), site_now)
        return pid

    def get(self, pid: str | None) -> Plan | None:
        if not pid:
            return None
        with self.lock:
            self._prune()
            return self.plans.get(pid)

    def _prune(self) -> None:
        now = time.time()
        for k in [k for k, p in self.plans.items() if now - p.made > TTL_S]:
            del self.plans[k]

    def clear(self) -> None:
        with self.lock:
            self.plans.clear()


plans = PlanStore()


def decide(pid: str | None, site, f: query.Filter, site_now: datetime) -> tuple[str, Plan | None, str]:
    """('reuse' | 'tail' | 'again', plan, why) for a load naming plan `pid`."""
    if not pid:
        return "again", None, ""
    p = plans.get(pid)
    if p is None:
        return "again", None, "조회 계획이 없음(30분이 지났거나 서버가 다시 시작됨) — 다시 미리보기"
    if p.site != site.id or p.fp != fingerprint(site, f):
        return "again", None, "조회 조건이 미리보기와 다름 — 다시 미리보기"
    if p.age_s > TTL_S:
        return "again", None, f"미리보기 {p.age_s / 60:.0f}분 전 — 30분이 지나 다시 미리보기"
    if f.t_to < site_now - RECENT:
        return "reuse", p, ""
    return "tail", p, ""


def tail(cur, site, f: query.Filter, p: Plan, cancelled=None) -> query.Preview:
    """The plan's preview plus the rows of the period past its largest PK (one count on the clustered key)."""
    from barshape.dbsource import cancel
    pv = copy.deepcopy(p.pv)
    if pv.index_max is None or f.boundary != "time":
        return pv
    sql, params = query.count_sql(site, f)
    sql += f" AND {query.ident(site.col('index'))} > %s"
    query.assert_nolock(sql)
    n, _t0, t1, _ne, _i0, i1 = cancel.run(cur, sql, [*params, int(pv.index_max)], cancelled)[0]
    if n:
        pv.rows += int(n)
        pv.rows_time += int(n)
        pv.index_max = int(i1)
        pv.t_max = max(pv.t_max, t1) if pv.t_max is not None and t1 is not None else (t1 or pv.t_max)
        pv.est_bytes = pv.rows * query.row_bytes(site)
    return pv


# ---------------------------------------------------------------------- what a dataset already holds

def held(ds_path: Path, site_id: str, f: query.Filter) -> list[tuple[datetime, datetime]]:
    """Periods (merged, sorted) the dataset's earlier DB loads of this site read whole for this filter."""
    if f.boundary != "time":
        return []
    try:
        entries = json.loads((ds_path / "loads.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    want_e = {e.upper() for e in f.equips}
    want_m = {m.upper() for m in f.models}
    out = []
    for e in entries if isinstance(entries, list) else []:
        flt = e.get("filter") or {}
        if e.get("source") != "db" or e.get("site") not in (None, site_id) or flt.get("boundary", "time") != "time":
            continue
        eq = {x.upper() for x in flt.get("equips") or []}
        md = {x.upper() for x in flt.get("models") or []}
        if eq and (not want_e or not want_e <= eq):  # it read fewer equipments than asked now
            continue
        if md and md != want_m:  # a model filter (partial match) holds only the same filter's rows
            continue
        try:
            a, b = datetime.fromisoformat(flt["from"]), datetime.fromisoformat(flt["to"])
            at = datetime.fromisoformat(e["uploaded_at"])  # when the load started (server clock = site clock here)
        except (KeyError, TypeError, ValueError):
            continue
        b = min(b, at - RECENT)  # rows of its last 20 minutes may have arrived later
        if b > a:
            out.append((a, b))
    out.sort()
    merged: list[tuple[datetime, datetime]] = []
    for a, b in out:
        if merged and a <= merged[-1][1] + timedelta(seconds=1):
            merged[-1] = (merged[-1][0], max(merged[-1][1], b))
        else:
            merged.append((a, b))
    return merged


def gaps(f: query.Filter, have: list[tuple[datetime, datetime]]) -> list[tuple[datetime, datetime]]:
    """Parts of [t_from, t_to] not in `have` (inclusive ends, 1 ms apart — datetime2(3))."""
    ms = timedelta(milliseconds=1)
    out, at = [], f.t_from
    for a, b in have:
        if b < at or a > f.t_to:
            continue
        if a > at:
            out.append((at, a - ms))
        at = max(at, b + ms)
    if at <= f.t_to:
        out.append((at, f.t_to))
    return out


def held_rows(ds_path: Path | None, site_id: str, f: query.Filter) -> int:
    """Rows of the period the dataset already holds whole (inside held()), counted from its db_rows table."""
    if ds_path is None:
        return 0
    have = held(ds_path, site_id, f)
    if not have:
        return 0
    from barshape.dbsource import stitch
    try:
        rows = stitch.held_rows(ds_path)
    except Exception:  # noqa: BLE001 — an estimate only
        return 0
    if rows is None or not len(rows) or "time" not in rows:
        return 0
    import pandas as pd
    t = pd.to_datetime(rows["time"], errors="coerce")
    ok = pd.Series(False, index=rows.index)
    for a, b in have:
        ok |= (t >= max(a, f.t_from)) & (t <= min(b, f.t_to))
    if f.equips and "equip_name" in rows:
        ok &= rows["equip_name"].astype(str).str.strip().str.upper().isin({e.upper() for e in f.equips})
    return int(ok.sum())


def reuse_info(site, f: query.Filter, pv: query.Preview, ds_path: Path | None, login_ms: float | None) -> dict:
    """The preview chip (E6): 이미 있음 n · 캐시 n · DB 에서 n 행, 예상 n초 (전체 n초)."""
    from . import site_stats
    held_n = min(held_rows(ds_path, site.id, f), pv.rows)
    cache_n = int((pv.cache or {}).get("cache_rows", 0))
    db_n = max(0, pv.rows - held_n - cache_n)
    full = site_stats.estimate(site, pv.rows, 0.0, login_ms, None)
    # (RC8 I9: the cached rows are read and processed too — only the held ones are not)
    part = site_stats.estimate(site, db_n + cache_n, 0.0, login_ms, db_n, cache_n)
    return {"held_rows": held_n, "cache_rows": cache_n, "db_rows": db_n, "expected_s": part["expected_s"],
            "expected_full_s": full["expected_s"]}
