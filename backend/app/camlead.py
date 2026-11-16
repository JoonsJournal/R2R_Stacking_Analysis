"""카메라별 구간의 롤·설비 활용 (rc4, docs/FLOW_TRACE.md 연결 1): the segments and events of each camera's own
displacement (store._cam_segments — the analysis core's segmentation per camera and axis, on demand) gathered
over bars.

  bar_lead        per camera the first layer it moves (the start of its first confirmed segment that is not flat,
                  or its first event) and the camera that moves first — ahead of every other camera by ≥ LEAD_LAYERS
  roll_cams       the run chart's overlay: per bar its cameras' moving segments and events (③ FP 연속 차트)
  equip_lead      ② 진단: over the equipment's latest bars, how often each camera moves first ("먼저 움직이는
                  카메라") and its share of the events; "표본 적음" below the comparison's judging level
"""

from __future__ import annotations

from collections import Counter

import numpy as np

from .store import _cam_segments, store

LEAD_LAYERS = 5  # a camera "first" = its first movement at least this many layers before every other camera's
EQUIP_CAP = 150  # the equipment's latest bars (as its what-if)


def bar_lead(uid: str, key: str) -> dict:
    segs = _cam_segments(uid, key)
    first: dict[str, float] = {}
    events: Counter = Counter()
    cams = sorted({s["cam"] for s in segs})
    for s in segs:
        if "event" in s:
            events[s["cam"]] += 1
            at = float(s["layer"])
        elif s.get("class") not in (None, "flat") and not str(s.get("class")).startswith("weak"):
            at = float(s["k_start"])
        else:
            continue
        first[s["cam"]] = min(first.get(s["cam"], np.inf), at)
    lead = None
    if first:
        c0, k0 = min(first.items(), key=lambda kv: kv[1])
        rest = [v for c, v in first.items() if c != c0]
        # ahead of the cameras that moved later by LEAD_LAYERS (those that never moved: ahead of them anyway)
        if len(cams) > 1 and (not rest or min(rest) - k0 >= LEAD_LAYERS):
            lead = c0
    return {"cams": cams, "first": {c: int(v) for c, v in first.items()}, "lead": lead, "events": dict(events)}


def roll_cams(uids: list[str], key: str) -> dict[str, dict]:
    """uid → {segments: the moving ones [cam, axis, k_start, k_end, class, slope], events: [cam, axis, layer, kind, size]}."""
    out = {}
    for u in uids:
        segs = _cam_segments(u, key)
        out[u] = {"segments": [{"cam": s["cam"], "axis": s["axis"], "k_start": int(s["k_start"]), "k_end": int(s["k_end"]),
                                "class": s["class"], "slope_um_per_100": _f(s.get("slope_um_per_100"))}
                               for s in segs if "event" not in s and s.get("class") not in (None, "flat")],
                  "events": [{"cam": s["cam"], "axis": s["axis"], "layer": int(s["layer"]), "kind": s["event"], "size_um": _f(s.get("size"))}  # RC5 6.3 the tooltip
                             for s in segs if "event" in s]}
    return out


def equip_lead(eq: str, product: str | None = None) -> dict:
    from .compare import levels  # noqa: PLC0415
    bf = store.bf
    b = bf[(bf["equip_id"].astype(str) == eq) & (bf["status"] == "valid") & bf["usable"].astype(bool)]
    if product:
        b = b[b["product"].astype(str) == product]
    b = b.sort_values("start_time").tail(EQUIP_CAP)
    key = store.key
    lead, events, moved, cams = Counter(), Counter(), 0, set()
    for u in b["uid"]:
        r = bar_lead(u, key)
        cams |= set(r["cams"])
        events.update(r["events"])
        moved += bool(r["first"])
        if r["lead"]:
            lead[r["lead"]] += 1
    n_ev = sum(events.values())
    lv = levels()
    order = sorted(cams, key=lambda c: (int("".join(ch for ch in c if ch.isdigit()) or 0), c))
    rows = [{"cam": c, "lead": lead.get(c, 0), "lead_share": round(lead.get(c, 0) / moved, 4) if moved else None,
             "events": events.get(c, 0), "event_share": round(events.get(c, 0) / n_ev, 4) if n_ev else None} for c in order]
    top = max(rows, key=lambda r: r["lead"], default=None)
    return {"equip_id": eq, "n_bars": int(len(b)), "n_moved": moved, "n_led": int(sum(lead.values())), "n_events": n_ev,
            "few": moved < lv["judge_min_bars"], "min_bars": lv["judge_min_bars"], "lead_layers": LEAD_LAYERS,
            "cams": rows, "top": top["cam"] if top and top["lead"] else None}


def _f(x):
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, 4) if np.isfinite(x) else None
