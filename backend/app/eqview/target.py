"""The target group of a map's question (S7_차례1_걸음0 §4): equipment · models · period → the rolls · the key the server
makes itself (the screen never makes it) — 'all' when nothing narrows it."""
from __future__ import annotations

import hashlib

import pandas as pd


def select(rolls: pd.DataFrame, eqs: list[str] | None = None, models: list[str] | None = None, frm: str | None = None, to: str | None = None) -> pd.DataFrame:
    r = rolls
    if eqs:
        r = r[r["eq"].isin(eqs)]
    if models:
        r = r[r["product"].isin(models)]
    if frm or to:  # (review S7-20 ③: as times, not text · review S7-23: the rolls that OVERLAP the period — a roll is kept when
        # its start ≤ the period's end and its end ≥ the period's start: the roll matrix (rc8, by its bars' times) shows the
        # same rolls; a roll's labels stay the whole roll's (the roll is the unit))
        t0 = pd.to_datetime(r["t0"], errors="coerce")
        t1 = pd.to_datetime(r["t1"], errors="coerce") if "t1" in r else t0
        t1 = t1.fillna(t0)
        a = _when(frm)
        b = _when(to, end=True)
        keep = t0.notna()
        if a is not None:
            keep &= t1 >= a
        if b is not None:
            keep &= t0 <= b
        r = r[keep]
    return r


def _when(x: str | None, end: bool = False) -> pd.Timestamp | None:
    """A period's end: an empty or unreadable one is open (the 11/29 NaN start — not a filter); an end given as a date
    covers that day. The data's times are the site's wall clock with no zone, and the screen sends the same (lib/brush
    formatLocal — 'YYYY-MM-DDTHH:mm:ss'); a value WITH a zone (…Z · …+09:00) is refused rather than shifted (review S7-22 ④)."""
    if not x:
        return None
    t = pd.to_datetime(x, errors="coerce")
    if pd.isna(t):
        return None
    if t.tzinfo is not None:
        raise ValueError(f"period {x!r}: give the site's wall clock without a time zone (YYYY-MM-DDTHH:mm:ss)")
    if end and len(x.strip()) == 10:
        t = t + pd.Timedelta(days=1) - pd.Timedelta(microseconds=1)
    return t


def key(eqs: list[str] | None, models: list[str] | None, frm: str | None, to: str | None) -> str:
    if not (eqs or models or frm or to):
        return "all"
    t = f"{','.join(sorted(eqs or []))}|{','.join(sorted(models or []))}|{frm or ''}|{to or ''}"
    return hashlib.sha1(t.encode()).hexdigest()[:12]
