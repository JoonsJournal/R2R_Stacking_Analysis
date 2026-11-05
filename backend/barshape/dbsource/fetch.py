"""Key-set paged reading of log.BarsData (BarsDataIndex > last, in index order), with progress
(rows, estimated bytes, MB/s, time left) and cancellation between pages."""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass

from . import query
from .sites import Site

CHUNK_ROWS = 20_000


@dataclass
class Progress:
    rows: int
    rows_total: int
    bytes: int
    bytes_total: int
    elapsed_s: float
    current: str

    @property
    def rate_bps(self) -> float:
        return self.bytes / self.elapsed_s if self.elapsed_s > 0 else 0.0

    @property
    def eta_s(self) -> float | None:
        if not self.rows or self.rows >= self.rows_total:
            return None
        return self.elapsed_s / self.rows * (self.rows_total - self.rows)


def fetch(cur, site: Site, f: query.Filter, pv: query.Preview, chunk: int = CHUNK_ROWS,
          progress: Callable[[Progress], None] | None = None,
          cancelled: Callable[[], bool] | None = None) -> tuple[list[str], list[tuple]]:
    """(logical column names, rows) of every row the preview counted. InterruptedError on cancel."""
    names = [k for k, _ in query.select_columns(site)]
    per_row = query.row_bytes(site)
    out: list[tuple] = []
    t0 = time.perf_counter()
    groups = query.pair_chunks(pv.pairs) if f.boundary == "roll_complete" else [None]
    for gi, pairs in enumerate(groups, 1):
        last = (pv.index_min or 0) - 1 if pv.index_min is not None else -1
        while True:
            if cancelled and cancelled():
                raise InterruptedError
            sql, params = query.rows_sql(site, f, pairs, last, chunk)
            query.assert_nolock(sql)
            cur.execute(sql, tuple(params))
            page = cur.fetchall()
            if not page:
                break
            out.extend(page)
            last = page[-1][names.index("index")]
            if progress:
                progress(Progress(rows=len(out), rows_total=max(pv.rows, len(out)), bytes=len(out) * per_row,
                                  bytes_total=max(pv.rows, len(out)) * per_row, elapsed_s=time.perf_counter() - t0,
                                  current=f"묶음 {gi}/{len(groups)} · {len(out):,}/{pv.rows:,}행"))
            if len(page) < chunk:
                break
    return names, out
