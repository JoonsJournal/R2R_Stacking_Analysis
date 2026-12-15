"""영향 보기 ② 우선순위 평면 (걸음 0 영향보기 ② ④ §1 · rc9): a point = an equipment × model — across, the phenomenon's size (the
median of its rolls' `{ph}_v` where `{ph}_hit` · phenom.parquet — the map's own numbers) · up, the effect it had on a result (the
group's kept impact summary — ① 's cell) turned so that worse is up. No new reckoning: gathered and placed.

  y = −effect (margin — less margin is worse) · +effect (bad — more B-or-worse) · |effect| (shape indices · bar size)
  points   state big · small · none · lo ~ hi turned the same way
  cannot   the summary says 'cannot' (rolls under 5 · no interval) — a band under the plane, across only
  waiting  no summary (no cause answer made yet) — the other band
  marks    x_mid = the median of the points' and bands' x (relative — 'large among these') · y_mark = ① 's mark of that result
           (margin 2 %p · bad 5 %p · bar size min_effect) · the shape indices have none: y = |ρ| and the mark 0.3 (compare.STRONG)
"""
from __future__ import annotations

from typing import Callable

import numpy as np
import pandas as pd

from .compare import STRONG

PHS = ("settle", "radius", "sway")  # (restart has no size — not on the plane)


def _y(cell: dict, y: str) -> tuple[float | None, float | None, float | None]:
    """The cell turned worse-up → (y, lo, hi). Shape indices: |ρ| and its interval's ends by size."""
    if y in ("Tilt", "Bow", "Twist"):
        d = cell.get("dose") or {}
        if d.get("rho") is None:
            return None, None, None
        ends = sorted(abs(float(v)) for v in (d.get("lo"), d.get("hi")) if v is not None)
        return abs(float(d["rho"])), (ends[0] if ends else None), (ends[-1] if ends else None)
    e, lo, hi = cell.get("effect"), cell.get("lo"), cell.get("hi")
    if e is None:
        return None, None, None
    if y == "margin":
        return -float(e), None if hi is None else -float(hi), None if lo is None else -float(lo)
    if y == "bad":
        return float(e), lo, hi
    return abs(float(e)), None if lo is None else abs(float(lo)), None if hi is None else abs(float(hi))


def plane(groups: pd.DataFrame, phenom: pd.DataFrame, summary_of: Callable[[str, str], dict | None], ph: str, y: str,
          marks: dict[str, float | None]) -> dict:
    """groups: [eq, product] · phenom: phenom.parquet's rows · summary_of(eq, product) → the kept summary or None."""
    pts, cannot, waiting, xs = [], [], [], []
    for eq, product in groups[["eq", "product"]].drop_duplicates().itertuples(index=False):
        rows = phenom[(phenom["eq"].astype(str) == str(eq)) & (phenom["product"].astype(str) == str(product))] if len(phenom) else phenom
        hit = rows[rows.get(f"{ph}_hit", pd.Series(False, index=rows.index)).fillna(False).astype(bool)] if len(rows) else rows
        v = pd.to_numeric(hit.get(f"{ph}_v", pd.Series(dtype=float)), errors="coerce").dropna() if len(hit) else pd.Series(dtype=float)
        x = round(float(np.median(v)), 3) if len(v) else None
        base = {"eq": str(eq), "product": str(product), "n_rolls": int(len(rows)), "n_hit": int(len(v)), "x": x}
        if x is not None:
            xs.append(x)
        s = summary_of(str(eq), str(product))
        if s is None:
            waiting.append(base)
            continue
        cell = next((c for c in s.get("cells") or [] if c.get("ph") == ph and c.get("y") == y), None)
        if cell is None or cell.get("state") == "cannot" or x is None:
            cannot.append({**base, "n_rolls": int(s.get("n_rolls") or base["n_rolls"])})
            continue
        yy, lo, hi = _y(cell, y)
        if yy is None:
            cannot.append(base)
            continue
        pts.append({**base, "n_rolls": int(s.get("n_rolls") or base["n_rolls"]), "y": round(yy, 4), "lo": lo, "hi": hi, "state": cell.get("state")})
    shape = y in ("Tilt", "Bow", "Twist")
    return {"ph": ph, "y": y, "points": pts, "cannot": cannot, "waiting": waiting,
            "marks": {"x_mid": round(float(np.median(xs)), 3) if xs else None, "y_mark": STRONG if shape else marks.get(y), "y_kind": "rho" if shape else "effect"}}
