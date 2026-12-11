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


RULE = 2  # (the rule's version — 1: U-177 '가' only · 2: 걸음 0-b §9-3 '가 · 나' dropped, '다 · 라' counted — U-204, 12/11)
MEASURE_RE = r"^fp\d+_(dx|dy|enable)$"  # (the measured values: FP1 ~ 6 the DX · DY · ENABLE)


def _norm(df: pd.DataFrame, cols: list[str], digits: int | None = None) -> pd.DataFrame:
    out = df[cols].copy()
    for c in out.columns:
        if out[c].dtype == object or pd.api.types.is_string_dtype(out[c]):  # (object or the string dtype)
            out[c] = out[c].map(lambda v: v.strip() if isinstance(v, str) else v)
        elif digits is not None and pd.api.types.is_float_dtype(out[c]):
            out[c] = out[c].round(digits)
    return out


def drop_repeated(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """→ (rows without the repeats, counts). 걸음 0-b §9-3 (rule 2 — the user's choice 12/11): rows of the same equipment · roll ·
    bar · layer · time are one when 가 every column read is the same, or 나 the measured values (FP1 ~ 6 DX · DY · ENABLE) are the
    same though other columns (EquipmentId · MARGIN · GRADE …) differ — the smallest BarsDataIndex kept, its other columns as
    they are; the measured values the same within 1e-6 (the end digit rounded) counted apart. 다 (only the time differs) and
    라 (the measured values differ — a restart) are kept and counted."""
    none = {"duplicate_rows": 0, "duplicate_bars": 0, "same_place_other_values": 0, "dup_a": 0, "dup_b": 0, "dup_b_rounded": 0,
            "dup_b_dummy_diff": 0, "dup_c": 0, "rule": RULE}
    if df is None or not len(df) or "index" not in df:
        return df, none
    cols = [c for c in df.columns if c != "index"]
    order = pd.to_numeric(df["index"], errors="coerce").fillna(float("inf")).to_numpy().argsort(kind="stable")
    a = _norm(df, cols).iloc[order].duplicated(keep="first").to_numpy()  # 가
    drop = np.zeros(len(df), bool)
    drop[order[a]] = True
    import re
    meas = [c for c in cols if re.match(MEASURE_RE, c)]
    place = [c for c in PLACE if c in df]
    n_b = n_b_round = n_c = n_b_dummy = 0
    if meas and len(place) == len(PLACE):
        rest = order[~a]  # (in index order, 가 left out)
        key = place + meas
        exact = _norm(df.iloc[rest], key).duplicated(keep="first").to_numpy()
        near = _norm(df.iloc[rest], key, digits=6).duplicated(keep="first").to_numpy()  # 나 (1e-6)
        drop[rest[near]] = True
        n_b, n_b_round = int(near.sum()), int((near & ~exact).sum())
        # (S7-182a §2-7: a 나 row whose dummy record — ADDITIONAL_DATUM · TOTAL_LAYER · the model — differs from the one kept: counted
        #  only (the kept row's record decides the dummy split; the site's numbers on Monday decide whether that is right))
        dcols = [c for c in ("additional_datum", "total_layer", "model") if c in df]
        if dcols and n_b:
            keyed = _norm(df.iloc[rest], key, digits=6)
            gid = keyed.groupby(list(keyed.columns), dropna=False, sort=False).ngroup().to_numpy()
            sub = _norm(df.iloc[rest], dcols).reset_index(drop=True)
            pos = pd.Series(np.arange(len(gid))).groupby(gid).transform("min").to_numpy()  # (the kept row's place — 'first' would skip an empty record)
            first = sub.iloc[pos].reset_index(drop=True)
            same = (sub.eq(first) | (sub.isna() & first.isna())).all(axis=1).to_numpy()
            n_b_dummy = int((near & ~same).sum())
        left = df[~drop]
        noplace = [c for c in place if c != "time"] + meas
        n_c = int(_norm(left, noplace, digits=6).duplicated(keep=False).sum() - _norm(left, noplace + ["time"], digits=6).duplicated(keep=False).sum())  # 다
    kept, gone = df[~drop], df[drop]
    key3 = [c for c in ("equip_name", "roll", "bar_no") if c in gone]
    return kept.reset_index(drop=True), {
        "duplicate_rows": int(drop.sum()), "dup_a": int(a.sum()), "dup_b": n_b, "dup_b_rounded": n_b_round, "dup_b_dummy_diff": n_b_dummy,
        "dup_c": max(n_c, 0), "rule": RULE,
        "duplicate_bars": int(gone.groupby(key3).ngroups) if len(gone) and len(key3) == 3 else 0,
        "same_place_other_values": int(kept.duplicated(place, keep=False).sum()) if len(place) == len(PLACE) else 0}  # (라)
