"""Join a DB load with what a dataset already holds, independent of the load order.

A DB dataset keeps the rows it was built from (table db_rows, logical column names). A new load
takes, for every (EquipmentName, roll code, BAR_NO) it touches, the union of its rows and the held
rows of that key (by BarsDataIndex) and normalises that union — so a bar cut at a load boundary
becomes one bar again, and loading hours 1, 2, 3 in any order gives the same bars as one load of
the three hours. Rolls are then split by idle gaps over the whole dataset (rolls.db_roll_ids).

dedup_db then compares the rebuilt bars with the held ones of the same key and overlapping time:
same content → skipped; different → the held bar(s) are replaced (updated); none held → new.
"""

from __future__ import annotations

import time
from decimal import Decimal

import pandas as pd

from .. import dedup, formats

KEY = ["equip_name", "roll", "bar_no"]


FRAME_PIECE = 20_000  # rows per piece of rows_frame (each conversion step holds the interpreter that long, at most)


def rows_frame(names: list[str], rows: list[tuple]) -> pd.DataFrame:
    """DB rows as a frame with logical column names; decimals as floats (parquet-safe). Built in pieces of
    FRAME_PIECE rows, the other threads let in between (rc4 P9: one frame of a company-scale day held the server's
    interpreter for seconds — the screens' requests waited)."""
    if len(rows) <= FRAME_PIECE:
        return _frame(names, rows, None)
    first = pd.DataFrame.from_records(rows[:FRAME_PIECE], columns=names)
    dec = _decimal_columns(first, names, rows)
    parts = []
    for i in range(0, len(rows), FRAME_PIECE):
        parts.append(_frame(names, rows[i:i + FRAME_PIECE], dec))
        time.sleep(0)  # let a waiting request thread run
    return pd.concat(parts, ignore_index=True)


def _decimal_columns(first: pd.DataFrame, names: list[str], rows: list[tuple]) -> set[str]:
    """Columns whose first value (of all rows) is a Decimal (decimal(7,3) columns)."""
    out = set()
    for j, c in enumerate(names):
        if first[c].dtype != object:
            continue
        v = next((r[j] for r in rows if r[j] is not None), None)
        if isinstance(v, Decimal):
            out.add(c)
    return out


def _frame(names: list[str], rows: list[tuple], dec: set[str] | None) -> pd.DataFrame:
    df = pd.DataFrame.from_records(rows, columns=names)
    for c in df.columns:  # decimal(7,3) columns come as Decimal: look at the first value only (fast)
        if dec is not None:
            if c in dec:
                df[c] = pd.to_numeric(df[c], errors="coerce").astype("float64")
        elif df[c].dtype == object:
            first = df[c].dropna()
            if len(first) and isinstance(first.iloc[0], Decimal):
                df[c] = pd.to_numeric(df[c], errors="coerce")
    if len(df):
        df["equip_name"] = df["equip_name"].astype(str).str.strip()
        df["roll"] = df["roll"].astype(str).str.strip()
        df["bar_no"] = pd.to_numeric(df["bar_no"], errors="coerce")
    return df


def _keys(df: pd.DataFrame) -> pd.MultiIndex:
    return pd.MultiIndex.from_frame(df[KEY].astype({"equip_name": str, "roll": str}).assign(bar_no=pd.to_numeric(df["bar_no"])))


def union(new: pd.DataFrame, held: pd.DataFrame | None) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(rows to normalise = new ∪ held rows of the touched keys, held rows of untouched keys)."""
    if held is None or not len(held):
        return new.drop_duplicates("index", keep="last"), new.iloc[0:0]
    touched = _keys(held).isin(_keys(new))
    u = pd.concat([held[touched], new], ignore_index=True).drop_duplicates("index", keep="last")
    return u.reset_index(drop=True), held[~touched].reset_index(drop=True)


def dedup_db(cands: list[formats.RawFile], segments: pd.DataFrame, gap_minutes: float) -> dedup.DedupResult:
    """Rebuilt bars against the held bars (segments of the target dataset)."""
    res = dedup.DedupResult()
    res.n_updated = 0  # type: ignore[attr-defined]
    held = pd.DataFrame()
    if len(segments):
        held = segments.groupby("content_hash").agg(equip=("equip_id", "first"), roll=("roll_db", "first"),
                                                     bar=("bar_id", "first"), st=("start_time", "min"),
                                                     en=("end_time", "max"), source=("source", "first")).reset_index()
        held["st"], held["en"] = pd.to_datetime(held["st"]), pd.to_datetime(held["en"])
    gap = pd.Timedelta(minutes=gap_minutes)
    seen: dict[str, formats.RawFile] = {}
    for r in cands:
        if r.content_hash in seen:
            res.duplicates.append({"source": r.source, "same_as": seen[r.content_hash].source, "content_hash": r.content_hash})
            continue
        seen[r.content_hash] = r
        same = pd.DataFrame()
        if len(held):
            lo, hi = pd.Timestamp(r.time.min()), pd.Timestamp(r.time.max())
            same = held[(held["equip"].astype(str) == r.equip) & (held["roll"].astype(str) == str(r.roll))
                        & (pd.to_numeric(held["bar"]) == r.bar_no) & (held["st"] <= hi + gap) & (held["en"] >= lo - gap)]
        if r.content_hash in set(same.get("content_hash", [])):
            res.already_loaded.append({"source": r.source, "existing": r.source, "content_hash": r.content_hash})
            continue
        res.accepted.append(r)
        if len(same):
            res.replace_hashes |= set(same["content_hash"])
            res.n_updated += 1  # type: ignore[attr-defined]
    return res


def held_rows(path) -> pd.DataFrame | None:
    """The db_rows table of a saved dataset folder (None for datasets made before it existed)."""
    f = path / "db_rows.parquet"
    return pd.read_parquet(f) if f.exists() else None
