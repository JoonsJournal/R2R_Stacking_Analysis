"""The phenomenon maps (S7_차례1_걸음0 §5 · NOTE_1124b 4.1 · 4.3) — pure: the target's rolls + the L1 rows → cells · row
sums · column sums. A cell's colour must not speak of its sample size, so each cell has a state:

  none     no roll of that combination (nothing drawn)
  pending  a roll in reach (its cell's latest CAP) has no row yet (an empty cell, dashed)
  short    rolls that could be read < 3 (hatched + the count — NOT grey) — still counted in its row and column sums
  zero     ≥ 3 read, none found (the scale's palest)
  some     ≥ 3 read, some found (3 ~ 4 read: a tendency only — `trend`)

A share is found ÷ read (seen), with Wilson's interval. Map A: equipment × phenomenon. Map B: equipment × model, one
phenomenon. Row and column sums pool the rolls themselves (a short cell's rolls are in them)."""
from __future__ import annotations

import pandas as pd

from .measure import FAMILIES
from .phenom import CAP
from .stats import wilson

MIN_READ = 3  # NOTE 4.3 · U-125: fewer than 3 rolls read — no value of its own
TREND_MAX = 4  # 3 ~ 4 read: a tendency (§5 — pale)


def _reach(rolls: pd.DataFrame) -> pd.DataFrame:
    """Each (eq, product) cell's latest CAP rolls — what a map waits for."""
    return rolls.sort_values("t0", ascending=False).groupby(["eq", "product"], sort=False).head(CAP)


def cell(n: int, seen: int, hit: int, pending: bool) -> dict:
    if n == 0:
        return {"state": "none", "n": 0}
    out = {"n": n, "seen": seen, "hit": hit}
    if pending:
        return {"state": "pending", **out}
    if seen < MIN_READ:
        return {"state": "short", **out}
    lo, hi = wilson(hit, seen)
    return {"state": "zero" if hit == 0 else "some", "v": hit / seen, "lo": lo, "hi": hi, "trend": seen <= TREND_MAX, **out}


def _sum(g: pd.DataFrame, ph: str) -> dict:
    seen = int(g[f"{ph}_seen"].sum()) if len(g) else 0
    hit = int((g[f"{ph}_seen"] & g[f"{ph}_hit"]).sum()) if len(g) else 0
    w = wilson(hit, seen)
    return {"n": len(g), "seen": seen, "hit": hit, "v": hit / seen if seen else None, "lo": w[0] if w else None, "hi": w[1] if w else None}


def _joined(rolls: pd.DataFrame, rows: pd.DataFrame) -> tuple[pd.DataFrame, set[tuple[str, str]]]:
    """The rows of the target's rolls (current row_fp only) · the cells still waiting."""
    reach = _reach(rolls)
    r = rows.merge(rolls[["roll", "row_fp"]], on=["roll", "row_fp"], how="inner") if len(rows) else rows
    have = set(r["roll"]) if len(r) else set()
    waiting = {(x.eq, x.product) for x in reach.itertuples() if x.roll not in have}
    return r, waiting


def map_b(rolls: pd.DataFrame, rows: pd.DataFrame, ph: str) -> dict:
    """Equipment × model for the phenomenon ph."""
    r, waiting = _joined(rolls, rows)
    cells = {}
    for (e, m), g in rolls.groupby(["eq", "product"]):
        rg = r[(r["eq"] == e) & (r["product"] == m)] if len(r) else r
        s = _sum(rg, ph)
        cells[f"{e}|{m}"] = cell(len(g), s["seen"], s["hit"], (e, m) in waiting)
    rows_ = [{"id": e, **_sum(r[r["eq"] == e] if len(r) else r, ph)} for e in sorted(rolls["eq"].unique())]
    cols = [{"id": m, **_sum(r[r["product"] == m] if len(r) else r, ph)} for m in sorted(rolls["product"].unique())]
    return {"kind": "B", "ph": ph, "rows": rows_, "cols": cols, "cells": cells}


def map_a(rolls: pd.DataFrame, rows: pd.DataFrame, families: tuple[str, ...] = FAMILIES) -> dict:
    """Equipment × phenomenon (each phenomenon's share of the equipment's rolls that could show it)."""
    r, waiting = _joined(rolls, rows)
    cells = {}
    for e, g in rolls.groupby("eq"):
        rg = r[r["eq"] == e] if len(r) else r
        pend = any(w[0] == e for w in waiting)
        for ph in families:
            s = _sum(rg, ph)
            cells[f"{e}|{ph}"] = cell(len(g), s["seen"], s["hit"], pend)
    rows_ = []
    for e in sorted(rolls["eq"].unique()):
        rg = r[r["eq"] == e] if len(r) else r
        anyhit = int(sum((rg[f"{ph}_seen"] & rg[f"{ph}_hit"]) for ph in families).gt(0).sum()) if len(rg) else 0
        rows_.append({"id": e, "n": int((rolls["eq"] == e).sum()), "rows": len(rg), "any": anyhit})
    cols = [{"id": ph, **_sum(r, ph)} for ph in families]
    return {"kind": "A", "rows": rows_, "cols": cols, "cells": cells}
