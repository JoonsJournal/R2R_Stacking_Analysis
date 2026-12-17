"""L1 — the data set's phenomenon labels file `<data set>/phenom.parquet` (S7_차례1_걸음0 §1-1 · §1-3 · §1-4).

A row = one roll. The file's stamp = the engine's fingerprint · the roll-trend settings' digest · the cause.json keys the
labels read · PHENOM_VERSION — another stamp: the file is dropped and made again. A row's own stamp `row_fp` = its bars
(uid · status · usable · dummy mark): a grown data set measures only its new and changed rolls (the rest are kept).

The order of the work (§1-4) and the rows' flattening are pure (tested); the file I/O is small and atomic (a temporary
file + os.replace — a stop or a server going down loses at most the rows since the last write).
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import time
from pathlib import Path
from typing import Callable, Iterator

import pandas as pd

from .measure import EQ_FAMILIES as EQ_FAMS
from .measure import FAMILIES
from .measure import ROLL_FAMILIES as ROLL_FAMS

log = logging.getLogger("r2r.eqview")

FILE = "phenom.parquet"
PHENOM_VERSION = 2  # (U-196: cam_flip = a turned installation — the labels are made again)
# the cause.json keys the labels read (measure · eqpass call rc8's families: _settle stop · shape · level, _radius shape ·
# roll_dims, _sway sway, _cam_* camera) — a key outside these changing does not make the file again (test ⑨)
PHENOM_KEYS = ("stop", "shape", "sway", "camera", "level", "roll_dims")
CAP = 30  # §1-4: a cell's latest 30 rolls first; more only on [모두]
WRITE_ROLLS, WRITE_S = 20, 5.0  # §1-1: written every 20 rolls or 5 s


# U-201 ③ (검토 S7-163a ③): a stamp per family — the cause.json keys it reads · whether it reads the roll files (the roll-trend
# settings' digest) · its own version. One family's settings or version changed → that family alone again (sway alone reads the
# layers — the others are made again without them); the file is dropped only when the engine key (or its layout) changes.
FAM_KEYS = {"settle": ("stop", "shape", "level"), "radius": ("shape", "roll_dims"), "sway": ("sway",), "cam_noise": ("camera",),
            "jig": (), "cam_flip": ("camera",), "cam_step": ("camera",)}
FAM_FILES = {"settle", "radius", "cam_noise", "jig", "cam_flip", "cam_step"}  # (read the roll files — the roll-trend settings)
FAM_VERSION = {"cam_flip": 2, "radius": 2}  # (radius 2: + radius_dx · radius_dy — 걸음 0 견줌줄 §2)  # (U-196: cam_flip = a turned installation — others 1)


def fam_version(k: str) -> int:
    """A family's version in its stamp — sway follows the meander answer's (걸음 0 영향보기 ② ④ §0: U-210's S-1 ~ S-3 · swayClean
    were not reaching the map's sway cells · only sway goes stale)."""
    if k == "sway":
        from ..causeanalysis.analyze import sway_v
        return sway_v()
    return FAM_VERSION.get(k, 1)
LAYER_FAMILIES = {"sway"}
FILE_LAYOUT = 3  # (③: rows carry `<k>_stamp`)


class Stamp(str):
    """The L1 stamp: its text = the file's base (engine key · layout) + '#' + a digest of the families' stamps (the memo keys
    change with any family) · `.fam` the families' stamps · `.legacy` the whole-file stamp of the layout before ③ (a file of
    that stamp is taken over — its rows get today's family stamps — not made again)."""
    fam: dict[str, str]
    legacy: str


def fam_stamps(s_digest: str, cfg: dict) -> dict[str, str]:
    out = {}
    for k in FAMILIES:
        body = json.dumps({"keys": {x: cfg.get(x) for x in FAM_KEYS[k]}, "files": s_digest if k in FAM_FILES else None, "v": fam_version(k)},
                          sort_keys=True, default=str)
        out[k] = hashlib.sha1(body.encode()).hexdigest()[:12]
    return out


def file_stamp(cache_key: str, s_digest: str, cfg: dict) -> Stamp:
    fam = fam_stamps(s_digest, cfg)
    st = Stamp(f"{cache_key}|f{FILE_LAYOUT}#{hashlib.sha1(json.dumps(fam, sort_keys=True).encode()).hexdigest()[:12]}")
    st.fam = fam
    keys = json.dumps({k: cfg.get(k) for k in PHENOM_KEYS}, sort_keys=True, default=str)
    st.legacy = f"{cache_key}|{s_digest}|{hashlib.sha1(keys.encode()).hexdigest()[:12]}|v{PHENOM_VERSION}"
    return st


def base_of(stamp: str) -> str:
    return str(stamp).split("#", 1)[0]


def stale_families(row: dict, fam: dict[str, str] | None) -> set[str]:
    """The families of a kept row whose stamp is not today's (none: no family stamps known — nothing stale by family)."""
    if not fam:
        return set()
    return {k for k in FAMILIES if row.get(f"{k}_stamp") != fam[k]}


def row_fp(bars: pd.DataFrame) -> str:
    """One roll's bars → its row stamp — the roll file's very content stamp (U-201 ⑤ · app.rollstamp: uid · status · usable ·
    source · segment · layers · times · content — one function, so the label file and the roll file go stale together)."""
    from ..rollstamp import stamp
    return stamp(bars)


def roll_table(bf: pd.DataFrame) -> pd.DataFrame:
    """The data set's bars → one row per roll: eq · product · roll · t0 · n_bars · row_fp (time order within an equipment)."""
    if bf is None or bf.empty:
        return pd.DataFrame(columns=["eq", "product", "roll", "t0", "t1", "n_bars", "row_fp"])
    b = bf[bf["status"].isin(["valid", "ng"])].copy()
    b["roll_id"] = b["roll_id"].astype(str)
    rows = []
    for (eq, prod, roll), g in b.groupby(["equip_id", "product", "roll_id"], sort=False):
        t0 = str(g["start_time"].min()) if "start_time" in g else ""
        t1 = str(g["start_time"].max()) if "start_time" in g else ""  # (its last bar's time — review S7-23: the period by overlap)
        rows.append({"eq": str(eq), "product": str(prod), "roll": str(roll), "t0": t0, "t1": t1, "n_bars": len(g), "row_fp": row_fp(g)})
    return pd.DataFrame(rows).sort_values(["eq", "t0", "roll"], ignore_index=True)


def rkey(eq, product, roll) -> str:
    """A roll's key in the map (rc9 night 1217): equipment · model · roll — a roll's name alone repeats across equipments (the
    scene files' R1 … R5 on every equipment; a field that names rolls by day) and the rows overwrote each other."""
    return f"{eq}|{product}|{roll}"


def todo(rolls: pd.DataFrame, done: dict[str, str], front: list[str] | None = None, bad_share: dict[str, float] | None = None,
         all_: bool = False) -> list[tuple[str, str, str]]:
    """§1-4 — the rolls still to measure, in order: (1) the asking window's equipment (`front` — the order only, never the
    values) → (2) the others by their bad-grade share, larger first → (3) inside one equipment, its cells of 3 rolls or more
    first, each cell's latest rolls first, up to CAP → (4) the cells of 1 ~ 2 rolls → (5) past CAP only with all_.
    done: rkey(eq, product, roll) → its row_fp in the file (a roll is to do when it has no row or another row_fp)."""
    if rolls.empty:
        return []
    front = list(front or [])
    bad = bad_share or {}
    eqs = list(dict.fromkeys(rolls["eq"]))
    eqs.sort(key=lambda e: (0 if e in front else 1, front.index(e) if e in front else 0, -bad.get(e, 0.0), e))
    out = []
    for e in eqs:
        r = rolls[rolls["eq"] == e]
        cells = [(p, g.sort_values("t0", ascending=False)) for p, g in r.groupby("product", sort=True)]
        big = [(p, g) for p, g in cells if len(g) >= 3]
        small = [(p, g) for p, g in cells if len(g) < 3]
        for _, g in big + small:
            for i, x in enumerate(g.itertuples()):
                if i >= CAP and not all_:
                    break
                if done.get(rkey(x.eq, x.product, x.roll)) != x.row_fp:
                    out.append((x.eq, x.product, x.roll))
    return out


def flat(eq: str, product: str, roll: str, fp: str, t0: str, n_bars: int, lab: dict, ms: float) -> dict:
    """One roll's labels → a file row (per family `<k>_seen` · `_hit` · `_v` · `_x`)."""
    row = {"eq": eq, "product": product, "roll": roll, "row_fp": fp, "t0": t0, "n_bars": n_bars, "ms": round(ms, 1),
           "err": ",".join(k for k in FAMILIES if (lab.get(k) or {}).get("err")) or None}  # (review S7-20 ①: the families not computed)
    for k in FAMILIES:
        d = lab.get(k) or {}
        row[f"{k}_seen"], row[f"{k}_hit"] = bool(d.get("seen")), bool(d.get("hit"))
        row[f"{k}_v"], row[f"{k}_x"] = d.get("v"), (None if d.get("x") is None else str(d.get("x")))
    row["radius_dx"], row["radius_dy"] = (lab.get("radius") or {}).get("dx"), (lab.get("radius") or {}).get("dy")  # (걸음 0 견줌줄 §2)
    return row


def read(ds: Path, stamp: str) -> pd.DataFrame:
    """The kept rows when the file's base is this one (another engine key · layout: the file is dropped — made again); a file
    of the layout before ③ with today's whole stamp is taken over (its rows get today's family stamps). The rows' families
    may be stale one by one (stale_families) — the readers show them as they are until made again."""
    import pyarrow.parquet as pq
    f = ds / FILE
    if not f.exists():
        return pd.DataFrame()
    try:
        t = pq.read_table(f)
        got = (t.schema.metadata or {}).get(b"stamp", b"").decode()
        if got == base_of(stamp):
            return t.to_pandas()
        if got and got == getattr(stamp, "legacy", None):
            df = t.to_pandas()
            for k, v in (getattr(stamp, "fam", None) or {}).items():
                df[f"{k}_stamp"] = v
            return df
    except Exception:  # noqa: BLE001 — a broken file is made again
        pass
    f.unlink(missing_ok=True)
    return pd.DataFrame()


def write(ds: Path, rows: pd.DataFrame, stamp: str) -> None:
    import pyarrow as pa
    import pyarrow.parquet as pq
    at = pa.Table.from_pandas(rows.reset_index(drop=True), preserve_index=False)
    at = at.replace_schema_metadata({**(at.schema.metadata or {}), b"stamp": base_of(stamp).encode()})
    tmp = ds / f".{FILE}.tmp"
    pq.write_table(at, tmp)
    os.replace(tmp, ds / FILE)


def run(ds: Path, stamp: str, rolls: pd.DataFrame, labels_of: Callable[[str, str, str], dict],
        eq_pass: Callable[[str, list[str]], dict[str, dict]], step: Callable[[int, int, str], None] | None = None,
        check: Callable[[], None] | None = None, front: list[str] | None = None, bad_share: dict[str, float] | None = None,
        all_: bool = False, on_write: Callable[[int], None] | None = None,
        many: Callable[[list, dict], "Iterator[tuple[tuple, object, float]]"] | None = None) -> pd.DataFrame:
    """The job's body (job.py gives the I/O): measure the rolls to do (labels_of → measure's dict), then each touched
    equipment's pass over its measured rolls (eq_pass(eq, rolls in time order) → {roll: {cam_flip, cam_step}}); written
    every WRITE_ROLLS rolls / WRITE_S s and at the end. check() raises to stop (between rolls) — the rows so far are kept."""
    kept = read(ds, stamp)
    fam = getattr(stamp, "fam", None)
    rows = {} if kept.empty else {rkey(r["eq"], r["product"], r["roll"]): r for r in kept.to_dict("records")}
    live = {rkey(r.eq, r.product, r.roll) for r in rolls.itertuples()}
    rows = {k: v for k, v in rows.items() if k in live}  # (a roll gone from the data set leaves the file)
    fps = {rkey(r.eq, r.product, r.roll): r.row_fp for r in rolls.itertuples()}
    # (③: a kept roll of the same content whose roll families are stale is to do — those families alone; the equipment
    #  families stale → that equipment's pass again, no roll measured for them)
    only_of: dict[str, frozenset] = {}
    eq_stale: list[str] = []
    for k, r in rows.items():
        if str(r.get("row_fp")) != str(fps.get(k)):
            continue
        st_ = stale_families(r, fam)
        if st_ & set(ROLL_FAMS):
            only_of[k] = frozenset(st_ & set(ROLL_FAMS))
        if st_ & set(EQ_FAMS):
            eq_stale.append(str(r["eq"]))
    have = {k: (str(r["row_fp"]) if k not in only_of else "~stale") for k, r in rows.items()}
    plan = todo(rolls, have, front, bad_share, all_)
    info = {rkey(r.eq, r.product, r.roll): r for r in rolls.itertuples()}
    touched: list[str] = []
    last, since = time.time(), 0

    def flush() -> None:
        _pass(touched)
        write(ds, pd.DataFrame(list(rows.values())), stamp)
        if on_write:
            on_write(len(rows))

    def _pass(eqs: list[str]) -> None:
        for e in dict.fromkeys(eqs):
            mine = sorted((r for r in rows.values() if r["eq"] == e), key=lambda r: (str(r["t0"]), str(r["roll"])))
            got = eq_pass(e, [str(r["roll"]) for r in mine])
            for r in mine:
                lab = got.get(str(r["roll"]), {})
                for k in ("cam_flip", "cam_step"):
                    d = lab.get(k) or {}
                    r[f"{k}_seen"], r[f"{k}_hit"], r[f"{k}_v"], r[f"{k}_x"] = bool(d.get("seen")) and not d.get("err"), bool(d.get("hit")), None, (None if d.get("x") is None else str(d.get("x")))
                    r[f"{k}_stamp"] = (fam or {}).get(k)
                errs = [x for x in str(r.get("err") or "").split(",") if x and x not in ("cam_flip", "cam_step")]
                errs += [k for k in ("cam_flip", "cam_step") if (lab.get(k) or {}).get("err")]
                r["err"] = ",".join(errs) or None
        touched.clear()

    def one(item: tuple) -> tuple[tuple, object, float]:  # (the main process: one roll — as before)
        t = time.time()
        try:
            o = only_of.get(rkey(*item))
            return item, (labels_of(*item, only=o) if o else labels_of(*item)), (time.time() - t) * 1000
        except Exception as e:  # noqa: BLE001
            return item, e, (time.time() - t) * 1000

    # (U-201 ⑥ · 검토 S7-166a §1-4: `many` = the rolls' labels by worker processes, in the plan's order — written, said and
    #  stopped as before: the rows every WRITE_ROLLS · a stop between rolls (the generator closed drops the waiting ones))
    results = many(plan, only_of) if many is not None and len(plan) > 1 else (one(x) for x in plan)
    touched.extend(dict.fromkeys(eq_stale))
    it, i = iter(results), -1
    try:
        while True:  # (the stop is asked before the next roll is taken — as before: a stop between rolls keeps every row made)
            if check:
                check()
            try:
                (eq, prod, roll), lab, ms = next(it)
            except StopIteration:
                break
            i += 1
            if isinstance(lab, BaseException):  # (review S7-85b §3 (나): one roll that cannot be read is that roll's '읽지 못함' — the pass goes on)
                log.warning("현상 지도: 롤 %s 를 읽지 못함(그 롤만 '판단 못 함') — %s", roll, f"{type(lab).__name__}: {lab}"[:200])
                lab = {k: {"seen": False, "err": True} for k in FAMILIES}
            rk = rkey(eq, prod, roll)
            x = info[rk]
            new = flat(eq, prod, roll, x.row_fp, x.t0, int(x.n_bars), lab, ms)
            o = only_of.get(rk)
            if o and rk in rows:  # (③: the families not made again keep their values — and their place in `err`)
                old = rows[rk]
                for k in FAMILIES:
                    if k not in o:
                        for c in (f"{k}_seen", f"{k}_hit", f"{k}_v", f"{k}_x", *(("radius_dx", "radius_dy") if k == "radius" else ())):
                            new[c] = old.get(c)
                errs = [k for k in FAMILIES if (k in o and (lab.get(k) or {}).get("err")) or (k not in o and k in str(old.get("err") or "").split(","))]
                new["err"] = ",".join(errs) or None
            for k in ROLL_FAMS:
                new[f"{k}_stamp"] = (fam or {}).get(k)
            for k in EQ_FAMS:
                new[f"{k}_stamp"] = (rows.get(rk) or {}).get(f"{k}_stamp")
            rows[rk] = new
            if not o:  # (③: a roll re-measured in full touches its equipment's pass · a family-only redo does not — the stale
                touched.append(eq)  # equipment families are in eq_stale)
            since += 1
            if step:
                step(i + 1, len(plan), roll)
            if since >= WRITE_ROLLS or time.time() - last >= WRITE_S:
                flush()
                last, since = time.time(), 0
    finally:
        if hasattr(results, "close"):
            results.close()
        if touched or since or not (ds / FILE).exists():
            flush()
    return pd.DataFrame(list(rows.values()))
