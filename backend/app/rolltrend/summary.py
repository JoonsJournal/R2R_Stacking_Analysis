"""[롤 경향 조정 요약] (docs/RC6_DESIGN_ROLL_TREND.md 12.1): the company's statistics cannot leave the company, so the
thresholds are tuned from a few numbers on one screen, copied by hand — aggregates only (shares, medians), no equipment,
model or roll name, no measured value. Over the rolls whose heavy step is made; more are made on request (bounded)."""
from __future__ import annotations

import warnings
from collections import Counter

import numpy as np

from ..store import store
from . import cases, heavy
from .light import _arr, bar_modes, trends
from .modes import MODES
from .settings import settings


def _rolls() -> list[tuple[str, str, str]]:
    """Every (equipment, model, roll) of the dataset."""
    bf = store.bf
    if bf is None or bf.empty:
        return []
    g = bf[bf["status"].isin(["valid", "ng"])][["equip_id", "product", "roll_id"]].dropna().drop_duplicates()
    return [(str(r.equip_id), str(r.product), str(r.roll_id)) for r in g.itertuples()]


def _made(eq: str, prod: str, roll: str) -> bool:
    return heavy.stored(eq, prod, roll)


def make_more(max_new: int = 20) -> dict:
    """Make the heavy step of up to max_new rolls not made yet. → {made, left}."""
    todo = [r for r in _rolls() if not _made(*r)]
    for r in todo[:max_new]:
        heavy.features(*r)
    return {"made": min(max_new, len(todo)), "left": max(0, len(todo) - max_new)}


def summary() -> dict:
    s = settings()
    rolls = _rolls()
    done = [r for r in rolls if _made(*r)]
    n_bars = few = 0
    grow, jit, tbar = [], [], []
    rho_cat, word_kind, case_n, out_kind = Counter(), Counter(), Counter(), Counter()
    near = periodic = 0
    periods, cam_eq = [], set()
    analysed = 0
    for eq, prod, roll in done:
        f = heavy.features(eq, prod, roll)
        bars = [b for b in f["bars"] if "f" in b and not b.get("skip")]
        n_bars += len(bars)
        a = cases.analyse(f, s)
        if not a.get("enough"):
            few += 1
            continue
        analysed += 1
        bm = bar_modes(f, bars)
        E = np.array([[bm["E"][m][i] for m in MODES] for i in range(len(bars))])
        grow += list(np.nanmax(np.abs(E), axis=1))
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            jit += list(np.nanmedian(_arr(bars, "sigma"), axis=1))
        tbar.append(float(trends(bars, s).any(axis=1).mean()))
        w = a.get("wording", {})
        word_kind[w.get("kind", "none")] += 1
        main = max(w.get("shares", {"Tx": 0}), key=lambda k: w.get("shares", {}).get(k, 0)) if w.get("shares") else None
        rho = (a.get("reset", {}).get(main) or {}).get("rho") if main else None
        rho_cat["≥ 80 %" if rho is not None and rho >= s["reset_high"] else "≤ 20 %" if rho is not None and rho <= s["reset_low"] else
                "사이" if rho is not None else "계산 못 함"] += 1
        ids = {x["id"] for x in a.get("findings", [])}
        for i in ids:
            case_n[i] += 1
        if not ids:
            case_n["경향 없음" if w.get("kind") == "none" else "유형 없음"] += 1
        for ob in a.get("outlier_bars", []):
            for k in ob["kinds"]:
                out_kind[k] += 1
        sh = w.get("share", 0.0)
        if (rho is not None and min(abs(rho - s["reset_high"]), abs(rho - s["reset_low"])) <= 0.08) or \
                (w.get("kind") in ("global", "edge", "corner") and min(abs(sh - s["share_global"]), abs(sh - s["share_edge"])) <= 0.06):
            near += 1
        per = [x for x in a.get("findings", []) if x["id"] in ("B3", "B9", "B7")]
        if per:
            periodic += 1
            periods.append(per[0].get("period_layers") or (per[0].get("period_bars") or 0) * float(np.median([b["n_layers"] for b in bars])))
        if ids & {"D5", "D6"}:
            cam_eq.add(eq)
    q = lambda x, p: round(float(np.nanpercentile(x, p)), 2) if len(x) else None  # noqa: E731
    jm = round(float(np.nanmedian(jit)), 2) if jit else None
    pct = lambda c, n: {k: round(v / n, 3) for k, v in c.most_common()} if n else {}  # noqa: E731
    out = {
        "rolls": {"all": len(rolls), "made": len(done), "analysed": analysed, "bars": n_bars, "too_few": few},
        "growth_um": {"p50": q(grow, 50), "p90": q(grow, 90), "p99": q(grow, 99)},
        "jitter_um": jm,
        "trend_bar_share": round(float(np.mean(tbar)), 3) if tbar else None,
        "reset": pct(rho_cat, analysed), "wording": pct(word_kind, analysed),
        "cases_top": [[k, round(v / analysed, 3)] for k, v in case_n.most_common(7)] if analysed else [],
        "outlier_bar_share": {k: round(v / max(1, n_bars), 3) for k, v in out_kind.items()},
        "near_threshold": round(near / analysed, 3) if analysed else None,
        "periodic": {"share": round(periodic / analysed, 3) if analysed else None, "median_layers": q(periods, 50)},
        "camera_suspect_equipments": len(cam_eq),
        "equipment_analysis": None,  # (stage 6: the cause analysis)
    }
    rec = []
    if jm:
        r = round(max(1.0, 1.5 * jm), 1)
        rec.append({"key": "min_effect_um", "now": s["min_effect_um"], "suggest": r, "why": f"층별 흔들림의 중앙값 {jm} µm 의 1.5배"})
    if out["trend_bar_share"] is not None and out["trend_bar_share"] > 0.5:
        rec.append({"key": "min_effect_um", "now": s["min_effect_um"], "suggest": round(s["min_effect_um"] * 1.5, 1), "why": "\"경향 있음\" bar 가 절반을 넘음"})
    if out["near_threshold"] is not None and out["near_threshold"] > 0.25:
        rec.append({"key": "share_* · reset_*", "now": None, "suggest": None, "why": f"기준값 가까이에서 갈린 판정이 {round(out['near_threshold'] * 100)} % — 판정이 흔들림"})
    out["recommend"] = rec
    out["settings"] = {k: s[k] for k in ("min_bars", "min_layers", "min_effect_um", "sig_k", "share_global", "share_edge", "reset_high", "reset_low", "outlier_k", "period_acf")}
    return out
