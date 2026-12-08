"""§1 노출 — per bar of a roll (the roll file's usable bars, in order): how much of the phenomenon it went through (µm)."""
from __future__ import annotations

import math

import numpy as np

MAD = 1.4826


def settle(fit: dict | None, n: int, stops: list[dict] | None = None) -> list[float] | None:
    """|A · e^(−j/τ)| — j the bar's place in the roll, counted again from each stop (`stop_at` · 1-based bars). No fit: None."""
    if not fit or not fit.get("tau") or fit["tau"] <= 0 or fit.get("A") is None:
        return None
    starts = sorted({0, *[int(s["bar"]) - 1 for s in (stops or []) if s.get("bar")]})
    out = []
    for j in range(n):
        s0 = max(x for x in starts if x <= j)
        out.append(abs(float(fit["A"])) * math.exp(-(j - s0) / float(fit["tau"])))
    return out


def radius(sx: list, sy: list) -> list[float] | None:
    """√(sx² + sy²) against the roll's core (the middle of its last three bars — as the changing-shape card)."""
    x, y = np.asarray(sx, float), np.asarray(sy, float)
    if len(x) < 3 or len(x) != len(y):
        return None
    cx, cy = np.nanmedian(x[-3:]), np.nanmedian(y[-3:])
    return np.sqrt((x - cx) ** 2 + (y - cy) ** 2).round(4).tolist()


def wave(trace) -> float | None:
    """사행 — the wave inside a bar: the four cameras' Y traces (the trace's second half · 40 cells) averaged, its straight line
    taken off, 1.4826 × the middle absolute rest (µm). No trace: None."""
    T = np.asarray(trace, float) if trace is not None else None
    if T is None or T.ndim != 2 or T.shape[0] < 2 or T.shape[1] < 4:
        return None
    ys = T[T.shape[0] // 2:]
    y = np.nanmean(ys, axis=0)
    ok = np.isfinite(y)
    if ok.sum() < 4:
        return None
    x = np.arange(len(y), dtype=float)
    a, b = np.polyfit(x[ok], y[ok], 1)
    return round(float(MAD * np.median(np.abs(y[ok] - (a * x[ok] + b)))), 4)


def restart(gaps: list, stop_min: float) -> list[int | None]:
    """다시 시작 — the bar's place after the last stop (1 · 2 · 3 · 4 = later); before any stop: None."""
    out, k = [], None
    for g in gaps:
        if g is not None and g >= stop_min:
            k = 1
        elif k is not None:
            k += 1
        out.append(None if k is None else min(k, 4))
    return out
