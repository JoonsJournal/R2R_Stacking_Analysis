"""SQL for log.BarsData — read only, every table reference WITH (NOLOCK), columns always named.

Filters: equipments (EquipmentName, exact, several), models (Model, partial match, several), period
[from, to] on the site's local Time. Boundary option (default "time", 2026-11-06):
  time           only the rows inside the period; a bar cut at a period edge is joined with its other
                 part when that is loaded too (dbsource.stitch)
  roll_complete  advanced / on trial — the (EquipmentName, roll code) pairs of the period (Stats_Covering), then
                 per pair one seek (Equip_Roll_Detail) for its pieces (idle gaps > 180 min) within
                 [from − lookback, to + lookahead]; the pieces touching the period are read by seek.
                 No OR list growing with the number of rolls. FIRST_LAYER is not used.
Parameters use %s (pymssql and python-tds). Identifiers come from the site configuration and are
bracket-quoted.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from . import cancel
from .sites import Site

BOUNDARIES = ("roll_complete", "time")


@dataclass(frozen=True)
class Filter:
    t_from: datetime
    t_to: datetime
    equips: tuple[str, ...] = ()
    models: tuple[str, ...] = ()  # partial match (LIKE %x%)
    boundary: str = "time"
    lookback_days: float = 3.0
    lookahead_days: float = 3.0

    def __post_init__(self):
        if self.boundary not in BOUNDARIES:
            raise ValueError(f"boundary must be one of {BOUNDARIES}")
        if self.t_to < self.t_from:
            raise ValueError("기간의 끝이 시작보다 앞입니다")


def ident(name: str) -> str:
    """[schema].[table] / [column] — ] doubled inside brackets."""
    return ".".join(f"[{p.replace(']', ']]')}]" for p in name.split("."))


def table(site: Site) -> str:
    return f"{ident(site.table)} WITH (NOLOCK)"


def select_columns(site: Site) -> list[tuple[str, str]]:
    """(logical name, column) of every column read, in result order: the mapped ones + FP channels. An optional column
    (schema.OPTIONAL) only where the site's table is known to have it (columns.py — U-133 · review S5-5 B1)."""
    from . import columns, schema
    have = columns.present(site.id)
    out = [(k, c.name) for k, c in site.columns.items() if k not in schema.OPTIONAL or k in have]
    for i, dx, dy, en in site.fp_columns():
        out += [(f"fp{i}_dx", dx), (f"fp{i}_dy", dy), (f"fp{i}_enable", en)]
    return out


def _like(v: str) -> str:
    return "%" + v.replace("[", "[[]").replace("%", "[%]").replace("_", "[_]") + "%"


def _filters(site: Site, f: Filter, t0: datetime, t1: datetime) -> tuple[list[str], list]:
    where = [f"{ident(site.col('time'))} >= %s", f"{ident(site.col('time'))} <= %s"]
    params: list = [t0, t1]
    if f.equips:
        where.append(f"{ident(site.col('equip_name'))} IN ({', '.join(['%s'] * len(f.equips))})")
        params += list(f.equips)
    if f.models:
        where.append("(" + " OR ".join(f"{ident(site.col('model'))} LIKE %s" for _ in f.models) + ")")
        params += [_like(m) for m in f.models]
    return where, params


def window(f: Filter) -> tuple[datetime, datetime]:
    """Time range read in step 2 (roll complete reaches before / after the period)."""
    if f.boundary == "time":
        return f.t_from, f.t_to
    return f.t_from - timedelta(days=f.lookback_days), f.t_to + timedelta(days=f.lookahead_days)


def rolls_sql(site: Site, f: Filter, gap_minutes: float) -> tuple[str, list]:
    """Step 1: the (EquipmentName, roll code) pairs with a row in the period, their rows and the number
    of idle gaps > gap_minutes inside the period (LAG over Time per pair) → rolls = Σ (1 + gaps), the
    same split rule as normalize / rolls (FIRST_LAYER is not used)."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    e_c, r_c, tc = ident(site.col("equip_name")), ident(site.col("roll")), ident(site.col("time"))
    inner = (f"SELECT {e_c} AS e, {r_c} AS r, CASE WHEN DATEDIFF(second, LAG({tc}) OVER (PARTITION BY {e_c}, {r_c} "
             f"ORDER BY {tc}), {tc}) > %s THEN 1 ELSE 0 END AS brk FROM {table(site)} WHERE {' AND '.join(where)}")
    return f"SELECT e, r, COUNT(*), SUM(brk) FROM ({inner}) AS x GROUP BY e, r", [int(gap_minutes * 60), *params]


def pairs_sql(site: Site, f: Filter) -> tuple[str, list]:
    """Fast step: the (EquipmentName, roll code) pairs with a row in the period and their rows (Stats_Covering)."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    e_c, r_c = ident(site.col("equip_name")), ident(site.col("roll"))
    return f"SELECT {e_c}, {r_c}, COUNT(*) FROM {table(site)} WHERE {' AND '.join(where)} GROUP BY {e_c}, {r_c}", params


def rolls_span_sql(site: Site, f: Filter, gap_minutes: float) -> tuple[str, list]:
    """rolls_sql with each pair's first and last time — pieces of one roll read from the DB and from the
    cache are joined across a run boundary by the same idle-gap rule (dbsource.cache.preview)."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    e_c, r_c, tc = ident(site.col("equip_name")), ident(site.col("roll")), ident(site.col("time"))
    inner = (f"SELECT {e_c} AS e, {r_c} AS r, {tc} AS t, CASE WHEN DATEDIFF(second, LAG({tc}) OVER (PARTITION BY {e_c}, {r_c} "
             f"ORDER BY {tc}), {tc}) > %s THEN 1 ELSE 0 END AS brk FROM {table(site)} WHERE {' AND '.join(where)}")
    return f"SELECT e, r, COUNT(*), SUM(brk), MIN(t), MAX(t) FROM ({inner}) AS x GROUP BY e, r", [int(gap_minutes * 60), *params]


def count_sql(site: Site, f: Filter) -> tuple[str, list]:
    """Rows of the period, their time range, equipments and BarsDataIndex range (Time-leading index)."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    tc, idx = ident(site.col("time")), ident(site.col("index"))
    sql = (f"SELECT COUNT(*), MIN({tc}), MAX({tc}), COUNT(DISTINCT {ident(site.col('equip_name'))}), MIN({idx}), MAX({idx}) "
           f"FROM {table(site)} WHERE {' AND '.join(where)}")
    return sql, params


def pieces_sql(site: Site, f: Filter, equip: str, roll: str, gap_minutes: float) -> tuple[str, list]:
    """Roll complete, one seek per pair (EquipmentName, Roll, Time index): the pair's rows within the read
    window split at idle gaps > gap_minutes → (piece, first, last time, rows, min / max index)."""
    lo, hi = window(f)
    one = Filter(lo, hi, (equip,), f.models, "time")
    where, params = _filters(site, one, lo, hi)
    where.append(f"{ident(site.col('roll'))} = %s")
    tc, idx = ident(site.col("time")), ident(site.col("index"))
    inner = (f"SELECT {idx} AS i, {tc} AS t, CASE WHEN DATEDIFF(second, LAG({tc}) OVER (ORDER BY {tc}, {idx}), {tc}) > %s "
             f"THEN 1 ELSE 0 END AS brk FROM {table(site)} WHERE {' AND '.join(where)}")
    mid = f"SELECT i, t, SUM(brk) OVER (ORDER BY t, i ROWS UNBOUNDED PRECEDING) AS g FROM ({inner}) AS a"
    sql = f"SELECT g, MIN(t), MAX(t), COUNT(*), MIN(i), MAX(i) FROM ({mid}) AS b GROUP BY g"
    return sql, [int(gap_minutes * 60), *params, roll]


def window_rows_sql(site: Site, f: Filter, w: tuple, after_index: int, chunk: int) -> tuple[str, list]:
    """One page of a roll-complete piece w = (equip, roll, first, last, …): EquipmentName / Roll / Time seek."""
    equip, roll, t0, t1 = w[:4]
    one = Filter(t0, t1, (equip,), f.models, "time")
    where, params = _filters(site, one, t0, t1)
    where.append(f"{ident(site.col('roll'))} = %s")
    idx = ident(site.col("index"))
    cols = ", ".join(ident(c) for _, c in select_columns(site))
    sql = f"SELECT TOP ({int(chunk)}) {cols} FROM {table(site)} WHERE {idx} > %s AND {' AND '.join(where)} ORDER BY {idx}"
    return sql, [after_index, *params, roll]


def range_rows_sql(site: Site, f: Filter, after_index: int, hi: int, chunk: int) -> tuple[str, list]:
    """One page of a PK range read: BarsDataIndex in (after, hi] (clustered seek) and the period / filters."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    idx = ident(site.col("index"))
    cols = ", ".join(ident(c) for _, c in select_columns(site))
    sql = (f"SELECT TOP ({int(chunk)}) {cols} FROM {table(site)} WHERE {idx} > %s AND {idx} <= %s AND {' AND '.join(where)} "
           f"ORDER BY {idx}")
    return sql, [after_index, hi, *params]


def equip_rows_sql(site: Site, f: Filter, equip: str, after_index: int, chunk: int) -> tuple[str, list]:
    """One page of one equipment in the period (EquipmentName-leading index seek)."""
    one = Filter(f.t_from, f.t_to, (equip,), f.models, f.boundary, f.lookback_days, f.lookahead_days)
    where, params = _filters(site, one, f.t_from, f.t_to)
    idx = ident(site.col("index"))
    cols = ", ".join(ident(c) for _, c in select_columns(site))
    sql = (f"SELECT TOP ({int(chunk)}) {cols} FROM {table(site)} WHERE {idx} > %s AND {' AND '.join(where)} ORDER BY {idx}")
    return sql, [after_index, *params]


def models_sql(site: Site, f: Filter) -> tuple[str, list]:
    """Models with a row in the period (merge check: a model the dataset does not have yet)."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    m = ident(site.col("model"))
    return f"SELECT DISTINCT {m} FROM {table(site)} WHERE {' AND '.join(where)}", params


def catalog_sql(site: Site, since: datetime, until: datetime | None = None) -> tuple[str, list]:
    """Equipments and models with rows in [since, until] (Stats_Covering: Time, EquipmentName, Model)."""
    tc, e_c, m_c = ident(site.col("time")), ident(site.col("equip_name")), ident(site.col("model"))
    where, params = [f"{tc} >= %s"], [since]
    if until is not None:
        where.append(f"{tc} <= %s")
        params.append(until)
    sql = (f"SELECT {e_c}, {m_c}, COUNT(*), MAX({tc}) FROM {table(site)} WHERE {' AND '.join(where)} GROUP BY {e_c}, {m_c}")
    return sql, params


def last_time_sql(site: Site) -> tuple[str, list]:
    """The newest row's Time (the end of the Time-leading index: instant)."""
    return f"SELECT MAX({ident(site.col('time'))}) FROM {table(site)}", []


_FROM = re.compile(r"\b(FROM|JOIN)\s+(\[[^\]]+\](?:\.\[[^\]]+\])*|\w+(?:\.\w+)*)(\s+WITH\s*\(\s*NOLOCK\s*\))?", re.I)


def assert_nolock(sql: str) -> None:
    """Every FROM / JOIN target must carry WITH (NOLOCK) and the statement must be a SELECT."""
    if not sql.lstrip().upper().startswith("SELECT"):
        raise ValueError("SELECT 만 허용됩니다")
    refs = _FROM.findall(sql)
    if not refs or any(not m[2] for m in refs):
        raise ValueError(f"WITH (NOLOCK) 이 없는 테이블 참조: {sql[:120]}")


# rough bytes per value for the preview estimate, from the column type hints
_SIZES = {"bigint": 8, "int": 4, "smallint": 2, "tinyint": 1, "bit": 1, "float": 8, "real": 4, "datetime2": 8,
          "datetime": 8, "date": 3}


def row_bytes(site: Site) -> int:
    n = 0
    for k, c in site.columns.items():
        t = c.type.lower()
        n += _SIZES.get(t.split("(")[0], 12 if "char" in t else 8)
    return n + len(site.fp_columns()) * (8 + 8 + 1)


PREVIEW_STAGES = [("count", "행 수 집계"), ("rolls", "설비·롤 목록"), ("pk", "PK 범위 계산"),
                  ("estimate", "예상 시간 계산"), ("exact", "롤 수 확인")]


@dataclass
class Preview:
    rows: int  # rows a load reads (time cut: the period; roll complete: the pieces' rows)
    t_min: datetime | None
    t_max: datetime | None
    n_equips: int
    n_rolls: int  # ≈ pairs until the exact count (LAG, idle gaps > roll_gap_minutes_db) is done
    index_min: int | None
    index_max: int | None
    est_bytes: int
    rows_time: int = 0  # rows of the period itself (the "시각으로 자르기" count)
    n_rolls_exact: bool = False
    windows: list[tuple] = field(default_factory=list)  # roll complete: (equip, roll, first, last, rows, min idx, max idx)
    timings: dict = field(default_factory=dict)  # stage → seconds
    cache: dict | None = None  # cache.preview: {pct, slices, cached_slices, cache_rows, db_rows, ignored}

    def public(self) -> dict:
        return {"rows": self.rows, "rows_time": self.rows_time, "t_min": self.t_min.isoformat() if self.t_min else None,
                "t_max": self.t_max.isoformat() if self.t_max else None, "n_equips": self.n_equips,
                "n_rolls": self.n_rolls, "n_rolls_exact": self.n_rolls_exact, "est_bytes": self.est_bytes,
                "timings": {k: round(v, 3) for k, v in self.timings.items()}, "cache": self.cache}


def preview(cur, site: Site, f: Filter, on_stage=None, cancelled=None, exact_rolls: bool = True) -> Preview:
    """What a load of this filter would read, in stages (PREVIEW_STAGES): on_stage(key, partial Preview) is
    called when a stage starts and once more at the end; cancelled() is checked between statements."""
    import time as _t
    from .normalize import gap_minutes
    pv = Preview(rows=0, t_min=None, t_max=None, n_equips=0, n_rolls=0, index_min=None, index_max=None, est_bytes=0)

    def stage(key):
        if cancelled and cancelled():
            raise InterruptedError
        if on_stage:
            on_stage(key, pv)
        return _t.perf_counter()

    def run(sql, params):
        assert_nolock(sql)
        return cancel.run(cur, sql, params, cancelled)  # a CancelToken stops it mid-statement (E4)

    t = stage("count")
    c, lo, hi, ne, imin, imax = run(*count_sql(site, f))[0]
    pv.rows = pv.rows_time = int(c or 0)
    pv.t_min, pv.t_max, pv.n_equips, pv.index_min, pv.index_max = lo, hi, int(ne or 0), imin, imax
    pv.timings["count"] = _t.perf_counter() - t
    t = stage("rolls")
    pairs = run(*pairs_sql(site, f))
    pv.n_rolls, pv.n_equips = len(pairs), len({str(r[0]) for r in pairs}) or pv.n_equips
    pv.timings["rolls"] = _t.perf_counter() - t
    t = stage("pk")
    if f.boundary == "roll_complete":  # one seek per pair, the pieces touching the period
        gap = gap_minutes()
        rows = 0
        for e, r, _ in pairs:
            for _, first, last, n, i0, i1 in run(*pieces_sql(site, f, e, r, gap)):
                if first <= f.t_to and last >= f.t_from:
                    pv.windows.append((e, r, first, last, int(n), int(i0), int(i1)))
                    rows += int(n)
            if cancelled and cancelled():
                raise InterruptedError
        pv.rows = rows
        if pv.windows:
            pv.t_min, pv.t_max = min(w[2] for w in pv.windows), max(w[3] for w in pv.windows)
            pv.index_min, pv.index_max = min(w[5] for w in pv.windows), max(w[6] for w in pv.windows)
        pv.n_rolls, pv.n_rolls_exact = len(pv.windows), True
    pv.est_bytes = pv.rows * row_bytes(site)
    pv.timings["pk"] = _t.perf_counter() - t
    stage("estimate")  # the caller adds the time estimate (site rows/s, login)
    if exact_rolls and not pv.n_rolls_exact:
        t = stage("exact")
        step = run(*rolls_sql(site, f, gap_minutes()))
        pv.n_rolls, pv.n_rolls_exact = sum(1 + int(r[3] or 0) for r in step), True
        pv.timings["exact"] = _t.perf_counter() - t
    if on_stage:
        on_stage("done", pv)
    return pv
