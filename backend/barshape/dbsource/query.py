"""SQL for log.BarsData — read only, every table reference WITH (NOLOCK), columns always named.

Filters: equipments (EquipmentName, exact, several), models (Model, partial match, several), period
[from, to] on the site's local Time. Boundary option (D0 decision: default "roll complete"):
  roll_complete  rolls with at least one row in the period come in whole — step 1 finds the
                 (EquipmentId, Roll) pairs in the period and their FIRST_LAYER times within
                 [from − lookback, to + lookahead]; step 2 reads, per roll instance touching the
                 period, only [its FIRST_LAYER time, the next FIRST_LAYER time of the same pair)
                 (Roll values repeat over time: other instances of the pair are not read). A pair
                 whose rows in the period continue a roll begun earlier starts at its latest
                 FIRST_LAYER before the period (no start within lookback → from − lookback).
  time           only the rows inside the period
Parameters use %s (pymssql and python-tds). Identifiers come from the site configuration and are
bracket-quoted.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from .sites import Site

BOUNDARIES = ("roll_complete", "time")
ROLL_PAIRS_PER_QUERY = 200  # (EquipmentId = … AND Roll = … [AND Time window]) OR … terms per statement


@dataclass(frozen=True)
class Filter:
    t_from: datetime
    t_to: datetime
    equips: tuple[str, ...] = ()
    models: tuple[str, ...] = ()  # partial match (LIKE %x%)
    boundary: str = "roll_complete"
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
    """(logical name, column) of every column read, in result order: the mapped ones + FP channels."""
    out = [(k, c.name) for k, c in site.columns.items()]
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


def rolls_sql(site: Site, f: Filter) -> tuple[str, list]:
    """Step 1: the (EquipmentId, Roll) pairs with a row in the period, with the roll starts in the
    period and whether the pair's first row there continues a roll begun earlier (→ roll count)."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    tc, first = ident(site.col("time")), ident(site.col("first_layer"))
    sql = (f"SELECT {ident(site.col('equip_id'))}, {ident(site.col('roll'))}, "
           f"SUM(CASE WHEN {first} = 1 THEN 1 ELSE 0 END), MIN({tc}), MIN(CASE WHEN {first} = 1 THEN {tc} END) "
           f"FROM {table(site)} WHERE {' AND '.join(where)} "
           f"GROUP BY {ident(site.col('equip_id'))}, {ident(site.col('roll'))}")
    return sql, params


def rolls_in_period(rows: list[tuple]) -> int:
    """Roll instances touching the period from step-1 rows (equip, roll, starts, min time, min start):
    the roll starts in the period, plus per equipment one roll begun earlier when the equipment's first
    row in the period is not a roll start."""
    per_eq: dict = {}
    n = 0
    for e, _, starts, t_min, t_first in rows:
        n += int(starts or 0)
        lo, first = per_eq.get(e, (None, None))
        lo = t_min if lo is None or (t_min is not None and t_min < lo) else lo
        first = t_first if first is None or (t_first is not None and t_first < first) else first
        per_eq[e] = (lo, first)
    return n + sum(1 for lo, first in per_eq.values() if lo is not None and (first is None or lo < first))


def starts_sql(site: Site, f: Filter, pairs: list[tuple]) -> tuple[str, list]:
    """Step 1b: FIRST_LAYER times of these (EquipmentId, Roll) pairs within the read window."""
    t0, t1 = window(f)
    where, params = _filters(site, f, t0, t1)
    e_c, r_c, tc = ident(site.col("equip_id")), ident(site.col("roll")), ident(site.col("time"))
    where.append(f"{ident(site.col('first_layer'))} = 1")
    where.append("(" + " OR ".join(f"({e_c} = %s AND {r_c} = %s)" for _ in pairs) + ")" if pairs else "1 = 0")
    for e, r in pairs:
        params += [e, r]
    return f"SELECT {e_c}, {r_c}, {tc} FROM {table(site)} WHERE {' AND '.join(where)}", params


def instance_windows(step1: list[tuple], starts: dict[tuple, list], f: Filter) -> list[tuple]:
    """(equip, roll, from, to | None) per roll instance touching the period: from = its FIRST_LAYER
    time, to = the next FIRST_LAYER time of the same pair (exclusive; None = up to the read window).
    step1 rows: (equip, roll, starts in period, min time in period, first start in period)."""
    lo = window(f)[0]
    out = []
    for e, r, _, t_min, t_first in step1:
        s = sorted(starts.get((e, r), []))
        firsts = [t for t in s if f.t_from <= t <= f.t_to]
        if t_first is None or (t_min is not None and t_min < t_first):  # continues a roll begun earlier
            before = [t for t in s if t < f.t_from]
            firsts.insert(0, before[-1] if before else lo)
        for a in firsts:
            nxt = next((t for t in s if t > a), None)
            out.append((e, r, a, nxt))
    return out


def _rows_where(site: Site, f: Filter, pairs: list[tuple] | None) -> tuple[list[str], list]:
    """pairs: (equip, roll) — the whole read window — or (equip, roll, from, to | None) instance windows."""
    t0, t1 = window(f)
    where, params = _filters(site, f, t0, t1)
    if f.boundary == "roll_complete":
        e_c, r_c, tc = ident(site.col("equip_id")), ident(site.col("roll")), ident(site.col("time"))
        terms = []
        for p in pairs or []:
            term = f"{e_c} = %s AND {r_c} = %s"
            params += [p[0], p[1]]
            if len(p) == 4:
                term += f" AND {tc} >= %s"
                params.append(p[2])
                if p[3] is not None:
                    term += f" AND {tc} < %s"
                    params.append(p[3])
            terms.append(f"({term})")
        where.append("(" + " OR ".join(terms) + ")" if terms else "1 = 0")
    return where, params


def count_sql(site: Site, f: Filter, pairs: list[tuple] | None) -> tuple[str, list]:
    """Rows step 2 will read, their time range and the number of equipments (preview)."""
    where, params = _rows_where(site, f, pairs)
    tc = ident(site.col("time"))
    sql = (f"SELECT COUNT(*), MIN({tc}), MAX({tc}), COUNT(DISTINCT {ident(site.col('equip_id'))}), "
           f"MIN({ident(site.col('index'))}), MAX({ident(site.col('index'))}) FROM {table(site)} WHERE {' AND '.join(where)}")
    return sql, params


def rows_sql(site: Site, f: Filter, pairs: list[tuple] | None, after_index: int, chunk: int) -> tuple[str, list]:
    """One key-set page of step 2: rows with BarsDataIndex > after_index, in index order."""
    where, params = _rows_where(site, f, pairs)
    idx = ident(site.col("index"))
    cols = ", ".join(ident(c) for _, c in select_columns(site))
    sql = (f"SELECT TOP ({int(chunk)}) {cols} FROM {table(site)} WHERE {idx} > %s AND {' AND '.join(where)} "
           f"ORDER BY {idx}")
    return sql, [after_index, *params]


def models_sql(site: Site, f: Filter) -> tuple[str, list]:
    """Models with a row in the period (merge check: a model the dataset does not have yet)."""
    where, params = _filters(site, f, f.t_from, f.t_to)
    m = ident(site.col("model"))
    return f"SELECT DISTINCT {m} FROM {table(site)} WHERE {' AND '.join(where)}", params


def catalog_sql(site: Site, since: datetime) -> tuple[str, list]:
    """Equipments and models seen since `since` (for the ① filter lists)."""
    sql = (f"SELECT {ident(site.col('equip_name'))}, {ident(site.col('model'))}, COUNT(*), MAX({ident(site.col('time'))}) "
           f"FROM {table(site)} WHERE {ident(site.col('time'))} >= %s "
           f"GROUP BY {ident(site.col('equip_name'))}, {ident(site.col('model'))}")
    return sql, [since]


def pair_chunks(pairs: list[tuple]) -> list[list[tuple]]:
    return [pairs[i:i + ROLL_PAIRS_PER_QUERY] for i in range(0, len(pairs), ROLL_PAIRS_PER_QUERY)] or [[]]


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


@dataclass
class Preview:
    rows: int
    t_min: datetime | None
    t_max: datetime | None
    n_equips: int
    n_rolls: int  # roll instances touching the period (Roll values repeat over time)
    index_min: int | None
    index_max: int | None
    est_bytes: int
    pairs: list[tuple] = field(default_factory=list)  # roll_complete: (equip, roll, from, to | None) instance windows

    def public(self) -> dict:
        return {"rows": self.rows, "t_min": self.t_min.isoformat() if self.t_min else None,
                "t_max": self.t_max.isoformat() if self.t_max else None, "n_equips": self.n_equips,
                "n_rolls": self.n_rolls, "est_bytes": self.est_bytes}


def preview(cur, site: Site, f: Filter) -> Preview:
    """Step 1 (+ count of step 2): what a load of this filter would read."""
    pairs: list[tuple] = []
    sql, p = rolls_sql(site, f)
    assert_nolock(sql)
    cur.execute(sql, tuple(p))
    step1 = cur.fetchall()
    n_rolls = rolls_in_period(step1)
    if f.boundary == "roll_complete":
        starts: dict[tuple, list] = {}
        for chunk in pair_chunks([(r[0], r[1]) for r in step1]):
            if not chunk:
                continue
            sql, p = starts_sql(site, f, chunk)
            assert_nolock(sql)
            cur.execute(sql, tuple(p))
            for e, r, t in cur.fetchall():
                starts.setdefault((e, r), []).append(t)
        pairs = instance_windows(step1, starts, f)
    total, t_min, t_max, n_eq, i_min, i_max = 0, None, None, 0, None, None
    eq_ids: set = set()
    for chunk in pair_chunks(pairs) if f.boundary == "roll_complete" else [None]:
        sql, p = count_sql(site, f, chunk)
        assert_nolock(sql)
        cur.execute(sql, tuple(p))
        c, lo, hi, ne, imin, imax = cur.fetchone()
        total += int(c or 0)
        t_min = lo if t_min is None or (lo is not None and lo < t_min) else t_min
        t_max = hi if t_max is None or (hi is not None and hi > t_max) else t_max
        i_min = imin if i_min is None or (imin is not None and imin < i_min) else i_min
        i_max = imax if i_max is None or (imax is not None and imax > i_max) else i_max
        n_eq = max(n_eq, int(ne or 0))
        eq_ids |= {p[0] for p in chunk or []}
    return Preview(rows=total, t_min=t_min, t_max=t_max, n_equips=len(eq_ids) or n_eq, n_rolls=n_rolls,
                   index_min=i_min, index_max=i_max, est_bytes=total * row_bytes(site), pairs=pairs)
