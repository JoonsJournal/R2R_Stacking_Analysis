"""PLAN G1 · G2 · G4 · G7 · D2 (3.3 · 5.8): ② 설비 비교 — the equipments compared on the bars' final MARGIN after the
model mix (barshape.compare), from the summary tables and the bar table only (no layer data, PLAN P):

  GET /compare                 the effect ranking (G1), the funnel of the C-or-worse ratio (G2), the model ×
                               equipment grid (G4), the variance shares and the factor ranking (D2)
  GET /compare/equip/{eq}      the equipment's diagnosis: its factor profile against all (G7), its own variance
                               shares, its decisive cameras, the conclusion (significant effects only)

Valid bars with a final MARGIN only (DB datasets); NG bars are counted apart. Cached per dataset (store.memo).
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from barshape import compare as cp
from barshape import labels

from .store import store

CUTS = {"B": 2, "C": 3}
PAUSE_MIN = 30.0  # the same pause as the run chart (⏸)  # "B or worse" / "C or worse" on the 1…5 grade
FACTOR_KO = {"f_datum": "초기 (Datum)", "f_tilt": "경사", "f_bow": "휨", "f_zigzag": "엇갈림", "f_scale_drift": "간격 추세",
             "f_scale_profile": "간격 프로파일", "f_twist": "비틀림", "f_envelope": "이동 흔들림", "f_scale_jitter": "간격 흔들림",
             "f_rotation_jitter": "회전 흔들림", "f_shear_jitter": "전단 흔들림", "f_residual": "국부·측정"}


LEVEL_KEYS = ("judge_min_bars", "judge_min_rolls", "show_min_bars", "show_min_rolls")


def levels() -> dict:
    """A-3: the two sample levels of the comparison (app/display.json compare_levels; barshape defaults)."""
    dflt = dict(zip(LEVEL_KEYS, (cp.MIN_BARS, cp.MIN_ROLLS, cp.SHOW_BARS, cp.SHOW_ROLLS), strict=True))
    try:
        from .display_settings import display  # noqa: PLC0415 — O8: with the screen's overrides
        got = display().get("compare_levels") or {}
    except (OSError, ValueError):
        got = {}
    return {k: int(got.get(k, v)) for k, v in dflt.items()}


def frame() -> pd.DataFrame:
    """One row per valid bar: equip, model, roll, y (final MARGIN), grade (1…5), the factors' %p."""
    bf = store.bf
    v = _ordered(bf[bf["status"].isin(["valid", "ng"])])
    v = v[v["status"] == "valid"]
    summ = getattr(store.view, "summary", None) or {}
    sb = summ.get("bar")
    if sb is None or "final_margin" not in sb:
        return pd.DataFrame(columns=["equip", "model", "roll", "y", "grade"])
    d = pd.DataFrame({"uid": v["uid"].to_numpy(), "equip": v["equip_id"].astype(str).to_numpy(), "model": v["product"].astype(str).to_numpy(),
                      "roll": (v["equip_id"].astype(str) + "|" + v["roll_id"].astype(str)).to_numpy()})
    d["day"] = pd.to_datetime(v["start_time"]).dt.date.to_numpy()
    d["pos"], d["after_pause"] = v["_pos"].to_numpy(), v["_after_pause"].to_numpy()
    d["tilt_dir"] = pd.to_numeric(v["tilt_dir_deg"], errors="coerce").to_numpy() if "tilt_dir_deg" in v else np.nan
    d["y"] = d["uid"].map(sb["final_margin"]).astype(float)
    d["grade"] = d["uid"].map(sb["final"]).astype(float)
    if "margin_factors" in v:
        fac = [json.loads(s) if isinstance(s, str) and s else {} for s in v["margin_factors"]]
        for k in FACTOR_KO:
            d[k] = [f.get(k, np.nan) for f in fac]
    return d


def _ordered(bf: pd.DataFrame) -> pd.DataFrame:
    """G6: each bar's relative position in its roll (0 = first … 1 = last, NG bars counted) and whether a pause of
    PAUSE_MIN or more came before it on its equipment."""
    v = bf.sort_values(["equip_id", "start_time", "seg_no"]).copy()
    st, en = pd.to_datetime(v["start_time"]), pd.to_datetime(v["end_time"])
    gap = (st - en.groupby(v["equip_id"]).shift(1)).dt.total_seconds() / 60
    v["_after_pause"] = (gap >= PAUSE_MIN).to_numpy()
    key = [v["equip_id"], v["roll_id"]]
    k, n = v.groupby(key).cumcount(), v.groupby(key)["uid"].transform("size")
    v["_pos"] = (k / (n - 1).where(n > 1)).fillna(0.0).to_numpy()
    return v


def compare(cut: str = "C") -> dict:
    lv = levels()
    return store.memo(("compare", cut, tuple(lv.values()), store.key), lambda: _compare(cut, lv))


OUT_MAX = 30  # (상자 §1: at most 30 points outside 5 ~ 95 % a row — the farthest first; the rest counted)


def box_sum(y: np.ndarray, ids: list[str]) -> dict | None:
    """상자 · 능선 · 밀도 걸음 3 (§5): the five numbers of an equipment's final margins — numpy's linear quantiles (the screen's
    lib/box takes the same) · the points outside 5 ~ 95 % (bar uid · the farthest first) · n. NG bars carry no final margin here."""
    ok = np.isfinite(y)
    y, ids = y[ok], [u for u, k in zip(ids, ok) if k]
    if not len(y):
        return None
    q05, q25, q50, q75, q95 = (float(v) for v in np.quantile(y, [0.05, 0.25, 0.5, 0.75, 0.95]))
    far = sorted(((float(v), u) for v, u in zip(y, ids) if v < q05 or v > q95), key=lambda x: -max(q05 - x[0], x[0] - q95))
    return {"q05": q05, "q25": q25, "q50": q50, "q75": q75, "q95": q95, "n": int(len(y)),
            "out": [{"v": v, "id": u} for v, u in far[:OUT_MAX]], "outMore": max(0, len(far) - OUT_MAX)}


def _compare(cut: str, lv: dict) -> dict:
    d = frame()
    have = d.dropna(subset=["y"]) if len(d) else d
    n_ng = int((store.bf["status"] == "ng").sum())
    if have.empty:
        return {"available": False, "note": "최종 MARGIN 이 있는 bar 가 없습니다 (DB 데이터셋만)", "n_ng": n_ng}
    have = have.assign(bad=have["grade"] >= CUTS[cut])
    e = cp.effects(have, min_bars=lv["judge_min_bars"], min_rolls=lv["judge_min_rolls"], show_bars=lv["show_min_bars"],
                   show_rolls=lv["show_min_rolls"])
    f = cp.funnel(have)
    g = cp.grid(have)
    facs = [k for k in FACTOR_KO if k in have and have[k].notna().any()]
    rank = sorted(({"factor": k, "name": labels.name(k), "mean_pp": float(have[k].mean())} for k in facs), key=lambda x: -x["mean_pp"])
    fe = f["equipments"].set_index("equip")
    trends = {eq: cp.trend(g) for eq, g in have.groupby("equip")}  # G3: every equipment's daily trend
    rows = []
    for eq, r in e.iterrows():
        rows.append({"equip": eq, "n_bars": int(r["n_bars"]), "n_rolls": int(r["n_rolls"]), "raw": _f(r["raw"]), "effect": _f(r["effect"]),
                     "ci_lo": _f(r["ci_lo"]), "ci_hi": _f(r["ci_hi"]), "p": _f(r["p"]), "q": _f(r["q"]), "cls": r["cls"],
                     "bad_ratio": _f(fe.at[eq, "ratio"]) if eq in fe.index else None,
                     "bad_observed": int(fe.at[eq, "observed"]) if eq in fe.index else None,
                     "mean": _f(have.loc[have["equip"] == eq, "y"].mean()), "trend": trends.get(eq, {}).get("call"),
                     "trend_tau": _f(trends.get(eq, {}).get("tau")),
                     "sum": box_sum(have.loc[have["equip"] == eq, "y"].to_numpy(float), have.loc[have["equip"] == eq, "uid"].astype(str).tolist())})
    return {"available": True, "cut": cut, "n_bars": int(len(have)), "n_ng": n_ng, "n_equipments": int(have["equip"].nunique()),
            "mean": _f(have["y"].mean()), "tau2": _f(e["tau2"].iloc[0]) if len(e) else None,
            "effects": rows, "levels": {**lv, "counts": {c: int((e["cls"] == c).sum()) for c in ("문제", "보통", "우수", "표본 적음", "자료 부족")}},
            "funnel": {"rate": f["rate"], "n": f["n"], "limits": f["limits"],
                       "points": [{"equip": eq, "n": int(r["n"]), "ratio": _f(r["ratio"])} for eq, r in fe.iterrows()]},
            "grid": {"models": sorted(g["model"].unique().tolist()), "cells": [{"model": r.model, "equip": r.equip, "mean": _f(r.mean), "n": int(r.n)} for r in g.itertuples()]},
            "variance": cp.variance_shares(have), "factors": rank,
            "summary": _summary(cp.variance_shares(have), rank, rows)}


EARLY_COLS = [f"datum_dev_l{j}_{ax}" for j in range(1, 5) for ax in "xy"]  # F7: what layers 1 … 20 say (D2 2.23)
EARLY_MIN = 20


def early_power(uids: list[str], y: np.ndarray, bad: np.ndarray) -> dict:
    """F7 초기 20층 예측력: the first 20 layers' indicators (the stagger deviation per corner, x · y at N = 20) against
    the final MARGIN — leave-one-out R² of a ridge fit (λ = 1 on standardised columns) and the AUC of its prediction
    for C-or-worse. Honest: every bar is predicted by a fit without it. Fewer than EARLY_MIN bars → 자료 부족."""
    bf = store.bf.set_index("uid")
    cols = [c for c in EARLY_COLS if c in bf]
    if not cols:
        return {"available": False, "note": "초기 20층 지표 없음"}
    X = bf.reindex(uids)[cols].to_numpy(float)
    ok = np.isfinite(X).all(axis=1) & np.isfinite(y)
    n = int(ok.sum())
    if n < EARLY_MIN:
        return {"available": False, "n": n, "note": f"자료 부족 — bar {EARLY_MIN}개 이상에서 계산"}
    X, yy, bb = X[ok], y[ok], bad[ok]
    mu, sd = X.mean(axis=0), X.std(axis=0)
    sd[sd == 0] = 1.0
    Z = np.c_[np.ones(n), (X - mu) / sd]
    lam = np.eye(Z.shape[1]) * 1.0
    lam[0, 0] = 0.0
    pred = np.empty(n)
    for i in range(n):
        k = np.arange(n) != i
        beta = np.linalg.solve(Z[k].T @ Z[k] + lam, Z[k].T @ yy[k])
        pred[i] = Z[i] @ beta
    ss = float(((yy - yy.mean()) ** 2).sum())
    r2 = 1 - float(((yy - pred) ** 2).sum()) / ss if ss > 0 else None
    auc = None
    if bb.any() and (~bb).any():  # P(the prediction of a C-or-worse bar < that of a better one), ties ½
        p, q = pred[bb], pred[~bb]
        auc = float(((p[:, None] < q[None, :]).sum() + 0.5 * (p[:, None] == q[None, :]).sum()) / (len(p) * len(q)))
    return {"available": True, "n": n, "r2_loo": r2, "auc": auc, "n_bad": int(bb.sum()), "features": cols}


def diagnose(eq: str, cut: str = "C") -> dict:
    return store.memo(("compare-equip", eq, cut, store.key), lambda: _diagnose(eq, cut))


def _diagnose(eq: str, cut: str) -> dict:
    d = frame()
    have = d.dropna(subset=["y"]) if len(d) else d
    if have.empty or eq not in set(have["equip"]):
        return {"equip": eq, "available": False, "note": "이 설비에 최종 MARGIN 이 있는 bar 가 없습니다"}
    facs = [k for k in FACTOR_KO if k in have and have[k].notna().any()]
    prof = cp.factor_profile(have, facs, eq)
    for p in prof:
        p["name"] = labels.name(p["factor"])  # fix 22: ko (en) from the one dictionary
    mine = have[have["equip"] == eq]
    var = cp.variance_shares(mine.assign(equip=mine["roll"]))  # within the equipment: model · roll · bar (equipment ≡ roll here)
    var = {"model": var.get("model"), "roll": var.get("equipment"), "bar": (var.get("roll") or 0) + (var.get("bar") or 0)} if var else {}
    bf = store.bf
    dec = bf.loc[(bf["equip_id"].astype(str) == eq) & (bf["status"] == "valid"), "margin_decisive"] if "margin_decisive" in bf else pd.Series(dtype=str)
    cams = dec.dropna().astype(str).str.split("·").str[0].value_counts()
    eff = next((r for r in compare(cut)["effects"] if r["equip"] == eq), None)
    tr = cp.trend(mine.assign(bad=mine["grade"] >= CUTS[cut]))  # G3
    tests = cp.variance_tests(mine)  # G5
    pos = cp.roll_position(mine)  # G6
    rose = cp.direction(mine["tilt_dir"].to_numpy()) if "tilt_dir" in mine else None  # G8
    sig = [p for p in prof if p["ci_lo"] > 0][:3]
    parts: list[dict] = []  # G9: the rule table's E rules (docs/D3_conclusion_rules.md 4장)

    def add(rule: str, text: str, link: dict | None, tone: str | None = None) -> None:
        parts.append({"rule": rule, "text": text, "link": link, "tone": tone})
    if eff and eff["cls"] in ("문제", "우수"):
        add("E1", f"제품 모델 구성을 맞춘 뒤 MARGIN 이 전체보다 {eff['raw']:+.1f} %p ({eff['cls']})", {"panel": "rank"})
    elif eff:
        lv = levels()
        judge = f"bar {lv['judge_min_bars']}개·롤 {lv['judge_min_rolls']}개 이상에서 판정"
        add("E1", "제품 모델 구성을 맞추면 전체와 뚜렷한 차이 없음" if eff["cls"] == "보통"
            else f"표본 적음 — 판정하지 않음 (보정 전 {eff['raw']:+.1f} %p, {judge})" if eff["cls"] == "표본 적음" and eff["raw"] is not None
            else f"자료 부족 — {judge}", {"panel": "rank"}, None if eff["cls"] == "보통" else "weak")
    if sig:
        add("E2", "더 소모하는 요인: " + ", ".join(f"{p['name']} +{p['diff_pp']:.1f} %p" for p in sig), {"panel": "profile"})
    if len(cams) and cams.iloc[0] / cams.sum() >= 0.5 and cams.sum() >= 10:
        add("E3", f"결정 카메라가 {cams.index[0]} 에 몰림 ({cams.iloc[0]}/{cams.sum()}) — 그 모서리 점검 후보", {"panel": "cameras"})
    if tr["call"] in ("악화", "개선"):
        add("E4", f"일 단위 MARGIN 이 {tr['call']} 추세 (Mann–Kendall p {tr['p']:.3f})", {"panel": "trend"})
    sig_pos = next((x for x in tests if x["part"] == "롤 위치" and x["p"] is not None and x["p"] < 0.05), None)
    if sig_pos and pos["curve"][0]["mean"] is not None and pos["curve"][-1]["mean"] is not None:
        add("E5", f"롤 위치에 따라 다름 (시작 {pos['curve'][0]['mean']:+.1f} → 끝 {pos['curve'][-1]['mean']:+.1f} %p)", {"panel": "position"})
    if pos["pause"] and pos["pause"]["p"] < 0.05:
        add("E6", f"정지 직후 bar 가 {pos['pause']['diff']:+.1f} %p", {"panel": "position"})
    if rose and rose["p"] < 0.05 and rose["R"] >= 0.5:
        add("E7", f"경사 방향이 {rose['mean_deg']:.0f}° 로 몰림 (R {rose['R']:.2f}) — 체계적 치우침", {"panel": "direction"})
    if not parts:
        add("E0", "유의한 차이 없음", None)
    early = early_power(mine["uid"].tolist(), mine["y"].to_numpy(float), (mine["grade"] >= CUTS[cut]).to_numpy())  # F7
    return {"equip": eq, "available": True, "effect": eff, "profile": prof, "variance": var, "trend": tr, "tests": tests, "early": early,
            "position": pos, "direction": rose,
            "cameras": [{"cam": k, "n": int(v)} for k, v in cams.items()], "n_bars": int(len(mine)),
            "conclusion": " · ".join(p["text"] for p in parts), "fragments": parts}


def _summary(var: dict, rank: list[dict], rows: list[dict]) -> str:
    """D2: the top summary line — what varies most and which factors use the margin."""
    if not var:
        return ""
    names = {"model": "제품 모델", "equipment": "설비", "roll": "롤", "bar": "bar"}
    top = sorted(var.items(), key=lambda kv: -kv[1])
    bad = [r["equip"] for r in rows if r["cls"] == "문제"]
    s = "MARGIN 변동: " + " · ".join(f"{names[k]} {v * 100:.0f} %" for k, v in top)
    if rank:
        s += " — 마진 소모 상위: " + ", ".join(f"{x['name']} {x['mean_pp']:.1f} %p" for x in rank[:3])
    s += f" — 문제 설비 {len(bad)}대" + (f" ({', '.join(bad[:5])})" if bad else "")
    return s


def _f(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return round(v, 6) if np.isfinite(v) else None
