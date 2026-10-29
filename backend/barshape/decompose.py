"""Layer-level small-displacement affine decomposition (design v0.3 §4.2, appendix A).

Only the design lever arms (a, b) are used — never camera positions.
Corner order everywhere is canonical TL, TR, BR, BL  (p1..p4 of the design doc).
"""

from __future__ import annotations

import numpy as np

LOO_ABS_UM = 15.0  # minimum leave-one-out prediction error to flag a mark
LOO_REL = 6.0  # ... and this many times the bar's median LOO error


def arms(a: float, b: float) -> np.ndarray:
    return np.array([[-a, b], [a, b], [a, -b], [-a, -b]], dtype=float)


def closed_form(d: np.ndarray, a: float, b: float) -> dict[str, np.ndarray]:
    """d (N, 4, 2) µm in TL,TR,BR,BL order -> per-layer parameters.

    t in µm; s_x = ε_xx, s_y = ε_yy in ppm; ε_yx, ε_xy, θ, γ in µrad; residual RMS in µm (dof 2).
    """
    dx, dy = d[..., 0], d[..., 1]
    d1x, d2x, d3x, d4x = dx.T
    d1y, d2y, d3y, d4y = dy.T
    tx, ty = dx.mean(axis=1), dy.mean(axis=1)
    exx = (d2x + d3x - d1x - d4x) / (4 * a)
    eyy = (d1y + d2y - d3y - d4y) / (4 * b)
    eyx = (d2y + d3y - d1y - d4y) / (4 * a)
    exy = (d1x + d2x - d3x - d4x) / (4 * b)
    p = arms(a, b)
    fx = tx[:, None] + exx[:, None] * p[:, 0] + exy[:, None] * p[:, 1]
    fy = ty[:, None] + eyx[:, None] * p[:, 0] + eyy[:, None] * p[:, 1]
    res = np.sqrt((((dx - fx) ** 2) + ((dy - fy) ** 2)).sum(axis=1) / 2.0)
    return {
        "tx": tx, "ty": ty,
        "exx": exx * 1e6, "eyy": eyy * 1e6, "eyx": eyx * 1e6, "exy": exy * 1e6,
        "sx": exx * 1e6, "sy": eyy * 1e6,
        "theta": (eyx - exy) / 2 * 1e6, "gamma": (eyx + exy) / 2 * 1e6,
        "residual": res,
        "diag13": np.linalg.norm(d[:, 0] - d[:, 2], axis=1),
        "diag24": np.linalg.norm(d[:, 1] - d[:, 3], axis=1),
        "area_ppm": (exx + eyy) * 1e6,
    }


def _loo_operators(a: float, b: float) -> list[tuple[np.ndarray, np.ndarray]]:
    """For each excluded corner j: pseudo-inverse of the 3-point (t, s, θ) model and its row for j."""
    p = arms(a, b)

    def rows(pt):
        px, py = pt
        return np.array([[1, 0, px, -py], [0, 1, py, px]], dtype=float)

    ops = []
    for j in range(4):
        others = [i for i in range(4) if i != j]
        A = np.vstack([rows(p[i]) for i in others])  # (6, 4)
        ops.append((np.linalg.pinv(A), rows(p[j]), A, others))
    return ops


def leave_one_out(d: np.ndarray, a: float, b: float) -> dict[str, np.ndarray]:
    """Robust 3-point check per layer: fit (t, isotropic s, θ) to 3 corners, predict the 4th.

    Returns err (N, 4) prediction error per excluded corner, inner (N, 4) inner-fit RMS,
    pred (N, 4, 2) predictions.
    """
    n = len(d)
    err = np.empty((n, 4))
    inner = np.empty((n, 4))
    pred = np.empty((n, 4, 2))
    for j, (P, Rj, A, others) in enumerate(_loo_operators(a, b)):
        obs = d[:, others, :].reshape(n, 6)
        theta = obs @ P.T  # (n, 4)
        pj = theta @ Rj.T  # (n, 2)
        pred[:, j] = pj
        err[:, j] = np.linalg.norm(d[:, j] - pj, axis=1)
        inner[:, j] = np.sqrt(((obs - theta @ A.T) ** 2).sum(axis=1) / 2.0)
    return {"err": err, "inner": inner, "pred": pred}


def flag_outliers(d: np.ndarray, a: float, b: float,
                  abs_um: float = LOO_ABS_UM, rel: float = LOO_REL) -> tuple[np.ndarray, np.ndarray]:
    """Mark mis-detection flags. Returns (outlier_corner (N,) int, -1 = none; cleaned d)."""
    loo = leave_one_out(d, a, b)
    err, inner = loo["err"], loo["inner"]
    jstar = err.argmax(axis=1)
    e = err[np.arange(len(d)), jstar]
    scale = np.median(err.max(axis=1)) if len(d) else 0.0
    bad = (e > max(abs_um, rel * scale)) & (inner[np.arange(len(d)), jstar] < 0.5 * e)
    corner = np.where(bad, jstar, -1)
    clean = d.copy()
    idx = np.nonzero(bad)[0]
    clean[idx, jstar[idx]] = loo["pred"][idx, jstar[idx]]
    return corner, clean
