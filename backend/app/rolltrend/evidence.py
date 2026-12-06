"""P8 — the evidence (docs/RC6_DESIGN_ROLL_TREND.md 4.8 · 6): for the chosen rolls' analyses, each piece of evidence E1 …
E17 as a sentence with its link (a tab, a bar) and the facts the hypotheses read (7: support / oppose). The other screens'
results are taken as they are (the bar indices, the Datum trend's conclusion, the MARGIN), never computed again here.
A fact is True / False when the evidence says so, absent when it cannot (the reason is in the sentence)."""
from __future__ import annotations

import warnings

import numpy as np

from .features import share_sigma  # (U-194)
from .light import _arr, bar_modes
from .modes import MODES

MODE_WORD = {"Tx": "모든 모서리가 함께 MD 로 이동", "Ty": "모든 모서리가 함께 CD 로 이동", "Sx": "MD 길이(간격 Δx)가 변함", "Sy": "CD 폭(간격 Δy)이 변함",
             "Ax": "가로 밀림", "By": "세로 밀림", "Kx": "사다리꼴(X)", "Ky": "사다리꼴(Y)", "rot": "회전", "shear_md": "전단 (MD 로 밀림)",
             "shear_cd": "전단 (CD 로 밀림)", "rot_shear": "회전 + 전단", "iso": "고르게 팽창·수축", "pull": "MD 로 당겨지고 CD 는 줄어듦"}
EDGE_WORD = {"back": "뒤쪽 변", "front": "앞쪽 변", "pcd": "+CD 변", "mcd": "−CD 변"}
B_WORD = {"B1": "시작값이 bar 마다 조금씩 옮겨 감", "B2": "bar 경계를 넘어 이어지는 흐름", "B3": "사행", "B4": "간격이 롤을 따라 변함", "B5": "계단 변화",
          "B6": "뛴 뒤 서서히 돌아옴", "B7": "사행에 회전이 따라옴", "B8": "흔들림이 롤을 따라 커짐", "B9": "MD 로 짧은 주기의 물결",
          "B10": "홀짝 차가 롤을 따라 변함", "B11": "한 카메라만 롤을 따라 흐름", "B12": "롤 초반에만 변하고 자리 잡음"}


def words(w: dict | None) -> str:
    """The wording (4.3) in position language (8.2: "뒤쪽 변이 MD 로", not "FP4 만 다름")."""
    if not w or w.get("kind") in (None, "none"):
        return "bar 안의 경향 없음"
    out = []
    for x in w.get("words", []):
        if "_" in x and x.split("_")[0] in EDGE_WORD:
            e, ax = x.split("_", 1)
            out.append(f"{EDGE_WORD[e]}만 {'MD' if ax == 'X' else 'CD'} 로 움직임 (맞은편 변은 거의 제자리)")
        elif x in MODE_WORD:
            out.append(MODE_WORD[x])
        else:
            out.append(f"{x} 모서리(카메라 또는 시트)만 움직임")  # (8.2: a corner — never "카메라 이상")
    if w.get("kind") == "mixed":
        return "섞임 — " + " · ".join(out)
    return " · ".join(out)


def _rho_word(r: float | None, s: dict) -> str | None:
    if r is None:
        return None
    return "height" if r >= s["reset_high"] else "time" if r <= s["reset_low"] else "mixed"


def collect(eq: str, product: str, rolls: list[dict], feats: list[dict], s: dict) -> dict:
    """rolls: the per-roll analyses (cases.analyse + series); feats: their kept features. → {items [...], facts {...}}."""
    from ..store import store
    items: list[dict] = []
    facts: dict[str, bool] = {}
    ok = [(r, f) for r, f in zip(rolls, feats, strict=True) if r.get("enough")]
    ids = {x["id"] for r, _ in ok for x in r.get("findings", []) if x.get("show", True)}
    n_ok = len(ok)

    def add(eid: str, text: str, kind: str = "info", link: dict | None = None, **kw):
        items.append({"id": eid, "text": text, "kind": kind, "link": link, **kw})

    # E1 · E2 — what moved inside the bars, and does it follow the height or the time (ρ of the main mode)
    for r, _f in ok:
        w = r.get("wording") or {}
        sh = w.get("shares") or {}
        main = max(sh, key=sh.get) if sh else None
        rho = ((r.get("reset") or {}).get(main) or {}).get("rho") if main else None
        add("E2", f"{r['roll']}: {words(w)}" + (f" (몫 {round(100 * w.get('share', 0))} %)" if w.get("kind") not in (None, "none") else ""), link={"tab": "trend"})
        rw = _rho_word(rho, s)
        if rw:
            facts.setdefault(rw, True)
            add("E1", f"{r['roll']}: 되돌아감 {min(100, max(0, round(100 * rho)))} % — " + {"height": "높이를 따라감 (bar 마다 처음으로 돌아감)", "time": "시간을 따라감 (다음 bar 로 이어짐)",
                                                                             "mixed": "높이와 시간이 섞임"}[rw], link={"tab": "trend", "row": "rho"}, value=rho)
    if facts.get("height") and facts.get("time"):
        facts.pop("height"), facts.pop("time")
    if not facts.get("height") and not facts.get("time") and not any(i["id"] == "E1" for i in items):
        add("E1", "되돌아감: 계산 못 함 — bar 안에서 자란 양이 작음", "unknown")
    # E3 — along the roll
    b = sorted({i for i in ids if i.startswith("B")})
    if b:
        add("E3", "롤 방향: " + " · ".join(B_WORD.get(i, i) for i in b), link={"tab": "trend"})
    else:
        add("E3", "롤 방향: 추세 · 계단 · 주기 · 회복 없음")
    facts["roll_trend"] = bool({"C2", "B8", "B4", "B1", "B2"} & ids)
    facts["flow"] = "B2" in ids
    facts["bar_flat"] = all((r.get("wording") or {}).get("kind") in (None, "none") for r, _ in ok) if ok else False
    facts["meander"] = bool({"B3", "B7"} & ids)
    facts["early"] = bool({"B12", "C8"} & ids)
    # E4 · E14 — outlier bars and the stop records
    outs = [o for r, _ in ok for o in r.get("outlier_bars", [])]
    at_stop = [o for o in outs if o.get("stop")]
    stops = sum(1 for _, f in ok for x in f["bars"][1:] if (x.get("gap_before_min") or 0) >= s.get("tests", {}).get("long_stop_minutes", 30))
    if outs:
        add("E4", f"이상 bar {len(outs)}개 ({', '.join(o['label'] for o in outs[:5])}) — 정지 뒤 {len(at_stop)}개", "info", link={"tab": "trend", "bar": outs[0]["uid"]})
    add("E14", f"롤 중간의 긴 정지 {stops}번" + (" — 정지 뒤 다시 자리 잡음(B6)" if "B6" in ids else ""), link={"tab": "fprun"})
    if "B6" in ids or (at_stop and len(at_stop) >= max(1, len(outs) // 2)):
        facts["stop_match"] = True
    elif ({"B5", "C3", "C5"} & ids or outs) and not at_stop:
        facts["no_stop"] = True
    # E5 · T1 — CD ÷ MD
    for r, _ in ok:
        t1 = next((t for t in r.get("tests", []) if t["id"] == "T1"), None)
        if t1 and t1.get("result"):
            facts["iso"] = facts.get("iso", False) or t1["result"] == "고르게 팽창"
            facts["pull"] = facts.get("pull", False) or t1["result"] == "당겨서 늘어남"
            facts["md_only"] = facts.get("md_only", False) or t1["result"] == "MD 에만 작용"
            add("E5", f"{r['roll']}: 가로·세로 비 — {t1['result']}" + (f" ({t1['value']:+.2f})" if isinstance(t1.get("value"), float) else ""), link={"tab": "trend"})
    # E6 — per layer or per height: needs another layer thickness
    add("E6", "층당 일정한가 높이당 일정한가: 판정 불가 — 층 두께가 다른 제품 모델의 롤이 필요", "unknown", need="D3")
    # E7 — several rolls: the main growth common or per roll (level 2 needs 3 rolls)
    if n_ok >= 2:
        main_of = []
        for r, f in ok:
            bars = [x for x in f["bars"] if "f" in x and not x.get("skip")]
            bm = bar_modes(f, bars)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                main_of.append({m: float(np.nanmedian(bm["E"][m])) for m in MODES})
        big = max(MODES, key=lambda m: float(np.mean([abs(x[m]) for x in main_of])))
        v = np.array([x[big] for x in main_of])
        same = bool(np.all(np.sign(v) == np.sign(v[0]))) and float(np.max(np.abs(v))) <= 2 * max(1e-9, float(np.min(np.abs(v))))
        if float(np.max(np.abs(v))) < s["min_effect_um"]:
            add("E7", f"롤 {n_ok}개: 어느 롤에도 뚜렷한 자람이 없어 비교하지 않음", "unknown")
        else:
            facts["common" if same else "differs"] = True
            add("E7", f"롤 {n_ok}개의 {MODE_WORD.get(big, big)}: " + ("모든 롤에서 같은 방향 · 크기 2배 안" if same else "롤마다 다름") + f" ({', '.join(f'{x:+.1f}' for x in v)} µm)"
                + ("" if n_ok >= 3 else " — 롤 2개라 참고만 (판정은 3개 이상)"), link={"tab": "trend"})
            if n_ok < 3:
                facts.pop("common", None), facts.pop("differs", None)
    else:
        add("E7", "여러 롤: 롤 1개 — 설비인지 롤인지는 같은 설비의 다른 롤로 가를 수 있음", "unknown", need="D1")
    # E8 — jitter; E9 — parity; E10 — the event layers
    facts["jitter_grows"] = bool({"A16", "B8"} & ids)
    facts["one_cam"] = bool({"A10", "B11", "D5", "D6"} & ids)
    facts["four_cam_jitter"] = facts["jitter_grows"] and "D6" not in ids
    jit = [float(np.nanmedian(_arr([x for x in f["bars"] if "f" in x and not x.get("skip")], "sigma"))) for _, f in ok]
    if jit:
        add("E8", f"층별 흔들림 중앙값 {np.median(jit):.2f} µm" + (" — 커짐" if facts["jitter_grows"] else "") + (" · 한 카메라만 큼(D6)" if "D6" in ids else ""), link={"tab": "trend", "row": "jitter"})
    facts["parity"] = bool({"A15", "B10"} & ids)
    facts["parity_only"] = facts["parity"] and not (ids - {"A15", "B10", "C7"})
    if facts["parity"]:
        add("E9", "홀짝 차가 변함 — " + ("홀짝 차만" if facts["parity_only"] else "다른 경향과 함께"), link={"tab": "trend", "row": "parity"})
    facts["same_layer"] = bool({"A13", "A14", "A18"} & ids)
    if facts["same_layer"]:
        add("E10", "모든 bar 의 같은 층에서 사건(꺾임 · 뜀 · S자)", link={"tab": "fprun"})
    facts["corner"] = any((r.get("wording") or {}).get("kind") == "corner" for r, _ in ok) or "A19" in ids
    # E11 — the shape index (Tilt) against the growth: the same direction?
    uids = [x["uid"] for _, f in ok for x in f["bars"] if "f" in x and not x.get("skip")]
    bf = store.bf
    if bf is not None and len(uids) and "tilt_x_um_per_layer" in bf:
        t = bf.set_index("uid").reindex(uids)
        tx = float(np.nanmedian(t["tilt_x_um_per_layer"])) * 100 if t["tilt_x_um_per_layer"].notna().any() else np.nan
        gx = np.nanmedian([np.nanmedian(_arr([x for x in f["bars"] if "f" in x and not x.get("skip")], "g")[:, :4]) for _, f in ok]) if ok else np.nan
        if np.isfinite(tx) and np.isfinite(gx) and abs(gx) >= 0.2 and abs(tx) >= 0.2:
            agree = bool(np.sign(tx) == np.sign(gx))
            facts["index_agrees"] = agree
            add("E11", f"경사 (Tilt) MD 지수 중앙값 {tx:+.2f} µm/100층 — 자라는 방향과 {'같음' if agree else '반대'}", "support" if agree else "oppose", link={"tab": "bar"})
    # E12 — the layer heatmap's pattern: across bands (the repeat) / down stripes (the start values) / the rest
    sh = []
    for _, f in ok:
        bars = [x for x in f["bars"] if "f" in x and not x.get("skip")]
        R = np.asarray(f.get("repeat", {}).get("R") or [], float)
        if R.size and bars:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                vr = float(np.nanmean(np.nanvar(R, axis=1)))
                vd = float(np.nanmean(np.nanvar(_arr(bars, "D"), axis=0)))
                vj = float(share_sigma(np.nanmedian(_arr(bars, "sigma")))) ** 2  # (U-194: SIGMA_SHARE)
            tot = vr + vd + vj
            if tot > 0:
                sh.append((vr / tot, vd / tot, vj / tot))
    if sh:
        a, b_, c = (round(100 * float(np.mean([x[i] for x in sh]))) for i in range(3))
        add("E12", f"층 히트맵의 무늬: 가로 띠 {a} % · 세로 줄 {b_} % · 나머지 {c} %", link={"tab": "layers", "row": "mode"})  # (RC6 7-2: the heatmap opens coloured by the modes)
    # E13 — the Datum trend's conclusion (as it is)
    try:
        from ..datumtrend import datum_trend
        dt = store.memo(("datum-trend", eq, product, tuple(r["roll"] for r in rolls), store.key), lambda: datum_trend(eq, product, [r["roll"] for r in rolls], store.key))
        mv = (dt.get("conclusion") or {}).get("move") or {}
        if mv.get("text"):
            add("E13", f"Datum 추세: {mv['text']}", link={"tab": "datum"})
    except Exception:  # noqa: BLE001 — another screen's result missing never stops the diagnosis
        pass
    # E15 — a period and the known lengths (T8)
    for r, _ in ok:
        t8 = next((t for t in r.get("tests", []) if t["id"] == "T8"), None)
        if t8 and t8.get("result"):
            facts["period_roller"] = "맞음" in t8["result"]
            add("E15", f"{r['roll']}: 주기 — {t8['result']}", link={"tab": "trend"})
    # E16 — the cameras' relations: several rolls (the cause analysis, stage 6)
    add("E16", "카메라 관계(좌표계 · 배율 · 번호): 판정 불가 — 같은 설비의 여러 롤로 원인 분석에서", "unknown", need="D1")
    # E17 — the quality chain: does the MARGIN fall with the growth?
    try:
        from .. import quality
        q = quality.bar_quality()
        if "final_margin" in q and len(uids):
            fm = q.reindex(uids)["final_margin"].to_numpy(float)
            mags = []
            for _, f in ok:
                bars = [x for x in f["bars"] if "f" in x and not x.get("skip")]
                mags += list(np.nanmax(np.abs(_arr(bars, "E")), axis=1))
            m = np.isfinite(fm) & np.isfinite(mags)
            if m.sum() >= 8:
                from scipy.stats import spearmanr
                rho = float(spearmanr(np.asarray(mags)[m], fm[m]).statistic)
                add("E17", f"자란 양과 최종 MARGIN 의 순위 상관 {rho:+.2f} (bar {int(m.sum())}개)" + (" — 자랄수록 MARGIN 이 낮음" if rho <= -0.3 else " — 뚜렷하지 않음"),
                    "support" if rho <= -0.3 else "info", link={"tab": "chain"}, value=rho)
            else:
                add("E17", "MARGIN 영향: 마진 값이 있는 bar 가 8개 미만", "unknown")
    except Exception:  # noqa: BLE001
        pass
    return {"items": items, "facts": facts, "ids": sorted(ids), "n_rolls": n_ok}
