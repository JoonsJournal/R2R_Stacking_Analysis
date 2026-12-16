"""만약 보기 P1 (§2-3): a roll's meander as the sway card reads it — the CD flow (the four cameras' Y mean less the parity's
own start, bars joined in the roll's order) · each window's period (the first positive lobe's top — _sway's) and its sine
fitted on it (걸음 0 사행 셈 S-2 · S-3: {a, b, P, A, ph} per window) · now = the roll's amplitude (the median of the windows'
A — the card's '물결 ±'). Each bar's first place in the roll is kept: its layer j sits at place start + j. No window with a
period: None (the roll left as it is). (It folded the whole roll on one integer period — the wave wiped itself out.)"""
from __future__ import annotations

import numpy as np


def roll_wave(layers: list[dict], win: int, period: float | None = None) -> dict | None:
    """layers: the roll's bars in order ({uid, v [L × cam × axis], odd}) → {P, wins [{a, b, P, A, ph}], now, starts {uid: place}}
    | None. `period` given (the tests): every window fitted from it."""
    from ..causeanalysis import analyze as ca
    from ..causeanalysis.analyze import _ridge, _roll_ratio, _unwind_fits, _win_fits
    ty, odds, starts, at = [], [], {}, 0
    for b in layers:
        v = np.asarray(b["v"], float)
        y = np.nanmean(v[:, :4, 1], axis=1) if v.shape[1] >= 4 else np.nanmean(v[:, :, 1], axis=1)
        odd = np.asarray(b["odd"], bool)
        with np.errstate(all="ignore"):
            y = y - np.where(odd, np.nanmean(y[odd][:10]), np.nanmean(y[~odd][:10]))
        starts[str(b["uid"])] = at
        at += len(y)
        ty.append(y)
        odds.append(odd)
    if not ty:
        return None
    if period:  # (the tests' fold: every window from it)
        ridge, fit = [period for _ in range(0, max(1, len(ty) - win + 1), max(1, win // 2))], ty
    else:  # (the cause step's own windows — swayClean as there)
        ridge, fit, _, _ = _ridge(ty, odds, win, ca.SWAY_CLEAN)
    wins = _win_fits(fit, ridge, win)
    if not period and ca.SWAY_CLEAN:  # (검토 S8-15h §3: the long branch apart, as the cause step — the larger amplitude)
        rl = ca._ridge_long(ty, win)
        wl = _win_fits(ty, rl, win)
        a_s, a_l = ([w["A"] for w in wins if w] if sum(1 for w in wins if w) >= ca.MIN_WINDOWS else []), ([w["A"] for w in wl if w] if sum(1 for w in wl if w) >= ca.MIN_WINDOWS else [])
        if a_l and (not a_s or float(np.median(a_l)) > float(np.median(a_s))):
            ridge, fit, wins = rl, ty, wl
    rr = _roll_ratio(ridge)
    if not period and rr is not None and rr < 0.75:  # (unwind: 2-bar windows — as the card)
        w2 = _unwind_fits(fit, wins, win)
        wins = w2 if any(w2) else wins
    fw = [w for w in wins if w]
    if not fw:
        return None
    return {"P": round(float(np.median([w["P"] for w in fw])), 2), "wins": fw, "now": float(np.median([w["A"] for w in fw])), "starts": starts}


def wave_at(model: dict, uid: str, n: int) -> np.ndarray | None:
    """S-3: the wave on a bar's n layers — each layer's place in the roll → the window that holds it (where windows overlap,
    the one whose middle is nearest) → that window's sine · a layer in no window with a period: 0 (left as it is)."""
    s = model["starts"].get(str(uid))
    if s is None:
        return None
    x = s + np.arange(n)
    out = np.zeros(n)
    best = np.full(n, np.inf)
    for w in model["wins"]:
        inside = (x >= w["a"]) & (x < w["b"])
        dist = np.abs(x - (w["a"] + w["b"]) / 2)
        take = inside & (dist < best)
        if take.any():
            t = x[take] - w["a"]  # (the window's own place — as fitted)
            out[take] = w["A"] * np.sin(2 * np.pi * t / w["P"] + w["ph"])
            best[take] = dist[take]
    return out
