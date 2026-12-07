"""7-나 걸음 3 (S7_rc6_걸음0_7나 §3-2 · R2): a bar's factors at their level — for each of the bar's margin factors (the bar
table's margin_factors — the quality chain's numbers, %p of margin used): the same equipment × model's median (25 · 75 %),
the same roll's median and the bar's own; the chip (a mark, not a verdict): equipment × model ≥ the threshold → 'eq' ·
else the roll ≥ → 'roll' · else the bar ≥ → 'bar' · else none. Threshold = min_effect_pct (2 %p — U-104). Under 20 bars of
the equipment × model: the equipment's (U-140) · under 6 bars of the roll: the roll cannot be told ('roll' never)."""
from __future__ import annotations

import json

import numpy as np
import pandas as pd

MIN_EQM, MIN_ROLL, THRESH = 20, 6, 2.0


def _fac(s) -> dict:
    try:
        return json.loads(s) if isinstance(s, str) and s else {}
    except ValueError:
        return {}


def _name(k: str) -> str:
    from .compare import FACTOR_KO
    return FACTOR_KO.get(k, k)


def _vals(rows: pd.DataFrame, k: str) -> np.ndarray:
    v = np.array([_fac(s).get(k, np.nan) for s in rows["margin_factors"]], float) if len(rows) else np.zeros(0)
    return v[np.isfinite(v)]


def levels(bf: pd.DataFrame, uid: str, thresh: float = THRESH) -> dict | None:
    if "margin_factors" not in bf:
        return None
    me = bf[bf["uid"].astype(str) == str(uid)]
    if me.empty:
        return None
    r = me.iloc[0]
    ok = bf[bf["status"] == "valid"] if "status" in bf else bf
    eqm = ok[(ok["equip_id"] == r["equip_id"]) & (ok["product"] == r["product"])]
    scope = "eqm"
    if len(eqm) < MIN_EQM:
        eqm, scope = ok[ok["equip_id"] == r["equip_id"]], "eq"
    roll = ok[(ok["equip_id"] == r["equip_id"]) & (ok["roll_id"].astype(str) == str(r["roll_id"]))]
    mine = _fac(r["margin_factors"])
    rows = []
    for k, v in mine.items():
        if v is None or not np.isfinite(float(v)):
            continue
        e, rl = _vals(eqm, k), _vals(roll, k)
        em = float(np.median(e)) if len(e) else None
        rm = float(np.median(rl)) if len(rl) >= MIN_ROLL else None
        chip = "eq" if em is not None and em >= thresh else "roll" if rm is not None and rm >= thresh else "bar" if float(v) >= thresh else None
        rows.append({"key": k, "name": _name(k), "bar": round(float(v), 2), "roll": None if rm is None else round(rm, 2), "eqm": None if em is None else round(em, 2),
                     "q25": round(float(np.percentile(e, 25)), 2) if len(e) else None, "q75": round(float(np.percentile(e, 75)), 2) if len(e) else None,
                     "chip": chip, "n_eqm": int(len(e)), "n_roll": int(len(rl))})
    rows.sort(key=lambda x: -x["bar"])
    return {"uid": str(uid), "scope": scope, "thresh": thresh, "roll_told": len(roll) >= MIN_ROLL, "factors": rows}
