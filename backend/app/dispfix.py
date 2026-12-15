"""rc9 A (S8_rc9_걸음0 §A · PLAN2 2.123 · 2.125 · 2.126): 층 변위 [다시 셈] — a data set made by 0.6 and recomputed by 0.7 lost its
displacement table (layer_disp) on the equipments whose segments had no active-camera record (segments.active_fp ''): the
engine makes none without it (the field's set — 137 of 168). rc7 · rc8 only kept it from getting worse (disp_guard). Here the
lost ones come back, on the receiving side (app) only — barshape untouched, its public functions called:

  1. which: the equipments with layer values and no displacement rows (store.disp_missing) · in them the segments with ''.
  2. the active cameras found again, per segment — the first way that answers, and which way, kept:
     ① the same file (content_hash) — another segment's active_fp, or the data set's file record
     ② the same equipment · the same channels — the value most of its other segments have (only when over SHARE_SAME of them)
     ③ the layer values — a camera with X and Y both there and not 0 on more than SHARE_LAYERS of the segment's layers
     none: the segment left as it is (counted).
  3. reckoned: rebuild_segments → analyze_all(seg, channels, active′, nominal) for those segments only · their bar_features rows ·
     layer_disp rows · bar_segments · bar_events replaced · segments.active_fp written · that equipment only regrouped (group).
  4. the report: equipments · bars back · segments by way ①②③ · not found · bars whose status changed (before → after) · bars graded.

SHARE_LAYERS 0.95 is the reviewer's first value (S8 rc9 걸음 0 §A-2 ③) — the field's numbers will set it (this one constant).
"""
from __future__ import annotations

import json
from collections import Counter
from typing import Callable

import numpy as np
import pandas as pd

SHARE_SAME = 0.8
SHARE_LAYERS = 0.95


def blank_segments(data, eqs: list[str] | None = None) -> pd.DataFrame:
    """The segments with no active-camera record (of these equipments)."""
    sg = data.segments
    if sg is None or not len(sg):
        return sg
    blank = sg["active_fp"].fillna("").astype(str).str.strip() == ""
    if eqs is not None:
        blank &= sg["equip_id"].astype(str).isin([str(e) for e in eqs])
    return sg[blank]


def _from_layers(data, uid: str, channels: list[str]) -> list[str]:
    lt = data.layers
    rows = lt[lt["uid"] == uid]
    if not len(rows):
        return []
    on = []
    for c in channels:
        x, y = rows.get(f"{c}_x"), rows.get(f"{c}_y")
        if x is None or y is None:
            continue
        x, y = pd.to_numeric(x, errors="coerce"), pd.to_numeric(y, errors="coerce")
        good = x.notna() & y.notna() & ~((x == 0) & (y == 0))
        if len(rows) and good.mean() > SHARE_LAYERS:
            on.append(c)
    return on


def recover(data, eqs: list[str] | None = None) -> dict[str, tuple[list[str] | None, str]]:
    """uid → (the active cameras found again, the way: '①' · '②' · '③' · '—' none) for the segments with ''."""
    sg = data.segments
    blank = blank_segments(data, eqs)
    if blank is None or not len(blank):
        return {}
    have = sg[sg["active_fp"].fillna("").astype(str).str.strip() != ""]
    by_hash: dict[str, str] = {}
    for h, a in zip(have["content_hash"].astype(str), have["active_fp"].astype(str)):
        by_hash.setdefault(h, a)
    for f in (data.info.get("files") or []):  # (the data set's file record)
        a = f.get("active_fp")
        a = ",".join(a) if isinstance(a, list) else (a or "")
        if a and f.get("content_hash"):
            by_hash.setdefault(str(f["content_hash"]), a)
    out: dict[str, tuple[list[str] | None, str]] = {}
    for r in blank.itertuples():
        ch = json.loads(r.channels) if isinstance(r.channels, str) else list(r.channels or [])
        a = by_hash.get(str(r.content_hash))
        if a:
            out[r.uid] = ([x for x in a.split(",") if x], "①")
            continue
        same = have[(have["equip_id"].astype(str) == str(r.equip_id)) & (have["channels"].astype(str) == str(r.channels))]["active_fp"].astype(str)
        if len(same):
            v, n = Counter(same).most_common(1)[0]
            if n / len(same) > SHARE_SAME:
                out[r.uid] = ([x for x in v.split(",") if x], "②")
                continue
        on = _from_layers(data, r.uid, ch)
        out[r.uid] = (on, "③") if on else (None, "—")
    return out


def recompute(data, meta, eqs: list[str], n_workers: int | None = None, progress: Callable | None = None,
              cancelled: Callable[[], bool] | None = None):
    """The lost displacement tables back for these equipments → (new Data, report). The input `data` is not changed."""
    from barshape import dataset, formats
    from barshape.nominal import resolve

    found = recover(data, eqs)
    use = {u: a for u, (a, _) in found.items() if a}
    ways = Counter(w for _, w in found.values())
    report = {"eqs": list(eqs), "segments": len(found), "by_way": {w: ways.get(w, 0) for w in ("①", "②", "③")}, "not_found": ways.get("—", 0),
              "bars_back": 0, "status_changed": {}, "graded": 0}
    if not use:
        return data, report
    new = dataset.Data({**data.info}, data.segments.copy(), data.layers, data.bar_features.copy(), data.layer_disp, data.epoch_table,
                       rolls_override=dict(data.rolls_override), db_rows=data.db_rows, bar_segments=data.bar_segments, bar_events=data.bar_events)
    sg = new.segments
    ix = sg["uid"].isin(list(use))
    sg.loc[ix, "active_fp"] = sg.loc[ix, "uid"].map(lambda u: ",".join(use[u]))
    spec = formats.formats()[data.fmt]
    fallback = spec.get("nominal_fallback", "default")
    jobs = [(seg, ch, use[seg.uid], resolve(meta.nominals, seg.product, fallback)) for seg, ch, _ in dataset.rebuild_segments(new, list(use))]
    results = dataset.analyze_all(jobs, dataset.loader_settings()["n_workers"] if n_workers is None else n_workers, progress, cancelled)  # (None: the loader's — as ingest)
    rows = [r for r, _ in results]
    lds = [ld for _, ld in results if ld is not None]
    segs_new, evs_new = dataset._trend_tables(rows)  # (the engine's own table maker — the same rows a load makes)
    feat = pd.DataFrame(rows)
    seg_cols = sg.set_index("uid")
    feat = seg_cols.loc[feat["uid"]].reset_index().merge(feat, on="uid") if len(feat) else feat
    for c, default in (("shape_label", "unusable"), ("shape_kinds", ""), ("weak_kinds", ""), ("bsi", np.nan), ("n_outlier_layers", 0), ("n_missing_layers", 0)):
        if len(feat) and c not in feat:
            feat[c] = default
    if len(feat):
        unusable = ~feat["usable"].astype(bool)
        feat.loc[unusable, "shape_label"] = "unusable"
        feat.loc[unusable, ["shape_kinds", "weak_kinds"]] = ""
    done = set(feat["uid"]) if len(feat) else set()
    old_bf = data.bar_features
    before = old_bf.set_index("uid")["status"].astype(str).to_dict() if len(old_bf) else {}
    bf_all = pd.concat([old_bf[~old_bf["uid"].isin(done)], feat], ignore_index=True)
    old_ld = data.layer_disp
    ld_all = pd.concat([old_ld[~old_ld["uid"].isin(done)] if len(old_ld) else old_ld, *lds], ignore_index=True) if lds else old_ld
    keep_old = lambda t: t[~t["uid"].isin(done)] if len(t) and "uid" in t else t  # noqa: E731
    new.bar_segments = pd.concat([x for x in (keep_old(data.bar_segments), segs_new) if len(x)], ignore_index=True) if len(segs_new) or len(data.bar_segments) else data.bar_segments
    new.bar_events = pd.concat([x for x in (keep_old(data.bar_events), evs_new) if len(x)], ignore_index=True) if len(evs_new) or len(data.bar_events) else data.bar_events
    if cancelled and cancelled():
        raise InterruptedError
    new.bar_features, new.epoch_table = dataset.group(bf_all, meta, sorted({str(e) for e in eqs}), data.epoch_table, new.rolls_override)
    if len(ld_all):
        ids = new.bar_features.set_index("uid")[["equip_id", "bar_id"]]
        ld_all = ld_all.drop(columns=[c for c in ("equip_id", "bar_id") if c in ld_all]).join(ids, on="uid")
        front = ["equip_id", "bar_id", "uid"]
        ld_all = ld_all[front + [c for c in ld_all.columns if c not in front]]
    new.layer_disp = ld_all
    after = new.bar_features.set_index("uid")["status"].astype(str).to_dict()
    changed = Counter(f"{before.get(u, '—')} → {after.get(u, '—')}" for u in done if before.get(u) != after.get(u))
    report["status_changed"] = dict(changed)
    report["bars_back"] = int(ld_all[ld_all["uid"].isin(done)]["uid"].nunique()) if len(ld_all) else 0
    if "final_grade" in new.bar_features:
        report["graded"] = int(new.bar_features[new.bar_features["uid"].isin(done)]["final_grade"].notna().sum())
    return new, report
