"""Trend segments and events of a bar (PLAN T1 · B1 · X4 · X5; bar doc 1.1 · 1.6 · 2.4; D2 2.13). numpy only.

Signals over the layers (layer order, Datum displacements of the analysis core):
  tilt_md  t_x(k)          tilt_cd  t_y(k)         scale  Δ̄(k) = (Δx + Δy)/2        twist  R(k) (rotation)
  zigzag   z(k) = mean(even) − mean(odd) of the stacking-direction t in a window of ±5 layers
  jitter   J(k) = moving standard deviation (21 layers) of the t residual from its segment fits
Per camera (cam_segments, on demand): FP × d_x, d_y.

Segmentation (segment()): piecewise straight lines, a jump allowed at a boundary. Change points by dynamic
programming on a grid of candidate boundaries every GRID layers, penalty β = c σ̂² ln N (σ̂ = robust scale of the
first differences / √2, c = 3), minimum MIN_LEN layers per segment, one segment below MIN_N layers. Each boundary is
then refined layer by layer within ±GRID (approval 2). A boundary is a step when the jump has HAC |t| > 3 and is
at least the floor, a kink when the line is continuous but the slopes differ with HAC |t| > 3; otherwise the two
segments are merged. Spikes: residuals beyond 4 σ̂.
Classes: flat (HAC |t| ≤ 2 or |slope| < floor), up / down (|t| > 3 and ≥ floor), weak_up / weak_down
(2 < |t| ≤ 3); neighbouring flats are merged; jitter: jitter_up when a segment's level is ≥ 2× the one before.
Pattern of a change (2.4, in this order): one camera (its change ≥ 3× the others' RMS and ≥ the floor) →
single_cam; else the camera change vectors projected on translation / scale / rotation / shear: one explaining
≥ 60 % → that one; else mixed (the top two named).
Segment shares (1.6): Δ / (Σ Δ of the metric's segments + its steps), signed; None when that total is below the
floor. Margin used (%p): the segment's change of the decisive point's displacement (its part up to the cause
layer) on the decisive axis, × sign(d) / design margin.
Values are settings (thresholds.json "trend")."""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from . import indices

METRICS = ["tilt_md", "tilt_cd", "scale", "twist", "zigzag", "jitter"]
EVENT_SIGNALS = ("tilt_md", "tilt_cd", "scale", "twist")  # PLAN B1: events from t_x · t_y · s̄ · θ (zigzag / jitter: segments only)
PATTERNS = ["translation", "scale", "rotation", "shear"]
DEFAULTS = {"c": 3.0, "min_len": 15, "min_n": 60, "grid": 5, "grid_long": 10, "long_n": 400, "min_len_smooth": 30, "t_strong": 3.0, "t_weak": 2.0, "spike_sigma": 4.0,
            "jitter_window": 21, "jitter_ratio": 2.0, "zigzag_window": 5, "event_window": 10,
            "single_cam_ratio": 3.0, "pattern_share": 0.6,
            "floor_slope_per_100": {"tilt_md": 0.5, "tilt_cd": 0.5, "scale": 0.5, "twist": 0.5, "zigzag": 0.3, "jitter": 0.3},
            "floor_step_um": {"tilt_md": 0.5, "tilt_cd": 0.5, "scale": 0.5, "twist": 0.5, "zigzag": 0.3, "jitter": 0.3},
            "floor_cam_um": 0.5}


@lru_cache(maxsize=1)
def settings() -> dict:
    t = dict(DEFAULTS)
    t.update({k: v for k, v in indices.thresholds().get("trend", {}).items() if not k.startswith("_")})
    return t


# ---------------------------------------------------------------- straight-line fits on prefix sums

class _Sums:
    """Prefix sums for O(1) least-squares lines over any [i, j) of the series."""

    def __init__(self, x: np.ndarray, y: np.ndarray):
        z = lambda a: np.concatenate([[0.0], np.cumsum(a)])  # noqa: E731
        self.n = z(np.ones_like(x))
        self.x, self.y, self.xx, self.xy, self.yy = z(x), z(y), z(x * x), z(x * y), z(y * y)

    def sse(self, i: int, j: int) -> float:
        n = self.n[j] - self.n[i]
        if n < 2:
            return 0.0
        sx, sy = self.x[j] - self.x[i], self.y[j] - self.y[i]
        sxx, sxy, syy = self.xx[j] - self.xx[i], self.xy[j] - self.xy[i], self.yy[j] - self.yy[i]
        vx = sxx - sx * sx / n
        vy = syy - sy * sy / n
        cxy = sxy - sx * sy / n
        return max(vy - (cxy * cxy / vx if vx > 0 else 0.0), 0.0)


    def sse_to(self, i: np.ndarray, j: int) -> np.ndarray:
        """SSE of the lines over [i_k, j) for every start i_k at once (the DP's inner loop)."""
        n = self.n[j] - self.n[i]
        sx, sy = self.x[j] - self.x[i], self.y[j] - self.y[i]
        sxx, sxy, syy = self.xx[j] - self.xx[i], self.xy[j] - self.xy[i], self.yy[j] - self.yy[i]
        with np.errstate(divide="ignore", invalid="ignore"):
            vx = sxx - sx * sx / n
            vy = syy - sy * sy / n
            cxy = sxy - sx * sy / n
            v = vy - np.where(vx > 0, cxy * cxy / vx, 0.0)
        return np.where(n >= 2, np.maximum(v, 0.0), 0.0)


def _robust_sigma(y: np.ndarray) -> float:
    d = np.diff(y[np.isfinite(y)])
    if len(d) < 3:
        return float(np.nanstd(y)) or 1e-9
    mad = np.median(np.abs(d - np.median(d)))
    return max(float(mad / 0.6745 / np.sqrt(2)), 1e-9)


def _line(x: np.ndarray, y: np.ndarray, min_lag: int = 0) -> dict:
    """OLS line with a HAC (Newey–West) slope SE and the prediction SE at the ends. min_lag = the window of a
    windowed signal (zigzag, jitter: neighbouring values share most of their layers): HAC over at least that many
    lags, and the variance at least that of the line through the means of non-overlapping windows (n / window
    independent values; fewer than 5 → no slope test) — rc4 0-1: Newey–West alone understated it on short
    segments."""
    n = len(x)
    xm = x.mean()
    X = np.column_stack([np.ones(n), x - xm])
    coef, *_ = np.linalg.lstsq(X, y, rcond=None)
    r = y - X @ coef
    XtXi = np.linalg.pinv(X.T @ X)
    L = min(max(int(np.floor(4 * (n / 100) ** (2 / 9))), min_lag), max(n - 2, 0))
    S = (X * r[:, None]).T @ (X * r[:, None])
    for lag in range(1, L + 1):
        w = 1 - lag / (L + 1)
        G = (X[lag:] * r[lag:, None]).T @ (X[:-lag] * r[:-lag, None])
        S += w * (G + G.T)
    V = XtXi @ S @ XtXi
    if min_lag > 1:
        nb = n // min_lag
        if nb < 5:  # too few independent values for a t test (≤ 2 degrees of freedom): no slope test (flat)
            V = V * 0 + np.diag([np.inf, np.inf])
        else:
            xb = x[:nb * min_lag].reshape(nb, min_lag).mean(1)
            yb = y[:nb * min_lag].reshape(nb, min_lag).mean(1)
            Xb = np.column_stack([np.ones(nb), xb - xm])
            cb, *_ = np.linalg.lstsq(Xb, yb, rcond=None)
            rb = yb - Xb @ cb
            vb = np.linalg.pinv(Xb.T @ Xb) * float(rb @ rb) / max(nb - 2, 1)
            if vb[1, 1] > V[1, 1]:
                V = V * (vb[1, 1] / V[1, 1]) if V[1, 1] > 0 else vb
    return {"a": float(coef[0]), "b": float(coef[1]), "xm": float(xm), "V": V, "resid": r, "n": n}


def _ci(b: float, se: float) -> dict:
    """95 % CI of a slope in µm/100층; None when there is no slope test (a windowed signal's short segment)."""
    if not np.isfinite(se):
        return {"ci_low": None, "ci_high": None}
    return {"ci_low": (b - 1.96 * se) * 100, "ci_high": (b + 1.96 * se) * 100}


def _at(f: dict, x: float) -> float:
    return f["a"] + f["b"] * (x - f["xm"])


def _se_at(f: dict, x: float) -> float:
    v = np.array([1.0, x - f["xm"]])
    return float(np.sqrt(max(v @ f["V"] @ v, 0.0)))


# ---------------------------------------------------------------- segmentation

def _dp(s: _Sums, n: int, beta: float, min_len: int, grid: int) -> list[int]:
    """Boundaries (start indices of segments 2…) minimising Σ SSE + β · segments on a candidate grid."""
    cand = np.array([0] + [k for k in range(min_len, n - min_len + 1) if k % grid == 0] + [n])
    m = len(cand)
    best = np.full(m, np.inf)
    prev = np.full(m, -1)
    best[0] = 0.0
    for j in range(1, m):
        ok = cand[j] - cand[:j] >= min_len
        if not ok.any():
            continue
        c = np.where(ok, best[:j] + s.sse_to(cand[:j], int(cand[j])) + beta, np.inf)
        i = int(np.argmin(c))
        if np.isfinite(c[i]):
            best[j], prev[j] = c[i], i
    out, j = [], m - 1
    while j > 0 and prev[j] >= 0:
        i = int(prev[j])
        if i > 0:
            out.append(int(cand[i]))
        j = i
    return sorted(out)


def _refine(s: _Sums, n: int, bounds: list[int], min_len: int, grid: int) -> list[int]:
    """Each boundary moved layer by layer within ±grid to the least total SSE (approval 2), neighbours fixed."""
    b = list(bounds)
    for _ in range(2):
        for k in range(len(b)):
            lo = (b[k - 1] if k else 0) + min_len
            hi = (b[k + 1] if k + 1 < len(b) else n) - min_len
            left, right = (b[k - 1] if k else 0), (b[k + 1] if k + 1 < len(b) else n)
            best, at = np.inf, b[k]
            for c in range(max(lo, b[k] - grid), min(hi, b[k] + grid) + 1):
                v = s.sse(left, c) + s.sse(c, right)
                if v < best:
                    best, at = v, c
            b[k] = at
    return b


def _collapse_short(s: _Sums, n: int, bounds: list[int], beta: float, min_len: int) -> list[int]:
    """A short middle segment (≤ 2 min_len) is often a steep ramp standing in for a jump: replace its two
    boundaries by one (the best row inside it) when that costs no more (Σ SSE + β per segment)."""
    b = list(bounds)
    k = 0
    while k + 1 < len(b):
        i0, i1 = b[k], b[k + 1]
        left, right = (b[k - 1] if k else 0), (b[k + 2] if k + 2 < len(b) else n)
        if i1 - i0 <= 2 * min_len:
            cur = s.sse(left, i0) + s.sse(i0, i1) + s.sse(i1, right) + beta
            best, at = np.inf, None
            for c in range(max(i0 - min_len // 3, left + min_len), min(i1 + min_len // 3, right - min_len) + 1):
                v = s.sse(left, c) + s.sse(c, right)
                if v < best:
                    best, at = v, c
            if at is not None and best <= cur:
                b[k:k + 2] = [at]
                continue
        k += 1
    return b


def segment(z: np.ndarray, y: np.ndarray, metric: str, cfg: dict | None = None, smooth: int = 0) -> dict:
    """Segments, boundaries (step / kink) and spikes of one signal. z: layer numbers, y: values (NaN allowed).
    smooth = the window of a windowed signal (zigzag, jitter): σ̂ from the spread about one line (its first
    differences are too small) and HAC over at least that many lags."""
    cfg = cfg or settings()
    ok = np.isfinite(y)
    z, y = np.asarray(z, float)[ok], np.asarray(y, float)[ok]
    n = len(y)
    if n < 3:
        return {"segments": [], "boundaries": [], "spikes": [], "sigma": None}
    if smooth:
        r0 = y - np.polyval(np.polyfit(z, y, 1), z)
        sig = max(float(1.4826 * np.median(np.abs(r0 - np.median(r0)))), 1e-9)
    else:
        sig = _robust_sigma(y)
    beta = cfg["c"] * sig * sig * np.log(n)
    s = _Sums(z, y)
    # rc4: a windowed signal's segments are at least min_len_smooth layers (30); a long bar's candidate grid is
    # coarser (P7: the DP is quadratic in candidates) — the ±grid refinement still places a boundary layer by layer
    min_len = int(cfg["min_len_smooth"]) if smooth else int(cfg["min_len"])
    grid = int(cfg["grid_long"]) if n > cfg["long_n"] else int(cfg["grid"])
    bounds = [] if n < cfg["min_n"] else _refine(s, n, _dp(s, n, beta, min_len, grid), min_len, grid)
    bounds = _collapse_short(s, n, bounds, beta, min_len)
    memo: dict = {}

    def fit(a: int, b: int) -> dict:  # line fits are re-used while boundaries are dropped one by one
        if (a, b) not in memo:
            memo[(a, b)] = _line(z[a:b], y[a:b], smooth)
        return memo[(a, b)]
    floor_b = cfg["floor_slope_per_100"].get(metric, 0.5) / 100.0
    floor_j = cfg["floor_step_um"].get(metric, 0.5)
    # boundaries: step, kink, or merged (a few rounds at most: the kink re-fit can move a boundary back and forth)
    for _round in range(4 * len(bounds) + 6):
        edges = [0, *bounds, n]
        fits = [fit(edges[i], edges[i + 1]) for i in range(len(edges) - 1)]
        kinds, drop, weak = [], None, []
        for k, b in enumerate(bounds):
            L, R = fits[k], fits[k + 1]
            xb = (z[b - 1] + z[b]) / 2
            jump = _at(R, xb) - _at(L, xb)
            se = np.hypot(_se_at(L, xb), _se_at(R, xb)) or 1e-12
            dslope = R["b"] - L["b"]
            se_s = np.sqrt(max(L["V"][1, 1] + R["V"][1, 1], 0.0)) or 1e-12
            if abs(jump / se) > cfg["t_strong"] and abs(jump) >= floor_j:
                kinds.append(("step", jump, jump / se))
            elif abs(dslope / se_s) > cfg["t_strong"] and abs(dslope) >= floor_b:
                kinds.append(("kink", dslope * 100, dslope / se_s))
            else:
                kinds.append(None)
                drop = k if drop is None else drop
                weak.append(k)
        if drop is None:
            # a kink is a bend of one continuous line: its layer by a hinge fit (the jump-allowed fit drifts there)
            moved = False
            for k, kd in enumerate(kinds):
                if kd[0] != "kink":
                    continue
                left, right = (bounds[k - 1] if k else 0), (bounds[k + 1] if k + 1 < len(bounds) else n)
                nb = _hinge(z, y, left, bounds[k], right, min_len, 2 * grid)
                if nb != bounds[k]:
                    bounds[k], moved = nb, True
            if not moved or _round >= 4 * len(bounds) + 4:
                break
            continue
        # not a step nor a kink: the two segments are one — every such boundary that has a qualified (or no)
        # neighbour at once, else the first; the next round checks the merged lines again
        lone = [k for k in weak if (k - 1 not in weak) and (k + 1 not in weak)] or [drop]
        for k in sorted(lone, reverse=True):
            bounds.pop(k)
    segs = []
    for i, f in enumerate(fits):
        a, b = edges[i], edges[i + 1]
        t = f["b"] / np.sqrt(f["V"][1, 1]) if f["V"][1, 1] > 0 else 0.0
        se = np.sqrt(max(f["V"][1, 1], 0.0))
        slope = f["b"] * 100
        segs.append({"metric": metric, "i0": a, "i1": b, "k_start": int(z[a]), "k_end": int(z[b - 1]),
                     "slope_um_per_100": slope, "delta_um": _at(f, z[b - 1]) - _at(f, z[a]),
                     "fit_start": _at(f, z[a]), "fit_end": _at(f, z[b - 1]),
                     "t_hac": float(t), **_ci(f["b"], se),
                     "class": _klass(t, abs(f["b"]), floor_b, cfg)})
    # neighbouring flats are one (re-fitted)
    merged = []
    for sg in segs:
        if merged and sg["class"] == "flat" and merged[-1]["class"] == "flat" and not _step_between(merged[-1], sg, kinds, segs):
            a, b = merged[-1]["i0"], sg["i1"]
            f = fit(a, b)
            t = f["b"] / np.sqrt(f["V"][1, 1]) if f["V"][1, 1] > 0 else 0.0
            se = np.sqrt(max(f["V"][1, 1], 0.0))
            merged[-1] = {**merged[-1], "i1": b, "k_end": int(z[b - 1]), "slope_um_per_100": f["b"] * 100,
                          "delta_um": _at(f, z[b - 1]) - _at(f, z[a]), "fit_start": _at(f, z[a]), "fit_end": _at(f, z[b - 1]),
                          "t_hac": float(t), **_ci(f["b"], se),
                          "class": _klass(t, abs(f["b"]), floor_b, cfg)}
        else:
            merged.append(sg)
    boundaries = [{"layer": int(z[b]), "kind": kd[0], "size": float(kd[1]), "t": float(kd[2]), "metric": metric}
                  for b, kd in zip(bounds, kinds) if kd is not None and any(m["i0"] == b for m in merged)]
    # spikes: residuals beyond spike_sigma σ̂ of the final fits
    yfit = np.empty(n)
    for m in merged:
        f = fit(m["i0"], m["i1"])
        yfit[m["i0"]:m["i1"]] = _at(f, z[m["i0"]:m["i1"]])
    res = y - yfit
    rs = 1.4826 * np.median(np.abs(res - np.median(res))) or sig
    spikes = [{"layer": int(z[i]), "kind": "spike", "size": float(res[i]), "t": float(res[i] / rs), "metric": metric}
              for i in np.nonzero(np.abs(res) > cfg["spike_sigma"] * rs)[0]]
    for m in merged:
        m["direction"] = 0 if m["class"] == "flat" else (1 if m["slope_um_per_100"] > 0 else -1)
    return {"segments": merged, "boundaries": boundaries, "spikes": spikes, "sigma": sig, "z": z, "fit": yfit, "resid": res}


def _hinge(z: np.ndarray, y: np.ndarray, left: int, b: int, right: int, min_len: int, reach: int) -> int:
    """The bend of a continuous two-piece line over rows [left, right): the row within ±reach of b with the least SSE
    (all candidate rows at once through their normal equations)."""
    zz, yy = z[left:right], y[left:right]
    cs = np.arange(max(left + min_len, b - reach), min(right - min_len, b + reach) + 1)
    if not len(cs):
        return b
    d = zz[None, :] - z[cs][:, None]  # (C, n)
    X = np.stack([np.ones_like(d), np.minimum(d, 0), np.maximum(d, 0)], axis=2)  # (C, n, 3)
    XtX = np.einsum("cni,cnj->cij", X, X)
    Xty = np.einsum("cni,n->ci", X, yy)
    coef = np.linalg.solve(XtX + 1e-12 * np.eye(3), Xty[..., None])[..., 0]
    sse = float(yy @ yy) - np.einsum("ci,ci->c", coef, Xty)
    return int(cs[int(np.argmin(sse))])


def _step_between(a: dict, b: dict, kinds: list, segs: list) -> bool:
    idx = next((k for k, s in enumerate(segs) if s["i0"] == b["i0"]), None)
    return idx is not None and idx > 0 and kinds[idx - 1] is not None and kinds[idx - 1][0] == "step"


def _klass(t: float, slope_abs: float, floor: float, cfg: dict) -> str:
    if abs(t) <= cfg["t_weak"] or slope_abs < floor:
        return "flat"
    if abs(t) > cfg["t_strong"]:
        return "up" if t > 0 else "down"
    return "weak_up" if t > 0 else "weak_down"


# ---------------------------------------------------------------- signals

def signals(z, odd, params: dict, stacking: str | None, cfg: dict | None = None) -> dict[str, np.ndarray]:
    """The five direct signals (jitter comes from the t residuals, see analyze)."""
    cfg = cfg or settings()
    tx, ty = np.asarray(params["tx"], float), np.asarray(params["ty"], float)
    out = {"tilt_md": tx, "tilt_cd": ty, "scale": (np.asarray(params["dx"], float) + np.asarray(params["dy"], float)) / 2,
           "twist": np.asarray(params["rot"], float)}
    odd = np.asarray(odd, bool)

    def zz(t):  # windowed mean(even) − mean(odd) through cumulative sums
        w = int(cfg["zigzag_window"])
        ok = np.isfinite(t)
        v0 = np.where(ok, t, 0.0)
        ev, od = (~odd) & ok, odd & ok
        cs = lambda a: np.concatenate([[0.0], np.cumsum(a)])  # noqa: E731
        se, ne, so, no = cs(v0 * ev), cs(ev.astype(float)), cs(v0 * od), cs(od.astype(float))
        k = np.arange(len(t))
        lo, hi = np.maximum(0, k - w), np.minimum(len(t), k + w + 1)
        with np.errstate(divide="ignore", invalid="ignore"):
            e = (se[hi] - se[lo]) / (ne[hi] - ne[lo])
            o = (so[hi] - so[lo]) / (no[hi] - no[lo])
        return np.where((ne[hi] - ne[lo] > 0) & (no[hi] - no[lo] > 0), e - o, np.nan)
    if stacking == "X":
        out["zigzag"] = zz(tx)
    elif stacking == "Y":
        out["zigzag"] = zz(ty)
    else:  # no stacking information: the axis with the larger parity difference
        a, b = zz(tx), zz(ty)
        out["zigzag"] = a if np.nanmean(np.abs(a)) >= np.nanmean(np.abs(b)) else b
    return out


def _moving_std(r: np.ndarray, w: int) -> np.ndarray:
    """Moving sample SD over w rows (centred, finite values only, ≥ 3 of them) through cumulative sums."""
    ok = np.isfinite(r)
    v = np.where(ok, r, 0.0)
    cs = lambda a: np.concatenate([[0.0], np.cumsum(a)])  # noqa: E731
    c1, c2, cn = cs(v), cs(v * v), cs(ok.astype(float))
    h = w // 2
    k = np.arange(len(r))
    lo, hi = np.maximum(0, k - h), np.minimum(len(r), k + h + 1)
    n = cn[hi] - cn[lo]
    s1, s2 = c1[hi] - c1[lo], c2[hi] - c2[lo]
    with np.errstate(divide="ignore", invalid="ignore"):
        var = (s2 - s1 * s1 / n) / (n - 1)
    return np.where(n >= 3, np.sqrt(np.maximum(var, 0.0)), np.nan)


# ---------------------------------------------------------------- pattern of a change (2.4)

def pattern(vec: np.ndarray, xi: np.ndarray, names: list[str], cfg: dict | None = None) -> dict:
    """vec (m, 2) the cameras' change, xi (m, 2) their normalised design positions → pattern, camera, shares."""
    cfg = cfg or settings()
    ok = np.isfinite(vec).all(axis=1) & np.isfinite(xi).all(axis=1)
    v, p = vec[ok], xi[ok]
    nm = [n for n, o in zip(names, ok) if o]
    if len(v) < 3:
        return {"pattern": "mixed", "pattern_cam": None, "shares": {}}
    mag = np.hypot(v[:, 0], v[:, 1])
    j = int(np.argmax(mag))
    others = np.delete(mag, j)
    rms = float(np.sqrt(np.mean(others ** 2))) if len(others) else 0.0
    if mag[j] >= cfg["single_cam_ratio"] * rms and mag[j] >= cfg["floor_cam_um"]:
        return {"pattern": "single_cam", "pattern_cam": nm[j], "shares": {}}
    m = len(v)
    ex, ey = np.zeros(2 * m), np.zeros(2 * m)
    ex[0::2], ey[1::2] = 1, 1
    sx, sy = np.zeros(2 * m), np.zeros(2 * m)
    sx[0::2], sy[1::2] = p[:, 0], p[:, 1]
    rot, sh = np.zeros(2 * m), np.zeros(2 * m)
    rot[0::2], rot[1::2] = -p[:, 1], p[:, 0]
    sh[0::2], sh[1::2] = p[:, 1], p[:, 0]
    B = np.column_stack([ex, ey, sx, sy, rot, sh])
    y = v.reshape(-1)
    coef, *_ = np.linalg.lstsq(B, y, rcond=None)
    tot = float(y @ y) or 1e-12
    parts = {"translation": B[:, :2] @ coef[:2], "scale": B[:, 2:4] @ coef[2:4], "rotation": B[:, 4] * coef[4], "shear": B[:, 5] * coef[5]}
    shares = {k: float(q @ q) / tot for k, q in parts.items()}
    shares["local"] = float(np.sum((y - B @ coef) ** 2)) / tot
    top = sorted(shares.items(), key=lambda kv: -kv[1])
    if top[0][0] in PATTERNS and top[0][1] >= cfg["pattern_share"]:
        return {"pattern": top[0][0], "pattern_cam": None, "shares": shares}
    return {"pattern": "mixed", "pattern_cam": None, "shares": shares, "top2": [top[0][0], top[1][0]]}


def _cam_fit_change(z: np.ndarray, dc: np.ndarray, i0: int, i1: int) -> np.ndarray:
    """(m, 2): each camera's fitted change over rows [i0, i1)."""
    out = np.full((dc.shape[1], 2), np.nan)
    zz = z[i0:i1]
    for j in range(dc.shape[1]):
        for a in (0, 1):
            y = dc[i0:i1, j, a]
            ok = np.isfinite(y)
            if ok.sum() >= 3:
                b, c = np.polyfit(zz[ok], y[ok], 1)
                out[j, a] = b * (zz[-1] - zz[0])
    return out


def _window_change(z: np.ndarray, a: np.ndarray, k: int, w: int, lo: int, hi: int) -> np.ndarray:
    """Mean of the w rows after row k minus the w rows before (within [lo, hi)), per trailing axes."""
    before = a[max(lo, k - w):k]
    after = a[k:min(hi, k + w)]
    with np.errstate(all="ignore"):
        return np.nanmean(after, axis=0) - np.nanmean(before, axis=0)


# ---------------------------------------------------------------- one bar

def analyze(z, odd, params: dict, dc: np.ndarray, xi: np.ndarray, names: list[str], stacking: str | None = None,
            decisive: dict | None = None, cfg: dict | None = None) -> dict:
    """Segments (6 metrics), events (steps, kinks, spikes) of one bar.
    z, odd (N,); params: tx ty dx dy rot shear (N,); dc (N, m, 2) the cameras' Datum displacements; xi (m, 2);
    decisive: {index, axis 0|1, design_um, d_um, layer} of the cause (for margin_pp), or None."""
    cfg = cfg or settings()
    z = np.asarray(z, float)
    odd = np.asarray(odd, bool)
    dc = np.asarray(dc, float)
    xi = np.asarray(xi, float)
    sig = signals(z, odd, params, stacking, cfg)
    res = {}
    for k in ["tilt_md", "tilt_cd", "scale", "twist"]:
        res[k] = segment(z, sig[k], k, cfg)
    res["zigzag"] = segment(z, sig["zigzag"], "zigzag", cfg, smooth=2 * int(cfg["zigzag_window"]) + 1)
    # jitter: the moving SD of the t residual from the t segment fits
    rr = np.full(len(z), np.nan)
    for k in ("tilt_md", "tilt_cd"):
        r = res[k]
        if r["segments"]:
            full = np.full(len(z), np.nan)
            full[np.isfinite(sig[k])] = r["resid"]
            rr = np.where(np.isfinite(rr), np.sqrt((rr ** 2 + full ** 2) / 2), full)
    jit = _moving_std(rr, int(cfg["jitter_window"]))
    res["jitter"] = segment(z, jit, "jitter", cfg, smooth=int(cfg["jitter_window"]))
    js = res["jitter"]["segments"]
    for i, s in enumerate(js):  # jitter: a level ≥ jitter_ratio × the one before
        lvl = lambda q: (q["fit_start"] + q["fit_end"]) / 2  # noqa: E731
        s["class"] = "jitter_up" if i and lvl(js[i - 1]) > 0 and lvl(s) >= cfg["jitter_ratio"] * lvl(js[i - 1]) else "flat"
        s["direction"] = 1 if s["class"] == "jitter_up" else 0
    comps = {"tx": sig["tilt_md"], "ty": sig["tilt_cd"], "dx": np.asarray(params["dx"], float), "dy": np.asarray(params["dy"], float),
             "rot": np.asarray(params["rot"], float), "shear": np.asarray(params["shear"], float)}
    C = np.column_stack([comps[k] for k in comps])
    segments, events = [], []
    zidx = {int(v): i for i, v in enumerate(z)}
    for metric in METRICS:
        r = res[metric]
        total = sum(s["delta_um"] for s in r["segments"]) + sum(b["size"] for b in r["boundaries"] if b["kind"] == "step")
        floor = cfg["floor_step_um"].get(metric, 0.5)
        for s in r["segments"]:
            i0, i1 = zidx[s["k_start"]], zidx[s["k_end"]] + 1
            cv = _cam_fit_change(z, dc, i0, i1)
            pt = pattern(cv, xi, names, cfg)
            seg = {k: s[k] for k in ("metric", "k_start", "k_end", "slope_um_per_100", "delta_um", "direction", "t_hac",
                                      "ci_low", "ci_high", "class", "fit_start", "fit_end")}
            seg["index_share"] = (100.0 * s["delta_um"] / total) if metric != "jitter" and abs(total) >= floor else None
            seg["margin_pp"] = _margin_pp(z, dc, s, decisive)
            seg["cam_vectors"] = [{"cam": n, "dx_um": _f(v[0]), "dy_um": _f(v[1])} for n, v in zip(names, cv)]
            seg.update(pattern=pt["pattern"], pattern_cam=pt["pattern_cam"], pattern_top2=pt.get("top2"))
            segments.append(seg)
        for b in ([*r["boundaries"], *r["spikes"]] if metric in EVENT_SIGNALS else []):
            i = zidx.get(b["layer"])
            if i is None:
                continue
            seg_of = next((s for s in r["segments"] if s["k_start"] <= b["layer"] <= s["k_end"]), None)
            lo = zidx[seg_of["k_start"]] if seg_of and b["kind"] == "spike" else 0
            hi = zidx[seg_of["k_end"]] + 1 if seg_of and b["kind"] == "spike" else len(z)
            if b["kind"] == "spike":
                cc = dc[i] - np.nanmean(dc[max(lo, i - 3):i], axis=0) if i > lo else np.full(dc.shape[1:], np.nan)
                comp = C[i] - np.nanmean(C[max(lo, i - 3):i], axis=0) if i > lo else np.full(C.shape[1], np.nan)
            else:
                w = int(cfg["event_window"])
                cc = _window_change(z, dc, i, w, lo, hi)
                comp = _window_change(z, C, i, w, lo, hi)
            pt = pattern(cc, xi, names, cfg)
            events.append({"layer": b["layer"], "kind": b["kind"], "signal": metric, "size": b["size"], "t": b["t"],
                           "comp_change": {k: _f(v) for k, v in zip(comps, comp)},
                           "cam_change": [{"cam": n, "dx_um": _f(v[0]), "dy_um": _f(v[1])} for n, v in zip(names, cc)],
                           "pattern": pt["pattern"], "pattern_cam": pt["pattern_cam"], "pattern_top2": pt.get("top2")})
    events.sort(key=lambda e: (e["layer"], e["signal"]))
    return {"segments": segments, "events": events}


def _f(v) -> float | None:
    return float(v) if v is not None and np.isfinite(v) else None


def _margin_pp(z, dc, s: dict, dec: dict | None) -> float | None:
    """The segment's change of the decisive point's displacement (up to the cause layer) on the decisive axis, in
    %p of the design margin, positive = used margin."""
    if not dec or not dec.get("design_um"):
        return None
    last = min(s["k_end"], dec["layer"])
    if last <= s["k_start"]:
        return 0.0
    m = (z >= s["k_start"]) & (z <= last)
    y = dc[m, dec["index"], dec["axis"]]
    zz = z[m]
    ok = np.isfinite(y)
    if ok.sum() < 3:
        return None
    b, _ = np.polyfit(zz[ok], y[ok], 1)
    delta = b * (zz[-1] - zz[0])
    return float(100.0 * delta * (1.0 if dec["d_um"] >= 0 else -1.0) / dec["design_um"])


def cam_segments(z, dc: np.ndarray, names: list[str], cfg: dict | None = None) -> list[dict]:
    """Per camera and axis (FP × d_x, d_y): the segments of its displacement (API, on demand)."""
    out = []
    for j, n in enumerate(names):
        for a, ax in ((0, "dx"), (1, "dy")):
            r = segment(z, dc[:, j, a], "tilt_md" if a == 0 else "tilt_cd", cfg)
            for s in r["segments"]:
                out.append({"cam": n, "axis": ax, **{k: s.get(k) for k in ("k_start", "k_end", "slope_um_per_100", "delta_um", "class", "t_hac",
                                                                      "fit_start", "fit_end")}})  # fit_*: the W6 fit line
            for b in r["boundaries"]:
                out.append({"cam": n, "axis": ax, "event": b["kind"], "layer": b["layer"], "size": b["size"]})
    return out
