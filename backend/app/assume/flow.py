"""만약 보기 P4 · 영향 보기 ⑤ (걸음 0 M1 · P3 · P4 §3-1 · §3-3 · 영향보기 §4): the roll's flow over its bars, read from the roll files
only (no layer read) — and what it does to the bar size's spread. One function for both (`spread`): the impact view reads it at
k = 0 ('the flow taken out'), the what-if at its kept share k.

  flow F_j   the roll-position fit the cause step chose (its shape · the rolls it found it in), on Sx AND Sy (U-186 ③) — and
             the settling fit (A·e^(−j/τ)) on its own mode; fitted as causeanalysis.contrib fits them (the same basis · order)
  c          the linking rate: inside-bar growth E_j against the flow's step ΔF_j = F_{j+1} − F_j over the usable pairs — a
             Theil–Sen slope through the origin, clipped to 0 … 1; fewer than MIN_PAIRS pairs with |ΔF| ≥ ¼ min_effect → None
             ('cannot be told') · the ratios' middle half (IQR) wider than calc.link_iqr_max → None ('scatter' — 검토 S8-13a §3).
             Shown only — the inside share is not built (U-209 ①, user 12/15)
  spread     in each roll: the deviations of D_j − (1 − k)·F_j from the roll's median, pooled over the rolls → 1.4826 × MAD
             (σ) · the 5 ~ 95 % width; the model's split: between rolls · within rolls (sums of squares of the start values)
Pure: the rolls' features and the cause answer's families in; numbers out.
"""
from __future__ import annotations

import numpy as np

from ..causeanalysis import analyze as ca
from ..causeanalysis.contrib import _bars
from ..rolltrend.light import bar_modes

MODES = ("Sx", "Sy")
MAD = 1.4826
MIN_PAIRS = 12


def _num(v) -> float | None:
    return float(v) if v is not None and np.isfinite(v) else None


def flows(rolls: list[dict], fams: list[dict], cfg: dict) -> list[dict]:
    """Per roll (the cause answer's order): {roll, D: {mode: start values}, E: {mode: growth}, F: {kind: {mode: fit}}} — F
    'radius' on Sx · Sy where the roll-position phenomenon was found in that roll · 'settle' on its own mode where settling was."""
    dims = cfg.get("roll_dims") or {}
    C = 1 - (dims["core_mm"] / dims["outer_mm"]) ** 2 if dims.get("core_mm") and dims.get("outer_mm") else None
    fam = {f.get("key"): f for f in fams if f.get("key")}
    out = []
    for n, r in enumerate(rolls):
        i = int(r.get("i", n))  # (the roll's place in the cause answer — its families' per-roll lists follow it)
        bars = _bars(r["feat"])
        bm = bar_modes(r["feat"], bars) if bars else {"D": {}, "E": {}}
        D = {m: np.asarray(bm["D"].get(m, []), float) for m in MODES}
        E = {m: np.asarray(bm["E"].get(m, []), float) for m in MODES}
        F: dict[str, dict[str, np.ndarray]] = {}
        st = fam.get("settle")
        got = (st.get("per_roll") or [])[i] if st and i < len(st.get("per_roll") or []) else None
        if st and got and st.get("mode") in MODES and len(bars) >= 6:
            _, ap = ca._settle_fit(bars, D[st["mode"]], cfg)
            if ap:
                F["settle"] = {st["mode"]: ap["A"] * np.exp(-np.arange(len(bars), dtype=float) / ap["tau"])}
        rd = fam.get("radius")
        got = (rd.get("per_roll") or [])[i] if rd and i < len(rd.get("per_roll") or []) else None
        if rd and got is not None and len(bars) >= 8:
            s_ = (np.arange(len(bars)) + 0.5) / len(bars)
            g = ca._shape_basis(s_, C).get((rd.get("tests") or {}).get("shape") or "linear")
            g = s_ if g is None else g
            F["radius"] = {}
            for m in MODES:
                y = D[m] - F.get("settle", {}).get(m, 0.0)  # (the answer's order: settling first — as the variation's split)
                X = np.column_stack([np.ones(len(y)), g])
                ok = np.isfinite(y)
                coef = np.linalg.lstsq(X[ok], y[ok], rcond=None)[0] if ok.sum() >= 3 else np.zeros(2)
                F["radius"][m] = coef[1] * g
        out.append({"roll": str(r["roll"]), "D": D, "E": E, "F": F})
    return out


LINK_IQR_MAX = 1.0  # (검토 S8-13a §3: the first value — the server's calc.link_iqr_max)


def linking(per: list[dict], kind: str, mode: str, me: float, iqr_max: float = LINK_IQR_MAX) -> float | None:
    """c — the inside-bar growth against the flow's step between neighbouring bars (0 … 1 · None: too few pairs or scattered)."""
    return linking_why(per, kind, mode, me, iqr_max)["c"]


def linking_why(per: list[dict], kind: str, mode: str, me: float, iqr_max: float = LINK_IQR_MAX) -> dict:
    """c with its reason (검토 S8-13a §3 — the field's c spread −4 … +4 roll to roll): {c, why: None · 'few' · 'scatter', iqr, n}.
    'few': fewer than MIN_PAIRS pairs · 'scatter': the middle half of the ratios E ÷ ΔF wider than iqr_max (no number given)."""
    xs, ys = [], []
    for p in per:
        f = p["F"].get(kind, {}).get(mode)
        if f is None or len(f) < 2:
            continue
        dF = np.diff(f)
        e = p["E"][mode][: len(dF)]
        ok = np.isfinite(dF) & np.isfinite(e) & (np.abs(dF) >= me / 4)
        xs.extend(dF[ok].tolist()), ys.extend(e[ok].tolist())
    if len(xs) < MIN_PAIRS:
        return {"c": None, "why": "few", "iqr": None, "n": len(xs)}
    r = np.asarray(ys) / np.asarray(xs)
    q1, q3 = np.percentile(r, [25, 75])
    iqr = float(q3 - q1)
    if iqr > iqr_max:
        return {"c": None, "why": "scatter", "iqr": iqr, "n": len(xs)}
    return {"c": float(np.clip(np.median(r), 0.0, 1.0)), "why": None, "iqr": iqr, "n": len(xs)}  # (through the origin: the median of the ratios — Theil–Sen's slope there)


def spread(per: list[dict], mode: str, take: dict[str, float] | None = None) -> dict | None:
    """The bar size's spread on `mode` with each kind's flow kept at its share (take: kind → k · 1 = as it is · 0 = taken out):
    {sigma, p5_95, n_bars, n_rolls}. Rolls of fewer than 3 bars left out."""
    dev, nr = [], 0
    for p in per:
        y = p["D"][mode].astype(float).copy()
        if len(y) < 3:
            continue
        for kind, k in (take or {}).items():
            f = p["F"].get(kind, {}).get(mode)
            if f is not None:
                y = y - (1.0 - k) * f
        y = y[np.isfinite(y)]
        if len(y) < 3:
            continue
        dev.extend((y - np.median(y)).tolist())
        nr += 1
    if not dev:
        return None
    d = np.asarray(dev)
    lo, hi = np.percentile(d, [5, 95])
    return {"sigma": round(float(MAD * np.median(np.abs(d))), 3), "p5_95": round(float(hi - lo), 3), "n_bars": int(len(d)), "n_rolls": nr}


def split(per: list[dict], mode: str) -> dict | None:
    """The model's split of the start values' sum of squares: between rolls · within rolls (%) — one equipment here."""
    ys = [p["D"][mode][np.isfinite(p["D"][mode])] for p in per if len(p["D"][mode]) >= 3]
    ys = [y for y in ys if len(y) >= 3]
    if len(ys) < 2:
        return None
    allv = np.concatenate(ys)
    g = float(allv.mean())
    between = float(sum(len(y) * (y.mean() - g) ** 2 for y in ys))
    within = float(sum(((y - y.mean()) ** 2).sum() for y in ys))
    tot = between + within
    return None if tot <= 0 else {"between_eq": None, "between_roll": round(100 * between / tot, 1), "within_roll": round(100 * within / tot, 1)}


def size_answer(per: list[dict]) -> dict:
    """영향 보기 ⑤ — per mode: σ [actual · the roll position taken out · both taken out] · the 5 ~ 95 % widths · the share a fit
    removes by chance (its free numbers × rolls ÷ bars — as the variation's split) · the model's split."""
    out = {}
    n_fit = sum(1 for p in per if p["F"].get("radius"))  # (the roll position's fit: one free number per roll — its slope)
    for m in MODES:
        a, b, c = spread(per, m), spread(per, m, {"radius": 0.0}), spread(per, m, {"radius": 0.0, "settle": 0.0})
        if a is None:
            continue
        out[m] = {"sigma": [a["sigma"], b and b["sigma"], c and c["sigma"]], "p5_95": [a["p5_95"], b and b["p5_95"], c and c["p5_95"]],
                  "chance": round(min(1.0, n_fit / a["n_bars"]), 3) if a["n_bars"] else None, "n_bars": a["n_bars"], "n_rolls": a["n_rolls"]}
    sp = split(per, "Sx")
    if sp:
        out["model"] = sp
    return out
