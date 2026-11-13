"""PLAN K5 (common 2.6): one rule table turns a bar's result bundle (K1) and its context (K3 · K4) into the one-line
conclusion — a list of fragments, each with what it links to. The table (docs/D3_conclusion_rules.md) in order:

  R1 grade      the grade drops                         "212층 B→C"                        {layer}
  R2 cause      the cause's main group (share)          "형상·추세 (Trend) 73 %"            {panel: cause}   < 50 % → "가능성"
  R3 trend      the largest confirmed trend segment     "경사 MD (Tilt MD) 120~260층 ▲"     {segment}        weak → "가능성"
  R4 baseline   an index ≥ 2× the usual (or ≤ 0.5×)     "경사 이 설비 평소의 2.3배"          {view: equip}
  R5 recurring  an event recurring in the roll          "이 롤 12개 bar 에서 반복 (높이에 따른 원인 가능성)"  {view: roll}
  R6 stop       the first bar after a pause / restarted "정지 95분 뒤 첫 bar"               {view: roll, bar}
  R7 change     a roll change point at this bar         "롤 변화점 직후 (경사)"              {view: roll, bar}
  R8 equipment  the equipment's character               "설비 공통: 경사 1.8배"              {view: equip}
  R9 flags      every reliability flag (always)         "기준 불확실"                       {panel: datum}   tone caution
  R0 nothing    none of R1 … R8                         "특이점 없음 — 지수가 평소 범위"
A fragment is asserted only when confirmed (significant, share ≥ 50 %); a weak one says "가능성".
"""

from __future__ import annotations

GROUP_KO = {"group_trend": "형상·추세 (Trend)", "group_jitter": "층별 흔들림 (Jitter)", "group_datum": "초기 (Datum offset)"}
METRIC_KO = {"tilt_md": "경사 MD (Tilt MD)", "tilt_cd": "경사 CD (Tilt CD)", "scale": "간격 (Scale)", "twist": "비틀림 (Twist)",
             "zigzag": "엇갈림 (Zigzag)", "jitter": "흔들림 (Jitter)"}
SIGNAL_KO = {**METRIC_KO}
KIND_KO = {"step": "계단", "kink": "꺾임", "spike": "튐"}


def conclude(bundle: dict, ctx: dict) -> dict:
    frags: list[dict] = []
    grade = bundle.get("grade") or {}
    for c in (grade.get("changes") or [])[-2:]:  # R1
        frags.append({"rule": "R1", "text": f"{c['layer']}층 {c.get('from') or '?'}→{c.get('to') or '?'}", "link": {"layer": c["layer"]}})
    cause = bundle.get("cause") or {}
    groups = cause.get("groups") or {}
    mg = cause.get("main_group")
    if mg and groups:  # R2
        tot = sum(abs(v) for v in groups.values() if v is not None) or 0.0
        share = abs(groups.get(mg) or 0.0) / tot if tot else 0.0
        frags.append({"rule": "R2", "text": f"{GROUP_KO.get(mg, mg)} {share * 100:.0f} %" + ("" if share >= 0.5 else " (가능성)"),
                      "link": {"panel": "cause"}, "tone": None if share >= 0.5 else "weak"})
    segs = [s for s in bundle.get("segments") or [] if s.get("class") not in (None, "flat")]
    if segs:  # R3
        s = max(segs, key=lambda s: abs(s.get("delta_um") or 0.0))
        weak = str(s["class"]).startswith("weak")
        arrow = "▲" if (s.get("slope_um_per_100") or 0) >= 0 else "▼"
        frags.append({"rule": "R3", "text": f"{METRIC_KO.get(s['metric'], s['metric'])} {s['k_start']}~{s['k_end']}층 {arrow}" + (" (가능성)" if weak else ""),
                      "link": {"segment": f"{s['metric']}:{s['k_start']}-{s['k_end']}"}, "tone": "weak" if weak else None})
    base = ctx.get("baseline") or {}
    far = [(k, b) for k, b in base.items() if b.get("ratio") is not None and (b["ratio"] >= 2 or 0 < b["ratio"] <= 0.5)]
    for k, b in sorted(far, key=lambda kb: -abs((kb[1]["ratio"] or 1) - 1))[:2]:  # R4
        frags.append({"rule": "R4", "text": f"{b['name'].split(' (')[0]} 이 설비 평소의 {b['ratio']:.1f}배", "link": {"view": "equip", "metric": k}})
    rec = ctx.get("recurring") or []
    if rec:  # R5
        r = max(rec, key=lambda r: r["n_bars"])
        frags.append({"rule": "R5", "text": f"{r['layer']}층 {SIGNAL_KO.get(r['signal'], r['signal'])} {KIND_KO.get(r['kind'], r['kind'])} — 이 롤 {r['n_bars']}개 bar 에서 반복 (높이에 따른 원인 가능성)",
                      "link": {"view": "roll", "layer": r["layer"]}})
    st = ctx.get("stop") or {}
    if st.get("pause_before_min"):  # R6
        frags.append({"rule": "R6", "text": f"정지 {st['pause_before_min']:.0f}분 뒤 첫 bar", "link": {"view": "roll", "bar": bundle.get("uid")}})
    elif st.get("restarted"):
        frags.append({"rule": "R6", "text": "재시작한 bar", "link": {"view": "roll", "bar": bundle.get("uid")}})
    ch = (ctx.get("change") or {}).get("hits") or []
    if ch:  # R7
        names = ", ".join(sorted({h["name"].split(" (")[0] for h in ch}))
        where = "롤 변화점" if any(h["this"] for h in ch) else "롤 변화점 직후"
        frags.append({"rule": "R7", "text": f"{where} ({names})", "link": {"view": "roll", "bar": bundle.get("uid")}})
    for e in (ctx.get("equipment") or [])[:1]:  # R8
        frags.append({"rule": "R8", "text": f"설비 공통: {e['name'].split(' (')[0]} {e['ratio']:.1f}배", "link": {"view": "equip", "metric": e["index"]}})
    if not frags:  # R0
        frags.append({"rule": "R0", "text": "특이점 없음 — 지수가 평소 범위", "link": None})
    for f in ctx.get("flags") or []:  # R9: always
        frags.append({"rule": "R9", "text": f["text"], "link": {"panel": "datum" if f["key"] == "datum_uncertain" else "flags"},
                      "tone": "caution" if f.get("tone") == "caution" else "info", "why": f.get("why")})
    for f in frags:
        f.setdefault("tone", None)
    return {"fragments": frags, "text": " · ".join(f["text"] for f in frags)}
