"""PLAN X1 · X3 (bar 2.1 · 2.3; D2 2.15): the explanation chain's numbers — each camera's displacement from the Datum
split into the five layer components, and their change between two layer windows.

Layer split of camera i (normalised design position ξ_i, η_i; layer parameters t_x, t_y, Δx, Δy, R, S):
    translation  ( t_x ,            t_y           )
    scale        ( (Δx/2) ξ_i ,     (Δy/2) η_i    )
    rotation     ( −(R/2) η_i ,     (R/2) ξ_i     )
    shear        ( (S/2) η_i ,      (S/2) ξ_i     )
    residual     d_i − the four above (closes the sum exactly)
A camera without a design position: translation + residual. The same split as barshape.cause (step 3) for every
camera and both axes.

The change of a window pair (before, after): the mean over the after rows minus the mean over the before rows,
per camera and component; the cameras' change = the sum of its components' changes (1e-9). The layer view (②) gives
the parameters' change: translation MD · CD (Δt_x, Δt_y), scale (ΔΔx, ΔΔy), rotation ΔR, shear ΔS and the local
part as the cameras' RMS of their residual change.
"""

from __future__ import annotations

import numpy as np

COMPONENTS = ["translation", "scale", "rotation", "shear", "residual"]


def split(d: np.ndarray, params: dict, xi: np.ndarray) -> dict[str, np.ndarray]:
    """d (N, m, 2) the cameras' displacement, params per layer (N,), xi (m, 2) → component → (N, m, 2); Σ = d."""
    d = np.asarray(d, float)
    xi = np.asarray(xi, float)
    n, m, _ = d.shape
    tx, ty = np.asarray(params["tx"], float), np.asarray(params["ty"], float)
    dx, dy = np.asarray(params["dx"], float), np.asarray(params["dy"], float)
    rot, sh = np.asarray(params["rot"], float), np.asarray(params["shear"], float)
    out = {k: np.zeros((n, m, 2)) for k in COMPONENTS}
    for j in range(m):
        out["translation"][:, j, 0], out["translation"][:, j, 1] = tx, ty
        if np.isfinite(xi[j]).all():
            x, y = xi[j]
            out["scale"][:, j, 0], out["scale"][:, j, 1] = dx / 2 * x, dy / 2 * y
            out["rotation"][:, j, 0], out["rotation"][:, j, 1] = -rot / 2 * y, rot / 2 * x
            out["shear"][:, j, 0], out["shear"][:, j, 1] = sh / 2 * y, sh / 2 * x
    out["residual"] = d - sum(out[k] for k in COMPONENTS[:-1])
    return out


def _mean(a: np.ndarray, rows: np.ndarray) -> np.ndarray:
    with np.errstate(all="ignore"):
        return np.nanmean(a[rows], axis=0) if rows.any() else np.full(a.shape[1:], np.nan)


def change(d: np.ndarray, parts: dict[str, np.ndarray], params: dict, before: np.ndarray, after: np.ndarray, names: list[str]) -> dict:
    """before / after: boolean row masks. Per camera its change and the components' changes; the layer view."""
    d = np.asarray(d, float)
    cd = _mean(d, after) - _mean(d, before)  # (m, 2)
    cp = {k: _mean(v, after) - _mean(v, before) for k, v in parts.items()}
    cams = []
    for j, nm in enumerate(names):
        cams.append({"cam": nm, "dx_um": _f(cd[j, 0]), "dy_um": _f(cd[j, 1]),
                     "components": {k: [_f(cp[k][j, 0]), _f(cp[k][j, 1])] for k in COMPONENTS}})
    p = {k: _mean(np.asarray(params[k], float)[:, None], after)[0] - _mean(np.asarray(params[k], float)[:, None], before)[0]
         for k in ("tx", "ty", "dx", "dy", "rot", "shear")}
    r = cp["residual"]
    ok = np.isfinite(r).all(axis=1)
    local = float(np.sqrt(np.mean(np.sum(r[ok] ** 2, axis=1)))) if ok.any() else np.nan
    layer = {"translation_md": _f(p["tx"]), "translation_cd": _f(p["ty"]), "scale_x": _f(p["dx"]), "scale_y": _f(p["dy"]),
             "rotation": _f(p["rot"]), "shear": _f(p["shear"]), "local": _f(local)}
    return {"cams": cams, "layer": layer, "vec": cd}


def _f(v) -> float | None:
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return v if np.isfinite(v) else None  # not rounded: the components close the camera change (1e-9)
