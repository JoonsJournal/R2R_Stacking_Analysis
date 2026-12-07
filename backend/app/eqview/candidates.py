"""7단계 차례 6 (S7_차례6_걸음0_실험후보 · PRECHECK_7 J · Q7 · 검토 S7-47): 실험 후보의 표 — "어느 설비를 먼저 잡을까": the
equipment windows' answers on one row each. No new number: every value is a field of an answer that exists —

  rank   rc8 /compare's `effects[]` (the call · the effect and its interval · q · the B / C ratio · the date trend · bars · rolls)
         and `levels` (the thresholds) — the data set's computation (the target only narrows the rows: as 설비 순위)
  phen   map A's cells of the row (`state` · `v` · `hit` · `seen`) — the one or two largest `v` (some only)
  split  map B's `split.rows[eq]` for one phenomenon (word · why · more · effect · lo · hi)

and '다음에 확인할 것' = what is missing to tell the candidates apart, as codes of those fields in a fixed order (① the
sample · ② the phenomenon marks · ③ equipment or model · ④ since when) — the screen and the xlsx say them (one answer).
The row order = `effects[]`'s (judged first · lowest effect first — 설비 순위's); equipment not in it after, by name."""
from __future__ import annotations

SAMPLE = ("표본 적음", "자료 부족")
TREND = ("악화", "개선")
RANK_KEYS = ("cls", "effect", "ci_lo", "ci_hi", "q", "raw", "bad_ratio", "bad_observed", "trend", "n_bars", "n_rolls")


def _phen(eq: str, cells: dict, cols: list[str]) -> tuple[list[dict], str, int]:
    """The row's phenomena that came out (largest share first, two) · the row's state (pending: any cell still waits ·
    short: no cell read 3 rolls · ok) · the rolls read (the most of its cells)."""
    mine = [(ph, cells.get(f"{eq}|{ph}")) for ph in cols]
    mine = [(ph, c) for ph, c in mine if c and c.get("state") != "none"]
    if not mine:
        return [], "none", 0
    some = sorted(((ph, c) for ph, c in mine if c["state"] == "some"), key=lambda x: -x[1]["v"])
    top = [{"ph": ph, "v": c["v"], "lo": c["lo"], "hi": c["hi"], "hit": c["hit"], "seen": c["seen"], "trend": bool(c.get("trend"))} for ph, c in some[:2]]
    state = "pending" if any(c["state"] == "pending" for _, c in mine) else "short" if all(c["state"] == "short" for _, c in mine) else "ok"
    return top, state, max(int(c.get("seen", 0)) for _, c in mine)


def _next(e: dict | None, lv: dict, ph_state: str, read: int, sp: dict | None) -> list[dict]:
    out: list[dict] = []
    if e is None or e.get("cls") in SAMPLE:  # ① the sample
        out.append({"k": "sample", "bars": (e or {}).get("n_bars", 0), "rolls": (e or {}).get("n_rolls", 0),
                    "min_bars": lv.get("judge_min_bars"), "min_rolls": lv.get("judge_min_rolls")})
    if ph_state == "pending":  # ② the phenomenon marks
        out.append({"k": "phen_pending"})
    elif ph_state == "short":
        out.append({"k": "phen_short", "read": read})
    if sp and sp.get("word") == "cannot":  # ③ equipment or model
        out.append({"k": "split_cannot", "why": sp.get("why") or "not_joined", "more": sp.get("more")})
    elif sp and sp.get("word") == "trend":
        out.append({"k": "split_trend"})
    if e and e.get("trend") in TREND:  # ④ since when (the control chart)
        out.append({"k": "trend", "dir": e["trend"]})
    return out


def ep_rows(rows: list[dict], quality: dict, lv: dict, split: dict) -> list[dict]:
    """걸음 4 (S7_차례6_걸음0_실험후보 §2 · rc5): the rows per equipment × model — each EP cell of the quality answer (its C / B
    share · hits · bars · rolls), under its equipment's row in the ranking's order (the equipment's values kept as the
    equipment's — the screen dims them), the model's split word beside the equipment's; '다음에 확인할 것': the EP's own sample
    first (its rolls under the threshold), then the equipment's other codes."""
    cells = (quality.get("map") or {}).get("cells", {})
    cols = split.get("cols", {})
    out = []
    for r in rows:
        for key in sorted(k for k in cells if k.split("|")[0] == r["equip"]):
            c = cells[key]
            model = key.split("|", 1)[1]
            nxt = [x for x in r["next"] if x["k"] != "sample"]
            if c.get("rolls", 0) < (lv.get("judge_min_rolls") or 0):
                nxt = [{"k": "sample", "bars": c.get("n", 0), "rolls": c.get("rolls", 0), "min_bars": lv.get("judge_min_bars"), "min_rolls": lv.get("judge_min_rolls")}] + nxt
            out.append({**r, "model": model, "q": {k: c.get(k) for k in ("state", "v", "lo", "hi", "hit", "n", "rolls", "trend")},
                        "split_col": cols.get(model), "next": nxt})
    return out


def join(rank: dict, map_a: dict, split_ans: dict | None, keep: list[str] | None, ph: str, quality: dict | None = None) -> dict:
    """rank: /compare's answer · map_a: /eqview/map?kind=A's · split_ans: /eqview/map?kind=B&ph=&piece=split's (None: not
    asked) · keep: the target's equipment (None: the data set's)."""
    ok = bool(rank.get("available"))
    eff = rank.get("effects", []) if ok else []
    lv = rank.get("levels") or {}
    m = map_a.get("map") or {}
    cells, cols = m.get("cells", {}), [c["id"] for c in m.get("cols", [])]
    split = (split_ans or {}).get("split") or {}
    srows = split.get("rows", {})
    by = {e["equip"]: e for e in eff}
    order = [e["equip"] for e in eff] + sorted({r["id"] for r in m.get("rows", [])} - set(by))
    want = set(keep) if keep else None
    rows = []
    for eq in order:
        if want is not None and eq not in want:
            continue
        e = by.get(eq)
        top, state, read = _phen(eq, cells, cols)
        sp = srows.get(eq)
        rows.append({"equip": eq, "rank": {k: e.get(k) for k in RANK_KEYS} if e else None, "phen": top, "ph_state": state, "read": read,
                     "split": sp, "next": _next(e, lv, state, read, sp)})
    by = "ep" if quality is not None else "eq"
    if by == "ep":
        rows = ep_rows(rows, quality, lv, split)
    return {"available": ok, "note": None if ok else rank.get("note"), "cut": rank.get("cut"), "levels": lv, "ph": ph, "by": by,
            "n_all": len(eff),
            "n_bars": sum(((r["q"] or {}).get("n") if by == "ep" else (r["rank"] or {}).get("n_bars")) or 0 for r in rows),
            "n_rolls": sum(((r["q"] or {}).get("rolls") if by == "ep" else (r["rank"] or {}).get("n_rolls")) or 0 for r in rows),
            "judged": sum(1 for r in rows if r["rank"] and r["rank"]["cls"] not in SAMPLE),
            "split_groups": split.get("groups"), "split_can": sum(1 for v in srows.values() if v.get("word") != "cannot"), "split_n": len(srows),
            "l1": map_a.get("l1"), "rows": rows,
            "name": {"analysis": "eqview.candidates", "rank": "/compare", "map": map_a.get("name"), "split": (split_ans or {}).get("name")}}


# ── the xlsx (걸음 3 — the screen's rows as they are: a value that cannot be judged is an empty cell with the state's words) ──
# (the words the window says — frontend baro/terms.ts 'baro.eqmap.ph.*' · 'baro.eqcand.next.*'; a test keeps them the same)
PH_WORD = {"settle": "초반 자리 잡기", "radius": "간격 변화", "sway": "사행", "cam_noise": "카메라 한 대만 흔들림", "jig": "bar 번호 주기",
           "cam_flip": "카메라가 돌아가 설치됨", "cam_step": "카메라 시작값이 뜀"}
SPLIT_WORD = {"eq_only": "설비", "model_only": "그 모델", "both": "둘 다", "unclear": "뚜렷하지 않음", "trend": "경향만", "cannot": "가를 수 없음"}


def next_words(n: list[dict]) -> list[str]:
    out = []
    for x in n:
        k = x["k"]
        out.append(f"표본 — bar {x['bars']} · 롤 {x['rolls']}(판정은 bar {x.get('min_bars') or '–'}개 · 롤 {x.get('min_rolls') or '–'}개 이상)" if k == "sample"
                   else "현상 계산 중" if k == "phen_pending" else f"현상 — 읽은 롤 {x['read']}(3 이상에서)" if k == "phen_short"
                   else (f"설비 탓 / 모델 탓 — 다른 모델의 롤 {x['more']}개 더" if x.get("more") else "설비 탓 / 모델 탓 — 가를 수 없음") if k == "split_cannot"
                   else "설비 탓 / 모델 탓 — 롤을 더 모음" if k == "split_trend" else "언제부터 — 관리도에서 바뀐 때 보기")
    return out


def sheets(d: dict, cond: list[tuple[str, object]]):
    """The answer → [('후보', header, rows), ('조건', header, rows)] — the window's columns, plus the interval · q · state."""
    cut, ph = d.get("cut") or "C", d.get("ph") or "settle"
    ep = d.get("by") == "ep"
    head = ["설비", *(["모델"] if ep else []), "판정", "설비 효과 (%p)", "구간 낮음", "구간 높음", "q",
            *([f"{cut} 이하 몫", f"{cut} 이하 (개)"] if ep else [f"{cut} 이하 ÷ 기대", f"{cut} 이하 (개)"]), "추세", "bar", "롤",
            "주 현상", f"가름 — {PH_WORD.get(ph, ph)}", "다음에 확인할 것", "상태"]
    rows = []
    for r in d["rows"]:
        k = r["rank"] or {}
        judged = bool(d.get("available") and k and k.get("cls") != "자료 부족")
        state = [] if judged else ["자료 부족" if k.get("cls") == "자료 부족" else "순위에 없음" if d.get("available") else (d.get("note") or "순위 없음")]
        if judged and k.get("cls") == "표본 적음":
            state.append("표본 적음 — 판정하지 않음")
        if r["ph_state"] == "pending":
            state.append("현상 계산 중")
        elif r["ph_state"] == "short":
            state.append(f"현상 — 읽은 롤 {r['read']}")
        g = (lambda key: k.get(key)) if judged else (lambda key: None)  # noqa: E731
        q = r.get("q") or {}
        from ..xlsx import Pct
        bad = [Pct(q["v"]) if q.get("v") is not None else None, q.get("hit")] if ep else [g("bad_ratio"), g("bad_observed")]
        size = [q.get("n"), q.get("rolls")] if ep else [k.get("n_bars"), k.get("n_rolls")]
        rows.append([r["equip"], *([r.get("model")] if ep else []), k.get("cls") if judged else None, g("effect"), g("ci_lo"), g("ci_hi"), g("q"), *bad,
                     g("trend") if g("trend") in TREND else None, *size,
                     " · ".join(f"{PH_WORD.get(p['ph'], p['ph'])} {p['hit']} / {p['seen']}" for p in r["phen"]) or None,
                     SPLIT_WORD.get((r["split"] or {}).get("word")) if r["split"] else None, " · ".join(next_words(r["next"])) or "원인 분석에서 확인",
                     " · ".join(state) or None])
    return [("후보", head, rows), ("조건", ["항목", "값"], [[a, b] for a, b in cond])]
