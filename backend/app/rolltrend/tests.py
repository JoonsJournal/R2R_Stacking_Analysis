"""7.4 · 7.5 — the factors as physical quantities, and the discrimination tests T1 … T11 for one roll
(docs/RC6_DESIGN_ROLL_TREND.md). Every test gives a result, or "판정 불가" with its reason — the reason is what the analyzer
asks for (7.6). One roll: T3 · T5 (several rolls), T6 (other models), T10 (outside records), T11 (several rolls) cannot
decide; they say why. The multi-roll tests (T12 …) are the cause analysis' (stage 6)."""
from __future__ import annotations

import numpy as np

from .light import bar_modes


def strain(analysis: dict, feat: dict, bars: list[dict]) -> dict | None:
    """The MD · CD strain (ppm) of what was found: the growth inside the bars (spacing modes' median E) when the bars grow,
    else the start values' change over the roll. ppm = mode ÷ lever arm × 10⁶ (a, b in µm from the design positions)."""
    a, b = feat.get("a"), feat.get("b")
    if not a or not b or not bars:
        return None
    bm = bar_modes(feat, bars)
    ids = {f["id"] for f in analysis.get("findings", [])}
    inside = analysis.get("wording", {}).get("kind") not in (None, "none") and bool(ids & {"A3", "A4", "A5", "A6", "A17", "C1"})
    if inside:
        sx, sy = float(np.nanmedian(bm["E"]["Sx"])), float(np.nanmedian(bm["E"]["Sy"]))
        se = float(np.nanmedian(bm["se_E"])) / np.sqrt(len(bars))
        src = "bar 안 (자라는 양)"
    else:
        D = bm["D"]
        sx, sy = float(D["Sx"][-1] - D["Sx"][0]), float(D["Sy"][-1] - D["Sy"][0])
        se = float(np.nanstd(np.diff(D["Sx"]))) if len(D["Sx"]) > 2 else np.nan
        src = "롤 방향 (시작값)"
    return {"md_ppm": sx / a * 1e6, "cd_ppm": sy / b * 1e6, "md_um": sx, "cd_um": sy, "se_um": se, "a_um": a, "b_um": b, "source": src}


def _unknown(tid: str, why: str, need: str | None = None) -> dict:
    return {"id": tid, "result": None, "unknown": why, "need": need}


def physics(st: dict | None, s: dict) -> dict:
    """7.4 ②: the strain as tension (N/m), temperature (°C), humidity (%RH), the frame's heat (°C) — only what the
    settings allow; the missing values are named (7.6)."""
    p = s.get("physics", {})
    out, need = {}, []
    if st is None:
        return {"values": {}, "need": ["마크 간격(a·b)"]}
    eps = abs(st["md_ppm"]) * 1e-6
    if p.get("film_thickness_um") and p.get("film_modulus_gpa"):
        out["tension_n_per_m"] = eps * p["film_modulus_gpa"] * 1e9 * p["film_thickness_um"] * 1e-6
    else:
        need.append("캐리어 필름의 두께·탄성률")
    for key, name, label in (("cte_ppm_per_c", "temperature_c", "필름의 열팽창 계수"), ("che_ppm_per_rh", "humidity_rh", "흡습 팽창 계수"),
                             ("frame_cte_ppm_per_c", "frame_temperature_c", "카메라를 잡는 구조물의 열팽창 계수")):
        if p.get(key):
            out[name] = abs(st["md_ppm"]) / p[key]
        else:
            need.append(label)
    return {"values": out, "need": need}


def run(analysis: dict, feat: dict, s: dict, bars: list[dict], all_bars: list[dict] | None = None) -> list[dict]:
    """T1 … T11 for one roll. bars: the kept ones (no outlier bars); all_bars: every usable bar (T4's stops)."""
    res: list[dict] = []
    st = strain(analysis, feat, bars)
    ids = {f["id"] for f in analysis.get("findings", [])}
    tt = s.get("tests", {})
    # T1 — CD ÷ MD strain
    if st is None:
        res.append(_unknown("T1", "마크 간격(a·b)이 없음", "제품 모델 설정의 마크 간격"))
    else:
        lim_um = max(s["sig_k"] * (st["se_um"] if np.isfinite(st["se_um"]) else 0.0), s["min_effect_um"])
        if abs(st["md_um"]) < lim_um:
            res.append(_unknown("T1", f"MD 변화가 검출 한계 아래 ({lim_um / st['a_um'] * 1e6:.0f} ppm)"))
        elif abs(st["cd_um"]) < lim_um:
            # 검토 R4-3: a pull would show CD at 0.3 ~ 0.45 × MD — only when that would be over the CD limit is "MD only" said
            cd_lim_ppm = lim_um / st["b_um"] * 1e6
            if 0.45 * abs(st["md_ppm"]) > cd_lim_ppm:
                res.append({"id": "T1", "result": "MD 에만 작용", "value": 0.0, "note": f"CD 변화가 검출 한계 아래 ({cd_lim_ppm:.0f} ppm) — 당김이었다면 보였을 크기"})
            else:
                res.append(_unknown("T1", f"CD 변화가 검출 한계 {cd_lim_ppm:.0f} ppm 아래 — MD 변화가 더 크거나 CD 가 덜 흔들려야 가를 수 있음"))
        else:
            r = st["cd_ppm"] / st["md_ppm"]
            iso, none = tt.get("poisson_iso", [0.7, 1.3]), tt.get("poisson_none", 0.15)
            # (the order matters — 검토 R4-3: a ratio near 0 is "MD only", not "pulled")
            kind = "MD 에만 작용" if abs(r) <= none else "당겨서 늘어남" if -0.6 <= r <= -0.2 else "고르게 팽창" if iso[0] <= r <= iso[1] else "섞임"
            res.append({"id": "T1", "result": kind, "value": r})
    # T2 — where the movement is zero along MD (the reference the alignment holds)
    if st is None or abs(st["md_um"]) < s["min_effect_um"]:
        res.append(_unknown("T2", "간격 변화가 작음"))
    else:
        bm = bar_modes(feat, bars)
        tx = float(np.nanmedian(bm["E"]["Tx"])) if "자라는" in st["source"] else float(bm["D"]["Tx"][-1] - bm["D"]["Tx"][0])
        x0 = -tx / st["md_um"]  # in units of a: −1 the back edge, +1 the front edge
        where = "가운데" if abs(x0) < 0.35 else "뒤쪽 변" if x0 <= -0.65 else "앞쪽 변" if x0 >= 0.65 else "가운데와 변 사이"
        res.append({"id": "T2", "result": where, "value": x0})
    res.append(_unknown("T3", "롤이 3개 미만이고 정지 뒤 다시 자리 잡기가 없음", "같은 설비의 다른 롤") if "B6" not in ids else
               {"id": "T3", "result": "시간 (정지 뒤 다시 자리 잡음)", "value": None})
    # T4 — after a long stop mid-roll, does the shape come again
    long_stop = [b for b in (all_bars or bars)[1:] if (b.get("gap_before_min") or 0) >= tt.get("long_stop_minutes", 30)]
    if not long_stop:
        res.append(_unknown("T4", "롤 중간의 긴 정지가 없음"))
    else:
        res.append({"id": "T4", "result": "다시 나옴" if "B6" in ids else "안 나옴", "value": len(long_stop)})
    res.append(_unknown("T5", "롤이 3개 미만", "같은 설비의 다른 롤, 롤 이력(보관 기간·로트)"))
    res.append(_unknown("T6", "층 두께가 다른 제품 모델이 없음", "층 두께가 다른 제품 모델의 롤, 층 두께 설정"))
    ph = physics(st, s)
    pl = s.get("physics", {}).get("plausible", {})
    if not ph["values"]:
        res.append(_unknown("T7", "물리 설정(physics)이 없음", ", ".join(ph["need"])))
    else:
        far = [k for k, v in ph["values"].items() if (k == "tension_n_per_m" and v > pl.get("tension_n_per_m", 20)) or
               (k in ("temperature_c", "frame_temperature_c") and v > pl.get("temperature_c", 5)) or (k == "humidity_rh" and v > pl.get("humidity_rh", 15))]
        res.append({"id": "T7", "result": "범위 밖: " + ", ".join(far) if far else "범위 안", "value": ph["values"]})
    per = next((f for f in analysis.get("findings", []) if f["id"] in ("B3", "B9", "B7")), None)
    p = s.get("physics", {})
    if per is None:
        res.append(_unknown("T8", "주기가 없음"))
    elif not p.get("feed_mm_per_layer") or not p.get("roller_circumference_mm"):
        res.append(_unknown("T8", "층당 이송 길이 · 롤러 둘레 설정이 없음", "층당 이송 길이, 롤러 둘레"))
    else:
        layers = per.get("period_layers") or (per.get("period_bars") or 0) * float(np.median([b["n_layers"] for b in bars]))
        length = layers * p["feed_mm_per_layer"]
        best = min(p["roller_circumference_mm"], key=lambda c: abs(c - length))
        res.append({"id": "T8", "result": f"둘레 {best} mm 와 {'맞음' if abs(best - length) <= 0.1 * best else '안 맞음'}", "value": length})
    rho = (analysis.get("reset") or {})
    main = max((analysis.get("wording") or {}).get("shares", {}) or {"Tx": 0}, key=lambda k: (analysis.get("wording") or {}).get("shares", {}).get(k, 0))
    r = (rho.get(main) or {}).get("rho") if rho else None
    if r is None:
        r = (analysis.get("rho_all") or {}).get(main)
    if r is None:
        res.append(_unknown("T9", "bar 안 경향 없음"))
    else:
        res.append({"id": "T9", "result": "높이를 따라감" if r >= s["reset_high"] else "시간을 따라감" if r <= s["reset_low"] else "섞임", "value": r})
    res.append(_unknown("T10", "바깥 기록(장력·온도·습도)이 없음", "장력·온도·습도 기록"))
    res.append(_unknown("T11", "롤 1개 — 측정인지 실제인지 가르지 못함", "같은 설비의 다른 롤") if not ({"A10", "B11", "D5", "D6"} & ids) else
               {"id": "T11", "result": "한 카메라 — 측정 의심(롤 1개로는 단정하지 않음)", "value": None})
    return res
