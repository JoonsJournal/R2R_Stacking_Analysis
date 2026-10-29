"""Bar-level z-profile shape indices (design v0.3 §4.3-4.4, spec docs/D2_shape_index_spec.md).

Inputs are per-layer decomposition parameters from `decompose.closed_form` and the
layer numbers z (Stacking_num, may have gaps). Units: µm, ppm, µrad, layers.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.stats import norm
from shapely.geometry import Polygon

from .decompose import arms

THRESHOLDS_PATH = Path(__file__).with_name("thresholds.json")
SHAPE_KINDS = ["tilt", "bow", "waist", "barrel", "zigzag", "twist", "periodic"]


@lru_cache(maxsize=1)
def thresholds() -> dict:
    return json.loads(THRESHOLDS_PATH.read_text())


def _centered(z: np.ndarray) -> tuple[np.ndarray, float, float]:
    zc = (z.min() + z.max()) / 2.0
    half = max((z.max() - z.min()) / 2.0, 1.0)
    return (z - zc) / half, zc, half


def _fit(u: np.ndarray, y: np.ndarray, deg: int) -> tuple[np.ndarray, np.ndarray]:
    """Least squares polynomial in u; returns (coef low→high, residual)."""
    V = np.vander(u, deg + 1, increasing=True)
    coef, *_ = np.linalg.lstsq(V, y, rcond=None)
    return coef, y - V @ coef


# SE method override for comparisons in tests: None → thresholds()["se"]["method"]
SE_METHOD_OVERRIDE: str | None = None


def nw_lag(n: int) -> int:
    """Newey–West automatic bandwidth floor(4 (n/100)^(2/9))."""
    return int(np.floor(4.0 * (n / 100.0) ** (2.0 / 9.0)))


def _coef_cov(V: np.ndarray, Y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """LS fit of each column of Y on V; joint covariance of all coefficients.

    Returns (coef (p, m), cov (m·p, m·p), coefficient blocks ordered by column of Y).
    Newey–West HAC (Bartlett kernel) on the stacked scores, or iid. Rows must be in layer
    order (residual autocorrelation is taken along the stack).
    """
    Y = Y.reshape(len(Y), -1)
    coef, *_ = np.linalg.lstsq(V, Y, rcond=None)
    R = Y - V @ coef
    n, p = V.shape
    m = Y.shape[1]
    inv = np.linalg.inv(V.T @ V)
    cfg = thresholds().get("se", {})
    method = SE_METHOD_OVERRIDE or cfg.get("method", "hac")
    if method == "iid":
        cov = np.kron(R.T @ R / max(n - p, 1), inv)
    else:
        lag = cfg.get("lag", "auto")
        L = nw_lag(n) if lag == "auto" else int(lag)
        g = np.concatenate([V * R[:, [j]] for j in range(m)], axis=1)  # scores e_t x_t, per series
        S = g.T @ g
        for l in range(1, min(L, n - 1) + 1):
            G = g[l:].T @ g[:-l]
            S += (1.0 - l / (L + 1.0)) * (G + G.T)
        B = np.kron(np.eye(m), inv)
        cov = B @ S @ B * n / max(n - p, 1)
    return coef, cov


def _fit_se(u: np.ndarray, y: np.ndarray, deg: int) -> tuple[np.ndarray, np.ndarray]:
    """Polynomial LS fit of one series; coefficient SEs (HAC or iid, see `_coef_cov`)."""
    V = np.vander(u, deg + 1, increasing=True)
    coef, cov = _coef_cov(V, y)
    return coef[:, 0], np.sqrt(np.clip(np.diag(cov), 0, None))


def _vector_coef(V: np.ndarray, tx: np.ndarray, ty: np.ndarray, idx: int) -> tuple[np.ndarray, np.ndarray]:
    """2-vector (coef idx of t_x, coef idx of t_y) and its joint 2×2 covariance."""
    coef, cov = _coef_cov(V, np.stack([tx, ty], axis=1))
    p = V.shape[1]
    sel = [idx, p + idx]
    return coef[idx, :], cov[np.ix_(sel, sel)]


def _with_ci(out: dict, key: str, value: float, se: float) -> None:
    """Signed scalar index: value, SE, t = value/SE and symmetric 95% CI (value ± 1.96 SE)."""
    t = value / se if se > 0 else float("inf") * np.sign(value)
    out[key] = float(value)
    out[f"{key}_se"] = float(se)
    out[f"{key}_t"] = float(t)
    out[f"{key}_ci95_lo"] = float(value - 1.96 * se)
    out[f"{key}_ci95_hi"] = float(value + 1.96 * se)


CHI2_1_95 = 3.841458820694124  # χ²(1) 95% — profile-likelihood CI of the magnitude


def equivalent_t(p: float, wald: float) -> float:
    """Scalar |t| with the same two-sided tail probability as p (so t_min / t_weak apply unchanged)."""
    if p > 1e-300:
        return float(norm.isf(p / 2.0))
    return float(np.sqrt(wald))  # asymptotically equal; only for display of huge statistics


def _profile_ci(v: np.ndarray, P: np.ndarray, level: float = CHI2_1_95) -> tuple[float, float]:
    """Profile-likelihood CI of r = ‖v‖: {r ≥ 0 : min_φ (v − r u_φ)ᵀ Σ⁻¹ (v − r u_φ) ≤ χ²₁(0.95)}."""
    r_hat = float(np.linalg.norm(v))
    phi = np.linspace(0.0, 2 * np.pi, 720, endpoint=False)
    phi = np.append(phi, np.arctan2(v[1], v[0]))  # include φ̂ so prof(r̂) = 0 exactly
    U = np.stack([np.cos(phi), np.sin(phi)], axis=1)

    def prof(r: float) -> float:
        D = v[None, :] - r * U
        return float(np.einsum("ij,jk,ik->i", D, P, D).min())

    smax = float(np.sqrt(1.0 / np.linalg.eigvalsh(P).min()))  # largest component SD
    r_far = r_hat + 8.0 * smax  # ‖d‖ ≥ 8 smax ⇒ dᵀΣ⁻¹d ≥ 64 > level

    def crossing(a: float, b: float) -> float:
        """Boundary of {prof ≤ level} between a and b (one inside, one outside)."""
        a_in = prof(a) <= level
        for _ in range(60):
            mid = 0.5 * (a + b)
            if (prof(mid) <= level) == a_in:
                a = mid
            else:
                b = mid
        return 0.5 * (a + b)

    lo = 0.0 if prof(0.0) <= level else crossing(0.0, r_hat)
    hi = crossing(r_hat, r_far)
    return lo, hi


def _with_vector(out: dict, key: str, dir_key: str, v: np.ndarray, cov: np.ndarray, scale: float = 1.0,
                 flip_dir: bool = False) -> None:
    """Magnitude index of a 2-vector with a joint Wald test (χ²(2)).

    Stores: key (‖v‖), _wald (vᵀΣ⁻¹v), _p (χ²₂ tail = exp(−W/2)), _t (equivalent scalar |t|),
    _se (radial SE), _ci95_lo/_hi (profile-likelihood, asymmetric), dir_key (deg),
    {dir_key}_ci95 (± deg, delta method), {dir_key}_uncertain (‖v‖ < 3 radial SE).
    """
    v = np.asarray(v, dtype=float) * scale
    cov = np.asarray(cov, dtype=float) * scale**2
    r = float(np.linalg.norm(v))
    P = np.linalg.pinv(cov)
    wald = float(v @ P @ v)
    p = float(np.exp(-wald / 2.0))
    u = v / r if r > 0 else np.array([1.0, 0.0])
    se_r = float(np.sqrt(max(u @ cov @ u, 0.0)))
    lo, hi = _profile_ci(v, P)
    d = -v if flip_dir else v
    grad = np.array([-v[1], v[0]]) / max(r * r, 1e-300)
    se_phi = float(np.sqrt(max(grad @ cov @ grad, 0.0)))
    out[key] = r
    out[f"{key}_wald"] = wald
    out[f"{key}_p"] = p
    out[f"{key}_t"] = equivalent_t(p, wald)
    out[f"{key}_se"] = se_r
    out[f"{key}_ci95_lo"] = float(lo)
    out[f"{key}_ci95_hi"] = float(hi)
    out[dir_key] = float(np.degrees(np.arctan2(d[1], d[0])) % 360)
    out[f"{dir_key}_ci95"] = float(min(np.degrees(1.96 * se_phi), 180.0))
    out[f"{dir_key}_uncertain"] = bool(r < 3.0 * se_r)


def _on_grid(z: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Linear interpolation onto the full integer layer grid (fills missing layers)."""
    grid = np.arange(int(z.min()), int(z.max()) + 1)
    return grid, np.interp(grid, z, y)


def centre_indices(z: np.ndarray, tx: np.ndarray, ty: np.ndarray, pitch_mm: float) -> dict:
    """Tilt, Bow, Zigzag, Periodicity, Envelope from the centre trajectory c(z) = (t_x, t_y)."""
    z = np.asarray(z, dtype=float)
    out: dict = {}
    # Tilt: linear slope in µm/layer (fit on raw z), SE from fit residuals
    # Joint Wald test on (g_x, g_y) with HAC covariance (magnitude is χ(2), not t, under H0)
    zc = z - z.mean()
    g, cov_g = _vector_coef(np.vander(zc, 2, increasing=True), tx, ty, 1)
    _with_vector(out, "tilt_um_per_layer", "tilt_dir_deg", g, cov_g)
    out["tilt_x_um_per_layer"], out["tilt_y_um_per_layer"] = float(g[0]), float(g[1])

    # Bow: quadratic coefficient h (per layer²) × (N/2)²  = mid-layer sag
    u, _, half = _centered(z)
    cx, rx = _fit(u, tx, 2)
    cy, ry = _fit(u, ty, 2)
    k_bow = (z.max() - z.min() + 1) ** 2 / 4.0 / half**2
    h, cov_h = _vector_coef(np.vander(u, 3, increasing=True), tx, ty, 2)
    # bow direction: where the middle bulges towards (opposite of h)
    _with_vector(out, "bow_um", "bow_dir_deg", h, cov_h, scale=k_bow, flip_dir=True)

    # detrended trajectory on full grid
    grid, gx_det = _on_grid(z, rx)
    _, gy_det = _on_grid(z, ry)
    parity = np.where(grid % 2 == 0, 1.0, -1.0)

    # Zigzag
    zz = np.array([np.mean(parity * gx_det), np.mean(parity * gy_det)])
    out["zigzag_amp_um"] = float(2 * np.linalg.norm(zz))  # odd/even peak-to-peak offset
    dc = np.stack([np.diff(gx_det), np.diff(gy_det)], axis=1)
    if len(dc) > 3:
        w, v = np.linalg.eigh(np.cov(dc.T))
        s = dc @ v[:, -1]
        sg = np.sign(s)
        out["zigzag_sign_rate"] = float(np.mean(sg[1:] != sg[:-1]))
        s0 = s - s.mean()
        out["zigzag_rho1"] = float((s0[1:] @ s0[:-1]) / (s0 @ s0)) if s0 @ s0 > 0 else 0.0
    else:
        out["zigzag_sign_rate"], out["zigzag_rho1"] = 0.0, 0.0

    # Periodicity on c(z) after quadratic detrend and zigzag removal
    px = gx_det - parity * zz[0]
    py = gy_det - parity * zz[1]
    n = len(grid)
    nfft = 1 << int(np.ceil(np.log2(n * 16)))
    freqs = np.fft.rfftfreq(nfft)
    power = np.abs(np.fft.rfft(px, nfft)) ** 2 + np.abs(np.fft.rfft(py, nfft)) ** 2
    band = (freqs >= 1.0 / max(n / 3.0, 4.0)) & (freqs <= 1.0 / 4.0)
    if band.any():
        fpk = freqs[band][np.argmax(power[band])]
        k = np.arange(n)
        S = np.stack([np.sin(2 * np.pi * fpk * k), np.cos(2 * np.pi * fpk * k)], axis=1)
        ax, *_ = np.linalg.lstsq(S, px, rcond=None)
        ay, *_ = np.linalg.lstsq(S, py, rcond=None)
        amp = float(np.sqrt(ax @ ax + ay @ ay))
        f0 = np.fft.rfftfreq(n)
        p0 = np.abs(np.fft.rfft(px)) ** 2 + np.abs(np.fft.rfft(py)) ** 2
        b0 = (f0 >= 1.0 / max(n / 3.0, 4.0)) & (f0 <= 1.0 / 4.0)
        near = b0 & (np.abs(f0 - fpk) <= 1.5 / n)
        ratio = float(p0[near].sum() / p0[b0].sum()) if p0[b0].sum() > 0 else 0.0
        out["period_layers"] = float(1.0 / fpk)
        out["period_wavelength_mm"] = float(pitch_mm / fpk)
        out["period_amp_um"] = amp
        out["period_power_ratio"] = ratio
        rx_env = px - S @ ax
        ry_env = py - S @ ay
    else:
        out.update(period_layers=float("nan"), period_wavelength_mm=float("nan"),
                   period_amp_um=0.0, period_power_ratio=0.0)
        rx_env, ry_env = px, py

    # Envelope: residual after trend, zigzag and dominant periodic removal
    rn = np.hypot(rx_env, ry_env)
    out["envelope_rms_um"] = float(np.sqrt(np.mean(rn**2)))
    out["envelope_p99_um"] = float(np.percentile(rn, 99))
    return out


def scale_indices(z: np.ndarray, sx: np.ndarray, sy: np.ndarray, theta: np.ndarray,
                  gamma: np.ndarray) -> dict:
    """Scale-profile (waist/barrel), Scale-drift, Twist, Anisotropy, shear."""
    z = np.asarray(z, dtype=float)
    u, _, half = _centered(z)
    s = (sx + sy) / 2.0
    coef, se = _fit_se(u, s, 2)
    out: dict = {}
    # mid-layer scale minus end-layer scale (ppm): waist < 0, barrel > 0
    _with_ci(out, "scale_profile_ppm", float(-coef[2]), float(se[2]))
    out["scale_profile_x_ppm"] = float(-_fit(u, sx, 2)[0][2])
    out["scale_profile_y_ppm"] = float(-_fit(u, sy, 2)[0][2])
    zc = z - z.mean()
    zz = zc @ zc
    out["scale_drift_ppm_per_layer"] = float((zc @ (s - s.mean())) / zz)
    (_, w), (_, sw) = _fit_se(zc, theta, 1)
    _with_ci(out, "twist_urad_per_layer", float(w), float(sw))
    # Anisotropy / shear: only z-shape (slope, curvature) is observable. Their mean levels
    # (and those of θ, s) are set by the unknown camera offsets C via the R0 choice.
    aniso = sx - sy
    out["anisotropy_drift_ppm_per_layer"] = float((zc @ (aniso - aniso.mean())) / zz)
    out["anisotropy_profile_ppm"] = float(-_fit(u, aniso, 2)[0][2])  # mid − ends
    out["shear_drift_urad_per_layer"] = float((zc @ (gamma - gamma.mean())) / zz)
    out.update({k: None for k in UNOBSERVABLE})
    return out


def overlap_indices(d: np.ndarray, a: float, b: float) -> dict:
    """Overlap / Union-to-nominal on the virtual reconstruction Q_k = p_i + d_i(k) (µm, no exaggeration)."""
    p = arms(a, b)
    nominal = 4 * a * b
    inter = None
    xs = p[None, :, 0] + d[:, :, 0]
    ys = p[None, :, 1] + d[:, :, 1]
    for k in range(len(d)):
        q = Polygon(np.stack([xs[k], ys[k]], axis=1))
        if not q.is_valid:
            q = q.buffer(0)
        inter = q if inter is None else inter.intersection(q)
        if inter.is_empty:
            break
    # Union of near-identical quads: bounded by the hull of all corners (exact for convex drift).
    from shapely.geometry import MultiPoint
    hull = MultiPoint(np.stack([xs.ravel(), ys.ravel()], axis=1)).convex_hull
    return {
        "overlap_ratio": float(inter.area / nominal) if inter is not None else 0.0,
        "union_to_nominal": float(hull.area / nominal),
    }


def classify(f: dict, th: dict | None = None) -> tuple[str, list[str], list[str]]:
    """Two-tier rule-based shape label.

    Returns (label, confirmed kinds, weak kinds). For tilt/bow/twist/waist/barrel:
    confirmed = |t| > t_min (3) and above the practical floor; weak = t_weak (2) < |t| <= t_min
    and above the floor. Weak signals never enter `label`.
    """
    th = (th or thresholds())["labels"]
    t_min, t_weak = th["t_min"], th["t_weak"]
    confirmed: list[str] = []
    weak: list[str] = []

    def tier(kind: str, t: float, floor_ok: bool) -> None:
        if not floor_ok:
            return
        if abs(t) > t_min:
            confirmed.append(kind)
        elif abs(t) > t_weak:
            weak.append(kind)

    tier("tilt", f["tilt_um_per_layer_t"], f["tilt_um_per_layer"] * 100 >= th["tilt_um_per_100"])
    tier("bow", f["bow_um_t"], f["bow_um"] >= th["bow_um"])
    sp = f["scale_profile_ppm"]
    tier("waist" if sp < 0 else "barrel", f["scale_profile_ppm_t"], abs(sp) >= th["scale_profile_ppm"])
    if f["zigzag_amp_um"] >= th["zigzag_amp_um"]:
        confirmed.append("zigzag")
    tier("twist", f["twist_urad_per_layer_t"], abs(f["twist_urad_per_layer"]) >= th["twist_urad_per_layer"])
    if f["period_amp_um"] >= th["periodic_amp_um"] and f["period_power_ratio"] >= th["periodic_power_ratio"]:
        confirmed.append("periodic")
    order = {k: i for i, k in enumerate(SHAPE_KINDS)}
    confirmed.sort(key=order.get)
    weak.sort(key=order.get)
    label = "normal" if not confirmed else confirmed[0] if len(confirmed) == 1 else "mixed"
    return label, confirmed, weak


def bsi(f: dict, th: dict | None = None) -> float:
    """Simple weighted-sum Bar Shape Index in 'label threshold units'.

    TODO: replace with Mahalanobis BSI-M against a golden-bar set (design §4.4).
    """
    th = th or thresholds()
    w = th["bsi"]["weights"]
    lab = th["labels"]
    terms = {
        "tilt": f["tilt_um_per_layer"] * 100 / lab["tilt_um_per_100"],
        "bow": f["bow_um"] / lab["bow_um"],
        "zigzag": f["zigzag_amp_um"] / lab["zigzag_amp_um"],
        "scale": abs(f["scale_profile_ppm"]) / th["bsi"]["scale_ref_ppm"],
        "twist": abs(f["twist_urad_per_layer"]) / lab["twist_urad_per_layer"],
        "overlap": (1.0 - f["overlap_ratio"]) / th["bsi"]["overlap_loss_scale"],
    }
    return float(sum(w[k] * v for k, v in terms.items()) / sum(w.values()))


def bar_indices(z: np.ndarray, params: dict, d: np.ndarray, a: float, b: float, pitch_mm: float) -> dict:
    f = {}
    f.update(centre_indices(z, params["tx"], params["ty"], pitch_mm))
    f.update(scale_indices(z, params["sx"], params["sy"], params["theta"], params["gamma"]))
    f.update(overlap_indices(d, a, b))
    f["residual_rms_um"] = float(np.sqrt(np.mean(params["residual"] ** 2)))
    label, hits, weak = classify(f)
    f["shape_label"] = label
    f["shape_kinds"] = ",".join(hits)
    f["weak_kinds"] = ",".join(weak)
    f["bsi"] = bsi(f)
    return f


# Mean levels that cannot be observed before camera calibration (design §4.5).
UNOBSERVABLE_NOTE = "캘리브레이션 전 관측 불가"
UNOBSERVABLE = ["anisotropy_mean_ppm", "shear_mean_urad", "theta_mean_urad", "scale_mean_ppm"]

# Indices that must not change under any constant per-corner offset (design §4.5).
REFERENCE_INVARIANT = [
    "tilt_um_per_layer", "tilt_dir_deg", "bow_um", "zigzag_amp_um", "zigzag_sign_rate", "zigzag_rho1",
    "period_layers", "period_amp_um", "envelope_rms_um", "scale_profile_ppm", "scale_drift_ppm_per_layer",
    "twist_urad_per_layer", "anisotropy_drift_ppm_per_layer", "anisotropy_profile_ppm",
    "shear_drift_urad_per_layer", "overlap_ratio", "union_to_nominal",
]
