"""U-177 (검토 S7-87c): rows the DB holds twice — every column read the same but BarsDataIndex (the site put a period in
again) → the first one (the smallest index) kept, before the rows are made into bars (barshape.dbsource.normalize — its
`frame` sorts by time and a layer seen twice reads as a restart: the bar breaks into NG pieces). The csv path already keeps
one row per layer (barshape.io: drop_duplicates); this is the DB path's. Rows of the same place (equipment · roll · bar ·
layer · time) with other values are not chosen between: kept (a restart, as before) and counted. Numbers: NaN equals NaN;
words: their outer spaces cut. App side — the engine (barshape) untouched: every load (first · joined with held rows ·
made again) passes the one `normalize` call in app/jobs, after stitch.union.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

PLACE = ["equip_name", "roll", "bar_no", "layer_no", "time"]


def drop_repeated(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """→ (rows without the repeats, {duplicate_rows · duplicate_bars · same_place_other_values})."""
    none = {"duplicate_rows": 0, "duplicate_bars": 0, "same_place_other_values": 0}
    if df is None or not len(df) or "index" not in df:
        return df, none
    cols = [c for c in df.columns if c != "index"]
    cmp = df[cols].copy()
    for c in cmp.columns:
        if cmp[c].dtype == object or pd.api.types.is_string_dtype(cmp[c]):  # (object or the string dtype)
            cmp[c] = cmp[c].map(lambda v: v.strip() if isinstance(v, str) else v)
    order = pd.to_numeric(df["index"], errors="coerce").fillna(float("inf")).to_numpy().argsort(kind="stable")
    rep = cmp.iloc[order].duplicated(keep="first").to_numpy()
    drop = np.zeros(len(df), bool)
    drop[order[rep]] = True
    kept, gone = df[~drop], df[drop]
    key = [c for c in ("equip_name", "roll", "bar_no") if c in gone]
    place = [c for c in PLACE if c in kept]
    return kept.reset_index(drop=True), {
        "duplicate_rows": int(drop.sum()),
        "duplicate_bars": int(gone.groupby(key).ngroups) if len(gone) and len(key) == 3 else 0,
        "same_place_other_values": int(kept.duplicated(place, keep=False).sum()) if len(place) == len(PLACE) else 0}
