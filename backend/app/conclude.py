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


def _fname(k: str) -> str:
    from barshape import labels  # noqa: PLC0415
    return labels.name(k).split(" (")[0]


def conclude_chain(group: str | None, share: float, factor: str | None, rho: float | None, first: dict,
                   graded: bool = True) -> dict:
    """Fix 20 ③ 품질 사슬 (Q rules): Q1 the B-or-worse bars' main group → the factor inside it (weak under 50 %),
    Q2 its trend along the bars (|ρ| ≥ TREND_RHO), Q3 the first B-or-worse / C-or-worse bar — once when the same bar;
    Q0 every bar A, QX no grades."""
    from barshape import labels  # noqa: PLC0415

    from .chain import TREND_RHO  # noqa: PLC0415
    if not graded:
        f = [{"rule": "QX", "text": "등급 없음 — 회사 MARGIN·GRADE 가 없는 롤(파일 데이터 등)", "link": None, "tone": "info"}]
        return {"fragments": f, "text": f[0]["text"]}
    if first.get("B") is None:
        f = [{"rule": "Q0", "text": "모든 bar 최종 등급 A — 등급 하락 없음", "link": None, "tone": None}]
        return {"fragments": f, "text": f[0]["text"]}
    frags: list[dict] = []
    who = " → ".join(x for x in (labels.name(group) if group else None, labels.name(factor) if factor else None) if x)
    if who:
        weak = bool(group) and share < 0.5
        frags.append({"rule": "Q1", "text": who + (f" ({share * 100:.0f} %, 가능성)" if weak else ""), "link": {"panel": "cause"},
                      "tone": "weak" if weak else None})
    else:
        frags.append({"rule": "Q1", "text": "주 요인 미상", "link": None, "tone": "weak"})
    if factor and rho is not None and abs(rho) >= TREND_RHO:
        frags.append({"rule": "Q2", "text": f"{labels.name(factor).split(' (')[0]} 이(가) bar 순서로 {'커짐' if rho > 0 else '작아짐'} (ρ {rho:+.2f})",
                      "link": None, "tone": None})
    b, c = first.get("B"), first.get("C")
    if c is not None and c == b:
        frags.append({"rule": "Q3", "text": f"bar {b}부터 C 이하", "link": {"bar_pos": b}, "tone": None})
    else:
        frags.append({"rule": "Q3", "text": f"bar {b}부터 B 이하" + (f", bar {c}부터 C 이하" if c is not None else ""), "link": {"bar_pos": b}, "tone": None})
    return {"fragments": frags, "text": " · ".join(f["text"] for f in frags)}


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
    for k, b in sorted(far, key=lambda kb: (bool(kb[1].get("few")), -abs((kb[1]["ratio"] or 1) - 1)))[:2]:  # R4 (15 … 29 bars: 참고)
        few = bool(b.get("few"))
        frags.append({"rule": "R4", "text": f"{b['name'].split(' (')[0]} 이 설비 평소의 {b['ratio']:.1f}배" + (" (표본 적음, 참고)" if few else ""),
                      "link": {"view": "equip", "metric": k}, "tone": "weak" if few else None})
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
    ep = ctx.get("equip_profile") or {}
    mf = (bundle.get("cause") or {}).get("main_factor")
    if mf and ep.get("factor"):  # R8a: the bar's main factor — this equipment's own or this bar's alone
        common = mf == ep["factor"]
        frags.append({"rule": "R8", "text": f"주 요인 {_fname(mf)} — " + ("이 설비 공통" if common else "이 bar 만의 것"),
                      "link": {"view": "equip"}, "tone": None if common else "info"})
    cam = str((bundle.get("grade") or {}).get("decisive_point") or "").split("·")[0]
    if cam and ep.get("camera") and cam == ep["camera"]:  # R8b: the decisive camera this equipment gathers on
        frags.append({"rule": "R8", "text": f"결정 카메라 {cam} — 이 설비 공통 (그 모서리 점검 후보)", "link": {"view": "equip"}})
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
