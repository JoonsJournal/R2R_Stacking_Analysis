"""K1 bar result bundle (PLAN common 2.2): everything the engine stored about one bar, in one answer — the screens and
later the roll / equipment rollups (K3) read this instead of each asking several APIs. Assembled from what the
dataset already holds (bar table, layer table part of its equipment — PLAN P2, trend tables, summary tables);
nothing is computed here but the decisive layers (cached).

  layers        per layer: number, parity, decomposition (t_x, t_y, Δx, Δy, rot, shear, residual), margin and grade
  datum         the standard Datum's layers (odd / even) and the reference
  events        trend events (barshape.segments_trend, stored at load)
  segments      trend segments (6 metrics), cam_segments on request
  grade         final grade, layer-grade shares, first drop, the layers where the grade changed, decisive point
  cause         factor groups / factors (%p), main factor and group, cause layer (barshape.cause, stored at load)
  decisive      decisive layers (barshape.decisive)
  indices       shape indices, label, kinds
  flags         confidence marks (K4 — empty until then)
  context_keys  roll key, position in the roll, the pause before it, restarted or not
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from . import quality
from .store import bar_layers, bar_margin, bar_segments, feature_dict, store
from .story import bar_decisive


def _js(v):
    if isinstance(v, str) and v[:1] in "[{":
        try:
            return json.loads(v)
        except ValueError:
            return v
    return v


def _f(x):
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return x if np.isfinite(x) else None


def bar_results(uid: str, key: str, cams: bool = False) -> dict:
    bf = store.bf
    row = bf[bf.uid == uid].iloc[0]
    lay = store.layers.get(uid) or {}
    z = np.asarray(lay.get("layer_idx", []))
    base = bar_layers(uid, "datum", None, key)
    p = base["params"]
    mg = bar_margin(uid, key)
    margin = grade_calc = None
    if mg is not None:
        db, calc = np.asarray(mg["margin_db"], float), np.asarray(mg["margin_calc"], float)
        margin = [_f(v) for v in np.where(np.isfinite(db), db, calc)]
        grade_calc = [_f(v) for v in mg["grade_calc"]]
    odd = lay.get("odd")
    layers = {"layer_idx": [int(v) for v in z], "odd": [bool(v) for v in odd] if odd is not None else None,
              **{k: [_f(v) for v in p[k]] for k in ("tx", "ty", "dx", "dy", "rot", "shear", "residual") if k in p},
              "margin": margin, "grade_calc": grade_calc,
              "grade": [None if g is None or (isinstance(g, float) and not np.isfinite(g)) else str(g) for g in lay["grade"]]
              if "grade" in lay else None}
    q = quality.bar_quality()
    qr = q.loc[uid] if uid in q.index else None
    changes = []
    gl = np.asarray(grade_calc if grade_calc is not None else [], dtype=float)
    for i in range(1, len(gl)):
        if np.isfinite(gl[i]) and np.isfinite(gl[i - 1]) and gl[i] != gl[i - 1]:
            changes.append({"layer": int(z[i]), "from": quality.grade_letter(gl[i - 1]), "to": quality.grade_letter(gl[i])})
    grade = {"final": quality.grade_letter(qr["final"]) if qr is not None else None,
             "shares": {g: _f(qr[f"r_{g}"]) for g in quality.GRADES} if qr is not None else None,
             "first_drop": _f(qr["first_drop"]) if qr is not None else None,
             "final_margin": _f(qr["final_margin"]) if qr is not None else None,
             "changes": changes, "decisive_point": row.get("margin_decisive") if isinstance(row.get("margin_decisive"), str) else None}
    cause = {"status": row.get("margin_cause_status"), "layer": _f(row.get("margin_cause_layer")),
             "groups": _js(row.get("margin_groups")), "factors": _js(row.get("margin_factors")),
             "main_factor": row.get("margin_main_factor") if isinstance(row.get("margin_main_factor"), str) else None,
             "main_group": row.get("margin_main_group") if isinstance(row.get("margin_main_group"), str) else None,
             "drops": _js(row.get("margin_drops"))}
    seg = bar_segments(uid, key, cams)
    # context: the roll, the place in it, the pause before it, restarts
    g = bf[(bf.equip_id == row.equip_id) & (bf["product"] == row["product"]) & (bf.roll_id == row.roll_id)]
    g = g.sort_values("start_time")
    order = list(g.uid)
    k = order.index(uid)
    prev_end = pd.to_datetime(g.iloc[k - 1]["end_time"]) if k > 0 else None
    st = pd.to_datetime(row.get("start_time"))
    gap = (st - prev_end).total_seconds() / 60 if prev_end is not None and pd.notna(st) and pd.notna(prev_end) else None
    context = {"equip_id": str(row.equip_id), "product": str(row["product"]), "roll_id": str(row.roll_id),
               "position": k + 1, "n_in_roll": len(order), "relative": round(k / max(1, len(order) - 1), 4),
               "pause_before_min": _f(gap), "restarted": bool(int(row.get("n_segments", 1) or 1) > 1),
               "seg_no": int(row.get("seg_no", 1) or 1)}
    datum = {"reference": base.get("n"), "layers": [int(v) for v in z if v <= 20]}
    return {"uid": uid, "label": str(row.get("label", "")), "status": str(row.status), "layers": layers, "datum": datum,
            "events": seg["events"], "segments": seg["segments"], **({"cam_segments": seg["cam_segments"]} if cams else {}),
            "grade": grade, "cause": cause, "decisive": bar_decisive(uid, key),
            "indices": {"features": feature_dict(row), "shape_label": str(row.get("shape_label", "")),
                        "shape_kinds": str(row.get("shape_kinds", "") or ""), "bsi": _f(row.get("bsi"))},
            "flags": [], "context_keys": context}
