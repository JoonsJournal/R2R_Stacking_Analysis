"""U-201 ⑤ (검토 S7-163b · 163c): a roll's content stamp — what its bars ARE, not when the data set was last changed. The roll
file's key (rolltrend.heavy.key) and the label file's row stamp (eqview.phenom.row_fp) both use this one function, so a data
set that grows (another equipment · roll pulled from the DB) keeps every other roll's files; a roll changes its stamp only
when one of its bars is added · dropped · changes status · usability · source · layer count · times · layer values
(content_hash — the same uid given new values by a DB merge)."""
from __future__ import annotations

import hashlib

import pandas as pd

COLS = ("uid", "status", "usable", "src", "seg_no", "n_layers", "start_time", "end_time", "content_hash")
USED = ("valid", "ng")


def last_segments(bars: pd.DataFrame) -> pd.DataFrame:
    """The roll's bars as the heavy step reads them — valid · ng · a restarted bar's last segment (rolltrend.heavy.roll_bars)."""
    b = bars[bars["status"].isin(USED)] if "status" in bars.columns else bars
    if b.empty or not {"roll_id", "bar_id"}.issubset(b.columns):
        return b
    by = [c for c in ("start_time", "seg_no") if c in b.columns]
    return (b.sort_values(by) if by else b).groupby(["roll_id", "bar_id"], sort=False).tail(1)


def stamp(bars: pd.DataFrame) -> str:
    """sha1 of the roll's bars (COLS that exist · by uid) — the first 16."""
    b = last_segments(bars)
    cols = [c for c in COLS if c in b.columns]
    t = b[cols].astype(str).sort_values(cols[0]).to_csv(index=False) if len(b) and cols else ""
    return hashlib.sha1(t.encode()).hexdigest()[:16]
