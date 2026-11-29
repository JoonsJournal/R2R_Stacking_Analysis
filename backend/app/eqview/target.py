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
    if frm:
        r = r[r["t0"].astype(str) >= frm]
    if to:  # (an end given as a date covers that day — as the filter's period)
        r = r[r["t0"].astype(str) <= (to + "T23:59:59" if len(to) == 10 else to)]
    return r


def key(eqs: list[str] | None, models: list[str] | None, frm: str | None, to: str | None) -> str:
    if not (eqs or models or frm or to):
        return "all"
    t = f"{','.join(sorted(eqs or []))}|{','.join(sorted(models or []))}|{frm or ''}|{to or ''}"
    return hashlib.sha1(t.encode()).hexdigest()[:12]
