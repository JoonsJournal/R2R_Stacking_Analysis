"""카드의 견줌 줄 (걸음 0 견줌줄 §0 ~ §2 · rc9): the group in view (equipment E × model M) beside at most six — the same model's
other equipments (4) and the same equipment's other models (2), those with the most rolls where the phenomenon stood first.
Read from the phenomenon map's rows only (phenom.parquet — U-201's precompute): no cause analysis is started for it.

  sway     per group: the middle of `sway_v` (± µm) · of `sway_x` (period layers) over its hit rolls · rolls n hit / n seen;
           other = the period ratio (it ÷ this) outside T12's 'fixed' band 0.85 ~ 1.18 (the line the cause step already uses)
  radius   per group: the middle of `radius_dx` · `radius_dy` (outer end → core end µm) over its hit rolls; the way: usual (X
           down · Y up to the core) · reverse · none (both under min_effect); other = the way differs from this group's
"""
from __future__ import annotations

import numpy as np
import pandas as pd

T12_FIXED = (0.85, 1.18)
N_SAME_MODEL, N_SAME_EQ = 4, 2


def _med(s: pd.Series) -> float | None:
    v = pd.to_numeric(s, errors="coerce").dropna()
    return round(float(np.median(v)), 3) if len(v) else None


def way(dx: float | None, dy: float | None, me: float) -> str | None:
    if dx is None or dy is None:
        return None
    if abs(dx) < me and abs(dy) < me:
        return "none"
    return "usual" if dx < 0 <= dy or (dx <= 0 and dy > 0) else "reverse" if dx > 0 >= dy or (dx >= 0 and dy < 0) else "none"


def group(rows: pd.DataFrame, ph: str, me: float) -> dict:
    hit = rows[rows.get(f"{ph}_hit", pd.Series(False, index=rows.index)).fillna(False).astype(bool)] if len(rows) else rows
    seen = int(rows.get(f"{ph}_seen", pd.Series(False, index=rows.index)).fillna(False).astype(bool).sum()) if len(rows) else 0
    out = {"n_hit": int(len(hit)), "n_seen": seen}
    if ph == "sway":
        out.update(amp=_med(hit.get("sway_v", pd.Series(dtype=float))), period=_med(hit.get("sway_x", pd.Series(dtype=float))))
    elif ph == "radius":
        dx, dy = _med(hit.get("radius_dx", pd.Series(dtype=float))), _med(hit.get("radius_dy", pd.Series(dtype=float)))
        out.update(dx=dx, dy=dy, way=way(dx, dy, me))
    return out


def cardcmp(phenom: pd.DataFrame, ph: str, eq: str, product: str, me: float) -> dict:
    """→ {me: {eq, product, …}, others: [{eq, product, …, other}], none: bool}."""
    if not len(phenom):
        return {"ph": ph, "me": None, "others": [], "none": True}
    P = phenom.assign(eq=phenom["eq"].astype(str), product=phenom["product"].astype(str))
    mine = {"eq": eq, "product": product, **group(P[(P["eq"] == eq) & (P["product"] == product)], ph, me)}
    cands = []
    for (e, p), g in P.groupby(["eq", "product"]):
        if (e, p) == (eq, product) or (p != product and e != eq):
            continue
        x = {"eq": e, "product": p, "same": "model" if p == product else "eq", **group(g, ph, me)}
        if x["n_hit"] > 0:
            cands.append(x)
    pick = sorted([c for c in cands if c["same"] == "model"], key=lambda c: -c["n_hit"])[:N_SAME_MODEL] + \
        sorted([c for c in cands if c["same"] == "eq"], key=lambda c: -c["n_hit"])[:N_SAME_EQ]
    for c in pick:
        if ph == "sway":
            r = (c["period"] / mine["period"]) if c.get("period") and mine.get("period") else None
            c["other"] = r is not None and not (T12_FIXED[0] <= r <= T12_FIXED[1])
        elif ph == "radius":
            c["other"] = c.get("way") is not None and mine.get("way") is not None and c["way"] != mine["way"]
        else:
            c["other"] = False
    return {"ph": ph, "me": mine, "others": pick, "none": not pick}
