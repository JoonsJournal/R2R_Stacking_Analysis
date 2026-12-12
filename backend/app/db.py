"""DB source API: sites, connection status (cached 30 s), catalogue, query preview, DB loads.

Nothing here returns an address · database · table · user or password (Site.public — U-198 ②); connection errors are scrubbed by
barshape.dbsource.conn.
"""

from __future__ import annotations

import asyncio
import logging
import time

from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from barshape.dbsource import conn, errors, pool, query, sites

from . import jobs as jobmod
from . import catalog, previews, rowcache
from . import paths, site_columns

router = APIRouter()
STATUS_TTL_S = 30.0
_status: dict[str, tuple[float, dict]] = {}


def all_sites() -> tuple[list[sites.Site], str | None]:
    try:
        return sites.load(paths.config_dir())
    except sites.SiteError as e:
        raise HTTPException(422, f"config/sites.yaml: {e}") from None


def site(site_id: str) -> sites.Site:
    ss, _ = all_sites()
    s = next((x for x in ss if x.id == site_id), None)
    if s is None:
        raise HTTPException(404, f"사이트 {site_id} 가 config/sites.yaml 에 없습니다")
    return s


def connectable(site_id: str) -> sites.Site:
    try:
        s = sites.with_password(site(site_id), paths.config_dir())
    except sites.SiteError as e:
        logging.getLogger("r2r.db").warning("site %s not usable: %s", site_id, e)
        raise HTTPException(422, NOT_USABLE) from None
    site_columns.ensure(s)  # (U-133 · review S5-5 B1: the optional columns known before the first read)
    return s


# (U-198 ② · 8단계 §3-1: what the browser is never sent — the site's place and make; the server's record keeps the why)
NOT_USABLE = "이 사이트는 아직 쓸 수 없음 — 서버 담당자에게"
HIDDEN_STATUS = ("driver", "server_version", "server_name", "encrypted", "database", "host")


@router.get("/sites")
def list_sites():
    ss, default = all_sites()
    return {"default": default, "sites": [s.screen() for s in ss]}  # (U-198 ②: no folder of the server's)


@router.get("/sites/{site_id}/status")
async def site_status(site_id: str, refresh: bool = False):
    """Connection test result, cached for 30 s (refresh=true forces a new test)."""
    hit = _status.get(site_id)
    if hit and not refresh and time.monotonic() - hit[0] < STATUS_TTL_S:
        return {**hit[1], "cached": True}
    s = site(site_id)
    try:
        full = sites.with_password(s, paths.config_dir())
    except sites.SiteError as e:
        logging.getLogger("r2r.db").warning("site %s not usable: %s", site_id, e)  # (the server's record has the why — the screen not)
        r = {"ok": False, "latency_ms": None, "error": NOT_USABLE}
    else:
        t0 = time.perf_counter()
        r = await asyncio.to_thread(conn.test, full.target)
        if not r["ok"]:  # the chip shows the class (연결 끊김 / 권한 …), never the driver's own text
            alive = await asyncio.to_thread(conn.reachable, full.target)
            err = errors.classify(conn.ConnectError(r["error"] or ""), "연결 테스트", t0, reachable=alive)
            errors.record(err)
            r = {**r, "error": str(err), "error_info": err.body(None)}
    r = {k: v for k, v in r.items() if k not in HIDDEN_STATUS}  # (U-198 ②: no driver · server version · encryption words to the screen)
    r = {**r, "site": site_id, "checked_at": time.strftime("%Y-%m-%dT%H:%M:%S")}
    if r["ok"]:
        r["last_ok"] = r["checked_at"]
        seen = await asyncio.to_thread(site_columns.look, full)  # (U-133 · review S5-5 B1: looked at each connection test)
        r["columns"], r["columns_line"] = seen, site_columns.line(seen)
    elif hit and hit[1].get("last_ok"):
        r["last_ok"] = hit[1]["last_ok"]
    _status[site_id] = (time.monotonic(), r)
    return {**r, "cached": False}


@router.get("/sites/{site_id}/quick-check")
async def quick_check(site_id: str):
    """E5b 상황 점검: login · ping · one row · last-hour COUNT on a connection of its own (≤ 5 s), next to the
    site's usual values (site_stats) — while a load waits, the load untouched."""
    from barshape.dbsource import quickcheck, timing

    from . import site_stats
    s = connectable(site_id)
    r = await asyncio.to_thread(quickcheck.check, s, timing.site_now(s.tz).replace(tzinfo=None))
    return {**r, "site": site_id, "usual": site_stats.usual(site_id)}


@router.get("/sites/{site_id}/ping")
async def ping(site_id: str):
    """Status bar (every 15 s): SELECT 1 on a pooled connection — round trip, the last SQL statement's time,
    logins so far. Never a new login while a pooled connection is free."""
    s = connectable(site_id)
    sp = pool.for_site(s.id, s.target)
    r = await asyncio.to_thread(sp.ping)
    if not r["ok"]:
        r["reachable"] = await asyncio.to_thread(conn.reachable, s.target)
    from .collector import collector
    col = {"enabled": bool(s.collect.get("enabled") and s.cache), "every_minutes": s.collect["every_minutes"],
           **(collector.public(site_id) or {})}
    if col.get("last_ok"):  # minutes on the site clock (the browser may sit in another time zone)
        from barshape.dbsource import timing
        col["ago_min"] = max(0, int((timing.site_now(s.tz) - datetime.fromisoformat(col["last_ok"])).total_seconds() // 60))
    from .accumulate import accumulator, config as acc_config
    ac = acc_config()
    acc = None
    if ac["enabled"] and ac["site"] == site_id:  # O6: the status line's "자동 누적 …"
        st = accumulator.state()
        acc = {"last_ok": st.get("last_ok"), "last_result": st.get("last_result"), "error": st.get("error"), "at": ac["at"]}
    return {**r, "site": site_id, "last_sql": sp.last_sql or None, "login_ms": sp.login_ms, "logins": sp.logins, "collect": col,
            "accumulate": acc}


class DbFilter(BaseModel):
    from_: datetime = Field(alias="from")
    to: datetime
    equips: list[str] = []
    models: list[str] = []  # partial match
    boundary: str = Field("time", pattern="^(roll_complete|time)$")

    def query(self) -> query.Filter:
        if self.to < self.from_:  # e.g. "오전 12:01" read as 00:01 of the start day
            raise errors.DbError("input", "입력 확인", 0.0, f"끝 시각({self.to:%Y-%m-%d %H:%M:%S})이 시작"
                                 f"({self.from_:%Y-%m-%d %H:%M:%S})보다 앞입니다 — 끝 시각을 고치세요", field="to")
        try:
            return query.Filter(t_from=self.from_, t_to=self.to, equips=tuple(self.equips), models=tuple(self.models),
                                boundary=self.boundary)
        except ValueError as e:
            raise errors.DbError("input", "입력 확인", 0.0, str(e)) from None

    def jsonable(self) -> dict:
        return {"from": self.from_.isoformat(), "to": self.to.isoformat(), "equips": self.equips, "models": self.models,
                "boundary": self.boundary}


class DbLoad(DbFilter):
    dataset: str | None = None  # the dataset on screen (same site) to add to, else a new one
    new_dataset: bool = False
    new_dataset_name: str | None = None
    plan: str | None = None  # E6: the preview's plan_id (조회 계획) — reused under the rules of app/plans.py


class DbPreview(DbFilter):
    dataset: str | None = None  # E6: the dataset a load would add to (its rows already held are left out)


def _with_cursor(site_id: str, fn, stage: str = "조회"):
    """Run fn(cursor, site) on a pooled connection; any failure becomes a classified DbError."""
    s = connectable(site_id)
    sp = pool.for_site(s.id, s.target)
    t0 = time.perf_counter()
    try:
        ctx = sp.cursor()
        cur = ctx.__enter__()
    except Exception as e:  # noqa: BLE001 — classified (login → 권한, unreachable → 연결 끊김)
        raise errors.classify(e, "DB 연결", t0, reachable=conn.reachable(s.target)) from None
    try:
        out = fn(cur, s)
    except BaseException as e:
        ctx.__exit__(type(e), e, e.__traceback__)  # the connection is dropped, not pooled
        if isinstance(e, errors.DbError):
            raise
        if isinstance(e, Exception):
            raise errors.classify(e, stage, t0) from None
        raise
    ctx.__exit__(None, None, None)
    return out


def _ds_path(ds: str | None):
    from .store import store
    if not ds:
        return None
    p = store.registry.path(ds)
    return p if (p / "dataset.json").exists() else None


@router.post("/sites/{site_id}/preview")
async def preview(site_id: str, body: DbPreview):
    """What a load of this filter would read (rows, time range, equipments, rolls, estimated bytes), kept as a
    조회 계획 for 30 min (plan_id, E6) with what the target dataset already holds (reuse)."""
    from barshape.dbsource import timing

    from . import plans
    f = body.query()

    def go(cur, s):
        made = timing.site_now(s.tz)
        pv = rowcache.preview(cur, s, f)
        return {**pv.public(), "plan_id": plans.plans.put(s, f, pv, made),
                "reuse": plans.reuse_info(s, f, pv, _ds_path(body.dataset), None)}
    return await asyncio.to_thread(_with_cursor, site_id, go, "미리보기")


@router.post("/sites/{site_id}/preview_jobs")
def preview_job(site_id: str, body: DbPreview):
    """Start a preview job (stages, progress, cancel): {job_id}. A range over a day says it may take long.
    Its result carries plan_id and reuse (E6)."""
    f = body.query()
    s = connectable(site_id)
    return {"job_id": previews.previews.start(s, f, _ds_path(body.dataset)).id}


@router.get("/preview_jobs/{job_id}")
async def preview_job_status(job_id: str):  # (S7-31a: a snapshot — never queued behind the DB-bound threads)
    job = previews.previews.get(job_id)
    if job is None:
        raise HTTPException(404, f"미리보기 {job_id} 가 없습니다")
    return job.snapshot()


@router.post("/preview_jobs/{job_id}/cancel")
async def preview_job_cancel(job_id: str):
    # (S7-31a ②: the driver's cancel of the running statement may wait on a DB that does not answer — on the cancel pool,
    #  answered within 2 s; the job is 'cancelling' from the first line of it)
    from . import jobs as jobmod
    if previews.previews.jobs.get(job_id) is None:
        raise HTTPException(404, f"미리보기 {job_id} 가 없습니다")
    await jobmod.answer_soon(previews.previews.cancel, job_id)
    job = previews.previews.jobs.get(job_id)
    if job is None:
        raise HTTPException(404, f"미리보기 {job_id} 가 없습니다")
    return job.snapshot()


@router.get("/sites/{site_id}/cache")
def cache_status(site_id: str):
    """The server's DB row cache of this site (10-min slices)."""
    return rowcache.status(site(site_id))


@router.delete("/sites/{site_id}/cache")
def cache_clear(site_id: str):
    """[캐시 비우기]: e.g. after the DB corrected old rows. Next loads read the DB again."""
    rowcache.open_(site(site_id)).clear()
    return rowcache.status(site(site_id))


@router.get("/sites/{site_id}/collect")
def collect_status(site_id: str):
    """Periodic collection into the cache (auto_collect): settings and the last round."""
    from .collector import collector
    s = site(site_id)
    return {"site": site_id, "settings": s.collect, "cache": s.cache, **(collector.public(site_id) or {})}


@router.get("/sites/{site_id}/catalog")
async def get_catalog(site_id: str, hours: float = 1.0):
    """Equipments / models of the hour before the newest row + the site's cache (2-2). More than an hour is
    only a job (POST /sites/{id}/catalog_jobs) — a day-long GROUP BY never runs inside a request."""
    if hours > catalog.MAX_SYNC_HOURS:
        raise errors.DbError("input", "설비·제품 모델 목록", 0.0, "1시간을 넘는 목록은 [최근 1일로 넓히기] (백그라운드)로 받습니다",
                             field="hours")
    res = await asyncio.to_thread(_with_cursor, site_id, lambda cur, s: catalog.scan(cur, s, hours), "설비·제품 모델 목록")
    catalog.remember(site_id, catalog._rows(res["rows"]), "최근 1시간")
    return catalog.view(site_id, res)


@router.post("/sites/{site_id}/catalog_jobs")
def catalog_job(site_id: str, days: float = 1.0):
    return {"job_id": catalog.start_wide(connectable(site_id), min(max(days, 0.1), 7.0)).id}


@router.get("/catalog_jobs/{job_id}")
def catalog_job_status(job_id: str):
    job = catalog.JOBS.get(job_id)
    if job is None:
        raise HTTPException(404, f"목록 작업 {job_id} 가 없습니다")
    return job.snapshot()


class MergeCheck(DbFilter):
    dataset: str


@router.post("/sites/{site_id}/merge_check")
async def merge_check(site_id: str, body: MergeCheck):
    """Can a load of this filter be added to `dataset`? Reasons when not; models it does not have yet
    (other lever arms — the screen asks before going on)."""
    site(site_id)
    info, why = jobmod.merge_problems(body.dataset, site_id)
    target = None if info is None else {"id": info["id"], "name": info["name"], "period": info.get("period"),
                                        "n_bars": info.get("n_bars", 0), "site": info.get("site")}
    if why:
        return {"ok": False, "reasons": why, "new_models": [], "target": target}
    f = body.query()

    def run(cur, s):
        sql, p = query.models_sql(s, f)
        query.assert_nolock(sql)
        cur.execute(sql, tuple(p))
        return sorted({str(r[0]) for r in cur.fetchall()})
    models = await asyncio.to_thread(_with_cursor, site_id, run, "병합 검사")
    have = jobmod.dataset_products(body.dataset)
    return {"ok": True, "reasons": [], "new_models": [m for m in models if m not in have], "target": target}


@router.post("/sites/{site_id}/load")
def load_site(site_id: str, body: DbLoad):
    connectable(site_id)  # unknown site / no password → 404 / 422 before queueing
    body.query()
    from .store import ALIGNING
    if body.dataset and not body.new_dataset and body.dataset in ALIGNING:
        raise HTTPException(409, "이 데이터 세트를 맞추는 중 — 끝난 뒤 더 받음")
    if body.dataset and not body.new_dataset:
        _, why = jobmod.merge_problems(body.dataset, site_id)
        if why:
            raise HTTPException(409, "추가할 수 없습니다 — " + "; ".join(why))
    job = jobmod.jobs.create([], source="db", db={"site": site_id, "filter": body.jsonable(), "plan": body.plan},
                             dataset_id=body.dataset, force_new=body.new_dataset, new_dataset_name=body.new_dataset_name)
    jobmod.jobs.start(job)
    return {"job_id": job.id}


@router.post("/datasets/{ds_id}/rebuild")
def rebuild_from_rows(ds_id: str):
    """U-204 차례 4 (걸음 0-b §2): the data set made again from the DB rows it keeps — today's rules (repeats · dummies · cameras)
    without asking the DB · the same id · name · history (a load job: the same progress · stop · status line). 404: unknown ·
    409: no rows kept (a file data set, or loaded before the rows were kept) — said, with what to do."""
    from .store import store
    p = store.registry.path(ds_id)
    if not (p / "dataset.json").exists():
        raise HTTPException(404, f"데이터 세트 {ds_id} 이 없습니다")
    if not (p / "db_rows.parquet").exists():
        raise HTTPException(409, "받은 행이 없는 데이터 세트 — 지수만 다시 계산하거나, 같은 범위를 다시 받으세요")
    import pyarrow.parquet as pq

    from . import eta
    guess = eta.eta("rebuild", pq.ParquetFile(p / "db_rows.parquet").metadata.num_rows)
    job = jobmod.jobs.create([], source="db", rebuild_of=ds_id, db={"eta_s": guess["s"]})
    jobmod.jobs.start(job)
    return {"job_id": job.id, "eta": guess}
