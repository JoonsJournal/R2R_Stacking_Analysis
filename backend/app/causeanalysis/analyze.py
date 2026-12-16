"""RC6 원인 단계 (docs/RC6_CAUSE_ANALYSIS.md 5 · 6 · 8): above the roll-trend analyzer's light step — several rolls of one
equipment → per phenomenon (a "family": settling at the roll's start · the spacing along the roll · a meander · a camera ·
the bar number's period · the growth inside the bars) its measurement in every roll, the discrimination tests (T4 T5 T12
T13 T14 T15 T16 T17), the facts they give, the candidates' scores and the estimated probabilities (prob.py — the same as
the roll view's diagnosis). One probability per phenomenon (13: the relations between phenomena are not judged).

Input per roll: {roll, model, feat (the heavy step's features — bars with "f", "trace"), analysis (cases.analyse), layers
(optional: per bar {layer, odd, v [L × camera × x/y]} — the meander and the cameras)}. Never the engine."""
from __future__ import annotations

import json
import math
import warnings
from pathlib import Path

import numpy as np

from ..rolltrend.features import SIGMA_R  # (U-194)
from ..rolltrend import margin as rtmargin
from ..rolltrend.light import _arr, bar_modes
from ..rolltrend.roll import approach, change_point, trend
from ..rolltrend.settings import settings as _rt_settings
from .prob import pct, probability, short_of, strength

BASE = Path(__file__).resolve().parents[1] / "cause.json"


def settings() -> dict:
    s = json.loads(BASE.read_text(encoding="utf-8"))
    try:
        from .. import paths
        ov = paths.config_dir() / "cause_overrides.json"
        if ov.exists():
            for k, v in json.loads(ov.read_text(encoding="utf-8")).items():
                s[k] = {**s.get(k, {}), **v} if isinstance(v, dict) and isinstance(s.get(k), dict) else v
    except Exception:  # noqa: BLE001 — a broken override never stops the analysis (the base stays)
        pass
    s["sway_v"] = sway_v()
    s["settle_v"] = SETTLE_V  # (걸음 0 견줌줄 §3: the settling answer's version — + 'after')  # (S-3: the meander answer's version in the cause key and its file's — an old answer is made again)
    return s


FAM = {  # family → (title, candidate hypotheses — design 6.1 ~ 6.8, 7)
    "settle": ("롤 초반의 자리 잡기", ["E14", "R13", "E8", "E12"]),
    "radius": ("롤을 따라 변하는 간격 (내경 · 외경)", ["E5", "R11", "R6", "R1", "E11"]),
    "sway": ("사행", ["E6", "E7", "R5", "R4"]),
    "cam_flip": ("카메라 — 돌아가 설치됨(90° · 180° · 270°)", ["M1"]),  # (U-196: the name stays · the meaning narrowed)
    "cam_noise": ("카메라 — 한 대만 흔들림이 큼", ["M6", "R10"]),
    "cam_step": ("카메라 — 롤 경계에서 한 대의 시작값이 뜀", ["M7", "M4"]),
    "jig": ("bar 번호의 주기 (받침)", ["E13", "E15"]),
}
# hypothesis → (side, support facts, oppose facts) — the multi-roll rules (design 6.1 ~ 6.8's "보이는 모습 → 후보")
RULES = {
    "E14": ("equip", ["common", "same_shape", "stop_again", "stop_grows"], ["differs", "stop_not_again"]),
    "R13": ("roll", ["differs", "stop_not_again"], ["stop_again", "common"]),
    "E8": ("equip", ["stop_again", "continues"], ["reset_new_roll", "stop_not_again"]),
    "E12": ("equip", ["stop_again"], ["stop_not_again"]),
    "E5": ("equip", ["radius", "pull", "common"], ["differs", "end_only", "early_only"]),
    "R11": ("roll", ["end_only", "differs"], ["common", "radius"]),
    "R6": ("roll", ["linear", "reset_new_roll"], ["radius", "end_only"]),
    "R1": ("roll", ["linear", "differs"], ["common", "radius"]),
    "E11": ("equip", ["continues", "linear"], ["reset_new_roll"]),
    "E6": ("equip", ["period_fixed", "common"], ["period_unwind", "differs"]),
    "E7": ("equip", ["period_fixed", "common"], ["period_unwind", "differs"]),
    "R5": ("roll", ["period_unwind", "differs"], ["period_fixed", "common"]),
    "R4": ("roll", ["no_period", "differs"], ["period_fixed", "period_unwind"]),
    "M1": ("camera", ["cam_flip"], []),
    "M6": ("camera", ["cam_noise", "noise_all_models", "noise_all_rolls"], ["noise_by_model", "noise_some_rolls"]),  # (RC7 6-3: every roll → the camera's mount)
    "R10": ("roll", ["cam_noise", "noise_by_model", "noise_some_rolls"], ["noise_all_models", "noise_all_rolls"]),  # (some rolls only → the roll's pattern)
    "M7": ("camera", ["cam_step", "step_stays", "record_at_step"], ["step_returns"]),
    "M4": ("camera", ["cam_step", "step_returns"], ["step_stays"]),
    "E13": ("equip", ["jig_period"], []),
    "E15": ("equip", ["jig_period"], ["jig_none"]),
}
BUNDLE = {"common": "여러 롤", "differs": "여러 롤", "same_shape": "여러 롤", "stop_again": "다시 시작", "stop_not_again": "다시 시작",
          "stop_grows": "다시 시작", "radius": "롤 위치", "end_only": "롤 위치", "early_only": "롤 위치", "linear": "롤 위치",
          "pull": "가로·세로", "period_fixed": "주기", "period_unwind": "주기", "no_period": "주기", "cam_flip": "카메라",
          "cam_noise": "카메라", "cam_step": "카메라", "noise_all_models": "제품 모델", "noise_by_model": "제품 모델", "noise_all_rolls": "여러 롤", "noise_some_rolls": "여러 롤", "jig_period": "받침",
          "jig_none": "받침", "continues": "롤 경계", "reset_new_roll": "롤 경계", "step_stays": "롤 경계", "step_returns": "롤 경계", "record_at_step": "기록"}
SAY = {"common": "모든 롤에서 같은 크기", "differs": "롤마다 크기가 다름", "same_shape": "롤마다 모양이 같음", "stop_again": "정지 뒤 다시 나옴",
       "stop_not_again": "정지 뒤에는 안 나옴", "stop_grows": "정지가 길수록 큼", "radius": "반지름(1/r)을 따름", "end_only": "심 쪽(끝)에서만 벗어남",
       "early_only": "롤 초반에서만 변함", "linear": "롤 처음부터 끝까지 한 방향", "pull": "가로 · 세로가 반대 부호(당김)", "period_fixed": "주기가 롤 내내 같음",
       "period_unwind": "주기가 풀릴수록 짧아짐(풀림 롤 한 바퀴)", "no_period": "주기 없이 한쪽으로", "cam_flip": "카메라 하나가 돌아가 설치됨(X · Y 함께)",
       "cam_noise": "한 카메라만 흔들림이 큼", "cam_step": "롤 경계에서 한 카메라의 시작값이 뛰고 유지", "noise_all_models": "모든 제품 모델에서 같은 카메라",
       "noise_by_model": "한 제품 모델에서만", "noise_all_rolls": "같은 설비의 모든 롤에서 같은 카메라 (고정이 헐거울 수 있음)", "noise_some_rolls": "일부 롤에서만 (그 롤의 패턴이 흐릴 수 있음)", "jig_period": "bar 몇 개마다 되풀이", "jig_none": "bar 번호의 주기 없음",
       "continues": "다음 롤로 이어짐", "reset_new_roll": "새 롤에서 처음 값으로", "step_stays": "그 뒤 모든 롤에서 유지", "step_returns": "몇 롤 뒤 돌아옴",
       "record_at_step": "그 두 롤 사이에 유지보수 · 카메라 조정 기록이 있음"}


def _bars(feat: dict) -> list[dict]:
    return [b for b in feat["bars"] if "f" in b and not b.get("skip")]


def _usable_rolls(rolls: list[dict]) -> tuple[list[dict], list[int]]:
    """The rolls with at least one bar to read, and their places in `rolls` (review S7-84b §1: a roll whose bars are all
    left out — camera OFF · too few layers — gives _cam_step one NaN among its rows of eight → ValueError / IndexError, and
    the whole equipment's 'start value jumps' was lost). Called before _cam_step; _cam_step itself is rc8's, unchanged."""
    idx = [i for i, r in enumerate(rolls) if _bars(r["feat"])]
    return [rolls[i] for i in idx], idx


def _layered_rolls(rolls: list[dict]) -> tuple[list[dict], list[int]]:
    """The rolls with layer data, and their places (review S7-85 §1 ②: _sway — rc8's, unchanged — gives None for the whole
    family when one roll has none; called with these, the others are read and the left-out said)."""
    idx = [i for i, r in enumerate(rolls) if r.get("layers")]
    return [rolls[i] for i in idx], idx


def _share(m: list[float]) -> dict:
    """5.7 the size's shares: common = the rolls' median, spread = 1.4826 × MAD; common share = common² ÷ (common² + spread²)."""
    v = np.asarray([x for x in m if x is not None and np.isfinite(x)], float)
    if len(v) < 2:
        return {"common": None, "spread": None, "share": None, "n": len(v)}
    c = float(np.median(v))
    sp = float(1.4826 * np.median(np.abs(v - c)))
    sh = c * c / (c * c + sp * sp) if c * c + sp * sp > 0 else None
    return {"common": c, "spread": sp, "share": sh, "n": len(v)}


def _size_fact(sh: dict, cfg: dict, n_rolls: int) -> dict:
    """T5 the sizes per roll: the spread against the common size (CV) — same / different / (between) not decided."""
    if n_rolls < cfg["level"]["rolls_compare"] or sh["common"] is None or not sh["common"]:
        return {}
    cv = sh["spread"] / abs(sh["common"])
    if cv <= cfg["share"]["same_cv"]:
        return {"common": True}
    if cv >= cfg["share"]["differs_cv"]:
        return {"differs": True}
    return {}


# ---------------------------------------------------------------- the families
def _settle_fit(bars: list[dict], y: np.ndarray, cfg: dict) -> tuple[int, dict | None]:
    """The settling fit of one roll — its start alone: the bars before the first stop (6 ~ 12) and the approach on them.
    (Split out for the variation's split — causeanalysis/contrib; _settle itself is as it was.)"""
    first_stop = next((j for j in range(1, len(bars)) if (bars[j].get("gap_before_min") or 0) >= cfg["stop"]["min_minutes"]), len(bars))
    k0 = max(6, min(first_stop, 12))  # (the roll's start alone — a restart later would bend the fit)
    return k0, approach(np.arange(k0, dtype=float), y[:k0])


# (걸음 0 S7 자리 잡기 §1 · switch settleCard: the settling card's numbers — values _settle already has, exported; no new verdict)
SETTLE_CARD = True
SETTLED_FRAC = 0.5  # (a roll 'settled' at the first bar whose fitted rest |A·e^(−j/τ)| is under min_effect × this — shown only)


def _settled_at(ap: dict | None, k: int, me: float) -> int | None:
    """The settled bar (1-based) on the fitted curve: the first j with |A·e^(−j/τ)| < me × SETTLED_FRAC (none: None)."""
    if not ap or not ap.get("tau") or ap["tau"] <= 0:
        return None
    j = next((j for j in range(0, max(k, 60)) if abs(ap["A"]) * math.exp(-j / ap["tau"]) < me * SETTLED_FRAC), None)
    return None if j is None else j + 1


SETTLE_V = 2  # (2: + after — 걸음 0 견줌줄 §3)
AFTER_K = 12


def _settle_after(ys: list[np.ndarray], gaps: list[list[float]], settled: list[int | None], min_minutes: float) -> dict:
    """걸음 0 견줌줄 §3 '쉼 뒤에도 같은가': per roll, in the settling mode, |D − the roll's settled level| (the middle of its bars
    after it settled — else of its second half) from each start: the roll's first bar · each bar after a stop ≥ min_minutes;
    the stops split at this group's middle minutes (long above · short at or under — relative, no new minute line). Per start
    kind over bar k = 0 … 11: the middle and 25 · 75 % across the starts · n. Fewer than 3 starts: no line (n said)."""
    seqs: dict[str, list[np.ndarray]] = {"start": [], "long": [], "short": []}
    stop_list: list[tuple[float, np.ndarray]] = []
    for y, g, st in zip(ys, gaps, settled):
        if len(y) < 6:
            continue
        lev = float(np.nanmedian(y[st:] if st and st < len(y) - 1 else y[len(y) // 2:]))
        dev = np.abs(np.asarray(y, float) - lev)
        seqs["start"].append(dev[:AFTER_K])
        for j in range(1, len(y)):
            if (g[j] or 0) >= min_minutes:
                stop_list.append((float(g[j]), dev[j:j + AFTER_K]))
    mid = float(np.median([m for m, _ in stop_list])) if stop_list else None
    for m, d in stop_list:
        seqs["long" if mid is not None and m > mid else "short"].append(d)
    out: dict = {}
    for k, v in seqs.items():
        line: dict = {"n": len(v), "med": None, "q25": None, "q75": None}
        if len(v) >= 3:
            M = np.full((len(v), AFTER_K), np.nan)
            for i, d in enumerate(v):
                M[i, :len(d)] = d
            with np.errstate(all="ignore"):
                line.update(med=np.round(np.nanmedian(M, axis=0), 3).tolist(), q25=np.round(np.nanpercentile(M, 25, axis=0), 3).tolist(), q75=np.round(np.nanpercentile(M, 75, axis=0), 3).tolist())
        out[k] = line
    if stop_list:
        out["long"]["min_from"] = round(min((m for m, _ in stop_list if mid is not None and m > mid), default=mid or 0.0), 1)
        out["short"]["min_to"] = round(max((m for m, _ in stop_list if mid is None or m <= mid), default=mid or 0.0), 1)
    out["min_minutes"] = min_minutes
    return out


def _settle(rolls: list[dict], s: dict, cfg: dict) -> dict | None:
    """6.2 · 6.6 settling at the roll's start: the start values approach their level (an approach fits better than a line,
    most of the change in the first third) — per roll its size A; T5 (sizes), T13 (shapes), T4 (after a stop again), T14
    (the longer the stop, the larger)."""
    me = s["min_effect_um"]
    per, curves, stops, mode = [], [], [], None
    fit, stop_at, settled_at = [], [], []  # (settleCard — one per roll, as per_roll)
    for r in rolls:
        bars = _bars(r["feat"])
        if len(bars) < 6:
            per.append(None)
            fit.append(None), stop_at.append([]), settled_at.append(None)
            continue
        D = bar_modes(r["feat"], bars)["D"]
        if mode is None:  # (the mode the first roll settles in — the same mode in every roll)
            best = None
            for m in ("Sx", "Tx", "Ty", "Sy"):
                ap = approach(np.arange(len(bars), dtype=float), D[m])
                if ap and ap["better"] and ap["early"] and abs(ap["A"]) >= me and (best is None or abs(ap["A"]) > abs(best[1]["A"])):
                    best = (m, ap)
            if best is None:
                return None
            mode = best[0]
        y = np.asarray(D[mode], float)
        _k0, ap = _settle_fit(bars, y, cfg)
        per.append(ap["A"] if ap and abs(ap["A"]) >= 0.3 * me else 0.0)
        fit.append({"A": round(ap["A"], 3), "tau": round(ap["tau"], 3), "level": round(ap["L"], 3), "k0": int(_k0)} if ap else None)
        settled_at.append(_settled_at(ap, len(bars), me) if per[-1] else None)
        stop_at.append([])
        k = min(12, len(y))
        curves.append((y[:k] - np.nanmedian(y[k // 2:])) / (abs(per[-1]) or 1.0))
        for j in range(3, len(bars)):  # the stops inside the roll: the start value's jump against its settling size
            g = bars[j].get("gap_before_min") or 0
            if g >= cfg["stop"]["min_minutes"] and per[-1]:
                jump = float(y[j] - np.nanmedian(y[max(0, j - 3):j]))
                stops.append((g, jump / per[-1]))
                stop_at[-1].append({"bar": j + 1, "gap_min": round(float(g), 1), "jump": round(jump, 3)})
    facts, tests = {}, {}
    sh = _share(per)
    n = sum(1 for x in per if x is not None)
    facts.update(_size_fact(sh, cfg, n))
    tests["T5"] = "same" if facts.get("common") else "differs" if facts.get("differs") else None
    if n >= cfg["level"]["rolls_compare"] and len(curves) >= 2:
        L = min(len(c) for c in curves)
        cc = [float(np.corrcoef(a[:L], b[:L])[0, 1]) for i, a in enumerate(curves) for b in curves[i + 1:] if np.std(a[:L]) > 0 and np.std(b[:L]) > 0]
        if cc:
            med = float(np.median(cc))
            tests["T13"] = "same" if med >= cfg["shape"]["match_same"] else "differs" if med <= cfg["shape"]["match_diff"] else None
            facts["same_shape"] = tests["T13"] == "same"
    if stops:
        rat = np.array([x[1] for x in stops])
        if np.mean(rat >= cfg["stop"]["again"]) > 0.5:
            facts["stop_again"], tests["T4"] = True, "again"
        elif np.all(np.abs(rat) < cfg["stop"]["not_again"]):
            facts["stop_not_again"], tests["T4"] = True, "not_again"
        if len(stops) >= cfg["stop"]["min_count"]:
            from scipy.stats import spearmanr
            rho = float(spearmanr([x[0] for x in stops], rat).statistic)
            tests["T14"] = "grows" if rho >= 0.6 else "no" if rho <= 0.2 else None
            if tests["T14"] == "grows":
                facts["stop_grows"] = True
    ys = [np.asarray(bar_modes(r["feat"], _bars(r["feat"]))["D"][mode], float).round(3).tolist() if len(_bars(r["feat"])) >= 6 else [] for r in rolls]
    out = {"key": "settle", "mode": mode, "per_roll": per, "share": sh, "facts": facts, "tests": tests, "stops": len(stops), "curves": ys}
    if SETTLE_CARD:
        out.update(fit=fit, stop_at=stop_at, settled_at=settled_at)
        rb = [_bars(r["feat"]) for r in rolls]
        out["after"] = _settle_after([np.asarray(y, float) for y in ys], [[b.get("gap_before_min") for b in bb] for bb in rb], settled_at, float(cfg["stop"]["min_minutes"]))
    return out


def _shape_basis(s_: np.ndarray, C: float | None) -> dict:
    """The roll position's shapes g(s): a line, the end only, the start only, 1/r (when the roll's sizes are known).
    (Split out for the variation's split — causeanalysis/contrib.)"""
    fits = {"linear": s_, "end_only": np.exp(-(1 - s_) / 0.07), "early_only": np.exp(-s_ / 0.1)}
    if C is not None:
        fits["radius"] = 1 / np.sqrt(np.maximum(1 - C * s_, 1e-6))
    return fits


def _shape_fits(y: np.ndarray, s_: np.ndarray, C: float | None) -> dict:
    """6.2 the roll position's shapes on y(s) — each shape's leftover sum of squares (_shape_basis)."""
    fits = _shape_basis(s_, C)
    out = {}
    for k, g in fits.items():
        X = np.column_stack([np.ones(len(s_)), g])
        coef, *_ = np.linalg.lstsq(X, y, rcond=None)
        out[k] = float(((y - X @ coef) ** 2).sum())
    return out


# (걸음 0 S7 사행 · 변하는 모양 §A-1 · switch radiusCard: the card's numbers — Sx · Sy both, values _radius already reads; no new verdict)
RADIUS_CARD = True


def _theil_sen(x: np.ndarray, y: np.ndarray) -> float | None:
    """The median of the pairwise slopes (dy/dx) — None with fewer than 3 points."""
    ok = np.isfinite(x) & np.isfinite(y); x, y = x[ok], y[ok]
    if len(x) < 3:
        return None
    i, j = np.triu_indices(len(x), 1); dx = x[j] - x[i]; m = dx != 0
    return float(np.median((y[j] - y[i])[m] / dx[m])) if m.any() else None


def _radius_card(rolls: list[dict], change, me: float) -> dict:
    """Per roll: sx · sy (the start values of Sx · Sy by bar) · dxy (core − outside, as `change`) · k (X down 1 µm → Y up k µm:
    −dY/dX of the roll's own Sx · Sy, Theil–Sen; None when either |d| < me) · way (usual: dx < 0 · dy > 0 · reverse · same · one ·
    none) and way_all (the found rolls' most common, with its count). Shown only."""
    sx, sy, dxy, kk, way = [], [], [], [], []
    for r in rolls:
        bars = _bars(r["feat"])
        if len(bars) < 8:
            sx.append([]), sy.append([]), dxy.append(None), kk.append(None), way.append(None)
            continue
        D = bar_modes(r["feat"], bars)["D"]
        X, Y = np.asarray(D["Sx"], float), np.asarray(D["Sy"], float)
        sx.append(X.round(3).tolist()), sy.append(Y.round(3).tolist())
        dx, dy = change(D, "Sx"), change(D, "Sy")
        dxy.append({"dx": round(dx, 3), "dy": round(dy, 3)})
        big = (abs(dx) >= me, abs(dy) >= me)
        t = _theil_sen(X, Y) if all(big) else None
        kk.append(None if t is None else round(-t, 3))
        way.append("usual" if all(big) and dx < 0 < dy else "reverse" if all(big) and dx > 0 > dy else "same" if all(big) else "one" if any(big) else "none")
    seen = [w for w in way if w and w != "none"]
    top = max(set(seen), key=seen.count) if seen else None
    return {"sx": sx, "sy": sy, "dxy": dxy, "k": kk, "way": way, "way_all": {"way": top, "n": seen.count(top) if top else 0, "of": len(seen)}}


def _radius(rolls: list[dict], s: dict, cfg: dict) -> dict | None:
    """6.2 the spacing along the roll (the unwound share s = 0 outside … 1 core): per roll the change and the best shape;
    T17 (1/r against a line — needs the roll's sizes, D14), T5, the roll's start against the previous roll's end."""
    me = s["min_effect_um"]
    dims = cfg.get("roll_dims") or {}
    C = 1 - (dims["core_mm"] / dims["outer_mm"]) ** 2 if dims.get("core_mm") and dims.get("outer_mm") else None
    per, shapes, firsts, lasts, r2, mode = [], [], [], [], [], None
    usable = [r for r in rolls if len(_bars(r["feat"])) >= 8]
    if not usable:
        return None
    Ds = [bar_modes(r["feat"], _bars(r["feat"]))["D"] for r in usable]

    def change(D, m):
        y = np.asarray(D[m], float)
        k = max(2, len(y) // 3)
        third_ = float(np.nanmedian(y[-k:]) - np.nanmedian(y[:k]))
        end_ = float(np.nanmedian(y[-3:]) - np.nanmedian(y[:max(3, 2 * len(y) // 3)]))
        return max(third_, end_, key=abs)
    med = {m: float(np.median([abs(change(D, m)) for D in Ds])) for m in ("Sx", "Sy", "Tx", "Ty")}
    mode = max(med, key=med.get)  # (the mode that changes most over the rolls — the first roll may be the smallest)
    if med[mode] < me:
        return None
    for r in rolls:
        bars = _bars(r["feat"])
        if len(bars) < 8:
            per.append(None)
            continue
        D = bar_modes(r["feat"], bars)["D"]
        if mode is None:
            def third(m):  # the last third against the first (a change bunched at the end — the core — is no trend for Mann–Kendall)
                y = np.asarray(D[m], float)
                k = max(2, len(y) // 3)
                return float(np.nanmedian(y[-k:]) - np.nanmedian(y[:k]))
            def end(m):  # (the last bars against the first two thirds — the core end alone)
                y = np.asarray(D[m], float)
                return float(np.nanmedian(y[-3:]) - np.nanmedian(y[:max(3, 2 * len(y) // 3)]))
            cand = [(m, max(third(m), end(m), key=abs), trend(D[m])) for m in ("Sx", "Sy", "Tx", "Ty")]
            cand = [(m, c) for m, c, t in cand if abs(c) >= me and ((t["p"] is not None and t["p"] < 0.01) or abs(c) >= 2 * me)]
            if not cand:
                return None
            mode = max(cand, key=lambda x: abs(x[1]))[0]
        y = np.asarray(D[mode], float)
        s_ = (np.arange(len(y)) + 0.5) / len(y)
        yc = y - np.nanmedian(y)
        f = _shape_fits(yc, s_, C)
        shapes.append(min(f, key=f.get) if f else None)
        sst = float(((yc - yc.mean()) ** 2).sum())
        r2.append(1 - min(f.values()) / sst if f and sst > 0 else 0.0)
        per.append(float(np.nanmedian(y[-3:]) - np.nanmedian(y[:3])))
        firsts.append(float(np.nanmedian(y[:2])))
        lasts.append(float(np.nanmedian(y[-2:])))
        if C is not None:
            # 1/r only when it clearly beats a line and fits at least as well as the core end alone (both rise at the end)
            shapes[-1] = "radius" if f["radius"] < 0.7 * f["linear"] and f["radius"] <= f["end_only"] and shapes[-1] in ("radius", "linear") else shapes[-1]
    # a roll-position shape must explain the curve (a wave over the bars is not one — 6.3), and a change only at the roll's
    # start is the settling (its own phenomenon, 6.6)
    if not r2 or float(np.median(r2)) < cfg["shape"].get("min_r2", 0.5):
        return None
    vals = [x for x in shapes if x]
    if vals and max(set(vals), key=vals.count) == "early_only" and vals.count("early_only") > len(vals) / 2:
        return None
    facts, tests = {}, {}
    sh = _share(per)
    n = sum(1 for x in per if x is not None)
    facts.update(_size_fact(sh, cfg, n))
    tests["T5"] = "same" if facts.get("common") else "differs" if facts.get("differs") else None
    if vals:
        top = max(set(vals), key=vals.count)
        if vals.count(top) > len(vals) / 2:
            facts[top] = True
            tests["shape"] = top
    tests["T17"] = ("radius" if facts.get("radius") else "line") if C is not None else None
    if len(firsts) >= 2:  # a new roll: back to its first level (reset) or on from the last roll's end (continues)
        reset = sum(abs(firsts[i] - firsts[i - 1]) < 0.5 * abs(firsts[i] - lasts[i - 1]) for i in range(1, len(firsts)))
        facts["reset_new_roll" if reset > (len(firsts) - 1) / 2 else "continues"] = True
    t1 = [next((t for t in r["analysis"].get("tests", []) if t["id"] == "T1"), {}).get("result") for r in rolls]
    if t1.count("당겨서 늘어남") > len(t1) / 2:
        facts["pull"], tests["T1"] = True, "pull"
    ys = [np.asarray(bar_modes(r["feat"], _bars(r["feat"]))["D"][mode], float).round(3).tolist() if len(_bars(r["feat"])) >= 8 else [] for r in rolls]
    out = {"key": "radius", "mode": mode, "per_roll": per, "share": sh, "facts": facts, "tests": tests, "needs": [] if C is not None else ["D14"], "curves": ys}
    if RADIUS_CARD:
        out.update(_radius_card(rolls, change, me))
    return out


def _period(x: np.ndarray, lo: int, hi: int) -> tuple[int | None, float]:
    """The first autocorrelation peak in [lo, hi] after a trough below 0 (as roll.period) — (lag, height)."""
    x = x[np.isfinite(x)]
    n = len(x)
    if n < 3 * lo:
        return None, 0.0
    x = x - np.polyval(np.polyfit(np.arange(n), x, 1), np.arange(n))
    v = float((x * x).sum())
    if v <= 0:
        return None, 0.0
    acf = np.array([float((x[:n - k] * x[k:]).sum()) / v for k in range(min(hi + 2, n // 2))])
    for k in range(lo, len(acf) - 1):
        if acf[k] >= 0.3 and acf[k] >= acf[k - 1] and acf[k] >= acf[k + 1] and float(acf[1:k].min()) < 0:
            return k, float(acf[k])
    return None, 0.0


SWAY_V = 2  # (걸음 0 사행 셈 S-1 · S-2 · S-3 — the meander answer's version: in the cause · what-if keys, so the old answers are made again)
SWAY_CLEAN = True  # (S8_rc9_걸음0_사행_셈 §8 굳힘 1 — on first, U-211 · 검토 S8-15 §3 · 걸음 0 사행 셈 S-4 · S-6 ~ S-8 — switch swayClean, off first: on = the growth inside each bar taken
# out per parity (cubic) before the period and the fit · period 2 left out (the parity's) · the bar-division filter only for a period
# ≥ the bar ÷ 5 · under 13 layers the period from the window's spectrum peak. On → the answer's version 3.)


def sway_v() -> int:
    return 7 if SWAY_CLEAN else SWAY_V  # (7: S8-17 §4 end ÷ start by a Theil–Sen line; 6: S8-15h long branch · small_um; 5: §8 굳힘; 4: S8-15a)


SHORT_P = 13.0  # (S-8: under this, the spectrum's peak gives the period · from it up, the first lobe's top — S-1)
# (검토 S8-15a §1 (다): the peak's share a window of n layers passes by chance in white noise — its 99 % (1 % false alarm) ·
#  lengths 64 ~ 4,096 in twelve log steps · seed 20261216 · 2,000 draws each (test_sway_fit makes it again) · between: log
#  interpolation · never under 0.1)
SHARE_TABLE = ((64, 0.4357), (93, 0.3252), (136, 0.2494), (199, 0.1749), (290, 0.1244), (424, 0.0955), (619, 0.0694), (903, 0.0463),
               (1318, 0.0333), (1923, 0.0246), (2806, 0.0171), (4096, 0.0122))
SHARE_FLOOR = 0.1
SMALL_UM = 1.0  # (U-211 ① — 사용자 12/16 15:05 '± 1 µm 아래는 작음' · the setting cause.json sway.small_um — this when it is missing)
MIN_WINDOWS = 2  # (검토 S8-15a §1 (가): swayClean — a roll needs two windows with a period, beside half of its windows)


def share_min(n: int) -> float:
    """The spectrum peak's share a window of n layers must pass (white noise's 99 % · log interpolation · floor 0.1)."""
    ln, sh = np.log([a for a, _ in SHARE_TABLE]), [b for _, b in SHARE_TABLE]
    return float(max(SHARE_FLOOR, np.interp(np.log(max(1, n)), ln, sh)))


def _clean_bar(y: np.ndarray, odd: np.ndarray) -> np.ndarray:
    """S-4: one bar's flow less its own growth — a cubic over the bar's place (−1 … 1) per parity (odd · even apart: a parity
    split that grows inside the bar is not a meander). NaN layers kept."""
    out = np.array(y, dtype=float, copy=True)
    j = np.linspace(-1.0, 1.0, len(y))
    for m in (odd, ~odd):
        ok = m & np.isfinite(y)
        if ok.sum() > 8:
            out[m] = y[m] - np.polyval(np.polyfit(j[ok], y[ok], 3), j[m])
    return out


def _spectrum_peak(x: np.ndarray) -> tuple[float | None, float]:
    """S-8: the window's spectrum peak (Hanning) → (period in layers, its share of the power) — the survey tool's `peak`."""
    x = x[np.isfinite(x)]
    n = len(x)
    if n < 16:
        return None, 0.0
    F = np.abs(np.fft.rfft((x - x.mean()) * np.hanning(n))) ** 2
    F[:max(3, n // 400)] = 0
    tot = float(F.sum())
    if tot <= 0:
        return None, 0.0
    k = int(np.argmax(F))
    return (n / k if k else None), float(F[max(0, k - 1):k + 2].sum() / tot)


PMAP_ROWS = 48  # (판 2 다시 §9: the period map's rows — 2 ~ 400 layers, log)


def _pmap_col(x: np.ndarray) -> list[int]:
    """One window's spectrum (Hanning) as the share of its power in PMAP_ROWS period bands (2 ~ 400 layers, log) — a column of
    the period map (판 2 다시 §9 · 검토 S8-15g §2-5: the material only)."""
    x = x[np.isfinite(x)]
    n = len(x)
    if n < 16:
        return [0] * PMAP_ROWS
    F = np.abs(np.fft.rfft((x - x.mean()) * np.hanning(n))) ** 2
    k = np.arange(len(F))
    with np.errstate(divide="ignore"):
        per = np.where(k > 0, n / np.maximum(k, 1), np.inf)
    edges = np.geomspace(2.0, 400.0, PMAP_ROWS + 1)
    tot = float(F[(per >= 2.0) & (per <= 400.0)].sum()) or 1.0
    return [int(round(99 * float(F[(per >= edges[i]) & (per < edges[i + 1])].sum() / tot))) for i in range(PMAP_ROWS)]  # (S8-15h §2: 0 ~ 99 — the answer file's size)


def _end_ratio(f: list) -> float | None:
    """검토 S8-17 §4 — a roll's last period ÷ its first: six windows or more → a Theil–Sen line through the windows' periods (slope =
    the middle of every pair's slope · intercept = the middle of what is left), the line's end ÷ its start; three to five → the
    last window ÷ the first (as before); under two → none. (S8-15h's 'first two · last two' leaned to 1 — 0.81 for 0.78.)"""
    pts = [(i, w["P"]) for i, w in enumerate(f) if w and w.get("P")]
    if len(pts) < 2:
        return None
    if len(pts) < 6:
        return pts[-1][1] / pts[0][1]
    x, y = np.array([p[0] for p in pts], float), np.array([p[1] for p in pts], float)
    sl = float(np.median([(y[j] - y[i]) / (x[j] - x[i]) for i in range(len(x)) for j in range(i + 1, len(x))]))
    b = float(np.median(y - sl * x))
    a0, a1 = b + sl * x[0], b + sl * x[-1]
    return a1 / a0 if a0 > 0 else None


def _ridge_long(ty: list[np.ndarray], win: int) -> list:
    """검토 S8-15h §3 — the long branch (13 layers and up) with swayClean on: the flow as it is (each bar's start only taken off)
    under a 4-layer moving mean (the parity and the short periods wiped out — a growing parity split does not stand as a long
    period) · S-1 (_period_top · lo 13 · height 0.3). The amplitude is fitted on the flow without the mean (S-2)."""
    per = []
    for i in range(0, max(1, len(ty) - win + 1), max(1, win // 2)):
        seg = np.concatenate(ty[i:i + win])
        ok = np.isfinite(seg)
        if ok.sum() < 3 * 13:
            per.append(None)
            continue
        f = np.interp(np.arange(len(seg)), np.flatnonzero(ok), seg[ok])
        sm = np.convolve(f, np.ones(4) / 4, mode="same")
        k, h = _period_top(sm, 13, min(len(seg) // 3, 400))
        per.append(k if k and h >= 0.3 else None)
    return per


def _parity_jump(ty: list[np.ndarray], odds: list[np.ndarray], chunk: int = 20) -> float | None:
    """굳힘 4: how far the odd − even difference moves inside the bars — per bar the difference of chunk-layer means, its
    (max − min) ÷ 2; the largest of the window's bars (µm)."""
    best = None
    for y, o in zip(ty, odds):
        y, o = np.asarray(y, float), np.asarray(o, bool)
        d = []
        for a in range(0, len(y) - chunk + 1, chunk):
            yy, oo = y[a:a + chunk], o[a:a + chunk]
            if np.isfinite(yy[oo]).sum() >= 3 and np.isfinite(yy[~oo]).sum() >= 3:
                d.append(float(np.nanmean(yy[oo]) - np.nanmean(yy[~oo])))
        if len(d) >= 2:
            v = (max(d) - min(d)) / 2.0
            best = v if best is None else max(best, v)
    return None if best is None else round(best, 3)


def _ridge(ty: list[np.ndarray], odds: list[np.ndarray], win: int, clean: bool) -> tuple[list, list[np.ndarray], list, list]:
    """A roll's windows → (the periods per window · the flow the fit reads · per window the period-2 amplitude where the spectrum's
    peak is under 2.1 layers, else None). Off: S-1 on the flow as it is. On (swayClean): each bar cleaned (S-4) · period 2 ± 0.1
    dropped (S-6 — its amplitude kept for the parity line, 굳힘 4) · under 13 the spectrum peak (S-8)."""
    fit = [_clean_bar(t, o) for t, o in zip(ty, odds)] if clean else ty
    hi_bar = float(np.median([len(t) for t in ty])) / 2 if ty else 400
    per, par, shares = [], [], []
    for i in range(0, max(1, len(fit) - win + 1), max(1, win // 2)):
        seg = np.concatenate(fit[i:i + win])
        if not clean:
            lag, h = _period_top(seg, 2, min(len(seg) // 3, 400))
            per.append(lag if lag and h >= 0.3 else None)
            par.append(None)
            shares.append(None)
            continue
        pk, share = _spectrum_peak(seg)
        shares.append(round(share, 3))
        par.append(_parity_jump(ty[i:i + win], odds[i:i + win]) if pk is not None and pk < 2.1 and share >= share_min(int(np.isfinite(seg).sum())) else None)
        if pk is not None and pk < SHORT_P and share >= share_min(int(np.isfinite(seg).sum())):
            lag = round(pk, 1)
        else:
            lag = None  # (검토 S8-15h §3: the long branch is read apart — _ridge_long on the flow as it is)
        if lag is not None and abs(lag - 2.1) <= 0.2:  # (2 ± 0.1 — and the spectrum's under 2.1 — the parity's, not a meander)
            lag = None
        per.append(lag)
    return per, fit, par, shares


def _period_top(x: np.ndarray, lo: int, hi: int) -> tuple[int | None, float]:
    """걸음 0 사행 셈 S-1: the period as the TOP of the first positive lobe of the autocorrelation (the straight flow taken
    out · the division as _period) — after the first dip below 0, the first lump above 0, its highest lag; ≥ 0.3 · not
    cut by the range's end (hi) · ≥ lo. (_period stopped on the first little bump of the rising slope: 150 → 133 ~ 140.)"""
    x = x[np.isfinite(x)]
    n = len(x)
    if n < 3 * lo:
        return None, 0.0
    x = x - np.polyval(np.polyfit(np.arange(n), x, 1), np.arange(n))
    v = float((x * x).sum())
    if v <= 0:
        return None, 0.0
    acf = np.array([float((x[:n - k] * x[k:]).sum()) / v for k in range(min(hi + 2, n // 2))])
    neg = np.flatnonzero(acf[1:] < 0)
    if not len(neg):
        return None, 0.0
    st = int(neg[0]) + 1
    pos = np.flatnonzero(acf[st:] > 0)
    if not len(pos):
        return None, 0.0
    b = st + int(pos[0])
    end = np.flatnonzero(acf[b:] <= 0)
    if not len(end):  # (the lump runs to the range's end — cut)
        return None, 0.0
    k = b + int(np.argmax(acf[b:b + int(end[0])]))
    if k < lo or k > hi or acf[k] < 0.3:
        return None, 0.0
    return k, float(acf[k])


def _wave_fit(x: np.ndarray, P: float) -> tuple[float, float, float] | None:
    """걸음 0 사행 셈 S-2: a sine fitted on one window — the periods P × 0.85 … 1.15 in 25 steps, the straight flow taken out ·
    the one with the largest amplitude → (period (decimal), amplitude A µm, phase φ: x ≈ A·sin(2π t ÷ P + φ), t = the
    window's own place). The survey tool's `amp` (field_sway) with the phase kept. NaN layers skipped (their places kept)."""
    t = np.flatnonzero(np.isfinite(x))
    if len(t) < 8 or not P or P < 2:
        return None
    y = x[t] - np.polyval(np.polyfit(t, x[t], 1), t)
    m, best = len(t), None
    for p in P * np.linspace(0.85, 1.15, 25):
        w = 2 * np.pi * t / p
        a, c = 2 * float((y * np.sin(w)).sum()) / m, 2 * float((y * np.cos(w)).sum()) / m
        A = float(np.hypot(a, c))
        if best is None or A > best[1]:
            best = (float(p), A, float(np.arctan2(c, a)))
    return best


def _win_fits(ty: list[np.ndarray], ridge: list[int | None], win: int) -> list[dict | None]:
    """Each window of the ridge (as _sway made them — `win` bars, half a window apart) fitted on its own period: {a, b (the
    window's first · end place in the roll, bars joined), P, A, ph} · None where no period stood. A short period (under 13 —
    검토 S8-15g §2-4 X30): its amplitude the middle of the window's bars fitted one by one (a period that shortens a few % over
    a window of hundreds of cycles slips out of phase and the window's one sine shrinks — each bar keeps it)."""
    off = np.r_[0, np.cumsum([len(t) for t in ty])].astype(int)
    out = []
    for j, i in enumerate(range(0, max(1, len(ty) - win + 1), max(1, win // 2))):
        lag = ridge[j] if j < len(ridge) else None
        f = _wave_fit(np.concatenate(ty[i:i + win]), lag) if lag else None
        if f is not None and f[0] < SHORT_P:
            ab = [g[1] for g in (_wave_fit(np.asarray(t, float), f[0]) for t in ty[i:i + win]) if g is not None]
            if ab:
                f = (f[0], max(f[1], float(np.median(ab))), f[2])
        out.append(None if f is None else {"a": int(off[i]), "b": int(off[min(i + win, len(ty))]), "P": round(f[0], 2), "A": round(f[1], 3), "ph": round(f[2], 4)})
    return out


def _unwind_fits(ty: list[np.ndarray], fits: list[dict | None], win: int) -> list[dict | None]:
    """S-2 for a roll whose period shortens (T12 unwind): windows of 2 bars (one bar apart), each started from the period of
    the nearest 4-bar window that stood — the amplitude only (said '어림' on the card)."""
    off = np.r_[0, np.cumsum([len(t) for t in ty])].astype(int)
    stood = [(int((f["a"] + f["b"]) // 2), f["P"]) for f in fits if f]
    out = []
    for i in range(0, max(1, len(ty) - 1)):
        mid = (off[i] + off[min(i + 2, len(ty))]) // 2
        P = min(stood, key=lambda q: abs(q[0] - mid))[1] if stood else None
        f = _wave_fit(np.concatenate(ty[i:i + 2]), P) if P else None
        out.append(None if f is None else {"a": int(off[i]), "b": int(off[min(i + 2, len(ty))]), "P": round(f[0], 2), "A": round(f[1], 3), "ph": round(f[2], 4)})
    return out


def _roll_ratio(rd: list[int | None]) -> float | None:
    p = [x for x in rd if x]
    if len(p) < 3:
        return None
    a, b = float(np.median(p[:max(1, len(p) // 3)])), float(np.median(p[-max(1, len(p) // 3):]))
    return b / a if a else 1.0


def _sway(rolls: list[dict], s: dict, cfg: dict) -> dict | None:
    """6.3 the meander: the CD shift's flow on the layers (each bar's start value kept, the growth inside the bar taken
    out), windows of a few bars → the period ridge; T12 fixed (the same period all along) / unwind (it shortens as the
    roll unwinds, 2π·r(s) ÷ the feed — shown as the ratio of the last to the first); amplitude per roll (T5).
    걸음 0 사행 셈 (U-210 · rc9): the period = the first positive lobe's top (S-1 · _period_top) · each window fitted on its
    own period (S-2 · _wave_fit) → the roll's amplitude = the median of its windows' A (it was the whole flow's standard
    deviation — jitter and growth mixed in) · a roll whose period shortens: 2-bar windows (`approx`). `windows`: per roll,
    per window {a, b, P, A, ph} (the card · P1 read them). NB the code keeps the growth inside the bar and takes the start
    off (S-4 — the other way round — waits behind its switch)."""
    if not all(r.get("layers") for r in rolls):
        return None
    win = cfg["sway"]["window_bars"]
    clean = SWAY_CLEAN
    amps, ridges, tys, fits, pars, shares_all = [], [], [], [], [], []
    floor = float(cfg["sway"].get("small_um", SMALL_UM))  # (U-211 ① · 검토 S8-15h §1: a roll's amplitude under this is 'small' — the setting)
    for r in rolls:
        L = r["layers"]
        ty, odds = [], []
        for b in L:
            v = np.asarray(b["v"], float)  # [L × cam × axis]
            y = np.nanmean(v[:, :4, 1], axis=1) if v.shape[1] >= 4 else np.nanmean(v[:, :, 1], axis=1)
            odd = np.asarray(b["odd"], bool)
            y = y - np.where(odd, np.nanmean(y[odd][:10]), np.nanmean(y[~odd][:10]))  # (the parity's own start: no sawtooth of odd / even)
            ty.append(y)
            odds.append(odd)
        per_win, fit, par, shr = _ridge(ty, odds, win, clean)
        pars.append(par)
        shares_all.append(shr)
        ridges.append(per_win)
        tys.append(ty)
        fits.append(fit)
    wins, approx, also, kinds = [], [], [], []

    def branch(ty_: list[np.ndarray], rd: list) -> tuple[list, bool]:
        f = _win_fits(ty_, rd, win)
        rr = _roll_ratio(rd)
        un = rr is not None and rr < 0.75
        if un:
            f2 = _unwind_fits(ty_, f, win)
            f = f2 if any(f2) else f
        if clean and sum(1 for w in f if w) < MIN_WINDOWS:  # (S8-15a §1 (가): one window is not a roll's meander — '창이 모자람')
            f = [None] * len(f)
        return f, un

    def med_a(f: list) -> float | None:
        A = [w["A"] for w in f if w]
        return float(np.median(A)) if A else None

    for k_, (ty, rd) in enumerate(zip(fits, ridges)):
        f, un = branch(ty, rd)
        kd, al = ("short" if clean else None), None
        if clean:  # (검토 S8-15h §3: the long branch apart — on the flow as it is; both standing: the larger amplitude is the roll's kind)
            rl = _ridge_long(tys[k_], win)
            fl, unl = branch(tys[k_], rl)
            a_s, a_l = med_a(f), med_a(fl)
            if a_l is not None and (a_s is None or a_l > a_s):
                if a_s is not None:
                    al = {"kind": "short", "period": round(float(np.median([w["P"] for w in f if w])), 1), "amp": round(a_s, 2)}
                f, un, kd = fl, unl, "long"
                ridges[k_] = rl
            elif a_l is not None:
                al = {"kind": "long", "period": round(float(np.median([w["P"] for w in fl if w])), 1), "amp": round(a_l, 2)}
        wins.append(f)
        approx.append(bool(un))
        also.append(al)
        kinds.append(kd)
        amps.append(med_a(f))
    need = MIN_WINDOWS if clean else 1
    stood = [sum(1 for p in rd if p) >= max(need, len(rd) // 2) and any(f) for rd, f in zip(ridges, wins)]
    big = [st and (not clean or (a is not None and a >= floor)) for st, a in zip(stood, amps)]  # (U-211 ①: a small roll does not count)
    small = [i for i, (st, b) in enumerate(zip(stood, big)) if st and not b]
    hits = sum(big)
    if hits < max(1, len(rolls) // 2 + (1 if len(rolls) > 1 else 0) - 1):
        if not clean:
            return None
        fP0 = [w["P"] for i in small for w in wins[i] if w]
        if small:  # (굳힘 2: 'there — small' on the tab and the card · not found · not on the map · no verdict)
            return {"key": "sway", "v": sway_v(), "note": "small", "small_rolls": len(small), "amp": round(float(np.median([amps[i] for i in small])), 2),
                    "period": round(float(np.median(fP0)), 1) if fP0 else None}
        # (굳힘 4 — S-6: the spectrum's peak under 2.1 layers with an amplitude ≥ the smallest effect in half a roll's windows)
        pr = [i for i, par in enumerate(pars) if par and sum(1 for a in par if a is not None and a >= s["min_effect_um"]) >= max(1, len(par) / 2)]
        if pr:
            pa = [a for i in pr for a in pars[i] if a is not None]
            return {"key": "sway", "v": sway_v(), "note": "parity", "parity_rolls": len(pr), "amp": round(float(np.median(pa)), 2)}
        return None
    if clean:  # (U-211 ①: the small rolls are not found rolls — their size left out of the rolls' sizes · counted in small_rolls)
        amps = [a if b else None for a, b in zip(amps, big)]
    facts, tests = {}, {}
    sh = _share([a for a in amps if a])
    facts.update(_size_fact(sh, cfg, len([a for a in amps if a])))
    tests["T5"] = "same" if facts.get("common") else "differs" if facts.get("differs") else None
    # T12: in each roll, the periods' change from the first windows to the last
    ratios = [x for x in (_roll_ratio(rd) for rd in ridges) if x is not None]
    if ratios:
        med = float(np.median(ratios))
        tests["T12"] = "fixed" if 0.85 <= med <= 1.18 else "unwind" if med < 0.75 else None
        if tests["T12"]:
            facts["period_" + tests["T12"]] = True
    periods = [x for rd in ridges for x in rd if x]
    bar_len = float(np.median([len(b["layer"]) for r in rolls for b in r["layers"]]))
    short_ok = clean and periods and float(np.median(periods)) < bar_len / 5  # (S-7: the bar-division filter only for a period ≥ the bar ÷ 5 — under it, chance)
    if periods and tests.get("T12") != "unwind" and not short_ok:  # a fixed period that divides the bar (locked to the bar's start) is a repeating shape inside the bars, not a meander
        q = bar_len / float(np.median(periods))
        if round(q) >= 1 and abs(q - round(q)) < 0.08:
            return None
    fP = [w["P"] for f in wins for w in f if w]
    med_p = float(np.median(fP)) if fP else None
    out = {"key": "sway", "v": sway_v(), "per_roll": amps, "share": sh, "facts": facts, "tests": tests, "period_layers": int(round(float(np.median(periods)))) if periods else None, "ridges": ridges,
           "period": round(med_p, 1) if med_p else None, "windows": wins, "approx": approx}
    if clean:  # (S-8 · S8-15h §3: the kind — of the found rolls, the most · per roll its kind and the other branch when it also stood)
        ks = [k_ for k_, b in zip(kinds, big) if b and k_]
        out["kind"] = max(set(ks), key=ks.count) if ks else (None if med_p is None else "short" if med_p < SHORT_P else "long")
        out["kinds"], out["also"] = kinds, also
        out["small_rolls"] = len(small)
        er = [r for r in (_end_ratio(f) for f in wins) if r is not None]
        out["end_ratio"] = round(float(np.median(er)), 2) if er else None  # (굳힘 3: the last window's period ÷ the first's (decimal) — on the card · no verdict)
        # (굳힘 3 · U-211 ②: a short period that shortens — the roll's one turn is 3 ~ 6 sheets: read the winding first · else the guide · roller)
        out["read"] = "unwind_roll" if out["kind"] == "short" and (tests.get("T12") == "unwind" or (out["end_ratio"] is not None and out["end_ratio"] < 0.85)) else "fixed"
    if clean:  # (판 2 다시 §9 · 검토 S8-15g §2-5: the material only — each window's spectrum share · per roll the period map's columns)
        for f, shr in zip(wins, shares_all):
            for w, sh_ in zip(f, shr):
                if w is not None:
                    w["share"] = sh_
        step = max(1, win // 2)
        out["pmap"] = {"rows": [round(float(x), 2) for x in np.geomspace(2.0, 400.0, PMAP_ROWS + 1)],
                       "cols": [[_pmap_col(np.concatenate(ft[i:i + win])) for i in range(0, max(1, len(ft) - win + 1), step)][:64] for ft in fits]}
    if SWAY_CARD:
        out.update(_sway_card(tys, ridges, win, wins, [t if k_ == 'long' else ft for t, ft, k_ in zip(tys, fits, kinds)] if clean else None))  # (S-4: the flow drawn as it is · the wave folded from the flow its branch was fitted on)
    return out


SWAY_CARD = True  # 걸음 0 S7 사행 §B-1 (switch swayCard): the card's pieces from the flow _sway already made — off → not sent


def _sway_card(tys: list[list[np.ndarray]], ridges: list[list[int | None]], win: int, wins: list[list[dict | None]] | None = None,
               fold: list[list[np.ndarray]] | None = None) -> dict:
    """Per roll, from its CD flow (the bars joined, as _sway made it): `flow` = the flow cut to ≤ 1,500 bins' medians
    {x: the layer's place in the roll (bars joined, from 0) · y µm} · `ridge_x` = each window's middle place (as `ridges`)
    · `wave` = the flow folded on the roll's period (the median of its windows' periods; the slow drift over one period
    taken out first) — 24 phase bins' median · 25 · 75 % — turned so its top sits at 90° · `pp` = the wave's top − bottom
    · `starts` = each bar's first place (main.py turns the places into the matrix's cumulative layers). No period → wave ·
    pp None (the flow is still sent — no wave shows).
    걸음 0 사행 셈 S-2: the wave folded per WINDOW on its own period and phase (its top at 90°) · the windows pooled → the 24
    bins' median · 25 · 75 % · `pp` = 2 × the roll's amplitude (the median of the windows' A) · wave.period = the windows'
    median period (decimal). (One integer period over the whole roll wiped the wave out: true ±5 → 0.3 ~ 1.2.)"""
    flow, rx, waves, pps, starts = [], [], [], [], []
    for ty, rd in zip(tys, ridges):
        lens = [len(t) for t in ty]
        off = np.r_[0, np.cumsum(lens)].astype(int)
        y = np.concatenate(ty) if ty else np.zeros(0)
        n = len(y)
        k = max(1, -(-n // 1500))
        pts = []
        for a in range(0, n, k):
            seg = y[a:a + k]
            if np.isfinite(seg).any():
                pts.append({"x": int(a + len(seg) // 2), "y": round(float(np.nanmedian(seg)), 2)})
        flow.append(pts)
        starts.append(off[:-1].tolist())
        step = max(1, win // 2)
        rx.append([int((off[i] + off[min(i + win, len(ty))]) // 2) for i in range(0, max(1, len(ty) - win + 1), step)][:len(rd)])
        yf = np.concatenate(fold[len(waves)]) if fold is not None and fold[len(waves)] else y  # (swayClean: the fit's flow)
        fw = [w for w in (wins[len(waves)] if wins is not None else _win_fits(ty, rd, win)) if w]
        if not fw:
            waves.append(None); pps.append(None); continue
        bins: list[list[float]] = [[] for _ in range(24)]
        for w in fw:
            seg = yf[w["a"]:w["b"]]
            t = np.flatnonzero(np.isfinite(seg))
            if len(t) < 8:
                continue
            d = seg[t] - np.polyval(np.polyfit(t, seg[t], 1), t)
            ph = np.rint(((2 * np.pi * t / w["P"] + w["ph"]) % (2 * np.pi)) / (2 * np.pi) * 24).astype(int) % 24  # (bins centred on 0°, 15°, … — a sine's top in bin 6 = 90°)
            for k in range(24):
                bins[k].extend(d[ph == k].tolist())
        med = [float(np.median(v)) if v else None for v in bins]
        if all(m is None for m in med):
            waves.append(None); pps.append(None); continue
        rnd = lambda a: [None if x is None else round(float(x), 2) for x in a]  # noqa: E731
        waves.append({"period": round(float(np.median([w["P"] for w in fw])), 1), "med": rnd(med),
                      "q25": rnd([float(np.percentile(v, 25)) if v else None for v in bins]), "q75": rnd([float(np.percentile(v, 75)) if v else None for v in bins])})
        pps.append(round(2 * float(np.median([w["A"] for w in fw])), 2))
    return {"flow": flow, "ridge_x": rx, "wave": waves, "pp": pps, "starts": starts}


def _rel_matrix(rolls: list[dict], s: dict) -> np.ndarray | None:
    """6.4 one camera against the others: its moves against the mean of the other three (per axis — the sheet moves all
    four together) through the origin; −1 = its axis flipped (M1). The moves that stand clear of the jitter: each bar's
    growth E and the start values' step from bar to bar (the trace's bin-to-bin steps are mostly jitter — the slope
    would shrink towards 0)."""
    pts = []
    for r in rolls:
        bars = _bars(r["feat"])
        if len(bars) < 3:
            continue
        E, D = _arr(bars, "E"), _arr(bars, "D")
        pts.append(np.concatenate([E, np.diff(D, axis=0)], axis=0))  # [moves × signal]
    if not pts:
        return None
    P = np.concatenate(pts)
    rel = np.full((4, 2), np.nan)
    for c in range(4):
        for ax in range(2):
            sig = P[:, ax * 4:(ax + 1) * 4]
            x, y = np.median(np.delete(sig, c, axis=1), axis=1), sig[:, c]  # (the median: one flipped camera does not pull the others' reference)
            ok = np.isfinite(x) & np.isfinite(y)
            if ok.sum() > 10 and (x[ok] ** 2).sum() > 0 and float(np.sqrt((x[ok] ** 2).mean())) >= 0.5 * s["min_effect_um"]:
                rel[c, ax] = float((x[ok] * y[ok]).sum() / (x[ok] ** 2).sum())
    return rel


# (NOTE_1204b §2 · W-1 · U-191 당김 · switch camGrid: camera × camera correlation per axis — the same moves as _rel_matrix; shown only)
CAM_GRID = True


def _pair_corr(rolls: list[dict]) -> list | None:
    """[X 4×4, Y 4×4] Pearson correlation of the four cameras' moves (each bar's growth E and the start values' step) —
    a flipped camera's row and column come out negative. None when too few moves; a pair without spread: None."""
    pts = []
    for r in rolls:
        bars = _bars(r["feat"])
        if len(bars) >= 3:
            E, D = _arr(bars, "E"), _arr(bars, "D")
            pts.append(np.concatenate([E, np.diff(D, axis=0)], axis=0))
    if not pts:
        return None
    P = np.concatenate(pts)
    out = []
    for ax in range(2):
        sig = P[:, ax * 4:(ax + 1) * 4]
        ok = np.all(np.isfinite(sig), axis=1)
        if ok.sum() <= 10:
            return None
        with np.errstate(invalid="ignore", divide="ignore"):
            c = np.corrcoef(sig[ok].T)
        out.append([[None if not np.isfinite(v) else round(float(v), 2) for v in row] for row in c])
    return out


def _rel_roll(feat: dict, s: dict, cfg: dict) -> tuple[np.ndarray, np.ndarray] | None:
    """RC7 6-1 · 6-2: one roll's relation (as _rel_matrix) and whether each camera · axis can be read there — the others'
    moves (RMS) at least read_k × this camera's layer jitter, and above the smallest effect (a direction read in the
    noise is no direction: "검출이 믿기 어려우면 결론에 넣지 않는다")."""
    bars = _bars(feat)
    if len(bars) < 3:
        return None
    E, D = _arr(bars, "E"), _arr(bars, "D")
    P = np.concatenate([E, np.diff(D, axis=0)], axis=0)
    jit = np.nanmedian(_arr(bars, "sigma"), axis=0)  # [8] the layer jitter per signal
    rel, ok, se = np.full((4, 2), np.nan), np.zeros((4, 2), bool), np.full((4, 2), np.inf)
    for c in range(4):
        for ax in range(2):
            sig = P[:, ax * 4:(ax + 1) * 4]
            x, y = np.median(np.delete(sig, c, axis=1), axis=1), sig[:, c]
            m = np.isfinite(x) & np.isfinite(y)
            if m.sum() < 5 or (x[m] ** 2).sum() <= 0:
                continue
            rel[c, ax] = float((x[m] * y[m]).sum() / (x[m] ** 2).sum())
            res = y[m] - rel[c, ax] * x[m]  # (검토 R4-1: the slope's standard error — few points, a scattered camera)
            se[c, ax] = float(np.sqrt((res ** 2).sum() / max(1, m.sum() - 1)) / np.sqrt((x[m] ** 2).sum()))
            move = float(np.sqrt((x[m] ** 2).mean()))
            ok[c, ax] = move >= 0.5 * s["min_effect_um"] and move >= cfg["camera"].get("read_k", 1.0) / SIGMA_R * float(jit[ax * 4 + c] if np.isfinite(jit[ax * 4 + c]) else np.inf)  # (U-194: read_k ÷ R — the same cameras readable)
    return rel, ok, se


def _cam_reads(rolls: list[dict], s: dict, cfg: dict) -> dict:
    """RC7 6-1: a flipped or swapped axis is the camera's own — it must show in every roll of the equipment where it can be
    read. → {flips (kept), one_roll, unreadable [{roll, camera, axis, why}], per_roll [{roll, flipped [names]}]}."""
    names = (rolls[0]["feat"].get("channels") if rolls else None) or ["FP1", "FP2", "FP3", "FP4"]
    per = [(r["roll"], rr) for r in rolls if (rr := _rel_roll(r["feat"], s, cfg)) is not None]
    k_se = cfg["camera"].get("flip_se", 2.0)
    def flipped(rel: np.ndarray, ok: np.ndarray, se: np.ndarray) -> set[tuple[int, int]]:  # (opposite beyond k_se × its standard error too — 검토 R4-1)
        f = {(c, ax) for c in range(4) for ax in range(2) if ok[c, ax] and rel[c, ax] + k_se * se[c, ax] <= cfg["camera"]["flip"]}
        return {(c, ax) for c, ax in f if sum(1 for _, a2 in f if a2 == ax) == 1}  # (one camera against three: two flipped on one axis is a shape)
    fl = [flipped(*rr) for _, rr in per]
    keep, unread = [], []
    for c, ax in sorted(set().union(*fl) if fl else set()):
        readable = [i for i, (_, (rel, ok, _se)) in enumerate(per) if ok[c, ax]]
        hit = [i for i in readable if (c, ax) in fl[i]]
        if len(per) == 1 or (len(readable) >= 2 and len(hit) == len(readable)):
            keep.append((c, ax))
        else:  # (only in some rolls: no camera's property — those rolls' reading is taken as the jitter's)
            other = [i for i in readable if i not in hit]
            why = ("흔들림이 커서 방향을 읽을 수 없음 — 같은 설비의 다른 롤에서는 그렇지 않음" if other  # (검토 R4-2: the others read and not opposite,
                   else "이 롤에서만 읽을 수 있어 확인하지 못함 — 같은 설비의 롤을 더 넣으면 확인할 수 있음")  # or the others could not be read)
            unread += [{"roll": per[i][0], "camera": names[c], "axis": "XY"[ax], "why": why, **({} if other else {"needs": "D1"})} for i in hit]
    for i, (roll, (rel, ok, se)) in enumerate(per):
        unread += [{"roll": roll, "camera": names[c], "axis": "XY"[ax], "why": "움직임이 이 카메라의 층별 흔들림보다 작아 방향을 읽을 수 없음"}
                   for c in range(4) for ax in range(2) if np.isfinite(rel[c, ax]) and not ok[c, ax] and rel[c, ax] <= cfg["camera"]["flip"]]
        unread += [{"roll": roll, "camera": names[c], "axis": "XY"[ax], "why": "반대로 보이나 기울기가 흔들려(표준오차) 방향을 읽을 수 없음"}
                   for c in range(4) for ax in range(2) if ok[c, ax] and rel[c, ax] <= cfg["camera"]["flip"] < rel[c, ax] + k_se * se[c, ax]]
    return {"flips": keep, "one_roll": len(per) == 1, "unreadable": unread, "names": names,
            "per_roll": [{"roll": roll, "flipped": [f"{names[c]} {'XY'[ax]}" for c, ax in sorted(f)]} for (roll, _), f in zip(per, fl, strict=True)]}


CORNERS = (("TL", "왼쪽 위"), ("BL", "왼쪽 아래"), ("TR", "오른쪽 위"), ("BR", "오른쪽 아래"))  # (the channels' order — heavy.py)


def _arrows(rolls: list[dict]) -> list[dict]:
    """RC7 6-4: per camera and axis, its mean move per bar (growth and start steps, µm) and the move the other three say
    it should have had (their median) — the figure's solid and dashed arrows."""
    xs: list[list[float]] = [[[], []] for _ in range(4)]  # type: ignore[misc]
    ys: list[list[float]] = [[[], []] for _ in range(4)]  # type: ignore[misc]
    for r in rolls:
        bars = _bars(r["feat"])
        if len(bars) < 3:
            continue
        P = np.concatenate([_arr(bars, "E"), np.diff(_arr(bars, "D"), axis=0)], axis=0)
        for c in range(4):
            for ax in range(2):
                sig = P[:, ax * 4:(ax + 1) * 4]
                xs[c][ax] += list(np.median(np.delete(sig, c, axis=1), axis=1))
                ys[c][ax] += list(sig[:, c])
    m = lambda a: round(float(np.nanmean(a)), 2) if len(a) and np.isfinite(np.nanmean(a)) else None  # noqa: E731
    return [{"corner": CORNERS[c][0], "actual": [m(ys[c][0]), m(ys[c][1])], "expected": [m(xs[c][0]), m(xs[c][1])]} for c in range(4)]


def _cam_turns(rolls: list[dict], s: dict, cfg: dict) -> dict:
    """U-196: the cameras' installation — turned 90 · 180 · 270° (both axes) over a stretch of rolls · mirrors apart (camturn)."""
    from . import camturn
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        return camturn.judge(rolls, s, cfg["camera"], _bars, _arr)


def _turn_say(t: dict, names: list[str]) -> str:
    c = t["c"]
    head = f"카메라 {names[c]} · {CORNERS[c][1]} — {t['turn']}° 돌아가 설치"
    when = f"({t['since']} 의 롤부터 · 롤 {len(t['rolls'])} 개)" + (f" · {t['until']} 의 롤부터 바름" if t.get("until") else "")
    return f"{head}{when}"


def _turn_on() -> bool:
    from . import camturn
    return camturn.CAM_TURN


def _turn_lines(jt: dict) -> dict:
    """U-196 — the camera tab's lines: turned (as the family) · mirror (회전 아님) · one axis read (가를 수 없음) · changing."""
    names = jt["names"]
    say_m = lambda m: f"{m['camera']} — " + {"mirror_x": "X 만 반대 · Y 는 같음", "mirror_y": "Y 만 반대 · X 는 같음", "swap": "X 와 Y 가 바뀜",  # noqa: E731
                                              "swap_neg": "X 와 Y 가 바뀌고 둘 다 반대"}[m["state"]] + " — 회전 설치로는 나올 수 없음(영상의 반전 설정 또는 그 축의 실제 모양)"
    say_a = lambda a: f"{a['camera']} — " + {"x_opp": "X 가 반대 — 180° 인지는 Y 를 읽을 수 없어 가를 수 없음", "y_opp": "Y 가 반대 — 180° 인지는 X 를 읽을 수 없어 가를 수 없음",  # noqa: E731
                                              "g90": "90° 꼴 — 한 축만 읽혀 가를 수 없음", "g270": "270° 꼴 — 한 축만 읽혀 가를 수 없음"}[a["group"]]
    return {"turn": [{**t, "say": _turn_say(t, names)} for t in jt["turn"]],
            "mirror": [{**m, "say": say_m(m)} for m in jt["mirror"]],
            "onlyAxis": [{**a, "say": say_a(a)} for a in jt["only_axis"]],
            "wobble": [{**w, "say": f"{w['camera']} — 방향이 롤마다 바뀜({w['changes']} 번) — 회전 설치로 보기 어려움 · 흔들림이나 실제 모양일 수 있음"} for w in jt["wobble"]],
            "per_roll": jt["per_roll"], "ref": jt["ref"]}


def _cam_relation(rolls: list[dict], s: dict, cfg: dict) -> dict | None:
    from . import camturn
    if camturn.CAM_TURN:  # (U-196: cam_flip = a turned installation only — a mirror or one axis alone is the camera tab's line)
        jt = _cam_turns(rolls, s, cfg)
        if not jt["turn"]:
            return None
        names = jt["names"]
        rel = _rel_matrix(rolls, s)
        hit = {}
        for t in jt["turn"]:
            for r in t["rolls"]:
                hit.setdefault(r, []).extend([f"{names[t['c']]} X", f"{names[t['c']]} Y"])
        out = {"key": "cam_flip", "per_roll": [], "share": {"share": None},
               "facts": {"cam_flip": True, "turn": [{k: t[k] for k in ("camera", "turn", "since", "until")} for t in jt["turn"]]},
               "tests": {"relation": sorted({f"{names[t['c']]} {ax}" for t in jt["turn"] for ax in "XY"}),
                         "rolls": [{"roll": x["roll"], "flipped": sorted(set(hit.get(x["roll"], [])))} for x in jt["per_roll"]],
                         "turn": jt["turn"], "mirror": jt["mirror"], "onlyAxis": jt["only_axis"], "wobble": jt["wobble"], "ref": jt["ref"],
                         "states": jt["per_roll"]},  # (U-196 걸음 3: the card's band — each roll's state of every camera)
               "relation": np.round(rel, 2).tolist() if rel is not None else None}
        if CAM_GRID:
            out["pairs"] = _pair_corr(rolls)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            out["arrows"] = [{**a, "camera": names[c]} for c, a in enumerate(_arrows(rolls))]
        out["say"] = [_turn_say(t, names) for t in jt["turn"]]
        thin = min(jt["turn"], key=lambda t: len(t["rolls"]))
        if len(thin["rolls"]) < 3:  # (검토 S7-140 §2: under three rolls read — said before the verdict, the probability kept beside it)
            out["check_first"] = f"확인 필요 — 읽힌 롤 {len(thin['rolls'])} / {thin.get('of', len(thin['rolls']))}"
        if any(t["one_roll"] for t in jt["turn"]):
            out["needs"] = ["D1"]
            out["note"] = "롤 1개에서만 본 것 — 같은 설비의 롤을 더 넣으면 카메라의 설치인지 확인할 수 있음"
        return out
    rd = _cam_reads(rolls, s, cfg)
    if not rd["flips"]:
        return None
    rel = _rel_matrix(rolls, s)
    out = {"key": "cam_flip", "per_roll": [], "share": {"share": None}, "facts": {"cam_flip": True},
           "tests": {"relation": [f"{rd['names'][c]} {'XY'[ax]}" for c, ax in rd["flips"]], "rolls": rd["per_roll"]},
           "relation": np.round(rel, 2).tolist() if rel is not None else None}
    if CAM_GRID:
        out["pairs"] = _pair_corr(rolls)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        out["arrows"] = [{**a, "camera": rd["names"][c]} for c, a in enumerate(_arrows(rolls))]
    sign = lambda v: "+" if (v or 0) >= 0 else "−"  # noqa: E731
    out["say"] = [f"{rd['names'][c]} · {CORNERS[c][1]} ({CORNERS[c][0]}) 가 {'MD' if ax == 0 else 'CD'} 로 {sign(out['arrows'][c]['actual'][ax])} 쪽으로 움직였는데, "
                  f"다른 셋으로 보면 {sign(out['arrows'][c]['expected'][ax])} 쪽이어야 함" for c, ax in rd["flips"]]  # (RC7 6-4: one sentence)
    if rd["one_roll"]:  # (6-1: one roll cannot tell a camera's property — ask for more rolls of the equipment)
        out["needs"] = ["D1"]
        out["note"] = "롤 1개에서만 본 것 — 같은 설비의 롤을 더 넣으면 카메라의 성질인지 확인할 수 있음"
    return out


def _noise_ratio(rs: list[dict]) -> np.ndarray | None:
    """a camera's own jitter ÷ the cameras' median (per camera, X and Y averaged; the median over bars)."""
    sig = [_arr(_bars(r["feat"]), "sigma") for r in rs if _bars(r["feat"])]
    if not sig:
        return None
    S = np.nanmedian(np.concatenate(sig), axis=0)
    per = np.array([np.nanmean([S[c], S[c + 4]]) for c in range(4)])
    med = np.nanmedian(per)
    if not np.isfinite(med) or med == 0:  # (review S7-84b §2: the cameras' jitter all empty or 0 — no ratio, not NaN ÷ 0)
        return None
    return per / med


def _cam_noise(rolls: list[dict], s: dict, cfg: dict) -> dict | None:
    """6.4 T15 a camera's own jitter against the others' (per signal, the median over bars), per model: every model →
    the camera (M6); one model → the mark's print (R10)."""
    ratio = _noise_ratio
    allr = ratio(rolls)
    if allr is None:
        return None
    lim = cfg["camera"]["noise_ratio"] * 0.75
    models = sorted({r.get("model") for r in rolls if r.get("model")})
    by = {m: ratio([r for r in rolls if r.get("model") == m]) for m in models} if len(models) >= 2 else {}
    top = int(np.nanargmax(allr))
    # RC7 6-3: per roll too — the same camera in every roll of the equipment → its mount (equipment side), in some rolls
    # only → those rolls' pattern (roll side; pooled, one loud roll is diluted below the limit); a roll whose own ratio
    # cannot be computed does not count
    per = [(r["roll"], ratio([r])) for r in rolls] if len(rolls) >= 2 else []
    per = [(roll, v) for roll, v in per if v is not None and np.all(np.isfinite(v))]
    if allr[top] < lim and per:
        top = int(np.argmax(np.max([v for _, v in per], axis=0)))
    loud = [roll for roll, v in per if v[top] >= lim]
    hi = [m for m, v in by.items() if v is not None and v[top] >= lim]
    if allr[top] < lim and not hi and not loud:
        return None
    facts = {"cam_noise": True}
    if by:
        facts["noise_all_models" if len(hi) == len(models) else "noise_by_model"] = True
    if len(per) >= 2 and loud:
        facts["noise_all_rolls" if len(loud) == len(per) else "noise_some_rolls"] = True
    return {"key": "cam_noise", "per_roll": [], "share": {"share": None}, "facts": facts, "tests": {"T15": top, "models": hi, "rolls": loud, "of_rolls": len(per)}, "ratio": np.round(allr, 2).tolist()}


def _cam_step(rolls: list[dict], s: dict, cfg: dict) -> dict | None:
    """6.5 one camera's start value jumps at a roll boundary (against the other cameras of its axis): stays (M7) or comes
    back (M4)."""
    if len(rolls) < 4:
        return None
    firsts = np.array([np.nanmedian(_arr(_bars(r["feat"]), "D"), axis=0) for r in rolls])  # [roll × signal]
    for j in range(8):
        others = np.delete(firsts[:, (j // 4) * 4:(j // 4) * 4 + 4], j % 4, axis=1).mean(axis=1)
        y = firsts[:, j] - others
        cp = change_point(y, 2, 3.0)
        if cp and abs(cp["size"]) >= s["min_effect_um"]:
            ax = (j // 4) * 4  # one camera moved, its axis' others stayed: its step against theirs at the same roll boundary
            others_ = [abs(float(np.nanmean(firsts[cp["at"]:, ax + c]) - np.nanmean(firsts[:cp["at"], ax + c]))) for c in range(4) if ax + c != j]
            mine = abs(float(np.nanmean(firsts[cp["at"]:, j]) - np.nanmean(firsts[:cp["at"], j])))
            if others_ and mine < cfg["camera"].get("step_alone", 2.5) * max(others_):
                continue
            after = y[cp["at"]:]
            stays = bool(np.all(np.abs(after - cp["after"]) < 0.5 * abs(cp["size"])))
            return {"key": "cam_step", "per_roll": [], "share": {"share": None}, "facts": {"cam_step": True, "step_stays" if stays else "step_returns": True},
                    "tests": {"step": {"signal": j, "at_roll": cp["at"]}}, "series": np.round(y, 3).tolist()}
    return None


def _jig(rolls: list[dict], s: dict, cfg: dict) -> dict | None:
    """6.8 T16: the start values against the bar number — do they repeat every n bars (the carriers / jigs)?"""
    found = []
    for r in rolls:
        bars = _bars(r["feat"])
        if len(bars) < 12:
            continue
        D = bar_modes(r["feat"], bars)["D"]
        best = None
        for m in ("Tx", "Ty", "Sx", "Sy"):
            y = np.asarray(D[m], float)
            y = y - np.polyval(np.polyfit(np.arange(len(y)), y, 1), np.arange(len(y)))
            if np.nanstd(y) < 0.3 * s["min_effect_um"]:
                continue
            lag, h = _period(y, 2, 8)
            if lag and h >= 0.5 and (best is None or h > best[1]):
                # a carrier's repeat is flat inside the bars; a meander moves inside them as much as between them
                inside = np.nanmedian([np.nanstd(np.asarray(b["f"]["trace"], float)[[k for k in range(8) if (m in ("Tx", "Sx")) == (k < 4)]].mean(axis=0))
                                       for b in bars if b["f"].get("trace") is not None])
                if inside < 0.5 * float(np.nanstd(y)):
                    best = (lag, h)
        found.append(best[0] if best else None)
    p = [x for x in found if x]
    if not p or len(p) < max(1, len(found) // 2):
        return None
    lag = max(set(p), key=p.count)
    if p.count(lag) < max(1, math.ceil(2 * len(found) / 3)):  # (the same lag in most rolls — a meander of 3.4 bars gives 3 or 4)
        return None
    return {"key": "jig", "per_roll": found, "share": {"share": None}, "facts": {"jig_period": True}, "tests": {"T16": lag}}


# ---------------------------------------------------------------- the verdict per family
def _level(rolls: list[dict], cfg: dict) -> int:
    n = sum(1 for r in rolls if r["analysis"].get("enough"))
    if n < cfg["level"]["rolls_compare"]:
        return 1
    return 3 if len({r.get("model") for r in rolls if r.get("model")}) >= 2 else 2


def _score(fam: dict, level: int) -> list[dict]:
    from .prob import clip
    out = []
    for h in FAM[fam["key"]][1]:
        side, sup, opp = RULES[h]
        pts: dict[str, int] = {}
        why_s, why_o = [], []
        for f in sup:
            if fam["facts"].get(f):
                p = 2 if BUNDLE[f] == "여러 롤" else 1
                if abs(p) > abs(pts.get(BUNDLE[f], 0)):
                    pts[BUNDLE[f]] = p
                why_s.append(SAY[f])
        for f in opp:
            if fam["facts"].get(f):
                pts[BUNDLE[f]] = -2
                why_o.append(SAY[f])
        known = {BUNDLE[f] for f, v in fam["facts"].items() if v is not None and f in BUNDLE}
        unknown = sorted({BUNDLE[f] for f in sup + opp} - known)  # (a bundle is known when any of its facts is)
        from ..rolltrend.hypotheses import H as HYP
        out.append({"id": h, "side": side, "score": clip(sum(pts.values()), level), "bundles": pts, "support": why_s, "oppose": why_o, "unknown": unknown,
                    "check": HYP[h][4] if h in HYP else None})
    return out


def stair_of(c: dict, cands: list[dict], prior: dict) -> dict:
    """7단계 차례 4 걸음 1b (검토 S7-45 §1 · PRECHECK_7 F-14): the 근거 풀이's steps in the answer (the screen counted them with
    its own copy of the priors): the start = the side's prior ÷ that side's candidates · then each bundle's points × 2^points."""
    n = sum(1 for x in cands if x["side"] == c["side"]) or 1
    w = prior[c["side"]] / n
    out = {"prior": prior[c["side"]], "n": n, "w0": w, "steps": []}
    for b, pts in c.get("bundles", {}).items():
        w *= 2.0 ** pts
        out["steps"].append([b, pts, w])
    return out


def tab_marks(d: dict) -> dict:
    """1b: which evidence tab has something for these rolls (✔) — the screen's rule, in the answer."""
    has = {f["key"] for f in d["families"]}
    return {"eq_roll": d["level"] >= 2, "position": bool(has & {"settle", "radius"}), "sway": "sway" in has,
            "camera": bool(has & {"cam_flip", "cam_noise", "cam_step"}), "timeline": len(d["rolls"]) >= 2, "restart": "settle" in has, "jig": "jig" in has}


def verdict_of(cands: list[dict], level: int, cfg: dict, n_rolls: int = 99, why: str | None = None) -> dict:
    """n_rolls: the rolls with enough bars — 3 ~ 4 (rolls_compare … rolls_judge − 1) give a tendency only (검토 R6-1:
    capped at level.cap_trend, "… 쪽으로 기움 — 롤 5개면 판정")."""
    if not cands:
        return {"verdict": "사전에 맞는 후보가 없음", "sides": {}, "other": "90 % 이상"}
    lv = cfg["level"]
    trend = level >= 2 and n_rolls < lv["rolls_judge"]
    res = probability(cands, level, prior=cfg["prior"], cap=lv.get("cap_trend", 0.70) if trend else None)
    for c in cands:
        p = res["p"][c["id"]]
        st = strength(p)
        c.update(p=p, pct=pct(p), range=[pct(x) for x in res["range"][c["id"]]], strength="보통" if level == 1 and st == "강함" else st, lean=res["leans"].get(c["id"]))
        c["stair"] = stair_of(c, cands, cfg["prior"])
        c["range_p"] = list(res["range"][c["id"]])  # (차례 5 걸음 2 — the range as numbers: the Sankey's whiskers)
    cands.sort(key=lambda c: -c["p"])
    side, sr = res["side"], res["side_range"]
    v = cfg["verdict"]
    if level <= 1:
        word = short_of(n_rolls, why) if n_rolls < 1 else f"가를 수 없음 (롤 {n_rolls}개)" if n_rolls < 99 else "가를 수 없음 (롤 3개 미만)"
    elif side.get("equip", 0) >= v["side"] and sr.get("equip", [0])[0] >= v["side_low"]:
        word = f"설비 쪽으로 기움 — 롤 {lv['rolls_judge']}개면 판정" if trend else "설비 쪽 가능성이 높음"
    elif side.get("roll", 0) >= v["side"] and sr.get("roll", [0])[0] >= v["side_low"]:
        word = f"롤 쪽으로 기움 — 롤 {lv['rolls_judge']}개면 판정" if trend else "롤 쪽 가능성이 높음"
    elif side.get("camera", 0) >= v["camera"]:
        word = "측정(카메라)일 가능성 — 실제 변형이 아닐 수 있음"
    elif res["other"] >= v["other"]:
        word = "사전에 맞는 후보가 없음"
    else:
        word = "가를 수 없음"
    return {"verdict": word, "sides": {k: {"p": x, "pct": pct(x), "range": [pct(y) for y in sr.get(k, [x, x])]} for k, x in side.items()},
            "other": pct(res["other"]), "undecided": pct(res["undecided"]) if res["undecided"] >= 0.05 else None,
            # (차례 5 걸음 2: the same shares as numbers — the words above stay as they were; Σ sides.p + p_other + p_undecided = 1)
            "p_other": res["other"], "p_undecided": res["undecided"]}


def analyze(rolls: list[dict], s: dict, cfg: dict | None = None, records: list[dict] | None = None, n_history: int = 0) -> dict:
    """rolls: [{roll, model, feat, analysis, layers?}] (time order) → {level, families [...], found, none, unexplained}.
    records: the equipment record table (D8), n_history: the roll history lines given (D7 · D14) — RC6 검토 R6-2 · R6-5:
    a record between the two rolls of a camera's step supports M7; either raises the evidence level to 4 (정지 · 이력)."""
    cfg = cfg or settings()
    level = _level(rolls, cfg)
    if level >= 2 and (records or n_history):
        level = 4
    n_ok = sum(1 for r in rolls if r["analysis"].get("enough"))  # (the rolls a verdict stands on — 5 for one, 3 ~ 4 a tendency)
    short_why = next((r["analysis"].get("why") for r in rolls if not r["analysis"].get("enough") and r["analysis"].get("why")), None)
    fams, notes = [], {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        for fn in (_settle, _radius, _sway, _cam_relation, _cam_noise, _cam_step, _jig):
            # (review S7-84b §1: the start value's jump is read over the rolls that have bars — the others left out, said)
            rs, idx = _usable_rolls(rolls) if fn is _cam_step else _layered_rolls(rolls) if fn is _sway else (rolls, list(range(len(rolls))))
            try:
                f = fn(rs, s, cfg)
            except Exception:  # noqa: BLE001 — one tab's measurement failing never stops the others
                f = None
            if f and f.get("key") == "sway" and f.get("note") in ("small", "parity"):  # (사행 §8 굳힘 2 · 4: 'small' · 'parity' — said on the sway tab, not a family · not found · no verdict)
                notes[f["key"]] = f
                continue
            if f:
                if f["key"] == "cam_step" and records:  # (the step's two rolls: a maintenance or camera record between their starts)
                    at = f["tests"]["step"]["at_roll"]
                    t = [(_bars(r["feat"])[0].get("t0") or "") if _bars(r["feat"]) else "" for r in rs]
                    if 0 < at < len(t) and t[at - 1] and t[at] and any(x.get("kind") in ("maintenance", "camera") and t[at - 1] <= str(x.get("at", "")) <= t[at] for x in records):
                        f["facts"]["record_at_step"] = True
                left = [r["roll"] for i, r in enumerate(rolls) if i not in idx]
                if f["key"] == "cam_step" and left:  # (the place back on the given rolls · the ones left out)
                    f["tests"]["step"]["at_roll"] = idx[f["tests"]["step"]["at_roll"]]
                    f["tests"]["step"]["left_out"] = left
                if f["key"] == "sway" and left:  # (per roll again on the given rolls — a left-out roll: none)
                    at = dict(zip(idx, range(len(idx)), strict=True))
                    f["per_roll"] = [f["per_roll"][at[i]] if i in at else None for i in range(len(rolls))]
                    f["ridges"] = [f["ridges"][at[i]] if i in at else [] for i in range(len(rolls))]
                    for k, e in (("flow", []), ("ridge_x", []), ("wave", None), ("pp", None), ("starts", []), ("windows", []), ("approx", False)):  # (§B-1 card pieces — the same places)
                        if k in f:
                            f[k] = [f[k][at[i]] if i in at else e for i in range(len(rolls))]
                    if f.get("pmap"):
                        f["pmap"]["cols"] = [f["pmap"]["cols"][at[i]] if i in at else [] for i in range(len(rolls))]
                    f["left_out"] = left
                cands = _score(f, level)
                f.update(title=FAM[f["key"]][0], candidates=cands, **verdict_of(cands, level, cfg, n_ok, short_why))
                if f["tests"].get("step", {}).get("left_out"):
                    f["note"] = f"쓸 bar 가 없는 롤 {len(f['tests']['step']['left_out'])}개는 빼고 봄"
                if f.get("left_out") and f["key"] == "sway":
                    f["note"] = f"층 자료가 없는 롤 {len(f['left_out'])}개는 빼고 봄"
                fams.append(f)
    flip = next((f for f in fams if f["key"] == "cam_flip"), None)
    if flip:  # (6.4 the camera first: one camera moving against the others makes the other phenomena of its axis — they wait)
        axes = {name.split()[-1].lower() for name in flip["tests"].get("relation", [])}
        turned = {r for t in flip["tests"].get("turn") or [] for r in t["rolls"]}  # (U-196: the turned stretch's rolls only)
        most = not flip["tests"].get("turn") or len(turned) * 2 >= len(rolls)
        for f in fams:
            if f is not flip and (f.get("mode") or "ty")[-1].lower() in axes:
                if most:
                    f.update(verdict="카메라 확인이 먼저 — 돌아간 카메라가 만든 모양일 수 있음", after_camera=True)
                else:  # (the stretch is a few of the rolls — the family stands; those rolls said)
                    f["note"] = ((f.get("note") + " · ") if f.get("note") else "") + f"카메라가 돌아간 롤 {len(turned)} 개가 들어 있음 — 그 롤은 카메라 확인이 먼저"
    found = sorted({x["id"] for r in rolls for x in r["analysis"].get("findings", []) if x.get("show", True)})
    real = [x for x in found if x != "C7"]  # (C7: the bars' layer counts differ — not a phenomenon)
    something = bool(real) or any((r["analysis"].get("wording") or {}).get("kind") not in (None, "none") for r in rolls)
    def camera() -> dict:  # (6.4 the camera tab's tables — also when no camera phenomenon was found)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            rel, nz = _rel_matrix(rolls, s), _noise_ratio(rolls)
            starts = [np.nanmedian(_arr(_bars(r["feat"]), "D"), axis=0) if _bars(r["feat"]) else np.full(8, np.nan) for r in rolls]
            off = [(st - np.concatenate([np.repeat(np.nanmean(st[:4]), 4), np.repeat(np.nanmean(st[4:]), 4)])) for st in starts]
            rd = _cam_reads(rolls, s, cfg)
        clean = lambda a: [[None if not np.isfinite(v) else round(float(v), 2) for v in row] for row in np.atleast_2d(a)]  # noqa: E731
        return {"channels": (rolls[0]["feat"].get("channels") if rolls else None) or ["FP1", "FP2", "FP3", "FP4"],
                "relation": clean(rel) if rel is not None else None, "noise": clean(nz)[0] if nz is not None else None, "start_offset": clean(np.array(off)) if off else [],
                "unreadable": rd["unreadable"], "per_roll_flip": rd["per_roll"],  # (RC7 6-1 · 6-2)
                **({"turns": _turn_lines(_cam_turns(rolls, s, cfg))} if _turn_on() else {}),  # (U-196: turned · mirror · one axis · changing)
                "bands": bands(clean)}  # (U-183 A: per roll — the same numbers, handed out: the band · the warning · the split by time)
    def bands(clean) -> list[dict]:  # (U-183 A · 검토 S7-94a: each roll's relation · readable · own jitter ratio, in time order — no new reckoning)
        out = []
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            for r in rolls:
                bars = _bars(r["feat"])
                rr = _rel_roll(r["feat"], s, cfg)
                nz1 = _noise_ratio([r])
                out.append({"roll": r["roll"], "t0": bars[0].get("t0") if bars else None,
                            "rel": clean(rr[0]) if rr is not None else None, "ok": rr[1].tolist() if rr is not None else None,
                            "noise": clean(nz1)[0] if nz1 is not None else None})
        return sorted(out, key=lambda x: str(x["t0"] or ""))
    def summary(r: dict) -> dict:  # (6.1 · 6.5 the roll × mode table and the timeline: per roll its medians)
        bars = _bars(r["feat"])
        if not bars:
            return {}
        bm = bar_modes(r["feat"], bars)
        E = {m: round(float(np.nanmedian(v)), 3) for m, v in bm["E"].items()}
        # RC8 U-16: beside the µm the design margin it uses (%p, the median margin of the mode's axis over the bars)
        M = rtmargin.per_signal(r["feat"], bars)
        mx, my = (float(np.nanmedian(M[:, 0])), float(np.nanmedian(M[:, 4]))) if np.isfinite(M).any() else (np.nan, np.nan)
        pp = {m: (round(100 * abs(e) / rtmargin.mode_margin(m, mx, my), 2) if np.isfinite(rtmargin.mode_margin(m, mx, my)) else None) for m, e in E.items()}
        return {"E": E, "E_pct": pp, "D0": {m: round(float(np.nanmedian(v[:3])), 3) for m, v in bm["D"].items()},
                "jitter": round(float(np.nanmedian(_arr(bars, "sigma"))), 3), "t0": bars[0].get("t0")}
    out = {"level": level, "n_ok": n_ok, "prior": dict(cfg["prior"]), "trend": level >= 2 and n_ok < cfg["level"]["rolls_judge"], "rolls": [{"roll": r["roll"], "model": r.get("model"), "n_bars": len(_bars(r["feat"])), "enough": bool(r["analysis"].get("enough")), **summary(r)} for r in rolls],
            "families": fams, "camera": camera(), "found": found, "none": not fams and not something, "unexplained": not fams and something,
            "verdict": fams[0]["verdict"] if fams else ("찾은 것 없음" if not something else "사전에 맞는 후보가 없음"),
            "bounds": list(rtmargin.bounds(_rt_settings()))}  # (U-34: the 없음 | 작음 | 큼 | 등급 한 칸 bounds the table says)
    out["tabs"] = tab_marks(out)
    if notes.get("sway"):  # (사행 §8 굳힘 2 · 4: the sway tab's one line — 'there, small' · 'the parity's, not a meander')
        out["sway_note"] = notes["sway"]
    # (차례 5 걸음 3 · S7-56a: the variation's split for Sankey A · A′ — a new field; failing → null, the answer as it was)
    try:
        from .contrib import contribution
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            out["contrib"] = contribution(rolls, fams, s, cfg)
    except Exception:  # noqa: BLE001
        out["contrib"] = None
    return out


def rms(x) -> float:
    return math.sqrt(float(np.nanmean(np.square(x))))
