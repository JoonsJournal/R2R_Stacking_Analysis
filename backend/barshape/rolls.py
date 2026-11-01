"""Roll assignment and layer-count consistency per equipment × product (D1 §5–6).

roll_map.csv takes priority (bar ranges, optionally per product). Otherwise, when segments have
times, a new estimated roll starts after an idle gap ≥ `roll_gap_minutes`. A bar-number decrease
only sets the flag `bar_reset` (it splits the roll only if `roll_split_on_bar_reset`).

Manual corrections (per dataset, rolls_override.json) apply to estimated rolls only:
`gap_minutes` replaces `roll_gap_minutes`; `split_before` uids force a new roll at that segment,
`merge_before` uids remove the boundary there. An override that does not change the computed
boundary (split where there already is one, merge where there is none) is "not applied":
`roll_manual` marks only the segments where an override took effect.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def assign_rolls(g: pd.DataFrame, roll_map: pd.DataFrame, cfg: dict, overrides: dict | None = None) -> pd.DataFrame:
    """g: rows of one equipment × product, any order.

    Returns DataFrame[roll_id, roll_estimated, bar_reset, roll_manual] (roll_manual: '' | split | merge).
    """
    overrides = overrides or {}
    eq = g["equip_id"].iloc[0]
    product = g["product"].iloc[0]
    rm = roll_map[roll_map["equip_id"] == eq] if len(roll_map) else roll_map
    if len(rm) and "product" in rm.columns:
        rm = rm[(rm["product"].isna()) | (rm["product"].astype(str) == str(product))]
    out = pd.DataFrame(index=g.index, columns=["roll_id", "roll_estimated", "bar_reset", "roll_manual"])
    out["bar_reset"] = False
    out["roll_manual"] = ""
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
    gap_min = overrides.get("gap_minutes")
    gap = pd.Timedelta(minutes=float(cfg.get("roll_gap_minutes", 60) if gap_min is None else gap_min))
    basis = cfg.get("roll_gap_basis", "idle")
    split_on_reset = bool(cfg.get("roll_split_on_bar_reset", False))
    splits = set(overrides.get("split_before") or ())
    merges = set(overrides.get("merge_before") or ())
    uids = g.loc[order, "uid"].to_numpy() if "uid" in g else np.array([None] * len(order))
    n, ids, manual = 1, [], []
    prev_start = prev_end = None
    for i, (s, e, u) in enumerate(zip(st, en, uids)):
        mark = ""
        if prev_start is not None:
            ref = prev_end if basis == "idle" else prev_start
            auto = bool((s - ref) >= gap or (split_on_reset and reset[i]))
            new = auto
            if u in splits and not auto:
                new, mark = True, "split"
            elif u in merges and auto:
                new, mark = False, "merge"
            if new:
                n += 1
        ids.append(f"R{n}")
        manual.append(mark)
        prev_start = s
        prev_end = e if prev_end is None or e > prev_end else prev_end
    out.loc[order, "roll_id"] = ids
    out.loc[order, "roll_manual"] = manual
    out["roll_estimated"] = True
    return out


def override_status(bf: pd.DataFrame, overrides: dict | None) -> list[dict]:
    """Each manual correction with applied = True when it changed a boundary in the current grouping."""
    overrides = overrides or {}
    by_uid = bf.set_index("uid") if len(bf) else None
    out = []
    for kind, key in (("split", "split_before"), ("merge", "merge_before")):
        for u in overrides.get(key) or ():
            row = by_uid.loc[u] if by_uid is not None and u in by_uid.index else None
            out.append({"kind": kind, "uid": u, "label": None if row is None else str(row["label"]),
                        "equip_id": None if row is None else str(row["equip_id"]),
                        "product": None if row is None else str(row["product"]),
                        "start_time": None if row is None or pd.isna(row["start_time"]) else pd.Timestamp(row["start_time"]).isoformat(),
                        "applied": bool(row is not None and row.get("roll_manual", "") == kind),
                        "reason": "데이터에 없음" if row is None else ("" if row.get("roll_manual", "") == kind else
                                  ("이미 경계" if kind == "split" else "경계 아님"))})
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
