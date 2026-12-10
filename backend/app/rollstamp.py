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


TIMES = ("start_time", "end_time")
FLAGS = ("usable",)


def _word(v, col: str) -> str:
    """One value's text, whatever the column's dtype (검토 S7-164 ⑤ ②: a data set grown by appending turns int columns into
    float ('600' → '600.0'), bool into nullable bool, times into another form — the stamp must not move with that):
    missing → '' · a flag → '1' / '0' · a time → ISO seconds · a whole number → its integer · another number → 12 digits · text as is."""
    if v is None or (not isinstance(v, str) and pd.isna(v)):
        return ""
    if col in FLAGS:
        return "1" if str(v).strip().lower() in ("1", "true", "1.0", "yes") else "0"
    if col in TIMES:
        t = pd.to_datetime(v, errors="coerce")
        return str(v) if pd.isna(t) else t.tz_localize(None).strftime("%Y-%m-%dT%H:%M:%S") if t.tzinfo else t.strftime("%Y-%m-%dT%H:%M:%S")
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)) or hasattr(v, "dtype"):
        try:
            f = float(v)
        except (TypeError, ValueError):
            return str(v)
        return str(int(f)) if f.is_integer() else f"{f:.12g}"
    return str(v)


def stamp(bars: pd.DataFrame) -> str:
    """sha1 of the roll's bars (COLS that exist · each value's text by _word · by uid) — the first 16."""
    b = last_segments(bars)
    cols = [c for c in COLS if c in b.columns]
    if not len(b) or not cols:
        return hashlib.sha1(b"").hexdigest()[:16]
    rows = sorted("\t".join(_word(v, c) for c, v in zip(cols, r, strict=True)) for r in b[cols].itertuples(index=False, name=None))
    return hashlib.sha1(("\t".join(cols) + "\n" + "\n".join(rows)).encode()).hexdigest()[:16]
