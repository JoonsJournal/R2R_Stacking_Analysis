"""만약 보기 P1 (§2-3): a roll's meander as the sway card reads it — the CD flow (the four cameras' Y mean less the parity's
own start, bars joined in the roll's order) · the period (the median of the windows' ridges — _sway's) · the flow folded on
it (24 phase bins' median, the slow drift of one period taken out) · now = the wave's top − bottom ÷ 2 (the card's '물결 ±').
Each bar's first place in the roll is kept: its layer j sits at place start + j. No period: None (the roll left as it is)."""
from __future__ import annotations

import numpy as np

BINS = 24


def roll_wave(layers: list[dict], win: int, period: int | None = None) -> dict | None:
    """layers: the roll's bars in order ({uid, v [L × cam × axis], odd}) → {P, wave [24], now, starts {uid: place}} | None."""
    from ..causeanalysis.analyze import _period
    ty, starts, at = [], {}, 0
    for b in layers:
        v = np.asarray(b["v"], float)
        y = np.nanmean(v[:, :4, 1], axis=1) if v.shape[1] >= 4 else np.nanmean(v[:, :, 1], axis=1)
        odd = np.asarray(b["odd"], bool)
        with np.errstate(all="ignore"):
            y = y - np.where(odd, np.nanmean(y[odd][:10]), np.nanmean(y[~odd][:10]))
        starts[str(b["uid"])] = at
        at += len(y)
        ty.append(y)
    if not ty:
        return None
    per = []
    for i in range(0, max(1, len(ty) - win + 1), max(1, win // 2)):
        seg = np.concatenate(ty[i:i + win])
        lag, h = _period(seg, 2, min(len(seg) // 3, 400))
        if lag and h >= 0.3:
            per.append(lag)
    y = np.concatenate(ty)
    n = len(y)
    P = int(period) if period else int(round(float(np.median(per)))) if per else 0  # (period given: the tests' fold)
    if P < 2 or n < 2 * P:
        return None
    ok = np.isfinite(y)
    if not ok.any():
        return None
    filled = np.interp(np.arange(n), np.flatnonzero(ok), y[ok])
    d = np.where(ok, y, np.nan) - np.convolve(filled, np.ones(P) / P, mode="same")
    d[:P // 2] = np.nan
    d[n - P // 2:] = np.nan
    ph = ((np.arange(n) % P) / P * BINS).astype(int)
    wave = np.array([np.nanmedian(d[(ph == k) & np.isfinite(d)]) if ((ph == k) & np.isfinite(d)).any() else 0.0 for k in range(BINS)])
    wave = wave - np.mean(wave)
    return {"P": P, "wave": wave.tolist(), "now": float(np.ptp(wave) / 2), "starts": starts}


def wave_at(model: dict, uid: str, n: int) -> np.ndarray | None:
    """The wave's value on a bar's n layers (its place in the roll → the phase bin)."""
    s = model["starts"].get(str(uid))
    if s is None:
        return None
    P, w = model["P"], np.asarray(model["wave"], float)
    return w[(((s + np.arange(n)) % P) / P * BINS).astype(int)]
