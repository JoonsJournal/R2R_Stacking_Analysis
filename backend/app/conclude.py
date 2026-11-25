"""PLAN K5 (common 2.6): one rule table turns a bar's result bundle (K1) and its context (K3 · K4) into the one-line
conclusion — a list of fragments, each with what it links to. The table (docs/D3_conclusion_rules.md) in order:

  R1 grade      the grade drops                         "212층 B→C"                        {layer}
  R2 cause      the cause's main group (share)          "형상·추세 (Trend) 73 %"            {panel: cause}   < 50 % → "가능성"
  R3 trend      the largest confirmed trend segment     "경사 MD (Tilt MD) 120~260층 ▲"     {segment}        weak → "가능성"
  R4 baseline   an index ≥ 2× the usual                  "경사 이 설비 평소의 2.3배"          {view: equip}
  R5 recurring  an event recurring in the roll          "이 롤 12개 bar 에서 반복 (높이에 따른 원인 가능성)"  {view: roll}
  R6 stop       the first bar after a pause / restarted "정지 95분 뒤 첫 bar"               {view: roll, bar}
  R7 change     a roll change point at this bar         "롤 변화점 직후 (경사)"              {view: roll, bar}
  R8 equipment  the equipment's character               "설비 공통: 경사 1.8배"              {view: equip}
  R9 flags      every reliability flag (always)         "기준 불확실"                       {panel: datum}   tone caution
  R0 nothing    none of R1 … R8                         "특이점 없음 — 지수가 평소 범위"
A fragment is asserted only when confirmed (significant, share ≥ 50 %); a weak one says "가능성".

G9 (D3 4장) — the same fragments for ③ and ②: L1~L5 the rolls' summary (conclude_roll), D1~D3 Datum 종합
(datum_fragments), E0~E7 the equipment diagnosis (app/compare.py diagnose).
"""

from __future__ import annotations

from . import layer_name

GROUP_KO = {"group_trend": "형상·추세 (Trend)", "group_jitter": "층별 흔들림 (Jitter)", "group_datum": "초기 (Datum offset)"}
METRIC_KO = {"tilt_md": "경사 MD (Tilt MD)", "tilt_cd": "경사 CD (Tilt CD)", "scale": "간격 (Scale)", "twist": "비틀림 (Twist)",
             "zigzag": "엇갈림 (Zigzag)", "jitter": "흔들림 (Jitter)"}
SIGNAL_KO = {**METRIC_KO}
KIND_KO = {"step": "계단", "kink": "꺾임", "spike": "튐"}


def _lname(k: str) -> str:
    from barshape import labels  # noqa: PLC0415
    return labels.name(k)  # ko (en): a name never stands in Korean alone (fix 22)


def conclude_chain(group: str | None, share: float, factor: str | None, rho: float | None, first: dict,
                   graded: bool = True) -> dict:
    """Fix 20 ③ 품질 사슬 (Q rules): Q1 the B-or-worse bars' main group → the factor inside it (weak under 50 %),
    Q2 its trend along the bars (|ρ| ≥ TREND_RHO), Q3 the first B-or-worse / C-or-worse bar — once when the same bar;
    Q0 every bar A, QX no grades."""
    from barshape import labels  # noqa: PLC0415

    from .chain import TREND_RHO  # noqa: PLC0415
    if not graded:
        f = [{"rule": "QX", "text": "등급 없음 — DB 의 MARGIN·GRADE 가 없는 롤(파일 데이터 등)", "link": None, "tone": "info"}]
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


ROLL_RATIO = 1.5  # L1: the rolls' C-or-worse share against the equipment's (× or ÷)


def conclude_roll(rolls: list[dict], equip: dict | None, worse_groups: dict[str, int], recurring: list[dict],
                  datum: dict | None) -> dict:
    """G9 ③ 롤 요약: rolls = the timeline rows of the chosen rolls (grade_dist, n_bars, n_ng), equip = the equipment's
    row (grade_dist), worse_groups = the B-or-worse bars' main factor groups counted, recurring = the rolls' recurring
    layers (K3), datum = the Datum trend's conclusion (or None)."""
    frags: list[dict] = []
    n = sum(int((r.get("grade_dist") or {}).get("n") or 0) for r in rolls)
    le_c = sum(float((r.get("grade_dist") or {}).get("p_le_c") or 0) * int((r.get("grade_dist") or {}).get("n") or 0) for r in rolls) / n if n else None
    eq_c = (equip or {}).get("grade_dist", {}).get("p_le_c") if equip else None
    if le_c is not None:  # L1
        txt, tone = f"C 이하 {le_c * 100:.0f} % (bar {n})", None
        if eq_c:
            ratio = le_c / eq_c
            if ratio >= ROLL_RATIO:
                txt += f" — 설비 전체 {eq_c * 100:.0f} % 의 {ratio:.1f}배"
            elif ratio <= 1 / ROLL_RATIO:
                txt += f" — 설비 전체 {eq_c * 100:.0f} % 보다 낮음"
            else:
                txt += f" — 설비 전체 {eq_c * 100:.0f} % 와 비슷"
                tone = "info"
        frags.append({"rule": "L1", "text": txt, "link": {"tab": "margin"}, "tone": tone})
    tot = sum(worse_groups.values())
    if tot:  # L2
        g, k = max(worse_groups.items(), key=lambda kv: kv[1])
        share = k / tot
        frags.append({"rule": "L2", "text": f"B 이하 bar 의 주 요인 {GROUP_KO.get(g, g)} {share * 100:.0f} % ({k}/{tot})" + ("" if share >= 0.5 else " (가능성)"),
                      "link": {"tab": "margin"}, "tone": None if share >= 0.5 else "weak"})
    if recurring:  # L3
        r = max(recurring, key=lambda r: r["n_bars"] / max(r["n_roll"], 1))
        # (roll-level: one layer across the roll's bars — the engine's product number; with dummies of differing n per bar
        #  the machine's number is not one — decided with the field's answer, U-133)
        frags.append({"rule": "L3", "text": f"{layer_name.name(r['layer'])} {SIGNAL_KO.get(r['signal'], r['signal'])} {KIND_KO.get(r['kind'], r['kind'])} 반복 ({r['n_bars']}/{r['n_roll']} bar) — 높이에 따른 원인 가능성",
                      "link": {"tab": "layers", "layer": r["layer"]}, "tone": None})
    if datum and (datum.get("move") or {}).get("bar") is not None:  # L4
        frags.append({"rule": "L4", "text": datum["move"]["text"], "link": {"tab": "datum"}, "tone": None})
    ng = sum(int(r.get("n_ng") or 0) for r in rolls)
    if ng:  # L5
        frags.append({"rule": "L5", "text": f"NG 세그먼트 {ng}개 (통계·추세 제외)", "link": None, "tone": "info"})
    if not [f for f in frags if f["tone"] != "info"]:  # L0
        frags.insert(0, {"rule": "L0", "text": "특이점 없음 — 등급·반복·Datum 이 평소 범위", "link": None, "tone": None})
    return {"fragments": frags, "text": " · ".join(f["text"] for f in frags)}


def datum_fragments(parts: dict, uids: list[str]) -> list[dict]:
    """G9 Datum 종합: D1 movement (its bar), D2 stability (the first unstable bar), D3 effect (weak under |ρ| 0.6)."""
    mv, st, ef = parts["move"], parts["stability"], parts["effect"]
    out = [{"rule": "D1", "text": mv["text"], "link": {"bar": uids[mv["bar"]]} if mv.get("bar") is not None else None,
            "tone": None if mv.get("bar") is not None else "info"},
           {"rule": "D2", "text": st["text"], "link": {"bar": uids[st["bars"][0]]} if st.get("bars") else None,
            "tone": None if st.get("bars") else "info"},
           {"rule": "D3", "text": ef["text"], "link": None,
            "tone": None if ef.get("rho") is not None and abs(ef["rho"]) >= 0.6 else "weak"}]
    return out


def conclude(bundle: dict, ctx: dict) -> dict:
    frags: list[dict] = []
    dn = layer_name.bar_dummy(bundle["uid"]) if bundle.get("uid") else 0  # (the machine's numbers — U-133)
    grade = bundle.get("grade") or {}
    for c in (grade.get("changes") or [])[-2:]:  # R1
        frags.append({"rule": "R1", "text": f"{layer_name.name(c['layer'], dn)} {c.get('from') or '?'}→{c.get('to') or '?'}", "link": {"layer": c["layer"]}})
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
        frags.append({"rule": "R3", "text": f"{METRIC_KO.get(s['metric'], s['metric'])} {layer_name.span(s['k_start'], s['k_end'], dn)} {arrow}" + (" (가능성)" if weak else ""),
                      "link": {"segment": f"{s['metric']}:{s['k_start']}-{s['k_end']}"}, "tone": "weak" if weak else None})
    base = ctx.get("baseline") or {}
    # only ≥ 2× (rc4: a small ratio — 0.1×, 0.3× — stays on the index card's "평소 n배", not in the conclusion)
    far = [(k, b) for k, b in base.items() if b.get("ratio") is not None and b["ratio"] >= 2]
    for k, b in sorted(far, key=lambda kb: (bool(kb[1].get("few")), -abs((kb[1]["ratio"] or 1) - 1)))[:2]:  # R4 (15 … 29 bars: 참고)
        few = bool(b.get("few"))
        frags.append({"rule": "R4", "text": f"{b['name']} 이 설비 평소의 {b['ratio']:.1f}배" + (" (표본 적음, 참고)" if few else ""),
                      "link": {"view": "equip", "metric": k}, "tone": "weak" if few else None})
    rec = ctx.get("recurring") or []
    if rec:  # R5
        r = max(rec, key=lambda r: r["n_bars"])
        frags.append({"rule": "R5", "text": f"{layer_name.name(r['layer'], dn)} {SIGNAL_KO.get(r['signal'], r['signal'])} {KIND_KO.get(r['kind'], r['kind'])} — 이 롤 {r['n_bars']}개 bar 에서 반복 (높이에 따른 원인 가능성)",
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
        frags.append({"rule": "R8", "text": f"주 요인 {_lname(mf)} — " + ("이 설비 공통" if common else "이 bar 만의 것"),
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
