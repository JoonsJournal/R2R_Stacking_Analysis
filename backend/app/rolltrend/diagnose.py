"""P9 — the diagnosis (docs/RC6_DESIGN_ROLL_TREND.md 8.1): ① the one-line conclusion ② the impact ③ the evidence ④ the
candidates per side with the estimated probability and strength ⑤ the factor table (7.4 · 7.5) ⑥ the data that would split
the close candidates (7.6) ⑦ how far to trust it. Words follow 8.2: candidates and possibilities, never "the cause is";
positions, not camera numbers; sizes with units; every sentence has its evidence; one roll says it cannot tell equipment
from roll."""
from __future__ import annotations

import itertools

import numpy as np

from ..causeanalysis.prob import pct, probability, short_of, strength, verdict
from . import margin as rtmargin
from .evidence import B_WORD, collect, words
from .hypotheses import BUNDLE, H, SAY, SAY_AGAINST, score

# 7.6 the data dictionary: (what, ease 1 easy · 2 medium · 3 hard, where it goes, the place's link)
DATA = {
    "D1": ("같은 설비의 다른 롤 (3개 이상, 가능하면 5개)", 1, "롤 더 고르기", "rolls"),
    "D2": ("긴 정지가 든 롤, 설비를 오래 세운 뒤 시작한 롤", 1, "롤 더 고르기", "rolls"),
    "D3": ("층 두께가 다른 제품 모델의 롤", 1, "롤 더 고르기", "rolls"),
    "D4": ("마크 간격 a · b, 층 두께", 1, "제품 모델 설정", "settings"),
    "D5": ("캐리어 필름의 두께 · 탄성률, 열팽창 · 흡습 팽창 계수", 2, "physics 설정", "settings"),
    "D6": ("층당 이송 길이, 이송 · 가이드 · 인쇄 롤러의 둘레", 2, "physics 설정", "settings"),
    "D7": ("롤 이력: 제조일, 보관 기간, 인쇄 로트, 감긴 방향", 2, "원인 분석 [자료] — 롤 이력 표", "data"),
    "D8": ("정지의 사유, 유지보수 · 카메라 조정 날짜", 2, "원인 분석 [자료] — 설비 기록 표", "data"),
    "D9": ("장력 기록 (시각, 장력)", 3, "기록 올리기", None),
    "D10": ("온도 · 습도 기록 (시각, 값)", 3, "기록 올리기", None),
    "D11": ("받침 · 지그 번호 (bar 마다)", 2, "DB 에 있으면 읽음", None),
    "D12": ("기준 시편을 되풀이해 잰 값", 3, "따로 롤처럼 넣음", None),
    "D13": ("설비의 정렬 방식 (언제 재는가, 무엇에 맞추는가)", 1, "설비 설정", None),  # (7-5': no such setting yet — not ready)
    "D14": ("롤 치수: 심의 지름, 바깥 지름", 1, "롤 이력 표 또는 제품 모델 설정", "data"),
}
NEAR = {"B12": {"B4", "B2"}, "C8": {"B4", "B2"}, "A3": {"A6", "A5"}, "A6": {"A3", "A5"}, "A5": {"A3", "A6"}, "A17": {"A1", "A3"},
        "B5": {"B1"}, "B6": {"B5"}, "B3": {"B7", "B9"}, "A10": {"A9", "D6"}}  # (검토 R4-5: the cases a found one is easily taken for)
READY = {"rolls", "settings", "data"}  # (RC6 7-5': + the roll history · equipment record tables — the places that exist now; the others show "(준비 중)" on the screen and stay out of the letter — 검토 R4-2)


def _hname(h: str) -> str:
    """검토 R4-1: a hypothesis by its name (the dictionary's Korean), never its number, in what people read."""
    from ..ui_names import ui_table
    return (ui_table().get(f"hyp_{h}") or {}).get("ko") or h


NEED = {"여러 롤": ["D1"], "다시 시작": ["D2", "D8"], "층당·높이당": ["D3", "D4"], "주기": ["D6"], "롤 경계": ["D1", "D7"], "카메라": ["D1"],
        "자리 잡는 단위": ["D2"], "크기": ["D5"]}
# the facts only more data can give (7.6) — the rules that would read them (hypothesis: support, oppose)
MORE = {"per_height": ("층당·높이당", {"E1": +1, "E2": -1, "M5": +1}), "per_layer": ("층당·높이당", {"E2": +1, "E1": -1, "M5": -1}),
        "new_roll_reset": ("롤 경계", {"R2": +1, "R6": +1, "R11": +1, "E8": -1, "E11": -1}),
        "stop_repeat": ("다시 시작", {"E14": +1, "E8": +1, "R13": -1, "R11": -1}),
        "common": ("여러 롤", {h: (+1 if "common" in v[2] else -1) for h, v in H.items() if "common" in v[2] or "common" in v[3]})}


NJ_WORD = {"B1": "조금씩 옮겨 감", "B2": "흐름", "B3": "사행", "B4": "간격의 변화", "B5": "계단", "B6": "회복", "B7": "사행", "B8": "흔들림의 추세",
           "B9": "물결", "B10": "홀짝 차의 추세", "B11": "한 카메라의 흐름", "B12": "초반의 자리 잡기", "C1": "톱니 + 흐름", "C2": "기울기의 추세", "C4": "톱니 + 사행",
           "C5": "유형 바뀜", "C6": "되풀이되는 이상", "C8": "초반의 자리 잡기", "A13": "같은 층의 꺾임", "A14": "같은 층의 뜀"}


def _middle_cams(analyses: list[dict]) -> int:
    """검토 R3-5: the cameras of the rolls' bars that the analysis left out (6 cameras: corners 4 + middle 2)."""
    import json as _json

    from ..store import store
    bf = store.bf
    uids = [b["uid"] for a in analyses for b in a.get("bars", [])]
    if bf is None or not uids or "channels" not in bf:
        return 0
    try:
        ch = bf.set_index("uid").reindex(uids[:1])["channels"].iloc[0]
        n = len(_json.loads(ch)) if isinstance(ch, str) else 0
    except Exception:  # noqa: BLE001
        return 0
    used = max((len(a.get("channels") or []) for a in analyses), default=4)
    return max(0, n - used)


def _requests(cands: list[dict], facts: dict, analyses: list[dict]) -> list[dict]:
    """7.6: the close candidates (within 2 points of the best), two by two; the bundles still unknown in which they expect
    differently → the data for them; most pairs split first, then the easiest. Five at most."""
    if not cands:
        return []
    best = max(c["score"] for c in cands)
    top = [c for c in cands if c["score"] >= best - 2][:8]
    split: dict[str, set] = {}
    for a, b in itertools.combinations(top, 2):
        for f, (bundle, rule) in MORE.items():
            if f in facts:
                continue
            if rule.get(a["id"], 0) != rule.get(b["id"], 0):
                for d in NEED.get(bundle, []):
                    split.setdefault(d, set()).add((a["id"], b["id"]))
        for c in (a, b):  # a rule of either on a fact not known
            for f in H[c["id"]][2] + H[c["id"]][3]:
                if f not in facts and BUNDLE.get(f) in NEED:
                    for d in NEED[BUNDLE[f]]:
                        split.setdefault(d, set()).add((a["id"], b["id"]))
    if any((r.get("physics") or {}).get("need") for r in analyses):
        split.setdefault("D5", set())
    order = sorted(split, key=lambda d: (-len(split[d]), DATA[d][1], int(d[1:])))[:5]
    out = []
    for d in order:
        what, ease, where, link = DATA[d]
        pairs = sorted(split[d])
        shown = [f"{_hname(a)} ↔ {_hname(b)}" for a, b in pairs[:2]]
        why = ("가르는 후보: " + " · ".join(shown) + (f" 외 {len(pairs) - 2}" if len(pairs) > 2 else "")) if pairs else "요인을 물리량(장력 · 온도)으로 옮김"
        out.append({"id": d, "what": what, "ease": ease, "where": where, "link": link, "ready": link in READY, "pairs": [list(p) for p in pairs], "why": why})
    return out



def _margin_parts(ok: list[dict], s: dict) -> dict | None:
    """RC8 U-16: the growth inside the bars as the design margin it uses — the bars of the rolls by level (없음 < 2 %p ≤
    작음 < 5 ≤ 큼 < 10 ≤ 등급 한 칸), the median margin used; without a design margin the µm floor (U-14). rc10 #31: the
    numbers the line says (the line is built from them — the same counting)."""
    n = {k: 0.0 for k in ("none", "small", "big", "grade", "no_margin")}
    tot, used = 0, []
    for a in ok:
        lv = a.get("levels") or {}
        k = lv.get("n", 0)
        if not k:
            continue
        tot += k
        for x in n:
            n[x] += lv.get(x, 0.0) * k
        if lv.get("margin_um_p50") is not None:
            used.append(lv["margin_um_p50"])
    if not tot:
        return None
    pc = {k: round(100 * n[k] / tot) for k in n}
    return {**pc, "all_no_margin": bool(n["no_margin"] >= tot * 0.999), "any_no_margin": bool(n["no_margin"]), "bounds": [float(x) for x in rtmargin.bounds(s)],
            "margin_um": float(np.median(used)) if used else None}


def _margin_line(ok: list[dict], s: dict) -> str | None:
    """RC8 U-16: the line of _margin_parts (its words — unchanged)."""
    m = _margin_parts(ok, s)
    if m is None:
        return None
    if m["all_no_margin"]:
        return f"bar 안에서 자라는 양: 설계 마진이 없어 µm 기준({s['min_effect_um']:g} µm)으로 판정"
    a_, b_, c_ = m["bounds"]
    line = (f"bar 안에서 자라는 양이 쓰는 설계 마진: 없음(< {a_:g} %p) {m['none']} % · 작음({a_:g} ~ {b_:g}) {m['small']} % · "
            f"큼({b_:g} ~ {c_:g}) {m['big']} % · 등급 한 칸(≥ {c_:g}) {m['grade']} %")
    if m["margin_um"] is not None:
        line += f" — 설계 마진 약 {m['margin_um']:.0f} µm"
    if m["any_no_margin"]:
        line += f" · 설계 마진이 없는 bar {m['no_margin']} % 는 µm 기준"
    return line

def diagnose(eq: str, product: str, analyses: list[dict], feats: list[dict], s: dict) -> dict:
    ev = collect(eq, product, analyses, feats, s)
    facts, found = ev["facts"], set(ev["ids"])
    level = 2 if ev["n_rolls"] >= 3 else 1
    cands = score(facts, found, level)
    res = probability(cands, level) if cands else {"p": {}, "side": {}, "other": 1.0, "undecided": 0.0, "range": {}, "side_range": {}, "leans": {}}
    for c in cands:
        p = res["p"][c["id"]]
        st_ = strength(p)
        st_ = "보통" if level == 1 and st_ == "강함" else st_  # (D21: evidence level 1 says "보통" at most)
        c.update(p=p, pct=pct(p), range=[pct(x) for x in res["range"][c["id"]]], strength=st_, lean=res["leans"].get(c["id"]))
    cands.sort(key=lambda c: -c["p"])
    ok = [a for a in analyses if a.get("enough")]
    # ① the one-line conclusion
    inside = [f"{a['roll']}: {words(a.get('wording'))}" for a in ok]
    along = sorted({i for a in ok for i in (x["id"] for x in a.get("findings", []) if x.get("show", True)) if i.startswith("B")})
    rho = next((i["value"] for i in ev["items"] if i["id"] == "E1" and "value" in i), None)
    head = {"inside": " / ".join(inside) if inside else "판정할 롤 없음",
            "rho": None if rho is None else f"되돌아감 {min(100, max(0, round(100 * rho)))} %",  # (ρ beyond 0 … 1 is its noise)
            "rho_v": None if rho is None else float(rho),  # (rc10 #31: the number the words say — the bar beside them)
            "along": " · ".join(B_WORD.get(i, i) for i in along) or "변화 없음"}
    impact = next((i["text"] for i in ev["items"] if i["id"] == "E17"), "MARGIN 영향: 계산하지 않음 (마진 값 없음)")
    # ⑤ the factors: each shown candidate with the physical quantity (when its mechanism is a strain) and its tests
    st = next((a.get("strain") for a in ok if a.get("strain")), None)
    phys = next((a.get("physics") for a in ok if a.get("physics")), None)
    factors = []
    for c in cands:
        unknown = sorted({BUNDLE[f] for f in H[c["id"]][2] + H[c["id"]][3] if f not in facts and f in BUNDLE})
        q = None
        if st and c["id"] in ("R2", "R3", "E4", "E5", "E8", "E14", "R13", "R11"):
            q = f"MD {st['md_ppm']:+.0f} ppm · CD {st['cd_ppm']:+.0f} ppm ({st['source']})"
            vals = (phys or {}).get("values") or {}
            if vals:
                q += " — " + " · ".join({"tension_n_per_m": f"장력 ≈ {v:.1f} N/m", "temperature_c": f"온도 ≈ {v:.1f} °C", "humidity_rh": f"습도 ≈ {v:.0f} %RH",
                                         "frame_temperature_c": f"구조물 ≈ {v:.1f} °C"}.get(k, k) for k, v in vals.items())
        factors.append({"id": c["id"], "quantity": q, "match": [x["text"] for x in c["support"]], "against": [x["text"] for x in c["oppose"]],
                        "unknown": unknown, "strength": c["strength"], "excluded": c["strength"] == "배제"})
    # 검토 R4-5: the hypotheses of a nearby case (the same mode or side) that the evidence opposes — shown as ruled out with
    # the reason, outside the probabilities ("why is the tension not a candidate?")
    have = {c["id"] for c in cands}
    for h, (side, rel, _sup, opp, _chk) in H.items():
        if h in have or not (rel & {n for f in found for n in NEAR.get(f, ())}):
            continue
        why = [SAY_AGAINST.get(f, SAY[f]) for f in opp if facts.get(f)]
        if why:
            factors.append({"id": h, "quantity": None, "match": [], "against": why, "unknown": [], "strength": "배제", "excluded": True, "near": True})
    reqs = _requests(cands, facts, ok)
    n_bars = sum(a.get("n_bars", 0) for a in analyses)
    n_used = sum(a.get("n_used", a.get("n_bars", 0)) for a in ok)
    limits = []
    short_why = next((a.get("why") for a in analyses if not a.get("enough") and a.get("why")), None)  # (review S5-20 §2 ①)
    if level == 1 and ev["n_rolls"] < 1:
        limits.append(short_of(0, short_why) + " — 같은 설비의 롤 3개 이상으로 가를 수 있음")
    elif level == 1:
        limits.append(("롤 1개" if ev["n_rolls"] <= 1 else f"롤 {ev['n_rolls']}개") + "의 결과라 설비인지 롤인지는 아직 가를 수 없음 — 같은 설비의 롤 3개 이상으로 가를 수 있음")
    nj = sorted({k for a in ok for k in a.get("not_judged", [])}, key=lambda k: (k[0], int(k[1:])))
    if nj:  # 검토 R3-3: said, so a missing step is never read as "no step"
        few = min(a.get("n_bars", 0) for a in ok)
        need = [v for k, v in (s.get("case_min_bars") or {}).items() if k in nj and isinstance(v, int)]
        rng = f"{min(need)} ~ {max(need)}" if need and min(need) != max(need) else str(need[0]) if need else "20"
        limits.append(f"bar 가 {few}개라 판정하지 않은 것: " + " · ".join(dict.fromkeys(NJ_WORD.get(k, k) for k in nj)) + f" (필요한 bar: {rng}개) — 없다는 뜻이 아님")
    det = [a.get("detect_um") for a in ok if a.get("detect_um")]
    if det:
        limits.append(f"이 롤에서 볼 수 있는 가장 작은 변화: 약 {max(det):.1f} µm (층별 흔들림과 층수에서)")
    margin_line = _margin_line(ok, s)
    margin_parts = _margin_parts(ok, s)  # (rc10 #31: the line's numbers — the bar beside it)
    mid = _middle_cams(analyses)
    if mid:
        limits.append(f"가운데 카메라 {mid}대는 이 분석에 쓰지 않았습니다 (모서리 넷만 — P49)")
    hidden = sorted({x["id"] for a in ok for x in a.get("findings", []) if not x.get("show", True)})
    if hidden:
        limits.append(f"찾았지만 이름을 붙이지 않은 유형: {', '.join(hidden)} (합성 검증 95 % 미만)")
    return {"level": level, "head": head, "impact": impact, "margin_line": margin_line, "margin_parts": margin_parts, "evidence": ev["items"], "facts": facts, "found": sorted(found),
            "candidates": [{k: v for k, v in c.items() if k not in ("raw",)} for c in cands],
            "sides": {k: {"p": v, "pct": pct(v), "range": [pct(x) for x in res["side_range"].get(k, [v, v])]} for k, v in res["side"].items()},
            "other": pct(res["other"]), "undecided": pct(res["undecided"]) if res["undecided"] >= 0.05 else None,
            "verdict": verdict(res, level, ev["n_rolls"], short_why) if cands else "후보 없음 — 찾은 유형이 가설 사전의 관련 유형에 없음",
            "factors": factors, "requests": reqs, "tests": [t for a in ok for t in a.get("tests", [])][:11],
            "trust": {"rolls": ev["n_rolls"], "bars": n_bars, "used": n_used, "limits": limits}}


def family_title(f: dict) -> str:
    """A cause family's title in words (rc10 S8-27d ④: a family without one showed its key — 'radius'): its own title, else
    the cause analysis' word for that key, else '—' (never the key)."""
    if f.get("title"):
        return str(f["title"])
    from ..causeanalysis.analyze import FAM  # (lazy: that module reads rolltrend's — no cycle at import)
    return FAM[f["key"]][0] if f.get("key") in FAM else "—"


def with_cause(d: dict, c: dict, ok: list[dict]) -> dict:
    """RC7 N1 ~ N4: the panel's conclusion is ⑤'s — its first finding's verdict, sides and candidates (the panel's own
    evidence, impact and limits stay). The factor table and the requested data follow those candidates; with five rolls
    or more the panel no longer asks for "다른 롤 3개 이상" (N4). ⑤ found nothing → nothing is judged (as on ⑤)."""
    fams = c.get("families") or []
    n = d["trust"]["rolls"]
    out = {**d, "level": c.get("level", d["level"]), "families": [{"key": f["key"], "title": family_title(f), "verdict": f.get("verdict", "")} for f in fams]}
    if not fams:
        out.update(candidates=[], sides={}, other=None, undecided=None, factors=[], requests=[r for r in d["requests"] if r["id"] != "D1" or n < 5],
                   verdict="찾은 것이 없어 판정하지 않음" + (" — 롤마다 경향이 없음" if c.get("none") else " — 찾은 모양이 가설의 기대와 맞지 않음"))
        return out
    f = fams[0]
    cands = [{**x, "support": [{"text": t} for t in x.get("support", [])], "oppose": [{"text": t} for t in x.get("oppose", [])],
              "cases": sorted(H[x["id"]][1]) if x["id"] in H else []} for x in f.get("candidates", [])]
    q = {x["id"]: x.get("quantity") for x in d["factors"]}
    factors = [{"id": x["id"], "quantity": q.get(x["id"]), "match": [t["text"] for t in x["support"]], "against": [t["text"] for t in x["oppose"]],
                "unknown": x.get("unknown", []), "strength": x["strength"], "excluded": x["strength"] == "배제"} for x in cands]
    reqs = _requests([{**x, "score": x.get("score", 0)} for x in cands if x["id"] in H], d["facts"], ok) if cands else []
    if n >= 5:
        reqs = [r for r in reqs if r["id"] != "D1"]
    out.update(candidates=cands, sides=f.get("sides") or {}, other=f.get("other"), undecided=f.get("undecided"), factors=factors, requests=reqs,
               verdict=f.get("verdict", "") + (f" — {f.get('title')}" if len(fams) > 1 else ""))
    return out
