"""PLAN roll 3 (D-1 · D-3; D2 2.16): the Datum of a roll's bars — its components in bar order, the change points and
its relation to the shape.

Per bar the Datum of camera i is D_i = (D_i^odd + D_i^even) / 2 (actual coordinates, the first 20 layers); against
the median of the same cameras over the bars of the same epoch, ΔD_i = D_i − median. The camera offsets cancel, so
ΔD is split like a layer (decompose.layer_params on the design points): translation MD · CD, scale Δx · Δy,
rotation R, shear S and the residual RMS (µm). The odd / even difference: mean over cameras of
(D^even − D^odd) − its median (x, y).

Change points over bar order (a Datum moves in steps — maintenance, a restart): binary segmentation on the mean,
a split accepted when it lowers the squared error by more than c · σ̂² · ln n (σ̂ from the median absolute first
difference / √2, c = 3), segments of at least MIN_BARS bars. A constant series has none.

Relation to the shape: Spearman rank correlation of each component with the bar indices, and lag 1 (the Datum of
a bar against the next bar's index).
"""

from __future__ import annotations

import numpy as np

from . import decompose

COMPONENTS = ["translation_md", "translation_cd", "scale_x", "scale_y", "rotation", "shear", "residual"]
MIN_BARS = 3
PENALTY = 3.0


def relative(D: np.ndarray, epoch: np.ndarray) -> np.ndarray:
    """D (B, m, 2) → ΔD = D − the median over the bars of the same epoch (per camera and axis)."""
    out = np.full_like(D, np.nan, dtype=float)
    for e in np.unique(epoch):
        k = epoch == e
        with np.errstate(all="ignore"):
            out[k] = D[k] - np.nanmedian(D[k], axis=0)[None]
    return out


def components(dD: np.ndarray, P: np.ndarray) -> dict[str, np.ndarray]:
    """ΔD (B, m, 2) and the cameras' design points P (m, 2) → component → (B,) µm."""
    ok = np.isfinite(dD).all(axis=(1, 2))
    out = {k: np.full(len(dD), np.nan) for k in COMPONENTS}
    if not ok.any():
        return out
    p = decompose.layer_params(np.nan_to_num(dD[ok]), P)
    for k, src in (("translation_md", "tx"), ("translation_cd", "ty"), ("scale_x", "dx"), ("scale_y", "dy"),
                   ("rotation", "rot"), ("shear", "shear"), ("residual", "residual")):
        if src in p:
            out[k][ok] = np.asarray(p[src], float)
    return out


def change_points(y: np.ndarray, min_len: int = MIN_BARS, c: float = PENALTY) -> dict:
    """Step changes of a series in bar order → {"starts": [index of each new segment's first bar], "means": […]}."""
    y = np.asarray(y, float)
    idx = np.flatnonzero(np.isfinite(y))
    v = y[idx]
    n = len(v)
    if n < 2 * min_len:
        return {"starts": [], "means": [float(np.mean(v))] if n else [], "sigma": None}
    dif = np.diff(v)
    sig = float(1.4826 * np.median(np.abs(dif - np.median(dif))) / np.sqrt(2)) or float(np.std(v)) or 1e-9
    pen = c * sig ** 2 * np.log(n)
    cuts: list[int] = []

    def split(a: int, b: int) -> None:
        seg = v[a:b]
        if len(seg) < 2 * min_len:
            return
        cs, cs2 = np.cumsum(seg), np.cumsum(seg ** 2)
        tot = cs2[-1] - cs[-1] ** 2 / len(seg)
        best, at = 0.0, None
        for k in range(min_len, len(seg) - min_len + 1):
            left = cs2[k - 1] - cs[k - 1] ** 2 / k
            rs, rs2 = cs[-1] - cs[k - 1], cs2[-1] - cs2[k - 1]
            right = rs2 - rs ** 2 / (len(seg) - k)
            gain = tot - left - right
            if gain > best:
                best, at = gain, k
        if at is not None and best > pen:
            cuts.append(a + at)
            split(a, a + at)
            split(a + at, b)

    split(0, n)
    cuts.sort()
    bounds = [0, *cuts, n]
    return {"starts": [int(idx[k]) for k in cuts], "means": [float(np.mean(v[a:b])) for a, b in zip(bounds, bounds[1:])],
            "sigma": sig}


def spearman(a: np.ndarray, b: np.ndarray) -> tuple[float | None, int]:
    a, b = np.asarray(a, float), np.asarray(b, float)
    ok = np.isfinite(a) & np.isfinite(b)
    n = int(ok.sum())
    if n < 4:
        return None, n
    ra, rb = _rank(a[ok]), _rank(b[ok])
    if np.std(ra) == 0 or np.std(rb) == 0:
        return None, n
    return float(np.corrcoef(ra, rb)[0, 1]), n


def _rank(x: np.ndarray) -> np.ndarray:
    order = np.argsort(x, kind="mergesort")
    r = np.empty(len(x))
    r[order] = np.arange(len(x), dtype=float)
    for v in np.unique(x):  # ties: their mean rank
        k = x == v
        if k.sum() > 1:
            r[k] = r[k].mean()
    return r
