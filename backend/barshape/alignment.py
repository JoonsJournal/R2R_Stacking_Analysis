"""PLAN common 3 (Q1 · Q3; D2 2.19): camera alignment check — the relative rotation and gain of each camera, detected
from the data only (no correction: that is the equipment's job).

A camera i turned by φ_i reads d_x + φ_i d_y and d_y − φ_i d_x: a layer's movement leaks into the other axis. Per layer
k: e_i(k) = d_i(k) − t̄_i(k), t̄_i = the mean of the other cameras; e_i = c_i + C_i t̄_i + ε by least squares with
standard errors clustered by bar; relative rotation φ̂_i = (C_xy − C_yx) / 2, relative gain ĝ_i = (C_xx + C_yy) / 2.
The movement that carries the information is the bars' change of place (d against the roll's median Datum).

Validation (tests/test_alignment.py, Q3): a turned camera (0.3° · 1° · 2°) is recovered within its CI; nothing turned
→ no "점검 필요". Test 2 fails: a bar's own twist (± 30 ppm, independent of its place) correlates by chance with the
bars' places and reads up to 1.25° on 30 bars; a twist *driven by* the translation (R ∝ t) reads as a turn — with
four corner cameras and a free affine layer map only one combination of the four turns is identifiable (the residual
space of a 4-point affine fit is two-dimensional), and taking the layer's deformation into the regression absorbs about
two thirds of a real turn. Hence this stays off the screens (PLAN 3.4: shown only when tests 1 and 2 pass).

Judgeable when the layers number ≥ MIN_LAYERS and the cameras' mean movement has a 5–95 % width ≥ MIN_RANGE_UM on
both axes. Verdict: |φ̂| < OK_DEG 정상, < CHECK_DEG 주의, else 점검 필요 — 주의 / 점검 필요 only when the 95 % CI
excludes 0.
"""

from __future__ import annotations

import numpy as np

MIN_LAYERS = 2000
MIN_RANGE_UM = 20.0
OK_DEG, CHECK_DEG = 0.3, 1.0


def residuals(d: np.ndarray, P: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """d (n layers, m cams, 2) µm, P (m, 2) design points → per camera r (n, m, 2) = d_i − the others' mean,
    t̄ (n, m, 2) = the others' mean, and the layer's affine deformation W (n, 4) from every camera (A − I ∝ the
    scale x · y, twist, shear terms, µm at the design half-extent)."""
    n, m, _ = d.shape
    r = np.full_like(d, np.nan, dtype=float)
    tb = np.full_like(d, np.nan, dtype=float)
    good = np.isfinite(P).all(axis=1)
    for i in range(m):
        others = [j for j in range(m) if j != i and good[j]]
        if len(others) < 2 or not good[i]:
            continue
        tb[:, i, :] = d[:, others, :].mean(axis=1)
        r[:, i, :] = d[:, i, :] - tb[:, i, :]
    W = np.full((n, 4), np.nan)
    use = np.flatnonzero(good)
    if len(use) >= 3:
        X = np.c_[np.ones(len(use)), P[use] / np.abs(P[use]).max(axis=0)]  # 1, ξ, η (±1)
        ok = np.isfinite(d[:, use, :]).all(axis=(1, 2))
        coef = np.einsum("ko,nod->nkd", np.linalg.pinv(X), d[ok][:, use, :])  # (n_ok, 3, 2)
        W[ok] = np.c_[coef[:, 1, 0], coef[:, 2, 1], coef[:, 2, 0], coef[:, 1, 1]]  # ∂x/∂ξ, ∂y/∂η, ∂x/∂η, ∂y/∂ξ
    return r, tb, W


def fit(r: np.ndarray, t: np.ndarray, groups: np.ndarray, W: np.ndarray | None = None) -> dict | None:
    """One camera: r (n, 2), t (n, 2), groups (n,) bar ids, W (n, 4) the layer deformation (regressors that carry a
    real deformation, so it is not read as a turn) → C (2 × 2), intercepts, φ̂ (°) and its SE, ĝ (%) and SE."""
    ok = np.isfinite(r).all(axis=1) & np.isfinite(t).all(axis=1)
    if W is not None:
        ok &= np.isfinite(W).all(axis=1)
    if ok.sum() < 10:
        return None
    r, t, g = r[ok], t[ok], groups[ok]
    X = np.c_[np.ones(len(t)), t] if W is None else np.c_[np.ones(len(t)), t, W[ok]]  # 1, t_x, t_y (, deformation)
    XtX_inv = np.linalg.pinv(X.T @ X)
    B = XtX_inv @ X.T @ r  # (3, 2): column 0 = the x equation, column 1 = the y equation
    u = r - X @ B
    # clustered sandwich over both equations: scores s_g = [X_g' u_gx ; X_g' u_gy]
    q = X.shape[1]
    meat = np.zeros((2 * q, 2 * q))
    for gid in np.unique(g):
        k = g == gid
        sc = np.r_[X[k].T @ u[k, 0], X[k].T @ u[k, 1]]
        meat += np.outer(sc, sc)
    bread = np.zeros((2 * q, 2 * q))
    bread[:q, :q] = bread[q:, q:] = XtX_inv
    V = bread @ meat @ bread
    # φ = (C_xy − C_yx) / 2 with C_xy = B[2, 0] (x equation, t_y) and C_yx = B[1, 1] (y equation, t_x)
    a = np.zeros(2 * q)
    a[2], a[q + 1] = 0.5, -0.5
    gvec = np.zeros(2 * q)
    gvec[1], gvec[q + 2] = 0.5, 0.5
    phi = float(B[2, 0] - B[1, 1]) / 2
    gain = float(B[1, 0] + B[2, 1]) / 2
    return {"C": [[float(B[1, 0]), float(B[2, 0])], [float(B[1, 1]), float(B[2, 1])]], "intercept": [float(B[0, 0]), float(B[0, 1])],
            "phi_deg": float(np.degrees(phi)), "phi_se_deg": float(np.degrees(np.sqrt(max(a @ V @ a, 0.0)))),
            "gain_pct": gain * 100, "gain_se_pct": float(np.sqrt(max(gvec @ V @ gvec, 0.0))) * 100,
            "n_layers": int(ok.sum()), "n_bars": int(len(np.unique(g)))}


def verdict(phi: float, se: float, judgeable: bool) -> str:
    if not judgeable or not np.isfinite(phi):
        return "판정 불가"
    a = abs(phi)
    sig = np.isfinite(se) and a - 1.96 * se > 0
    if a < OK_DEG or not sig:
        return "정상"
    return "주의" if a < CHECK_DEG else "점검 필요"


def check(d: np.ndarray, P: np.ndarray, groups: np.ndarray, names: list[str]) -> dict:
    """d (n, m, 2) the layers of an equipment's bars (one row per layer), P (m, 2), groups (n,) bar ids."""
    r, tb, W = residuals(d, P)
    allt = np.nanmean(d, axis=1)
    fin = np.isfinite(allt).all(axis=1)
    width = [float(np.nanpercentile(allt[fin, a], 95) - np.nanpercentile(allt[fin, a], 5)) if fin.sum() else 0.0 for a in (0, 1)]
    judgeable = bool(fin.sum() >= MIN_LAYERS and min(width) >= MIN_RANGE_UM)
    cams = []
    for i, nm in enumerate(names):
        f = fit(r[:, i, :], tb[:, i, :], groups)  # (W as regressors absorbs ~2/3 of a real turn — not used)
        if f is None:
            cams.append({"cam": nm, "verdict": "판정 불가"})
            continue
        cams.append({"cam": nm, **f, "verdict": verdict(f["phi_deg"], f["phi_se_deg"], judgeable)})
    return {"judgeable": judgeable, "n_layers": int(fin.sum()), "range_um": width, "cams": cams,
            "limits": {"ok_deg": OK_DEG, "check_deg": CHECK_DEG, "min_layers": MIN_LAYERS, "min_range_um": MIN_RANGE_UM}}
