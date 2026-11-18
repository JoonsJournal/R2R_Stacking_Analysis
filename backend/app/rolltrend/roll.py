"""P5 · P6 — along the roll (docs/RC6_DESIGN_ROLL_TREND.md 4.5 · 4.6): a one-way trend (robust slope + Mann–Kendall),
a step (one change point, segments of 4 bars or more), an approach "front level + A·e^(−t/τ)" (settling at the roll's
start, B12; recovering after a stop, B6), a period from the flow's autocorrelation, and outlier bars measured against
the local trend (not the roll's median — a slowly changing roll would otherwise make every late bar an outlier)."""
from __future__ import annotations

import math

import numpy as np

EARLY_SHARE = 0.70  # "most of the change within the first third": the design's 90 % rejects its own B12 (τ = 0.2 roll → 81 %; fitted on noise up to 0.24 → 74 %) — P51


def _mad(x: np.ndarray) -> float:
    x = x[np.isfinite(x)]
    return float(1.4826 * np.median(np.abs(x - np.median(x)))) if len(x) else np.nan


def trend(y) -> dict:
    """{slope (per bar), change (over the roll), p (Mann–Kendall, two-sided, normal approximation)}."""
    y = np.asarray(y, float)
    i = np.arange(len(y), dtype=float)
    m = np.isfinite(y)
    y, i = y[m], i[m]
    n = len(y)
    if n < 4:
        return {"slope": None, "change": None, "p": None, "n": n}
    a, b = np.triu_indices(n, 1)
    dx = i[b] - i[a]
    slope = float(np.median((y[b] - y[a]) / dx))
    s = float(np.sign(y[b] - y[a]).sum())
    var = n * (n - 1) * (2 * n + 5) / 18
    zs = (s - np.sign(s)) / math.sqrt(var) if var > 0 and s != 0 else 0.0
    p = math.erfc(abs(zs) / math.sqrt(2))
    return {"slope": slope, "change": slope * (n - 1), "p": p, "n": n}


def change_point(y, min_seg: int = 4, c: float = 3.0) -> dict | None:
    """The one split that lowers the squared error most, kept when the drop is over c · σ² · ln n (σ from the steps
    between neighbours). → {at (the first bar after), before, after, size} or None."""
    y = np.asarray(y, float)
    m = np.isfinite(y)
    idx = np.flatnonzero(m)
    v = y[m]
    n = len(v)
    if n < 2 * min_seg:
        return None
    sig = _mad(np.diff(v)) / math.sqrt(2)
    if not np.isfinite(sig) or sig <= 0:
        sig = float(np.std(np.diff(v))) / math.sqrt(2) or 1e-9
    tot = float(((v - v.mean()) ** 2).sum())
    best, at = 0.0, None
    for k in range(min_seg, n - min_seg + 1):
        a, b = v[:k], v[k:]
        drop = tot - float(((a - a.mean()) ** 2).sum() + ((b - b.mean()) ** 2).sum())
        if drop > best:
            best, at = drop, k
    if at is None or best <= c * sig * sig * math.log(n):
        return None
    return {"at": int(idx[at]), "before": float(v[:at].mean()), "after": float(v[at:].mean()), "size": float(v[at:].mean() - v[:at].mean())}


def approach(t, y) -> dict | None:
    """y ≈ L + A·e^(−t/τ) (τ on a grid, L and A by least squares) against a straight line. → {tau, A, L, better (the
    approach fits clearly better), early (90 % of the change within the first third of t)}."""
    t, y = np.asarray(t, float), np.asarray(y, float)
    m = np.isfinite(t) & np.isfinite(y)
    t, y = t[m] - np.nanmin(t[m]) if m.any() else t[m], y[m]
    if len(t) < 6 or np.ptp(t) <= 0:
        return None
    X = np.column_stack([np.ones(len(t)), t])
    sse_lin = float(((y - X @ np.linalg.lstsq(X, y, rcond=None)[0]) ** 2).sum())
    best = None
    for tau in np.geomspace(np.ptp(t) / 60, np.ptp(t) * 2, 40):
        E = np.exp(-t / tau)
        A = np.column_stack([np.ones(len(t)), E])
        coef = np.linalg.lstsq(A, y, rcond=None)[0]
        sse = float(((y - A @ coef) ** 2).sum())
        if best is None or sse < best[0]:
            best = (sse, tau, coef)
    sse, tau, (L, Aamp) = best
    third = np.ptp(t) / 3
    early = (1 - math.exp(-third / tau)) >= EARLY_SHARE if tau > 0 else False
    return {"tau": float(tau), "A": float(Aamp), "L": float(L), "better": sse < 0.7 * sse_lin, "early": bool(early), "sse": sse, "sse_line": sse_lin}


def period(x, min_lag: int = 3, height: float = 0.4) -> dict | None:
    """The first autocorrelation peak of x (a straight trend taken out) at lag ≥ min_lag that is ≥ height and seen at
    least twice in x, after the autocorrelation went below 0 (a trough). → {lag (samples), height} or None."""
    x = np.asarray(x, float)
    x = x[np.isfinite(x)]
    n = len(x)
    if n < 4 * min_lag:
        return None
    i = np.arange(n)
    x = x - np.polyval(np.polyfit(i, x, 1), i)
    v = float((x * x).sum())
    if v <= 0:
        return None
    acf = np.array([float((x[:n - k] * x[k:]).sum()) / v for k in range(n // 2)])
    for k in range(min_lag, len(acf) - 1):
        # a real period goes through a trough first (below 0) — a slow change only decays (a step, a jump left in)
        if acf[k] >= height and acf[k] >= acf[k - 1] and acf[k] >= acf[k + 1] and n >= 2 * k and float(acf[1:k].min()) < 0:
            return {"lag": int(k), "height": float(acf[k])}
    return None


def outliers(y, k: float = 3.5, window: int = 5, floor: float = 0.0) -> np.ndarray:
    """[bars] True where y is k robust spreads away from the local trend (the median of the neighbours, itself left
    out); the spread from the deviations of all bars, at least floor."""
    y = np.asarray(y, float)
    n = len(y)
    base = np.full(n, np.nan)
    h = window // 2
    for b in range(n):
        nb = [y[j] for j in range(max(0, b - h - 1), min(n, b + h + 2)) if j != b and np.isfinite(y[j])]
        if nb:
            base[b] = float(np.median(nb))
    dev = y - base
    sc = max(_mad(dev), floor)
    return np.isfinite(dev) & (np.abs(dev) > k * sc) if sc > 0 else np.zeros(n, bool)
