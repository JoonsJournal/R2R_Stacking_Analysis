"""P1 · P2 — a bar's features per signal (docs/RC6_DESIGN_ROLL_TREND.md 4.1 · 4.2).

A signal is one camera's one axis (4 cameras → 8: DX of each, then DY of each). Input per bar: the layer numbers, the
parity of each layer, the Datum-relative (corrected) values `d` [layers × cameras × 2] and the odd / even Datum per
camera and axis [cameras × 2]. Everything is a pure function of these arrays (the synthetic cases use it as is).

Per signal: start value D (the mean of the odd and even Datum), growth slope g (µm / 100 layers, a robust line per
parity, then the mean) with its error se(g), growth E = g · n / 100 (D28), curvature (2nd order term, front half ÷ back
half slope), the repeating shape's parts (line · curve · S · early spike, µm), jitter σ (whole, front half, back half),
the odd − even difference z and its slope.
"""
from __future__ import annotations

import warnings

import numpy as np

SHAPES = ("line", "curve", "s", "spike")
VERSION = 3  # the stored features' form (heavy step key): 2 = the spike as a bump · 3 = the jitter σ's constant (U-194)
# U-194 (검토 S7-127a · S7-134): the cut step σ's constant — 10 % cut each tail: a normal's σ of the middle 80 % is 0.6616 (0.7886 is the
# 5 % cut's) — the σ shown was ≈ 0.84 of the true one. SIGMA_R moves every absolute gate on σ by the same ratio, so marks · states ·
# verdicts stay as they were; SIGMA_SHARE: the variance shares (Sankey A′ · E12) read σ as before ('old' — σ ÷ R) or the true σ ('true')
# — the user's answer 12/7 (검토 S7-135a): 'true'; 'old' kept behind the switch.
JITTER_C = 0.6616
SIGMA_R = 0.7886 / JITTER_C
SIGMA_SHARE = "true"


def share_sigma(s):
    """σ as the variance shares read it (SIGMA_SHARE)."""
    return s / SIGMA_R if SIGMA_SHARE == "old" else s


def _theil_sen(x: np.ndarray, y: np.ndarray, max_points: int) -> tuple[float, float, float]:
    """A robust line — Huber (iteratively reweighted least squares, c = 1.345 of the residuals' robust spread). (Named
    for the design's "Theil–Sen or Huber": Theil–Sen's median of pairwise slopes falls to 0 on whole-µm values, where
    most pairs tie.) → slope, intercept, the slope's error (residual spread ÷ √Σw(x − x̄)²). max_points is unused."""
    m = np.isfinite(x) & np.isfinite(y)
    x, y = x[m].astype(float), y[m].astype(float)
    if len(x) < 3 or np.ptp(x) == 0:
        return np.nan, np.nan, np.nan
    w = np.ones(len(x))
    slope = icpt = 0.0
    for _ in range(12):
        sw = w.sum()
        xm, ym = (w * x).sum() / sw, (w * y).sum() / sw
        sxx = (w * (x - xm) ** 2).sum()
        if sxx <= 0:
            break
        slope = (w * (x - xm) * (y - ym)).sum() / sxx
        icpt = ym - slope * xm
        r = y - (slope * x + icpt)
        sc = 1.4826 * np.median(np.abs(r - np.median(r)))
        if not np.isfinite(sc) or sc <= 0:
            sc = float(np.std(r)) or 1.0
        nw = np.minimum(1.0, 1.345 * sc / np.maximum(np.abs(r), 1e-12))
        if np.allclose(nw, w, atol=1e-4):
            w = nw
            break
        w = nw
    r = y - (slope * x + icpt)
    sw = w.sum()
    xm = (w * x).sum() / sw
    s_res = float(np.sqrt((w * r ** 2).sum() / max(1.0, sw - 2)))
    sxx = float((w * (x - xm) ** 2).sum())
    se = s_res / np.sqrt(sxx) if sxx > 0 else np.nan
    return float(slope), float(icpt), float(se)


def _jitter(y: np.ndarray) -> float:
    """σ from the steps between neighbouring layers of one parity: the steps' standard deviation with 10 % cut off each
    tail (÷ 0.6616, the normal's for a 10 % cut — U-194), ÷ √2 (a step carries two layers' noise). Not the MAD: on whole-µm values the MAD of
    whole-number steps only takes a few values."""
    s = np.diff(y[np.isfinite(y)])
    if len(s) < 5:
        return np.nan
    s = np.sort(s)
    cut = int(len(s) * 0.1)
    t = s[cut:len(s) - cut] if len(s) - 2 * cut >= 3 else s
    return float(np.std(t) / JITTER_C / np.sqrt(2))


def _basis(u: np.ndarray) -> np.ndarray:
    """The repeating shape's parts on u ∈ [0, 1] (columns): a line, a curve (fast first, slow after — what is left of
    1 − e^(−4u) after the line), one up-and-down (S: sin 2πu), an early spike (a bump that rises and falls within about
    the first tenth: (u/w)·e^(1 − u/w), w = 0.05 — a decay from u = 0 is too close to the curve)."""
    curve = (1 - np.exp(-4 * u)) / (1 - np.exp(-4)) - u
    s = np.sin(2 * np.pi * u)
    spike = (u / 0.05) * np.exp(1 - u / 0.05)
    return np.stack([u, curve, s, spike], axis=1)


def bar_features(layer_idx, odd, d, datum_odd, datum_even, max_points: int = 160) -> dict:
    """One bar → arrays over its signals (cameras × 2 axes, flattened as [cam0 X, cam1 X, …, cam0 Y, cam1 Y, …])."""
    z = np.asarray(layer_idx, float)
    odd = np.asarray(odd, bool)
    d = np.asarray(d, float)  # [L, C, 2]
    L, C, _ = d.shape
    sig = np.concatenate([d[:, :, 0], d[:, :, 1]], axis=1)  # [L, 2C]
    do = np.asarray(datum_odd, float)
    de = np.asarray(datum_even, float)
    D = np.concatenate([(do[:, 0] + de[:, 0]) / 2, (do[:, 1] + de[:, 1]) / 2])
    zdiff = np.concatenate([do[:, 0] - de[:, 0], do[:, 1] - de[:, 1]])
    n = len(z)
    u = (z - z.min()) / max(1.0, z.max() - z.min())
    S = 2 * C
    out = {k: np.full(S, np.nan) for k in ("g", "se_g", "E", "curv", "half_ratio", "sigma", "sigma_front", "sigma_back", "z_slope", "fit_rms")}
    out["shape"] = np.full((S, len(SHAPES)), np.nan)
    half = u < 0.5
    B = _basis(u)
    for s in range(S):
        y = sig[:, s]
        if not np.isfinite(y).any():
            continue
        par = []
        for p in (odd, ~odd):
            sl, _, se = _theil_sen(z[p], y[p], max_points)
            par.append((sl, se))
        g_layer = np.nanmean([par[0][0], par[1][0]])
        se_layer = np.sqrt(np.nansum([par[0][1] ** 2, par[1][1] ** 2])) / 2 if np.isfinite([par[0][1], par[1][1]]).any() else np.nan
        out["g"][s], out["se_g"][s] = 100 * g_layer, 100 * se_layer
        out["E"][s] = out["g"][s] * n / 100
        out["z_slope"][s] = 100 * (par[0][0] - par[1][0])
        m = np.isfinite(y)
        if m.sum() >= 6:
            q = np.polyfit(u[m], y[m], 2)
            out["curv"][s] = float(q[0])
            a = _theil_sen(z[m & half], y[m & half], max_points)[0]
            b = _theil_sen(z[m & ~half], y[m & ~half], max_points)[0]
            out["half_ratio"][s] = a / b if np.isfinite(a) and np.isfinite(b) and abs(b) > 1e-12 else np.nan
            coef, *_ = np.linalg.lstsq(np.column_stack([np.ones(m.sum()), B[m]]), y[m], rcond=None)
            out["shape"][s] = coef[1:]
            out["fit_rms"][s] = float(np.sqrt(np.mean((y[m] - np.column_stack([np.ones(m.sum()), B[m]]) @ coef) ** 2)))
        with warnings.catch_warnings():  # (S7-84b §2: a short bar's half without one parity — NaN, not used; as heavy.py)
            warnings.simplefilter("ignore", RuntimeWarning)
            out["sigma"][s] = np.nanmean([_jitter(y[odd]), _jitter(y[~odd])])
            out["sigma_front"][s] = np.nanmean([_jitter(y[odd & half]), _jitter(y[~odd & half])])
            out["sigma_back"][s] = np.nanmean([_jitter(y[odd & ~half]), _jitter(y[~odd & ~half])])
    out["D"] = D
    out["z"] = zdiff
    out["n_layers"] = n
    return out
