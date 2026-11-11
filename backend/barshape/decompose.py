"""Layer-level small-displacement affine decomposition (design v0.3 §4.2, appendix A; D2 §5.13 in µm).

Only design coordinates are used — never camera positions. Point coordinates P come from the
product's channel→corner mapping (nominal.Nominal.design_points); the 4-corner symmetric case
has the closed form below, any other set of ≥3 points uses least squares (identical for 4 corners).
Canonical corner order for stored displacements is TL, TR, BR, BL (p1..p4 of the design doc).

Units (v0.6, independent of the design size): the cameras sit at normalised positions (ξ, η) =
P / (half extent) — corners ±1, middle cameras (±1, 0) — so d_i = t + M (ξ_i, η_i) + r_i with M in µm
("the displacement half a side away"). Outputs: dx = 2 m_xx, dy = 2 m_yy (change of the left–right /
top–bottom camera distance), dbar = (dx + dy) / 2, rot = m_yx − m_xy (rotation displacement), shear =
m_yx + m_xy — all µm, the same for any a, b (s_x = dx / 2a etc. when a size is known).
"""

from __future__ import annotations

import numpy as np

LOO_ABS_UM = 15.0  # minimum leave-one-out prediction error to flag a mark
LOO_REL = 6.0  # ... and this many times the bar's median LOO error


def arms(a: float, b: float) -> np.ndarray:
    return np.array([[-a, b], [a, b], [a, -b], [-a, -b]], dtype=float)


def _params(tx, ty, exx, eyy, eyx, exy, res, ax: float, by: float) -> dict[str, np.ndarray]:
    """Strains of the physical fit (P in µm, half extents ax, by) → the size-free µm parameters."""
    mxx, myy, myx, mxy = exx * ax, eyy * by, eyx * ax, exy * by
    return {
        "tx": tx, "ty": ty,
        "mxx": mxx, "myy": myy, "myx": myx, "mxy": mxy,
        "dx": 2 * mxx, "dy": 2 * myy, "dbar": mxx + myy,
        "rot": myx - mxy, "shear": myx + mxy,
        "residual": res,
    }


def half_extent(P: np.ndarray) -> tuple[float, float]:
    """(ax, by): the largest |x| and |y| of the design points — the normalisation of ξ, η."""
    P = np.asarray(P, dtype=float)
    return float(np.abs(P[:, 0]).max()), float(np.abs(P[:, 1]).max())


def affine_lsq(d: np.ndarray, P: np.ndarray) -> dict[str, np.ndarray]:
    """Least-squares affine d_i = t + E p_i for n >= 3 points. d (N, n, 2), P (n, 2).

    Same units as closed_form; residual RMS uses dof 2n − 6 (n = 3 → exact fit, residual 0).
    """
    P = np.asarray(P, dtype=float)
    A = np.column_stack([np.ones(len(P)), P[:, 0], P[:, 1]])  # (n, 3)
    pinv = np.linalg.pinv(A)
    cx = d[..., 0] @ pinv.T  # (N, 3): tx, exx, exy
    cy = d[..., 1] @ pinv.T  # (N, 3): ty, eyx, eyy
    fx, fy = cx @ A.T, cy @ A.T
    dof = max(2 * len(P) - 6, 1)
    res = np.sqrt((((d[..., 0] - fx) ** 2) + ((d[..., 1] - fy) ** 2)).sum(axis=1) / dof)
    if len(P) == 3:
        res = np.zeros(len(d))
    return _params(cx[:, 0], cy[:, 0], cx[:, 1], cy[:, 2], cy[:, 1], cx[:, 2], res, *half_extent(P))


def is_canonical(P: np.ndarray) -> tuple[bool, float, float]:
    """True (and a, b) when P is exactly the symmetric TL, TR, BR, BL rectangle."""
    P = np.asarray(P, dtype=float)
    if P.shape != (4, 2):
        return False, 0.0, 0.0
    a, b = abs(P[1, 0]), abs(P[0, 1])
    return bool(np.allclose(P, arms(a, b))), a, b


def layer_params(d: np.ndarray, P: np.ndarray) -> dict[str, np.ndarray]:
    """Closed form for the canonical 4-corner rectangle, least squares otherwise."""
    ok, a, b = is_canonical(P)
    if ok:
        return closed_form(d, a, b)
    return affine_lsq(d, P)


def closed_form(d: np.ndarray, a: float, b: float) -> dict[str, np.ndarray]:
    """d (N, 4, 2) µm in TL,TR,BR,BL order -> per-layer parameters.

    t, m_*, dx, dy, dbar, rot, shear and the residual RMS (dof 2) in µm — the same for any a, b.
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
    out = _params(tx, ty, exx, eyy, eyx, exy, res, a, b)
    out["diag13"] = np.linalg.norm(d[:, 0] - d[:, 2], axis=1)
    out["diag24"] = np.linalg.norm(d[:, 1] - d[:, 3], axis=1)
    return out


def _loo_operators(p: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    """For each excluded point j: pseudo-inverse of the (t, s, θ) model on the others and its row for j."""

    def rows(pt):
        px, py = pt
        return np.array([[1, 0, px, -py], [0, 1, py, px]], dtype=float)

    ops = []
    n = len(p)
    for j in range(n):
        others = [i for i in range(n) if i != j]
        A = np.vstack([rows(p[i]) for i in others])  # (6, 4)
        ops.append((np.linalg.pinv(A), rows(p[j]), A, others))
    return ops


def leave_one_out(d: np.ndarray, a: float, b: float, P: np.ndarray | None = None) -> dict[str, np.ndarray]:
    """Robust check per layer: fit (t, isotropic s, θ) to the other points, predict the excluded one.

    P (m, 2) design coordinates of the m points in d (default: canonical corners from a, b).
    Returns err (N, m) prediction error per excluded point, inner (N, m) inner-fit RMS,
    pred (N, m, 2) predictions.
    """
    p = arms(a, b) if P is None else np.asarray(P, dtype=float)
    n, m = len(d), len(p)
    err = np.empty((n, m))
    inner = np.empty((n, m))
    pred = np.empty((n, m, 2))
    for j, (P_, Rj, A, others) in enumerate(_loo_operators(p)):
        obs = d[:, others, :].reshape(n, 2 * (m - 1))
        theta = obs @ P_.T  # (n, 4)
        pj = theta @ Rj.T  # (n, 2)
        pred[:, j] = pj
        err[:, j] = np.linalg.norm(d[:, j] - pj, axis=1)
        inner[:, j] = np.sqrt(((obs - theta @ A.T) ** 2).sum(axis=1) / max(2 * (m - 1) - 4, 1))
    return {"err": err, "inner": inner, "pred": pred}


def flag_outliers(d: np.ndarray, a: float, b: float, abs_um: float = LOO_ABS_UM, rel: float = LOO_REL,
                  P: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
    """Mark mis-detection flags. Returns (outlier point (N,) int, -1 = none; cleaned d)."""
    loo = leave_one_out(d, a, b, P)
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
