"""The light step, part 1 (docs/RC6_DESIGN_ROLL_TREND.md 4.3 · 4.4): from a roll's kept bar features only — never the
layer values — the per-bar modes of the start value D and the growth E, which signals have a trend, the roll's wording
of the growth (one description of the usual bar), and the reset ratio ρ per mode. Runs on every change of condition
(outlier bars in / out, a part of the roll), so it stays at array sizes of bars × signals."""
from __future__ import annotations

import numpy as np

from . import margin as mg
from .modes import MODES, describe, modes, modes_se
from .repeat import reset_ratio


def _arr(bars: list[dict], key: str) -> np.ndarray:
    return np.array([[np.nan if v is None else v for v in b["f"][key]] for b in bars], float)


def bar_modes(feat: dict, bars: list[dict]) -> dict:
    """bars (the kept features' bars with "f") → per bar the eight modes of D, g, E and the modes' error of E."""
    xi, eta = np.asarray(feat["xi"], float), np.asarray(feat["eta"], float)
    D, g, E = _arr(bars, "D"), _arr(bars, "g"), _arr(bars, "E")
    seg = _arr(bars, "se_g")
    n = np.array([b["n_layers"] for b in bars], float)
    seE = seg * n[:, None] / 100
    out = {}
    for name, X in (("D", D), ("g", g), ("E", E)):
        out[name] = {m: np.array([modes(x[:4], x[4:], xi, eta)[m] for x in X]) for m in MODES}
    out["se_E"] = np.array([modes_se(s[:4], s[4:]) for s in seE])
    out["se_g"] = np.array([modes_se(s[:4], s[4:]) for s in seg])
    return out


def _seen(bars: list[dict], s: dict) -> np.ndarray:
    """[bars × signals]: the growth can be told from the noise (|E| > sig_k · se(E))."""
    E, seg = _arr(bars, "E"), _arr(bars, "se_g")
    n = np.array([b["n_layers"] for b in bars], float)
    return np.abs(E) > s["sig_k"] * seg * n[:, None] / 100


def trends(bars: list[dict], s: dict, feat: dict) -> np.ndarray:
    """[bars × signals]: the growth is a trend — it can be told from the noise and it matters: at least min_effect_pct of
    the bar's design margin of that axis, else min_effect_um (4.2 · RC8 U-12 ~ U-14; "작음" or more)."""
    if not bars:
        return np.zeros((0, 8), bool)
    return _seen(bars, s) & (np.abs(_arr(bars, "E")) >= mg.floor_um(feat, bars, s))


def bar_levels(feat: dict, bars: list[dict], s: dict) -> dict:
    """RC8 U-15 · U-16 · U-18: per bar the design margin its growth uses (%p, the largest over the signals told from the
    noise), its level (없음 · 작음 · 큼 · 등급 한 칸; None = no design margin, the µm floor alone) and the margin used (µm)."""
    if not bars:
        return {"pct": [], "level": [], "margin_um": []}
    E, M = _arr(bars, "E"), mg.per_signal(feat, bars)
    P = np.where(_seen(bars, s), mg.pct_used(E, M), 0.0)
    P = np.where(np.isfinite(M), P, np.nan)
    pct, lv, used = [], [], []
    for i in range(len(bars)):
        if not np.isfinite(P[i]).any():
            pct.append(None), lv.append(None), used.append(None)
            continue
        j = int(np.nanargmax(P[i]))
        pct.append(round(float(P[i, j]), 2)), lv.append(mg.level(float(P[i, j]), s)), used.append(float(M[i, j]))
    return {"pct": pct, "level": lv, "margin_um": used}


def lever_arms(feat: dict) -> tuple[float, float]:
    """(a, b): half the mark spacing along MD and CD — from the design positions when kept, else 1 : 1."""
    a, b = feat.get("a"), feat.get("b")
    return (float(a), float(b)) if a and b else (1.0, 1.0)


def growth_wording(feat: dict, bars: list[dict], s: dict) -> dict:
    """The roll's usual growth (the median per signal over the bars) in the fewest words, with the trend flags of the
    majority of bars and the modes' error for "no trend"."""
    E = _arr(bars, "E")
    if not len(E):
        return {"kind": "none", "words": [], "share": 0.0}
    med = np.nanmedian(E, axis=0)
    tr = trends(bars, s, feat).mean(axis=0) >= 0.5
    if not tr.any():  # no signal grows in most bars: nothing to word (the shares would only describe noise)
        return {"kind": "none", "words": [], "share": 0.0, "growth_um": med.tolist(), "trend_share": float(trends(bars, s, feat).any(axis=1).mean())}
    bm = bar_modes(feat, bars)
    se = float(np.nanmedian(bm["se_E"])) / np.sqrt(max(1, len(E)))
    a, b = lever_arms(feat)
    r = describe(med[:4], med[4:], trend_u=tr[:4], trend_v=tr[4:], se=se, a=a, b=b, xi=np.asarray(feat["xi"]), eta=np.asarray(feat["eta"]),
                 share_global=s["share_global"], share_edge=s["share_edge"], share_corner=s["share_corner"], share_pair=s["share_pair"],
                 rot_angle_deg=s["rot_angle_deg"], sig_k=s["sig_k"])
    return {**r, "growth_um": med.tolist(), "trend_share": float(trends(bars, s, feat).any(axis=1).mean())}


def reset_by_mode(feat: dict, bars: list[dict], s: dict) -> dict:
    """ρ per mode (4.4: "이동 MD 는 높이, 이동 CD 는 시간" is common) and per signal; pairs across a stop left out."""
    bm = bar_modes(feat, bars)
    gaps = np.array([np.nan if b.get("gap_before_min") is None else b["gap_before_min"] for b in bars], float)
    out = {m: reset_ratio(bm["D"][m], bm["E"][m], gaps, s["gap_minutes"], s["min_effect_um"] * 0.5) for m in MODES}
    return out


def light_part1(feat: dict, s: dict, exclude: set[str] | None = None) -> dict:
    """The roll's wording of the growth and ρ per mode over the usable bars (not skipped, not excluded)."""
    exclude = exclude or set()
    bars = [b for b in feat["bars"] if "f" in b and not b.get("skip") and b["uid"] not in exclude]
    if len(bars) < s["min_bars"]:
        return {"enough": False, "n_bars": len(bars), "why": f"쓸 수 있는 bar 가 {len(bars)}개 — {s['min_bars']}개 이상이어야 판정"}
    return {"enough": True, "n_bars": len(bars), "wording": growth_wording(feat, bars, s), "reset": reset_by_mode(feat, bars, s)}
