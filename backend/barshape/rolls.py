"""Roll assignment and layer-count consistency per equipment × product (D1 §5–6).

roll_map.csv takes priority (bar ranges, optionally per product). Otherwise, when segments have
times, a new estimated roll starts after an idle gap ≥ `roll_gap_minutes`. A bar-number decrease
only sets the flag `bar_reset` (it splits the roll only if `roll_split_on_bar_reset`).
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def assign_rolls(g: pd.DataFrame, roll_map: pd.DataFrame, cfg: dict) -> pd.DataFrame:
    """g: rows of one equipment × product, any order. Returns DataFrame[roll_id, roll_estimated, bar_reset]."""
    eq = g["equip_id"].iloc[0]
    product = g["product"].iloc[0]
    rm = roll_map[roll_map["equip_id"] == eq] if len(roll_map) else roll_map
    if len(rm) and "product" in rm.columns:
        rm = rm[(rm["product"].isna()) | (rm["product"].astype(str) == str(product))]
    out = pd.DataFrame(index=g.index, columns=["roll_id", "roll_estimated", "bar_reset"])
    out["bar_reset"] = False
    order = g.sort_values(["pos_sort", "seg_no"]).index
    bars = g.loc[order, "bar_id"].to_numpy()
    valid = (g.loc[order, "status"] == "valid").to_numpy()
    prev = None
    reset = np.zeros(len(order), bool)
    for i, (b, v) in enumerate(zip(bars, valid)):
        if not v:
            continue
        if prev is not None and b < prev:
            reset[i] = True
        prev = b
    out.loc[order, "bar_reset"] = reset

    if len(rm):
        for idx, b in zip(g.index, g["bar_id"]):
            hit = rm[(rm["bar_from"] <= b) & (rm["bar_to"] >= b)]
            out.loc[idx, "roll_id"] = str(hit.iloc[0]["roll_id"]) if len(hit) else "ROLL_ALL"
        out["roll_estimated"] = False
        return out
    st = g.loc[order, "start_time"]
    if st.isna().all():
        out["roll_id"], out["roll_estimated"] = "ROLL_ALL", False
        return out
    en = g.loc[order, "end_time"]
    gap = pd.Timedelta(minutes=float(cfg.get("roll_gap_minutes", 60)))
    basis = cfg.get("roll_gap_basis", "idle")
    split_on_reset = bool(cfg.get("roll_split_on_bar_reset", False))
    n, ids = 1, []
    prev_start = prev_end = None
    for i, (s, e) in enumerate(zip(st, en)):
        if prev_start is not None:
            ref = prev_end if basis == "idle" else prev_start
            if (s - ref) >= gap or (split_on_reset and reset[i]):
                n += 1
        ids.append(f"R{n}")
        prev_start = s
        prev_end = e if prev_end is None or e > prev_end else prev_end
    out.loc[order, "roll_id"] = ids
    out["roll_estimated"] = True
    return out


def layer_consistency(g: pd.DataFrame) -> pd.DataFrame:
    """Reference layer count = mode of n_layers over usable valid bars per (epoch, roll).

    Rows with `exclude_ref` (e.g. epoch uncertain) are checked against the reference but do not
    define it. Returns DataFrame[ref_layers, layer_mismatch] (NG rows: ref only, never mismatch).
    """
    out = pd.DataFrame(index=g.index, columns=["ref_layers", "layer_mismatch"])
    out["layer_mismatch"] = False
    for _, h in g.groupby(["epoch_id", "roll_id"], sort=False):
        check = h[(h["status"] == "valid") & ~h["too_short"]]
        use = check[~check["exclude_ref"]] if "exclude_ref" in check else check
        if use.empty:
            continue
        counts = use["n_layers"].value_counts()
        ref = int(counts[counts == counts.max()].index.max())  # ties → larger count
        out.loc[h.index, "ref_layers"] = ref
        out.loc[check.index, "layer_mismatch"] = check["n_layers"] != ref
    return out
