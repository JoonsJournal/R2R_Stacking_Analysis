"""P4 — the repeat component, the reset ratio, the flow (docs/RC6_DESIGN_ROLL_TREND.md 4.4).

value(bar b, layer k) = start D(b) + repeat R(k) + what is that bar's own.
R(k): per signal, the median over the bars (outliers left out) of the Datum-relative value at layer k (up to the median
layer count). ρ (reset): for neighbouring bars, ΔD(b) = D(b+1) − D(b) against the growth E(b), fitted through the
origin as ΔD = (1 − ρ)·E — a robust slope (the |E|-weighted median of ΔD / E); pairs across a stop longer than
gap_minutes are left out. Per mode (the same formula on mode values).
"""
from __future__ import annotations

import numpy as np


def repeat_component(rel_by_bar: list[np.ndarray], layers_by_bar: list[np.ndarray], keep: list[bool] | None = None) -> tuple[np.ndarray, np.ndarray]:
    """rel_by_bar: [L_b × S] Datum-relative values; → (layer numbers k, R [k × S]) — the median over the kept bars at
    each layer number, up to the median layer count."""
    keep = keep or [True] * len(rel_by_bar)
    use = [(r, z) for r, z, k in zip(rel_by_bar, layers_by_bar, keep, strict=True) if k and len(z)]
    if not use:
        return np.zeros(0, int), np.zeros((0, 0))
    n_med = int(np.median([len(z) for _, z in use]))
    k_all = np.arange(1, n_med + 1)
    S = use[0][0].shape[1]
    stack = np.full((len(use), n_med, S), np.nan)
    for i, (r, z) in enumerate(use):
        z = np.asarray(z, int)
        m = (z >= 1) & (z <= n_med)
        stack[i, z[m] - 1] = r[m]
    with np.errstate(all="ignore"):
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            return k_all, np.nanmedian(stack, axis=0)


def reset_ratio(D: np.ndarray, E: np.ndarray, gaps_min: np.ndarray | None = None, gap_minutes: float = 5.0,
                min_effect: float = 0.0) -> dict:
    """D, E: per bar (one signal or one mode). → {rho, lo, hi, n}: ρ = 1 − slope of ΔD on E through the origin (|E|-
    weighted median of ΔD / E over the pairs whose E is at least min_effect), with a bootstrap 90 % range."""
    D, E = np.asarray(D, float), np.asarray(E, float)
    if len(D) < 3:
        return {"rho": None, "lo": None, "hi": None, "n": 0}
    dD = D[1:] - D[:-1]
    e = E[:-1]
    ok = np.isfinite(dD) & np.isfinite(e) & (np.abs(e) > max(min_effect, 1e-9))
    if gaps_min is not None:
        g = np.asarray(gaps_min, float)[1:]  # the gap before bar b+1
        ok &= ~(np.isfinite(g) & (g > gap_minutes))
    if ok.sum() < 3:
        return {"rho": None, "lo": None, "hi": None, "n": int(ok.sum())}
    r, w = dD[ok] / e[ok], np.abs(e[ok])

    def wmed(r, w):
        o = np.argsort(r)
        c = np.cumsum(w[o])
        return float(r[o][np.searchsorted(c, c[-1] / 2)])

    s = wmed(r, w)
    rng = np.random.default_rng(0)
    boots = [wmed(r[i], w[i]) for i in (rng.integers(0, len(r), len(r)) for _ in range(200))]
    lo, hi = np.percentile(boots, [5, 95])
    return {"rho": 1 - s, "lo": 1 - hi, "hi": 1 - lo, "n": int(ok.sum())}
