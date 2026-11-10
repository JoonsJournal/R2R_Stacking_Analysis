"""Roll assignment and layer-count consistency per equipment × product (D1 §5–6).

A roll code recorded by the source (DB `Roll`, column roll_db) is used as is, split where the idle gap
between two bars of that code > roll_gap_minutes_db (`db_roll_ids`). Else roll_map.csv takes
priority (bar ranges, optionally per product). Otherwise, when segments have
times, rolls are estimated in production order:
  - `roll_rule: "bar1"` (default): a new roll starts at every bar-number-1 file (the stacker numbers
    the bars of a roll from 1; bar 1 sits at the right end of the roll). A day change or a long stop
    inside a roll does not split it.
  - the stop rule is an option (`roll_gap_enabled`, default off): when on, an idle gap
    ≥ `roll_gap_minutes` also starts a new roll.
A bar-number decrease to something other than 1 only sets the flag `bar_reset` (it splits the
roll only if `roll_split_on_bar_reset`).

Manual corrections (per dataset, rolls_override.json) apply to estimated rolls only:
`gap_enabled` / `gap_minutes` replace the stop-rule settings (an old override with only
`gap_minutes` means the stop rule is on); `split_before` uids force a new roll at that segment,
`merge_before` uids remove the boundary there. An override that does not change the computed
boundary (split where there already is one, merge where there is none) is "not applied":
`roll_manual` marks only the segments where an override took effect.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def db_roll_ids(g: pd.DataFrame, gap_minutes: float) -> pd.Series:
    """'<code>@<first bar start YYYYMMDDTHHMM>' per segment: the bars of one roll code in time order,
    a new roll after an idle gap > gap_minutes. Computed over all bars held, so the ids do not depend on
    the order the pieces were loaded in."""
    ids = pd.Series(index=g.index, dtype=object)
    st = pd.to_datetime(g["start_time"])
    en = pd.to_datetime(g["end_time"]).fillna(st)
    gap = pd.Timedelta(minutes=gap_minutes)
    for _, h in g.assign(_st=st, _en=en).groupby(g["roll_db"].astype(str), sort=False):
        first = end = None
        for idx, row in h.sort_values(["_st", "bar_id", "seg_no"]).iterrows():
            if first is None or row["_st"] - end > gap:
                first, end = row["_st"], row["_en"]
            end = max(end, row["_en"])
            ids[idx] = f"{row['roll_db']}@{first:%Y%m%dT%H%M}"
    return ids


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
    back_to_1_is_new_roll = str(cfg.get("roll_rule", "bar1")) == "bar1"
    for i, (b, v) in enumerate(zip(bars, valid)):
        if not v:
            continue
        if prev is not None and b < prev and not (back_to_1_is_new_roll and b == 1):
            reset[i] = True
        prev = b
    out.loc[order, "bar_reset"] = reset

    if "roll_db" in g and g["roll_db"].notna().all() and len(g):
        # DB source: the roll code is a recorded fact, never estimated or corrected; one code is split into
        # rolls where a bar's end → the next bar's start > roll_gap_minutes_db (the code used again later)
        out["roll_id"] = db_roll_ids(g, float(cfg.get("roll_gap_minutes_db", 180)))
        out["roll_estimated"] = False
        return out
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
    rule = rule_settings(cfg, overrides)
    bar1 = rule["rule"] == "bar1"
    gap_on = rule["gap_enabled"]
    gap = pd.Timedelta(minutes=rule["gap_minutes"])
    ident = g.loc[order, "identity"].to_numpy() if "identity" in g else g.loc[order, "uid"].to_numpy()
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
            # bar 1 of a new file (an aborted attempt of bar 1 and its completion are one file)
            first_bar = bar1 and bars[i] == 1 and ident[i] != ident[i - 1]
            auto = bool(first_bar or (gap_on and (s - ref) >= gap) or (split_on_reset and reset[i]))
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


def rule_settings(cfg: dict, overrides: dict | None = None) -> dict:
    """Effective roll rule: {rule, gap_enabled, gap_minutes} from loader.json and a dataset override."""
    ov = overrides or {}
    minutes = ov.get("gap_minutes")
    enabled = ov.get("gap_enabled")
    if enabled is None:  # an override written before the bar-1 rule: a gap value meant "use the gap"
        enabled = True if minutes is not None else bool(cfg.get("roll_gap_enabled", False))
    return {"rule": str(cfg.get("roll_rule", "bar1")), "gap_enabled": bool(enabled),
            "gap_minutes": float(cfg.get("roll_gap_minutes", 60) if minutes is None else minutes)}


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


def _total_layers(g: pd.DataFrame) -> pd.Series:
    """TOTAL_LAYER of each DB segment (from its src), NaN for file segments."""
    import json
    if "src" not in g:
        return pd.Series(np.nan, index=g.index)
    def one(v):
        try:
            t = json.loads(v).get("total_layer") if isinstance(v, str) and v else None
        except ValueError:
            t = None
        return float(t) if t else np.nan
    return g["src"].map(one).astype(float)


def layer_consistency(g: pd.DataFrame) -> pd.DataFrame:
    """Reference layer count: the bar's TOTAL_LAYER for DB segments; otherwise the mode of n_layers over
    usable valid bars per (epoch, roll).

    Rows with `exclude_ref` (e.g. epoch uncertain) are checked against the reference but do not
    define it. Returns DataFrame[ref_layers, layer_mismatch] (NG rows: ref only, never mismatch).
    """
    out = pd.DataFrame(index=g.index, columns=["ref_layers", "layer_mismatch"])
    out["layer_mismatch"] = False
    # DB source: the bar's own TOTAL_LAYER is the reference (models differ: 89–752 layers)
    total = _total_layers(g)
    has = total.notna()
    if has.any():
        out.loc[has, "ref_layers"] = total[has].astype(int)
        valid = has & (g["status"] == "valid")
        out.loc[valid, "layer_mismatch"] = g.loc[valid, "n_layers"].astype(int) != total[valid].astype(int)
    g = g[~has]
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
