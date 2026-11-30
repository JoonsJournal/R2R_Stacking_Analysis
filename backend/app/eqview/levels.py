"""7단계 차례 2 걸음 4 (S7_차례2_걸음0_순위_기여 · 검토 S7-41a §2-2 · D2 8.6): 레벨 기여 — each index's variation split into
four nested parts, counted in order (they sum to 100): between equipment / between models within an equipment / between
rolls within an equipment × model / between bars within a roll. The values are winsorised to the 1 ~ 99 % range first
(field_bar_survey [V1]'s rule). Equipment that ran one model only cannot tell the two apart — the model part of those is
in the equipment part (the share of such equipment is said). Small groups inflate the 'between' parts (the median rolls
per equipment × model · bars per roll are said). Pure given the bars."""
from __future__ import annotations

import numpy as np
import pandas as pd

# (the indices field_bar_survey [V1] split — the bar table's columns; the ones absent are skipped)
INDICES = ("tilt_x_um_per_layer", "tilt_y_um_per_layer", "bow_um", "s_shape_um", "twist_um_per_100", "zigzag_um_per_100",
           "scale_profile_um", "scale_drift_um_per_100", "envelope_rms_um", "residual_rms_um", "parity_offset_error_um", "n_events")
MIN_BARS = 50


def winsor(a: np.ndarray, lo: float = 1.0, hi: float = 99.0) -> np.ndarray:
    f = a[np.isfinite(a)]
    if len(f) < 20:
        return a
    l, h = np.percentile(f, (lo, hi))
    return np.clip(a, l, h)


def parts(x: np.ndarray, eq: np.ndarray, ep: np.ndarray, ro: np.ndarray) -> dict | None:
    """One index → {eq, model, roll, bar} shares in % (sum 100) — None if too few bars or no spread."""
    ok = np.isfinite(x)
    d = pd.DataFrame({"x": winsor(x)[ok], "eq": eq[ok], "ep": ep[ok], "ro": ro[ok]})
    if len(d) < MIN_BARS or float(d["x"].std()) == 0.0:
        return None
    m = d["x"].mean()
    me, mp, mr = (d.groupby(k)["x"].transform("mean") for k in ("eq", "ep", "ro"))
    tot = float(((d["x"] - m) ** 2).sum())
    p = [float(((me - m) ** 2).sum()), float(((mp - me) ** 2).sum()), float(((mr - mp) ** 2).sum()), float(((d["x"] - mr) ** 2).sum())]
    return {"eq": 100 * p[0] / tot, "model": 100 * p[1] / tot, "roll": 100 * p[2] / tot, "bar": 100 * p[3] / tot, "n": len(d)}


def contribution(bf: pd.DataFrame, eqs: list[str] | None = None) -> dict:
    """The valid, usable bars (of `eqs` if given) → every index's four parts + what the reader needs to weigh them."""
    v = bf[(bf["status"] == "valid") & bf["usable"].astype(bool)] if "usable" in bf else bf[bf["status"] == "valid"]
    if eqs:
        v = v[v["equip_id"].isin(eqs)]
    eq = v["equip_id"].astype(str).to_numpy()
    ep = (v["equip_id"].astype(str) + "\x1f" + v["product"].astype(str)).to_numpy()
    ro = (v["equip_id"].astype(str) + "\x1f" + v["product"].astype(str) + "\x1f" + v["roll_id"].astype(str)).to_numpy()
    rows = []
    for k in INDICES:
        if k not in v:
            continue
        p = parts(v[k].to_numpy(dtype=float), eq, ep, ro)
        if p:
            rows.append({"index": k, **p})
    models = v.groupby("equip_id")["product"].nunique()
    return {"rows": rows, "n_bars": int(len(v)), "n_eq": int(models.size),
            "one_model": float((models == 1).mean() * 100) if len(models) else 0.0,
            "rolls_per_cell": float(v.groupby(["equip_id", "product"])["roll_id"].nunique().median()) if len(v) else 0.0,
            "bars_per_roll": float(v.groupby(["equip_id", "product", "roll_id"]).size().median()) if len(v) else 0.0}
