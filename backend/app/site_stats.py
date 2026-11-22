"""Measured speed per site (config/site_stats.json, written by the server) for the time estimates:
download rows/s and login time. A `rows_per_s:` in sites.yaml wins; with neither, the 부산 measurement
(30 000 rows/s, 2026-11-06) is the starting value. Updated after every DB load."""

from __future__ import annotations

import json
import threading
import time

from . import paths

DEFAULT_ROWS_PER_S = 30_000.0
_LOCK = threading.Lock()


def _file():
    return paths.config_dir() / "site_stats.json"


def load() -> dict:
    f = _file()
    try:
        return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    except ValueError:
        return {}


def rows_per_s(site) -> tuple[float, str]:
    """(rows/s, where it comes from: sites.yaml | 측정 | 초기값)."""
    if getattr(site, "rows_per_s", None):
        return float(site.rows_per_s), "sites.yaml"
    st = load().get(site.id, {})
    if st.get("rows_per_s"):
        return float(st["rows_per_s"]), "측정"
    return DEFAULT_ROWS_PER_S, "초기값"


DEFAULT_PROCESS_MS_PER_ROW = 0.07  # normalise + indices + grouping after the download (the test DB, site scale)
# RC8 I9: reading the server's row cache (its parquet slices) — a load all from the cache (342,429 rows) said "about 29 s"
# and took 52 s: the cached rows were counted as nothing. Learned from the loads read wholly from the cache.
DEFAULT_CACHE_MS_PER_ROW = 0.06


def estimate(site, rows: int, aggregate_s: float, login_ms: float | None, download_rows: int | None = None,
             cache_rows: int | None = None) -> dict:
    """Load time = login + aggregation (the preview statements) + rows ÷ rows/s + reading the cached rows + the
    processing after the download (rows × measured ms per row — the analysis is most of a long load). download_rows: the
    rows still read from the DB when the cache holds the rest (default all); cache_rows: the rows the cache holds."""
    rps, src = rows_per_s(site)
    st = load().get(site.id, {})
    login_s = (login_ms if login_ms is not None else st.get("login_ms", 200.0)) / 1000
    download_s = (rows if download_rows is None else download_rows) / rps if rps else 0.0
    process_s = rows * float(st.get("process_ms_per_row", DEFAULT_PROCESS_MS_PER_ROW)) / 1000
    cache_s = (cache_rows or 0) * float(st.get("cache_ms_per_row", DEFAULT_CACHE_MS_PER_ROW)) / 1000
    return {"expected_s": round(login_s + aggregate_s + download_s + cache_s + process_s, 2), "rows_per_s": round(rps),
            "rows_per_s_source": src,
            "parts_s": {"login": round(login_s, 2), "aggregate": round(aggregate_s, 2), "download": round(download_s, 1),
                        "cache": round(cache_s, 1), "process": round(process_s, 1)}}


def record_process(site_id: str, rows: int, seconds: float) -> None:
    """After a load: ms per row spent after the download (normalise, indices, grouping, save)."""
    if rows < 1000 or seconds <= 0:
        return
    with _LOCK:
        d = load()
        cur = d.get(site_id, {})
        new = seconds * 1000 / rows
        old = cur.get("process_ms_per_row")
        cur["process_ms_per_row"] = round(new if not old else 0.5 * old + 0.5 * new, 4)
        d[site_id] = cur
        f = _file()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")


def record_cache(site_id: str, rows: int, seconds: float) -> None:
    """RC8 I9: after a load read wholly from the server's cache — ms per cached row (half old, half new)."""
    if rows < 1000 or seconds <= 0:
        return
    with _LOCK:
        d = load()
        cur = d.get(site_id, {})
        new = seconds * 1000 / rows
        old = cur.get("cache_ms_per_row")
        cur["cache_ms_per_row"] = round(new if not old else 0.5 * old + 0.5 * new, 4)
        d[site_id] = cur
        f = _file()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")


def record_load(site_id: str, rows: int, seconds: float, login_ms: float | None) -> None:
    """After a load: the measured download speed (half old, half new — one slow load does not swing it)."""
    if rows < 1000 or seconds <= 0:
        return
    with _LOCK:
        d = load()
        cur = d.get(site_id, {})
        new = rows / seconds
        old = cur.get("rows_per_s")
        cur["rows_per_s"] = round(new if not old else 0.5 * old + 0.5 * new)
        if login_ms is not None:
            cur["login_ms"] = login_ms
        cur["loads"] = int(cur.get("loads", 0)) + 1
        cur["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        d[site_id] = cur
        f = _file()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")


def usual(site_id: str) -> dict:
    """The site's usual values for the DB wait causes (E5a): ping ms, first-row wait of a download page, rows/s,
    login ms — moving medians of the last loads (None until measured)."""
    st = load().get(site_id, {})
    return {"ping_ms": st.get("ping_ms"), "first_row_s": st.get("first_row_s"), "rows_per_s": st.get("rows_per_s"),
            "login_ms": st.get("login_ms")}


def record_waits(site_id: str, pings_ms: list[float], first_rows_s: list[float]) -> None:
    """After a load: pings and the download pages' first-row waits into moving windows (median of the last 15)."""
    from barshape.dbsource.waitcause import median_push
    if not pings_ms and not first_rows_s:
        return
    with _LOCK:
        d = load()
        cur = d.get(site_id, {})
        for key, vals in (("ping_ms", pings_ms), ("first_row_s", first_rows_s)):
            win = list(cur.get(f"{key}_window", []))
            med = cur.get(key)
            for v in vals:
                win, med = median_push(win, v)
            cur[f"{key}_window"], cur[key] = [round(x, 4) for x in win], (round(med, 4) if med is not None else None)
        d[site_id] = cur
        f = _file()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
