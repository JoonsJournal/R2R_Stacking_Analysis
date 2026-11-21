"""Equipments and models for the ① filter lists (2-2, 2026-11-07): never a day-long GROUP BY in a request.

  최근 1시간   the hour before the newest row (MAX(Time) is instant on the Time-leading index; on a live
             DB that is the last hour), GROUP BY equipment, model on Stats_Covering — ≈ 0.05 s at 부산
  캐시        per site (data/catalog/<site>.json): every equipment / model seen by that hour, by a load,
             or by a "최근 1일로 넓히기" job, with when it was last seen
  최근 1일    only as a background job (15–35 s at 부산)
The form works with an empty or late list: equipments and models can be typed.
"""

from __future__ import annotations

import json
import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import timedelta
from pathlib import Path

from barshape.dbsource import errors, pool, query

from .store import store

MAX_SYNC_HOURS = 1.0
_LOCK = threading.Lock()


def _file(site_id: str) -> Path:
    return Path(store.settings.datasets_dir).parent / "catalog" / f"{site_id}.json"


def cached(site_id: str) -> dict:
    f = _file(site_id)
    try:
        return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {"equipments": {}}
    except ValueError:
        return {"equipments": {}}


def remember(site_id: str, seen: list[tuple[str, str, str | None]], source: str) -> None:
    """Add (equipment, model, last time) to the site's cache."""
    if not seen:
        return
    with _LOCK:
        d = cached(site_id)
        eqs = d.setdefault("equipments", {})
        for eq, model, last in seen:
            e = eqs.setdefault(str(eq), {"models": [], "last": None, "sources": []})
            if model and str(model) not in e["models"]:
                e["models"].append(str(model))
            if last and (e["last"] is None or str(last) > e["last"]):
                e["last"] = str(last)
            if source not in e["sources"]:
                e["sources"].append(source)
        d["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        f = _file(site_id)
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")


def _rows(rows) -> list[tuple[str, str, str | None]]:
    return [(str(e), str(m), last.isoformat(timespec="seconds") if last else None) for e, m, _, last in rows]


def scan(cur, site, hours: float) -> dict:
    """GROUP BY equipment, model over the `hours` before the newest row."""
    sql, p = query.last_time_sql(site)
    query.assert_nolock(sql)
    cur.execute(sql, tuple(p))
    last = cur.fetchone()[0]
    if last is None:
        return {"since": None, "until": None, "rows": []}
    since = last - timedelta(hours=hours)
    sql, p = query.catalog_sql(site, since, last)
    query.assert_nolock(sql)
    cur.execute(sql, tuple(p))
    return {"since": since.isoformat(timespec="seconds"), "until": last.isoformat(timespec="seconds"), "rows": cur.fetchall()}


def view(site_id: str, hour: dict | None) -> dict:
    """The lists the form shows: the hour's equipments first, then the cache (marked with where it came from)."""
    now = {str(e): (str(m), int(n), last) for e, m, n, last in (hour or {}).get("rows", [])}
    by: dict[str, dict] = {}
    for e, m, n, last in (hour or {}).get("rows", []):
        x = by.setdefault(str(e), {"equip": str(e), "models": [], "rows": 0, "last": None, "recent": True, "sources": ["최근 1시간"]})
        x["models"].append(str(m))
        x["rows"] += int(n)
        x["last"] = max(filter(None, [x["last"], last.isoformat(timespec="seconds") if last else None]), default=None)
    for e, c in cached(site_id).get("equipments", {}).items():
        x = by.setdefault(e, {"equip": e, "models": [], "rows": 0, "last": c.get("last"), "recent": e in now, "sources": []})
        x["models"] = sorted(set(x["models"]) | set(c.get("models", [])))
        x["sources"] = sorted(set(x["sources"]) | set(c.get("sources", [])))
    eqs = sorted(by.values(), key=lambda x: x["equip"])
    return {"since": (hour or {}).get("since"), "until": (hour or {}).get("until"), "equipments": eqs,
            "models": sorted({m for x in eqs for m in x["models"]}), "n_cached": len(cached(site_id).get("equipments", {}))}


@dataclass
class CatalogJob:
    id: str
    site_id: str
    days: float
    status: str = "running"
    started: float = field(default_factory=time.perf_counter)
    result: dict | None = None
    error_info: dict | None = None

    def snapshot(self) -> dict:
        return {"job_id": self.id, "status": self.status, "elapsed_s": round(time.perf_counter() - self.started, 1),
                "days": self.days, "result": self.result, "error_info": self.error_info}


JOBS: dict[str, CatalogJob] = {}


def start_wide(site, days: float = 1.0) -> CatalogJob:
    """"최근 1일로 넓히기": the day-long GROUP BY in the background; its equipments go into the cache."""
    job = CatalogJob(uuid.uuid4().hex[:12], site.id, days)
    JOBS[job.id] = job

    def run():
        t0 = time.perf_counter()
        try:
            with pool.for_site(site.id, site.target).cursor() as cur:
                res = scan(cur, site, 24.0 * days)
            remember(site.id, _rows(res["rows"]), f"최근 {days:g}일")
            job.result = view(site.id, res)
            job.status = "done"
        except Exception as e:  # noqa: BLE001
            err = errors.classify(e, "설비·제품 모델 목록 (최근 1일)", t0)
            errors.record(err, job.id)
            job.error_info, job.status = err.body(job.id), "failed"
    threading.Thread(target=run, daemon=True).start()
    return job
