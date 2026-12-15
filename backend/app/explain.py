"""PLAN X1 설명 사슬 (bar 2.1): whatever is chosen on ④ — a grade change, an event, a trend segment or an index
card — is explained in the same five steps, with a one-line conclusion:

  ① FP 점 (FP)          the cameras' change over the window and its pattern (one camera / translation / scale / …)
  ② 층 (Layer)          the change of the layer components: translation MD · CD, scale, rotation, shear, local (µm)
  ③ bar 형상 (Shape)    the index, segment or events involved (value, slope, share)
  ④ 마진 (Margin)       the decisive point and the margin used (%p) — DB bars
  ⑤ 등급 (Grade)        the grade and the grade-change layers in the window — DB bars

Windows (the change = mean after − mean before): an event at k = the WINDOW layers before and from k (within the
segments around it); a trend segment = its first and last WINDOW layers; a grade change at k = the Datum layers
(1…20) and layer k; an index card = the Datum layers and the last WINDOW layers. The numbers: barshape.chain on
the bar's Datum displacements (the official N = 20) and layer parameters; the pattern: segments_trend.pattern.
"""

from __future__ import annotations

import numpy as np

from barshape import chain as core
from barshape import decompose, segments_trend

from . import layer_name
from .store import bar_geometry, bar_layers, bar_margin, bar_margin_cause, bar_segments, store

WINDOW = 10
DATUM = 20
KINDS = ("grade", "event", "segment", "index")
# an index card → the lanes (trend metrics) it is read from and the component that draws it in 3D (X2)
INDEX_METRICS = {"tilt": ["tilt_md", "tilt_cd"], "bow": ["tilt_md", "tilt_cd"], "zigzag": ["zigzag"], "scale": ["scale"],
                 "twist": ["twist"], "overlap": [], "bsi": []}
INDEX_COMPONENT = {"tilt": "translation", "bow": "translation", "zigzag": "translation", "scale": "scale", "twist": "rotation"}
METRIC_COMPONENT = {"tilt_md": "translation", "tilt_cd": "translation", "zigzag": "translation", "jitter": "translation",
                    "scale": "scale", "twist": "rotation"}
PATTERN_KO = {"translation": "전체 이동", "scale": "간격", "rotation": "회전", "shear": "전단", "single_cam": "한 카메라",
              "mixed": "섞임", "local": "국부"}
COMP_KO = {"translation": "이동", "scale": "간격", "rotation": "회전", "shear": "전단", "residual": "국부"}


def inputs(uid: str, key: str) -> dict:
    """The bar's Datum displacements of every camera, the layer parameters and the cameras' design positions."""
    base = bar_layers(uid, "datum", None, key)
    g = bar_geometry(uid)
    lay = store.layers[uid]
    z = np.asarray(lay["layer_idx"], float)
    if base.get("d_all") is not None:
        d, names = np.asarray(base["d_all"], float), list(g["chans"])
    else:
        d, names = np.asarray(base["d"], float), list(g["chans"][:4])
    P = np.asarray(g["P"], float)
    ax, by = decompose.half_extent(P)
    xi = np.array([P[g["chans"].index(c)] / [ax, by] if c in g["chans"] else [np.nan, np.nan] for c in names])
    params = {k: np.asarray(base["params"][k], float) for k in ("tx", "ty", "dx", "dy", "rot", "shear")}
    return {"z": z, "d": d, "names": names, "xi": xi, "params": params, "parts": core.split(d, params, xi)}


def explain(uid: str, of: str, key: str, layer: int | None = None, metric: str | None = None, k0: int | None = None,
            k1: int | None = None, index: str | None = None) -> dict:
    if of not in KINDS:
        raise ValueError(f"of must be one of {list(KINDS)}")
    x = inputs(uid, key)
    z = x["z"]
    seg = bar_segments(uid, key)
    segs, evs = seg["segments"], seg["events"]
    mg = bar_margin(uid, key)
    datum = z <= DATUM
    shape: dict = {}
    if of == "event":
        if layer is None:
            raise ValueError("layer= is required for an event")
        ev = next((e for e in evs if e["layer"] == layer), None)
        lo = max((s["k_start"] for s in segs if s["k_end"] < layer), default=z.min())  # the segment before …
        hi = min((s["k_end"] for s in segs if s["k_start"] > layer), default=z.max())  # … and after
        before = (z < layer) & (z >= max(lo, layer - WINDOW))
        after = (z >= layer) & (z <= min(hi, layer + WINDOW - 1))
        bounds = [s for s in segs if s["k_start"] == layer and s["class"] != "flat"]
        shape = {"event": ev, "starts": bounds, "window": [int(z[before].min()) if before.any() else None, int(z[after].max()) if after.any() else None]}
        focus = (layer, layer)
    elif of == "segment":
        if k0 is None or k1 is None or k1 < k0:
            raise ValueError("metric, k0 ≤ k1 are required for a segment")
        # not among the stored ones (another analysis on screen): the layer range is still explained
        s = next((s for s in segs if s["metric"] == metric and s["k_start"] == k0 and s["k_end"] == k1), None)
        inside = (z >= k0) & (z <= k1)
        idx = np.flatnonzero(inside)
        w = max(1, min(WINDOW, len(idx) // 3))
        before, after = np.zeros(len(z), bool), np.zeros(len(z), bool)
        before[idx[:w]], after[idx[-w:]] = True, True
        shape = {"segment": s, "range": [k0, k1], "component": METRIC_COMPONENT.get(metric or "")}
        focus = (k0, k1)
    elif of == "grade":
        r = bar_margin_cause(uid, layer, key) if mg is not None else None
        if r is None or r.get("status") != "ok":
            raise ValueError("no grade change to explain (a bar without the DB margin, or layers 1…20 missing)")
        layer = int(r["layer"])
        before, after = datum, z == layer
        top = sorted(r.get("factors") or [], key=lambda f: -(f.get("contrib_um") or 0))[:3]
        shape = {"factors": top, "decisive": r["decisive"]}
        focus = (layer, layer)
    else:
        if not index:
            raise ValueError("index= is required for an index card")
        lanes = INDEX_METRICS.get(index, [])
        before = datum
        after = np.zeros(len(z), bool)
        after[-min(WINDOW, len(z)):] = True
        feats = store.bf[store.bf.uid == uid]
        shape = {"index": index, "segments": [s for s in segs if s["metric"] in lanes and s["class"] != "flat"],
                 "component": INDEX_COMPONENT.get(index), "values": _index_values(feats, index)}
        focus = (int(z.min()), int(z.max()))
    ch = core.change(x["d"], x["parts"], x["params"], before, after, x["names"])
    for c, xy in zip(ch["cams"], x["xi"]):  # ① the map places each camera at its design position (corners ±1, middles)
        c["xi"] = [None if not np.isfinite(v) else round(float(v), 4) for v in xy]
    pat = segments_trend.pattern(ch["vec"], x["xi"], x["names"])
    main = _main_cam(ch["cams"])
    fp = {"cams": ch["cams"], "pattern": pat["pattern"], "pattern_cam": pat.get("pattern_cam"), "shares": pat.get("shares") or {},
          "main_cam": main, "line": _fp_line(pat, ch["cams"])}
    margin, grade = _margin_grade(mg, z, focus, of, shape, before, after)
    steps = [{"key": "fp", "title": "① FP 점 (FP)", **fp},
             {"key": "layer", "title": "② 층 (Layer)", "values": ch["layer"]},
             {"key": "shape", "title": "③ bar 형상 (Shape)", **shape},
             {"key": "margin", "title": "④ 마진 (Margin)", **margin},
             {"key": "grade", "title": "⑤ 등급 (Grade)", **grade}]
    return {"uid": uid, "of": of, "focus": list(focus), "window": {"before": _span(z, before), "after": _span(z, after)},
            "steps": steps, "conclusion": _conclusion(of, shape, fp, ch["layer"], margin, grade, focus, layer_name.bar_dummy(uid))}


def _index_values(feats, index: str) -> dict:
    if feats.empty:
        return {}
    r = feats.iloc[0]
    cols = {"tilt": ["tilt_um_per_layer", "tilt_dir_deg"], "bow": ["bow_um"], "zigzag": ["zigzag_um_per_100"],
            "scale": ["scale_profile_um"], "twist": ["twist_um_per_100"], "overlap": ["overlap_loss_um"], "bsi": ["bsi"]}.get(index, [])
    out = {}
    for c in cols:
        if c in r and r[c] is not None and np.isfinite(float(r[c])):
            out[c] = float(r[c])
    return out


def _span(z, mask) -> list[int] | None:
    return [int(z[mask].min()), int(z[mask].max())] if mask.any() else None


def _main_cam(cams: list[dict]) -> str | None:
    best, nm = -1.0, None
    for c in cams:
        if c["dx_um"] is None or c["dy_um"] is None:
            continue
        m = float(np.hypot(c["dx_um"], c["dy_um"]))
        if m > best:
            best, nm = m, c["cam"]
    return nm


def _fp_line(pat: dict, cams: list[dict]) -> str:
    p = pat["pattern"]
    if p == "single_cam":
        return f"{pat.get('pattern_cam')} 만 움직임 → 측정 또는 그 모서리의 국부 변형 가능성"
    if p == "mixed":
        top = sorted((pat.get("shares") or {}).items(), key=lambda kv: -kv[1])[:2]
        return "섞임 — " + " · ".join(f"{PATTERN_KO.get(k, k)} {v * 100:.0f} %" for k, v in top) if top else "섞임"
    share = (pat.get("shares") or {}).get(p)
    return f"{PATTERN_KO.get(p, p)}" + (f" ({share * 100:.0f} %)" if share is not None else "")


def _margin_grade(mg, z, focus, of, shape, before, after) -> tuple[dict, dict]:
    if mg is None:
        note = "파일 bar — 마진·등급 없음 (DB 데이터셋만)"
        return {"available": False, "note": note}, {"available": False, "note": note}
    li = np.asarray(mg["layer_idx"], float)
    m = np.where(np.isfinite(mg["margin_db"]), mg["margin_db"], mg["margin_calc"])
    run = np.fmin.accumulate(np.where(np.isfinite(m), m, np.inf))
    run[~np.isfinite(run)] = np.nan
    ia, ib = np.isin(li, z[before]), np.isin(li, z[after])
    with np.errstate(all="ignore"):
        ma = float(np.nanmin(run[ia])) if ia.any() and np.isfinite(run[ia]).any() else None
        mb = float(np.nanmin(run[ib])) if ib.any() and np.isfinite(run[ib]).any() else None
    used = None if ma is None or mb is None else ma - mb
    margin = {"available": True, "before": ma, "after": mb, "used_pp": used}
    if of == "segment" and (shape.get("segment") or {}).get("margin_pp") is not None:
        margin["segment_pp"] = shape["segment"]["margin_pp"]
    if of == "grade":
        margin["decisive"] = shape.get("decisive")
    gc = mg.get("grade_calc")
    lo, hi = focus
    changes = []
    if gc is not None:
        g = np.asarray(gc, float)
        for i in range(1, len(li)):
            if np.isfinite(g[i]) and np.isfinite(g[i - 1]) and g[i] > g[i - 1] and lo - WINDOW <= li[i] <= hi + WINDOW:
                changes.append({"layer": int(li[i]), "from": "ABCDE"[int(g[i - 1]) - 1], "to": "ABCDE"[int(g[i]) - 1]})  # (검토 S8-9a Q-4 ⑤: the box before)
    last = next((int(v) for v in np.asarray(gc, float)[::-1] if np.isfinite(v)), None) if gc is not None else None
    return margin, {"available": True, "final": "ABCDE"[last - 1] if last else None, "changes": changes}


def _conclusion(of, shape, fp, layer, margin, grade, focus, dn: int = 0) -> str:
    lo, hi = focus
    where = layer_name.span(lo, hi, dn)  # (the machine's numbers — U-133)
    comp = max(((k, abs(v)) for k, v in layer.items() if v is not None), key=lambda kv: kv[1], default=(None, 0))[0]
    comp_ko = {"translation_md": "이동 MD", "translation_cd": "이동 CD", "scale_x": "간격 x", "scale_y": "간격 y",
               "rotation": "회전", "shear": "전단", "local": "국부"}.get(comp or "", "")
    head = {"event": f"{where} 사건", "segment": f"{where} 추세 구간", "grade": f"{where} 등급 변화", "index": "bar 전체"}[of]
    s = f"{head}: {fp['line']}"
    if comp_ko:
        s += f", 층 성분은 {comp_ko} {layer[comp]:+.2f} µm 이 가장 큼"
    if margin.get("available") and margin.get("used_pp") is not None:
        s += f", 마진 {margin['used_pp']:.1f} %p 소모"
    if grade.get("available") and grade.get("changes"):
        s += " → " + ", ".join(f"{layer_name.name(c['layer'], dn)} {c['to']}" for c in grade["changes"][:3])
    return s
