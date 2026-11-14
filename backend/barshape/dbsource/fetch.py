"""Reading log.BarsData for a load, with progress (rows, bytes, MB/s, time left) and cancellation.

Methods (부산 measurements, 2026-11-06), the one chosen is named in the progress text:
  PK 범위 읽기   the period → BarsDataIndex range [MIN, MAX] of its rows (Time-leading index, from the
               preview), then `Index BETWEEN … AND Time BETWEEN … [AND EquipmentName IN …]` on the
               clustered key, split into `connections` equal parts read at once (default 2, at most 3)
  설비별 seek   when the chosen equipments are fewer than 10 % of all: per equipment on the
               EquipmentName-leading index
  롤 완결       advanced: each roll piece of the preview by an EquipmentName / Roll / Time seek
Pages of `chunk` rows (default 50 000) in index order; a failing page is retried 3 times on a fresh
connection (pool) before the load fails as 연결 끊김 / 시간 초과. A paused load (CancelToken.pause, E5b) waits
between pages with its connection back in the pool; the pages read stay in memory, resume reads on.
"""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

from . import cancel, query
from .sites import Site

CHUNK_ROWS = 50_000
RETRIES = 3
SEEK_SHARE = 0.10  # chosen equipments < 10 % of all → per-equipment seek


@dataclass
class Progress:
    rows: int
    rows_total: int
    bytes: int
    bytes_total: int
    elapsed_s: float
    current: str
    method: str = ""
    pages: int = 0  # pages read (kept in memory while a load is paused)

    @property
    def rate_bps(self) -> float:
        return self.bytes / self.elapsed_s if self.elapsed_s > 0 else 0.0

    @property
    def rows_per_s(self) -> float:
        return self.rows / self.elapsed_s if self.elapsed_s > 0 else 0.0

    @property
    def eta_s(self) -> float | None:
        if not self.rows or self.rows >= self.rows_total:
            return None
        return self.elapsed_s / self.rows * (self.rows_total - self.rows)


def choose(site: Site, f: query.Filter, n_equips_all: int | None, connections: int, chunk: int = CHUNK_ROWS) -> tuple[str, str]:
    """(method, why) — shown in the progress text."""
    if f.boundary == "roll_complete":
        return "roll", "롤 완결 (고급): 롤 조각마다 seek"
    if f.equips and n_equips_all and len(f.equips) < SEEK_SHARE * n_equips_all:
        return "seek", f"설비별 seek — 고른 설비 {len(f.equips)}대 < 전체 {n_equips_all}대의 10 %"
    return "range", f"PK 범위 읽기 — 연결 {connections}개, {chunk:,}행씩"


def split(lo: int, hi: int, k: int) -> list[tuple[int, int]]:
    """[lo, hi] into k contiguous index ranges (lo−1, hi_i] for the page reader."""
    k = max(1, min(k, hi - lo + 1))
    step = (hi - lo + 1) / k
    edges = [lo - 1 + round(step * i) for i in range(k)] + [hi]
    return [(edges[i], edges[i + 1]) for i in range(k)]


def fetch(src, site: Site, f: query.Filter, pv: query.Preview, chunk: int | None = None,
          progress: Callable[[Progress], None] | None = None, cancelled: Callable[[], bool] | None = None,
          connections: int | None = None, n_equips_all: int | None = None, as_frame: bool = False):
    """(logical column names, rows in index order). `src` = a SitePool (pooled connections, parallel,
    retries) or one cursor (single connection, no retry). InterruptedError on cancel. as_frame: each page made a
    frame as it arrives (stitch.rows_frame's conversion) and the rows returned as one frame — the tuples of a
    company-scale day (≈ 2 GB of Python objects) are never held together (rc4 load memory)."""
    names = [k for k, _ in query.select_columns(site)]
    per_row = query.row_bytes(site)
    chunk = int(chunk or site.chunk_rows or CHUNK_ROWS)
    pooled = hasattr(src, "cursor") and hasattr(src, "free")
    k = int(connections or (site.connections if pooled else 1)) if pooled else 1
    method, why = choose(site, f, n_equips_all, k, chunk)
    t0 = time.perf_counter()
    lock = threading.Lock()
    state = {"rows": 0, "done": 0}
    idx_col = names.index("index")
    stop = threading.Event()

    def report(parts_total: int) -> None:
        if progress:
            with lock:
                n = state["rows"]
                progress(Progress(pages=state.get("pages", 0), rows=n, rows_total=max(pv.rows, n), bytes=n * per_row, bytes_total=max(pv.rows, n) * per_row,
                                  elapsed_s=time.perf_counter() - t0, method=why,
                                  current=f"{why} · 조각 {state['done']}/{parts_total} · {n:,}/{pv.rows:,}행"))

    def pages(cur_ctx, make_sql, parts_total: int) -> list[tuple]:
        """Key-set pages of one part; a failing page is retried on a fresh connection (pool)."""
        out: list = []
        last = None
        hold = getattr(cancelled, "hold", None)  # E5b: a paused load waits here, between pages, holding no connection
        while True:
            if hold is not None:
                hold()
            if stop.is_set() or (cancelled and cancelled()):
                stop.set()
                raise InterruptedError
            for attempt in range(RETRIES + 1):
                try:
                    with cur_ctx() as cur:
                        sql, params = make_sql(last)
                        query.assert_nolock(sql)
                        page = cancel.run(cur, sql, params, cancelled, what="page")  # cancel() stops it mid-statement (E4)
                    break
                except InterruptedError:
                    stop.set()
                    raise
                except Exception:
                    if cancelled and cancelled():
                        stop.set()
                        raise InterruptedError from None
                    if attempt == RETRIES or not pooled:
                        raise
                    time.sleep(0.2 * (attempt + 1))
            if not page:
                return out
            n_page = len(page)
            last = page[-1][idx_col]
            if as_frame:
                from .stitch import _frame
                out.append(_frame(names, page, None))
                del page
            else:
                out.extend(page)
            with lock:
                state["rows"] += n_page
                state["pages"] = state.get("pages", 0) + 1
            report(parts_total)
            if n_page < chunk:
                return out

    if pooled:
        cur_ctx = src.cursor
    else:
        from contextlib import nullcontext
        cur_ctx = lambda: nullcontext(src)  # noqa: E731

    jobs: list[Callable[[], list[tuple]]] = []
    if method == "roll":
        for w in pv.windows:
            jobs.append(lambda w=w: pages(cur_ctx, lambda last, w=w: query.window_rows_sql(
                site, f, w, -1 if last is None else last, chunk), len(pv.windows)))
    elif method == "seek":
        for e in f.equips:
            jobs.append(lambda e=e: pages(cur_ctx, lambda last, e=e: query.equip_rows_sql(site, f, e, -1 if last is None else last, chunk),
                                          len(f.equips)))
    elif pv.index_min is not None and pv.index_max is not None:
        parts = split(int(pv.index_min), int(pv.index_max), k)
        for a, b in parts:
            jobs.append(lambda a=a, b=b: pages(cur_ctx, lambda last, a=a, b=b: query.range_rows_sql(
                site, f, a if last is None else last, b, chunk), len(parts)))
    results: list[list[tuple]] = []
    if pooled and len(jobs) > 1 and k > 1:
        with ThreadPoolExecutor(max_workers=min(k, len(jobs))) as ex:
            futs = [ex.submit(j) for j in jobs]
            try:
                for fu in futs:
                    results.append(fu.result())
                    with lock:
                        state["done"] += 1
            except BaseException:
                stop.set()
                raise
    else:
        for j in jobs:
            results.append(j())
            with lock:
                state["done"] += 1
    if as_frame:
        import pandas as pd

        from .stitch import rows_frame
        frames = [fr for part in results for fr in part]
        # a decimal column all-NULL in some page comes as object there: numeric wherever any page made it numeric
        num = {c for fr in frames for c in fr.columns if fr[c].dtype.kind == "f"}
        df = pd.concat(frames, ignore_index=True) if frames else rows_frame(names, [])
        for c in num:
            if df[c].dtype == object:
                df[c] = pd.to_numeric(df[c], errors="coerce").astype("float64")
        del frames, results
        if method != "range" and len(df):
            df = df.sort_values("index", kind="stable", ignore_index=True)
        report(len(jobs))
        return names, df
    out = [r for part in results for r in part]
    if method != "range":
        out.sort(key=lambda r: r[idx_col])
    report(len(jobs))
    return names, out
