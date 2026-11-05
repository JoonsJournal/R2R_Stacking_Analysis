"""DB source API: sites, connection status (cached 30 s), catalogue, query preview, DB loads.

Nothing here returns a user name or password (Site.public); connection errors are scrubbed by
barshape.dbsource.conn.
"""

from __future__ import annotations

import asyncio
import time

from fastapi import APIRouter, HTTPException

from barshape.dbsource import conn, sites

from . import paths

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
        return sites.with_password(site(site_id), paths.config_dir())
    except sites.SiteError as e:
        raise HTTPException(422, str(e)) from None


@router.get("/sites")
def list_sites():
    ss, default = all_sites()
    return {"default": default, "sites": [s.public() for s in ss], "config_dir": str(paths.config_dir())}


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
        r = {"ok": False, "driver": None, "latency_ms": None, "server_version": None, "encrypted": None, "error": str(e)}
    else:
        r = await asyncio.to_thread(conn.test, full.target)
    r = {**r, "site": site_id, "checked_at": time.strftime("%Y-%m-%dT%H:%M:%S")}
    if r["ok"]:
        r["last_ok"] = r["checked_at"]
    elif hit and hit[1].get("last_ok"):
        r["last_ok"] = hit[1]["last_ok"]
    _status[site_id] = (time.monotonic(), r)
    return {**r, "cached": False}
