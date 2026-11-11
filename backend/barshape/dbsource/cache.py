"""Server-side cache of DB rows in 10-minute slices per site (5-1).

What is kept: the rows a load reads (logical column names, `stitch.rows_frame`), not normalised bars —
bars and rolls run across slices and are rebuilt from the union of rows anyway (stitch → normalize), so
cached rows give the same bars as rows read from the DB.

  <root>/<site>/manifest.json            fingerprint + {slice "YYYYMMDDTHHMM": {equips, rows, fetched_at}}
  <root>/<site>/<YYYYMMDD>/<HHMM>.parquet rows of the slice [start, start + 10 min) (Time, site wall clock)

A slice is kept only when it was read whole and without a model filter, and its end is before
"now − LAG" (the DB is written about 15 min late; later rows would be missed). `equips` = "*" (every
equipment) or the equipments it was read for. The fingerprint — table, column mapping and FP pattern,
cache schema — must match the site's settings, else the whole site cache is ignored (and replaced on the
next write).
"""

from __future__ import annotations

import hashlib
import json
import shutil
import threading
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd

from . import cancel
from .sites import Site

SCHEMA = 1
SLICE = timedelta(minutes=10)
LAG = timedelta(minutes=20)  # same as the [다음 1시간 →] cut: rows of the last ~15 min may still arrive
_LOCKS: dict[str, threading.Lock] = {}
_LOCKS_LOCK = threading.Lock()


def floor(t: datetime) -> datetime:
    return t.replace(minute=t.minute - t.minute % 10, second=0, microsecond=0)


def key(t: datetime) -> str:
    return f"{t:%Y%m%dT%H%M}"


def slices(t_from: datetime, t_to: datetime) -> list[datetime]:
    """Starts of the slices touching [t_from, t_to]."""
    out, s = [], floor(t_from)
    while s <= t_to:
        out.append(s)
        s += SLICE
    return out


def fingerprint(site: Site) -> dict:
    from .query import select_columns
    cols = json.dumps([select_columns(site), sorted(site.fp.items())], ensure_ascii=False, default=str)
    return {"schema": SCHEMA, "table": site.table, "columns": hashlib.sha256(cols.encode("utf-8")).hexdigest()[:16]}


def _lock(site_id: str) -> threading.Lock:
    with _LOCKS_LOCK:
        return _LOCKS.setdefault(site_id, threading.Lock())


@dataclass
class Plan:
    """A period against the cache: slices kept, runs of missing ones to read from the DB."""
    total: int
    cached: list[datetime]
    runs: list[tuple[datetime, datetime, bool]]  # (start, end exclusive, cacheable)
    ignored: str | None = None

    @property
    def pct(self) -> float:
        return round(100.0 * len(self.cached) / self.total, 1) if self.total else 0.0


@dataclass
class SiteCache:
    root: Path
    site: Site
    manifest: dict = field(default_factory=dict)
    ignored: str | None = None  # why the cache on disk is not used (settings changed)

    @classmethod
    def open(cls, root: Path, site: Site) -> SiteCache:
        c = cls(Path(root) / site.id, site)
        f = c.root / "manifest.json"
        fp = fingerprint(site)
        m = {"fingerprint": fp, "slices": {}}
        if f.exists():
            try:
                old = json.loads(f.read_text(encoding="utf-8"))
            except ValueError:
                old = None
            if old and old.get("fingerprint") == fp:
                m = old
            elif old:
                was = old.get("fingerprint") or {}
                why = [n for n, k in (("캐시 형식", "schema"), ("테이블", "table"), ("컬럼 매핑", "columns")) if was.get(k) != fp[k]]
                c.ignored = f"사이트 {site.id} 캐시를 쓰지 않음 — {'·'.join(why) or '설정'}이 바뀜 (새로 받는 조각부터 다시 쌓음)"
        c.manifest = m
        return c

    # ------------------------------------------------------------------ what is there
    def has(self, s: datetime, equips: tuple[str, ...]) -> bool:
        e = self.manifest["slices"].get(key(s))
        if e is None:
            return False
        if e["equips"] == "*":
            return True
        return bool(equips) and {x.upper() for x in equips} <= {x.upper() for x in e["equips"]}

    def plan(self, t_from: datetime, t_to: datetime, equips: tuple[str, ...], models: tuple[str, ...], now: datetime) -> Plan:
        """Slices of the period in the cache, and runs of the others (a run past now − LAG is not kept)."""
        edge = now - LAG
        ss = slices(t_from, t_to)
        cached = [s for s in ss if self.has(s, equips)]
        runs: list[tuple[datetime, datetime, bool]] = []
        for s in ss:
            if s in cached:
                continue
            keep = not models and s + SLICE <= edge
            if runs and runs[-1][1] == s and runs[-1][2] == keep:
                runs[-1] = (runs[-1][0], s + SLICE, keep)
            else:
                runs.append((s, s + SLICE, keep))
        return Plan(total=len(ss), cached=cached, runs=runs, ignored=self.ignored)

    # ------------------------------------------------------------------ rows
    def _file(self, s: datetime) -> Path:
        return self.root / f"{s:%Y%m%d}" / f"{s:%H%M}.parquet"

    def read(self, ss: list[datetime], equips: tuple[str, ...], models: tuple[str, ...], columns: list[str] | None = None) -> pd.DataFrame:
        """Rows of these slices, with the same equipment (exact) and model (partial, any case) filters as SQL.
        columns: only these (a preview needs 5 of the ~50)."""
        parts = [pd.read_parquet(self._file(s), columns=columns) for s in ss if self._file(s).exists()]
        if not parts:
            return pd.DataFrame()
        df = pd.concat(parts, ignore_index=True)
        if equips:
            df = df[df["equip_name"].astype(str).str.strip().str.upper().isin({e.strip().upper() for e in equips})]
        if models:
            m = df["model"].astype(str).str.upper()
            df = df[pd.concat([m.str.contains(x.upper(), regex=False) for x in models], axis=1).any(axis=1)]
        return df.reset_index(drop=True)

    def write(self, rows: pd.DataFrame, start: datetime, end: datetime, equips: tuple[str, ...], fetched_at: datetime) -> int:
        """Keep the slices of [start, end) read whole (empty ones too). Returns the slices written."""
        with _lock(self.site.id):
            if self.ignored:  # settings changed: drop the old cache before the first new slice
                for p in self.root.glob("*"):
                    if p.is_dir():
                        shutil.rmtree(p, ignore_errors=True)
                self.manifest = {"fingerprint": fingerprint(self.site), "slices": {}}
                self.ignored = None
            # one grouping by slice (a day = 144 slices of 1.3 M rows: filtering per slice took a minute)
            groups = dict(tuple(rows.groupby(pd.to_datetime(rows["time"]).dt.floor("10min"), sort=False))) if len(rows) else {}
            n = 0
            for s in slices(start, end - timedelta(microseconds=1)):
                part = groups.get(pd.Timestamp(s), rows.iloc[0:0])
                f = self._file(s)
                f.parent.mkdir(parents=True, exist_ok=True)
                if len(part.columns):
                    part.drop_duplicates("index", keep="last").to_parquet(f, index=False)
                old = self.manifest["slices"].get(key(s))
                eq = "*" if not equips else sorted({*equips, *(old["equips"] if old and old["equips"] != "*" else [])})
                self.manifest["slices"][key(s)] = {"equips": "*" if (old and old["equips"] == "*") else eq,
                                                   "rows": int(len(part)), "fetched_at": fetched_at.isoformat(timespec="seconds")}
                n += 1
            self._save()
            return n

    def _save(self) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        tmp = self.root / "manifest.json.tmp"
        tmp.write_text(json.dumps(self.manifest, ensure_ascii=False, indent=0), encoding="utf-8")
        tmp.replace(self.root / "manifest.json")

    def rows_in(self, ss: list[datetime]) -> int:
        return sum(int(self.manifest["slices"].get(key(s), {}).get("rows", 0)) for s in ss)

    def prune(self, days: float, now: datetime) -> int:
        """Drop slices older than `days` (by slice time). Returns how many."""
        cut = key(now - timedelta(days=days))
        with _lock(self.site.id):
            old = [k for k in self.manifest["slices"] if k < cut]
            for k in old:
                s = datetime.strptime(k, "%Y%m%dT%H%M")
                self._file(s).unlink(missing_ok=True)
                del self.manifest["slices"][k]
            for d in self.root.glob("*"):
                if d.is_dir() and not any(d.iterdir()):
                    d.rmdir()
            if old:
                self._save()
            return len(old)

    def clear(self) -> None:
        with _lock(self.site.id):
            shutil.rmtree(self.root, ignore_errors=True)
            self.manifest = {"fingerprint": fingerprint(self.site), "slices": {}}
            self.ignored = None

    def disk_bytes(self) -> int:
        return sum(p.stat().st_size for p in self.root.rglob("*.parquet")) if self.root.exists() else 0


# ---------------------------------------------------------------------- preview and load through the cache

def _bounds(f, a: datetime, b: datetime, keep: bool) -> tuple[datetime, datetime]:
    """What a run reads: whole slices when they are kept, else only the part inside the period."""
    end = b - timedelta(microseconds=1)  # Time < next slice start (datetime2(3) at 부산)
    return (a, end) if keep else (max(a, f.t_from), min(end, f.t_to))


def _count(cur, site: Site, f, cancelled=None) -> tuple:
    from .query import assert_nolock, count_sql
    sql, params = count_sql(site, f)
    assert_nolock(sql)
    return cancel.run(cur, sql, params, cancelled)[0]


def preview(cur, site: Site, f, c: SiteCache, now: datetime, on_stage=None, cancelled=None):
    """query.preview for a time-cut period with the cache: counts from the cached slices, the DB only for
    the missing runs. Stages as query.PREVIEW_STAGES (roll count ≈ = equipment · roll code pairs)."""
    import time as _t

    from .query import Filter, Preview, assert_nolock, pairs_sql, row_bytes
    pv = Preview(rows=0, t_min=None, t_max=None, n_equips=0, n_rolls=0, index_min=None, index_max=None, est_bytes=0)

    def stage(k):
        if cancelled and cancelled():
            raise InterruptedError
        if on_stage:
            on_stage(k, pv)
        return _t.perf_counter()

    plan = c.plan(f.t_from, f.t_to, f.equips, f.models, now)
    t = stage("count")
    hit = c.read(plan.cached, f.equips, f.models, columns=["index", "equip_name", "model", "roll", "time"])
    if len(hit):
        hit = hit.assign(time=pd.to_datetime(hit["time"]), equip_name=hit["equip_name"].astype(str).str.strip(),
                         roll=hit["roll"].astype(str).str.strip())
        hit = hit[(hit["time"] >= f.t_from) & (hit["time"] <= f.t_to)]
    pairs = set(zip(hit["equip_name"], hit["roll"])) if len(hit) else set()
    times = [hit["time"].min(), hit["time"].max()] if len(hit) else []
    db_rows = 0
    for a, b, _ in plan.runs:  # counted inside the period (a kept run reads its whole slices on load)
        lo, hi = _bounds(f, a, b, False)
        if lo > hi:
            continue
        fr = Filter(t_from=lo, t_to=hi, equips=f.equips, models=f.models)
        n, t0, t1, _ne, _i0, _i1 = _count(cur, site, fr, cancelled)
        db_rows += int(n or 0)
        times += [x for x in (t0, t1) if x is not None]
        if n:
            sql, params = pairs_sql(site, fr)
            assert_nolock(sql)
            pairs |= {(str(e).strip(), str(r).strip()) for e, r, _ in cancel.run(cur, sql, params, cancelled)}
        if cancelled and cancelled():
            raise InterruptedError
    pv.rows = pv.rows_time = len(hit) + db_rows
    if times:
        pv.t_min, pv.t_max = min(pd.Timestamp(x) for x in times).to_pydatetime(), max(pd.Timestamp(x) for x in times).to_pydatetime()
    pv.timings["count"] = _t.perf_counter() - t
    t = stage("rolls")
    pv.n_rolls, pv.n_equips = len(pairs), len({e for e, _ in pairs})
    pv.timings["rolls"] = _t.perf_counter() - t
    stage("pk")
    pv.est_bytes = db_rows * row_bytes(site)
    pv.cache = {"pct": plan.pct, "slices": plan.total, "cached_slices": len(plan.cached), "cache_rows": int(len(hit)),
                "db_rows": int(db_rows), "ignored": plan.ignored}
    stage("estimate")
    t = stage("exact")
    pv.n_rolls, pv.n_rolls_exact = _exact_rolls(cur, site, f, plan, hit, cancelled), True
    pv.timings["exact"] = _t.perf_counter() - t
    stage("done")
    return pv


def _exact_rolls(cur, site: Site, f, plan: Plan, hit: pd.DataFrame, cancelled=None) -> int:
    """Rolls of the period = Σ over (equipment, roll code) of 1 + idle gaps > roll_gap_minutes_db, as
    query.rolls_sql — from pieces: each block of consecutive cached slices (its rows) and each DB run
    (first / last time and gaps, rolls_span_sql), joined in time order."""
    from .normalize import gap_minutes
    from .query import Filter, assert_nolock, rolls_span_sql
    gap_s = gap_minutes() * 60
    pieces: dict[tuple[str, str], list[tuple]] = {}  # pair → [(first, last, inner gaps)]
    if len(hit):
        block, b, prev = {}, -1, None  # consecutive cached slices = one block
        for s in sorted(plan.cached):
            if prev is None or s != prev + SLICE:
                b += 1
            block[pd.Timestamp(s)], prev = b, s
        h = hit[["equip_name", "roll", "time"]].assign(_b=hit["time"].dt.floor("10min").map(block)).sort_values(["equip_name", "roll", "_b", "time"])
        keys = ["equip_name", "roll", "_b"]
        h["_g"] = h.groupby(keys, sort=False)["time"].diff().dt.total_seconds() > gap_s
        agg = h.groupby(keys, sort=False).agg(first=("time", "first"), last=("time", "last"), gaps=("_g", "sum"))
        for (e, r, _), row in agg.iterrows():
            pieces.setdefault((e, r), []).append((row["first"], row["last"], int(row["gaps"])))
    for a, b2, _ in plan.runs:
        lo, hi = _bounds(f, a, b2, False)
        if lo > hi:
            continue
        sql, params = rolls_span_sql(site, Filter(t_from=lo, t_to=hi, equips=f.equips, models=f.models), gap_minutes())
        assert_nolock(sql)
        for e, r, _n, brk, t0, t1 in cancel.run(cur, sql, params, cancelled):
            pieces.setdefault((str(e).strip(), str(r).strip()), []).append((pd.Timestamp(t0), pd.Timestamp(t1), int(brk or 0)))
        if cancelled and cancelled():
            raise InterruptedError
    n = 0
    for ps in pieces.values():
        ps.sort(key=lambda p: p[0])
        n += 1 + sum(p[2] for p in ps) + sum(1 for x, y in zip(ps, ps[1:]) if (y[0] - x[1]).total_seconds() > gap_s)
    return n


def load_rows(src, site: Site, f, c: SiteCache, now: datetime, progress=None, cancelled=None, n_equips_all=None):
    """(names, rows frame of the period, stats): the missing runs from the DB (pooled `src`), the complete
    ones kept as slices, the rest read from the cache. Rows de-duplicated by BarsDataIndex."""
    from . import fetch, stitch
    from .query import Filter, Preview, select_columns
    names = [k for k, _ in select_columns(site)]
    plan = c.plan(f.t_from, f.t_to, f.equips, f.models, now)
    work = []
    for a, b, keep in plan.runs:
        lo, hi = _bounds(f, a, b, keep)
        if lo > hi:
            continue
        fr = Filter(t_from=lo, t_to=hi, equips=f.equips, models=f.models)
        with src.cursor() as cur:
            n, t0, t1, ne, i0, i1 = _count(cur, site, fr, cancelled)
        work.append((a, b, keep, fr, Preview(rows=int(n or 0), t_min=t0, t_max=t1, n_equips=int(ne or 0), n_rolls=0,
                                             index_min=i0, index_max=i1, est_bytes=0)))
    total = sum(w[4].rows for w in work)
    done = 0
    parts, written = [], 0
    for a, b, keep, fr, pv in work:
        rows: list = []
        if pv.rows:
            def prog(p, base=done):
                if progress:
                    progress(fetch.Progress(rows=base + p.rows, rows_total=max(total, base + p.rows), bytes=(base + p.rows) * (p.bytes // max(p.rows, 1)),
                                            bytes_total=total * (p.bytes // max(p.rows, 1)), elapsed_s=p.elapsed_s, current=p.current, method=p.method))
            _, rows = fetch.fetch(src, site, fr, pv, progress=prog, cancelled=cancelled, n_equips_all=n_equips_all)
        df = stitch.rows_frame(names, rows) if rows else pd.DataFrame(columns=names)
        done += len(df)
        if keep:
            written += c.write(df if len(df) else pd.DataFrame(), a, b, f.equips, now)
        parts.append(df)
    hit = c.read(plan.cached, f.equips, f.models)
    if len(hit):
        th = pd.to_datetime(hit["time"])
        hit = hit[(th >= f.t_from) & (th <= f.t_to)]
    frames = [x for x in [hit, *parts] if len(x)]
    out = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=names)
    if len(out):
        tt = pd.to_datetime(out["time"])
        out = out[(tt >= f.t_from) & (tt <= f.t_to)].drop_duplicates("index", keep="last").sort_values("index").reset_index(drop=True)
    # cache_rows + db_rows = the rows of the period; db_read = rows read from the DB (kept runs read whole slices)
    stats = {"pct": plan.pct, "slices": plan.total, "cached_slices": len(plan.cached), "cache_rows": int(len(hit)),
             "db_rows": int(len(out) - len(hit)), "db_read": int(done), "slices_written": written, "ignored": plan.ignored}
    return names, out, stats
