"""Bar-level z-profile shape indices (design v0.3 §4.3-4.4, spec docs/D2_shape_index_spec.md).

Inputs are per-layer decomposition parameters from `decompose.layer_params` and the
layer numbers z (Stacking_num, may have gaps). Units: µm, µm/100 layers, layers — none depends on the
design size a, b (v0.6, D2 §2.10); ppm / µrad are display references only when a size is configured.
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
# The odd/even stagger is the designed stacking (even layers −1100 µm): it is removed before every index
# (pipeline.analyze_fp) and is never a shape kind. Its deviation from the design value
# (parity_offset_error_*) is still computed and shown as a number in the detail indices only.
SHAPE_KINDS = ["tilt", "bow", "s_shape", "waist", "barrel", "zigzag", "twist", "periodic", "step", "kink"]
EVENT_KINDS = {"step": "step", "kink": "kink"}  # B8: a confirmed event of the trend segmentation → that shape kind
EVENT_SIGNALS = ("tilt_md", "tilt_cd", "scale", "twist")
S_PEAK = 2.0 / (3.0 * np.sqrt(3.0))  # max |u³ − u| on [−1, 1]: the S bulge of a unit cubic term


@lru_cache(maxsize=1)
def thresholds() -> dict:
    return json.loads(THRESHOLDS_PATH.read_text(encoding="utf-8"))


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
    # (v − r u)ᵀ P (v − r u) = vᵀPv − 2 r uᵀPv + r² uᵀPu, the three terms once (rc4 P7: the einsum per bisection
    # step was the largest part of a recompute)
    k_vv = float(v @ P @ v)
    a_uv = U @ (P @ v)
    c_uu = np.einsum("ij,jk,ik->i", U, P, U)

    def prof(r: float) -> float:
        with np.errstate(over="ignore", invalid="ignore"):  # r near r_far of a singular Σ: inf (outside)
            return float((k_vv - 2.0 * r * a_uv + r * r * c_uu).min())

    smax = float(np.sqrt(1.0 / max(np.linalg.eigvalsh(P).min(), 1e-300)))  # largest component SD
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


def _parity_sign(z: np.ndarray, odd: np.ndarray | None = None) -> np.ndarray:
    """+1 for even layers, −1 for odd (so even − odd = 2 × coefficient); `odd` = the normalised odd
    column (D4), else the layer numbers' parity."""
    o = np.asarray(z) % 2 == 1 if odd is None else np.asarray(odd, dtype=bool)
    return np.where(o, -1.0, 1.0)


def _nan_vector(out: dict, key: str, dir_key: str) -> None:
    nan = float("nan")
    for suf in ("", "_wald", "_p", "_t", "_se", "_ci95_lo", "_ci95_hi"):
        out[f"{key}{suf}"] = nan
    out[dir_key], out[f"{dir_key}_ci95"], out[f"{dir_key}_uncertain"] = nan, nan, True


def _moving_mean(x: np.ndarray, w: int) -> np.ndarray:
    c = np.cumsum(np.vstack([np.zeros((1, x.shape[1])), x]), axis=0)
    return (c[w:] - c[:-w]) / w


def _parity_design(z: np.ndarray, odd: np.ndarray | None) -> tuple[np.ndarray, np.ndarray, float] | None:
    """[1, u, u², s, s·u] of parity_indices, s and half; None when a parity has < 3 layers."""
    s = _parity_sign(z, odd)
    if not ((s > 0).sum() >= 3 and (s < 0).sum() >= 3):
        return None
    u, _, half = _centered(z)
    return np.column_stack([np.ones(len(z)), u, u**2, s, s * u]), s, half


def parity_alternation(z: np.ndarray, tx: np.ndarray, ty: np.ndarray, odd: np.ndarray | None = None) -> np.ndarray:
    """parity_indices' fitted alternating part (n, 2) alone — no SE / CI (④ playback prefixes)."""
    z = np.asarray(z, dtype=float)
    des = _parity_design(z, odd)
    if des is None:
        return np.zeros((len(z), 2))
    V = des[0]
    coef = _coef_cov(V, np.stack([tx, ty], axis=1))[0]
    return V[:, 3:] @ coef[3:]


def parity_indices(z: np.ndarray, tx: np.ndarray, ty: np.ndarray, odd: np.ndarray | None = None) -> tuple[dict, np.ndarray]:
    """Parity offset error and Zigzag from the alternating component of c(z) (D2 §3.3).

    Joint LS of c on [1, u, u², s, s·u] (s = +1 even / −1 odd layer, u centred to [−1, 1]):
      δ  (s)   → Parity offset error = even − odd = 2δ  (µm, x·y, Wald χ²(2), HAC)
      δ₁ (s·u) → Zigzag = change of the even−odd difference along the stack, 2δ₁/half·100 µm/100층
    Per-axis value = median(even) − median(odd) of the trend-removed t′ (CI from 2·SE(δ)).
    Returns (indices, fitted alternating part (n, 2)) — the caller removes it before tilt/bow.
    """
    z = np.asarray(z, dtype=float)
    out: dict = {}
    n = len(z)
    des = _parity_design(z, odd)
    if des is None:  # odd-only / even-only subsets
        _nan_vector(out, "parity_offset_error_um", "parity_offset_error_dir_deg")
        _nan_vector(out, "zigzag_um_per_100", "zigzag_dir_deg")
        for ax in "xy":
            out[f"parity_offset_error_{ax}_um"] = float("nan")
            out[f"parity_offset_error_{ax}_um_se"] = float("nan")
            out[f"parity_offset_error_{ax}_um_t"] = float("nan")
            out[f"parity_offset_error_{ax}_um_ci95_lo"] = float("nan")
            out[f"parity_offset_error_{ax}_um_ci95_hi"] = float("nan")
            out[f"parity_offset_error_{ax}_reg_um"] = float("nan")
        out["zigzag_alt_rms_um"] = float("nan")
        return out, np.zeros((n, 2))
    V, s, half = des
    Y = np.stack([tx, ty], axis=1)
    coef, cov = _coef_cov(V, Y)  # coef (5, 2); cov blocks [x(5), y(5)]
    p = V.shape[1]
    sel_d, sel_d1 = [3, p + 3], [4, p + 4]
    delta, cov_d = coef[3], cov[np.ix_(sel_d, sel_d)]
    delta1, cov_d1 = coef[4], cov[np.ix_(sel_d1, sel_d1)]
    _with_vector(out, "parity_offset_error_um", "parity_offset_error_dir_deg", delta, cov_d, scale=2.0)
    r = Y - V[:, :3] @ coef[:3]  # trend-removed t′ (alternating part kept)
    med = np.median(r[s > 0], axis=0) - np.median(r[s < 0], axis=0)
    se_ax = 2.0 * np.sqrt(np.clip(np.diag(cov_d), 0, None))
    for i, ax in enumerate("xy"):
        _with_ci(out, f"parity_offset_error_{ax}_um", float(med[i]), float(se_ax[i]))
        out[f"parity_offset_error_{ax}_reg_um"] = float(2.0 * delta[i])
    _with_vector(out, "zigzag_um_per_100", "zigzag_dir_deg", delta1, cov_d1, scale=2.0 * 100.0 / half)
    # auxiliary: residual alternation beyond constant + linear, minus the noise floor σ/√w
    w = int(thresholds()["labels"].get("zigzag_alt_window", 51))
    e = Y - V @ coef
    if n >= 2 * w:
        ma = _moving_mean(s[:, None] * e, w)
        floor = float(np.var(e, axis=0).sum()) / w
        out["zigzag_alt_rms_um"] = float(2.0 * np.sqrt(max(float(np.mean((ma**2).sum(axis=1))) - floor, 0.0)))
    else:
        out["zigzag_alt_rms_um"] = float("nan")
    return out, V[:, 3:] @ coef[3:]


def centre_indices(z: np.ndarray, tx: np.ndarray, ty: np.ndarray, pitch_mm: float, odd: np.ndarray | None = None) -> dict:
    """Parity offset error, Zigzag, Tilt, Bow, Periodicity, Envelope from c(z) = (t_x, t_y).

    The fitted alternating part (constant + linear even/odd difference) is removed first, so a
    stagger error never leaks into tilt/bow/periodicity.
    """
    z = np.asarray(z, dtype=float)
    out, alt = parity_indices(z, tx, ty, odd)
    tx = np.asarray(tx, dtype=float) - alt[:, 0]
    ty = np.asarray(ty, dtype=float) - alt[:, 1]
    # Tilt: linear slope in µm/layer. Joint Wald test on (g_x, g_y) with HAC covariance
    # (magnitude is χ(2), not t, under H0)
    zc = z - z.mean()
    g, cov_g = _vector_coef(np.vander(zc, 2, increasing=True), tx, ty, 1)
    _with_vector(out, "tilt_um_per_layer", "tilt_dir_deg", g, cov_g)
    out["tilt_x_um_per_layer"], out["tilt_y_um_per_layer"] = float(g[0]), float(g[1])
    # signed MD (x) / CD (y) components: marginal SE from the same joint covariance
    for i, ax in enumerate("xy"):
        se = float(np.sqrt(max(cov_g[i, i], 0.0)))
        k = f"tilt_{ax}_um_per_layer"
        out[f"{k}_se"] = se
        out[f"{k}_t"] = float(g[i] / se) if se > 0 else float("nan")
        out[f"{k}_ci95_lo"], out[f"{k}_ci95_hi"] = float(g[i] - 1.96 * se), float(g[i] + 1.96 * se)
    out["_tilt_vec"], out["_tilt_cov"] = g, cov_g

    # Bow: quadratic coefficient h (per layer²) × (N/2)²  = mid-layer sag
    u, _, half = _centered(z)
    cx, rx = _fit(u, tx, 2)
    cy, ry = _fit(u, ty, 2)
    k_bow = (z.max() - z.min() + 1) ** 2 / 4.0 / half**2
    h, cov_h = _vector_coef(np.vander(u, 3, increasing=True), tx, ty, 2)
    # bow direction: where the middle bulges towards (opposite of h)
    _with_vector(out, "bow_um", "bow_dir_deg", h, cov_h, scale=k_bow, flip_dir=True)
    out["_bow_vec"], out["_bow_cov"] = -h * k_bow, cov_h * k_bow**2

    # B8 S-shape: the cubic coefficient c (per u³, u ∈ [−1, 1]) × S_PEAK = the S bulge off the line (µm), its HAC
    # Wald test, and where it bends: u* = −a₂ / (3 a₃) on the axis with the larger cubic term (inside the middle 60 %)
    if len(z) >= 8:
        c3, cov3 = _vector_coef(np.vander(u, 4, increasing=True), tx, ty, 3)
        _with_vector(out, "s_shape_um", "s_shape_dir_deg", c3, cov3, scale=S_PEAK)
        V4 = np.vander(u, 4, increasing=True)
        ax_ = int(np.argmax(np.abs(c3)))
        coef = np.linalg.lstsq(V4, (tx, ty)[ax_], rcond=None)[0]
        out["s_shape_bend"] = float(-coef[2] / (3 * coef[3])) if coef[3] != 0 else float("nan")
    else:
        out.update(s_shape_um=float("nan"), s_shape_um_t=float("nan"), s_shape_bend=float("nan"))

    # Periodicity on the detrended, de-alternated trajectory (full integer grid)
    grid, px = _on_grid(z, rx)
    _, py = _on_grid(z, ry)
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

    # Envelope: residual after trend, alternation and dominant periodic removal
    rn = np.hypot(rx_env, ry_env)
    out["envelope_rms_um"] = float(np.sqrt(np.mean(rn**2)))
    out["envelope_p99_um"] = float(np.percentile(rn, 99))
    return out


def scale_indices(z: np.ndarray, dx: np.ndarray, dy: np.ndarray, rot: np.ndarray,
                  shear: np.ndarray) -> dict:
    """Scale-profile (waist/barrel), Scale-drift, Twist, Anisotropy, shear — µm (decompose.layer_params)."""
    z = np.asarray(z, dtype=float)
    u, _, half = _centered(z)
    s = (dx + dy) / 2.0  # mean spacing change Δ̄
    coef, se = _fit_se(u, s, 2)
    out: dict = {}
    # mid-layer spacing change minus the ends' (µm): waist < 0, barrel > 0
    _with_ci(out, "scale_profile_um", float(-coef[2]), float(se[2]))
    out["scale_profile_x_um"] = float(-_fit(u, dx, 2)[0][2])
    out["scale_profile_y_um"] = float(-_fit(u, dy, 2)[0][2])
    zc = z - z.mean()
    zz = zc @ zc
    out["scale_drift_um_per_100"] = float((zc @ (s - s.mean())) / zz * 100)
    (_, w), (_, sw) = _fit_se(zc, rot, 1)
    _with_ci(out, "twist_um_per_100", float(w * 100), float(sw * 100))
    # Anisotropy / shear: only z-shape (slope, curvature) is observable. Their mean levels
    # (and those of the rotation, spacing) are set by the unknown camera offsets C via the R0 choice.
    aniso = dx - dy
    out["anisotropy_drift_um_per_100"] = float((zc @ (aniso - aniso.mean())) / zz * 100)
    out["anisotropy_profile_um"] = float(-_fit(u, aniso, 2)[0][2])  # mid − ends
    out["shear_drift_um_per_100"] = float((zc @ (shear - shear.mean())) / zz * 100)
    out.update({k: None for k in UNOBSERVABLE})
    return out


def _mid_widths(poly, a: float, b: float) -> tuple[float, float]:
    """(MD, CD) width of a polygon along the lines through the design centre (µm); 0 when empty."""
    if poly is None or poly.is_empty:
        return 0.0, 0.0
    from shapely.geometry import LineString
    big = 4 * max(a, b)
    md = poly.intersection(LineString([(-big, 0.0), (big, 0.0)])).length
    cd = poly.intersection(LineString([(0.0, -big), (0.0, big)])).length
    return float(md), float(cd)


def overlap_indices(d: np.ndarray, a: float, b: float) -> dict:
    """Overlap loss / union gain on the virtual reconstruction Q_k = p_i + d_i(k) (µm, no exaggeration).

    overlap_loss_md_um / _cd_um = how much the all-layer intersection is narrower than the design
    (2a, 2b) along MD / CD through the centre; overlap_loss_um = the larger. union_gain_um = how much the
    hull of all layers is wider (larger of MD, CD). µm — the same for any display size a, b up to O(d²/a)
    (exact for translations); the area ratio is a display reference only (frontend, configured size)."""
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
    wi = _mid_widths(inter, a, b)
    wh = _mid_widths(hull, a, b)
    lmd, lcd = 2 * a - wi[0], 2 * b - wi[1]
    return {
        "overlap_loss_md_um": float(lmd), "overlap_loss_cd_um": float(lcd), "overlap_loss_um": float(max(lmd, lcd)),
        "union_gain_um": float(max(wh[0] - 2 * a, wh[1] - 2 * b)),
    }


def card_indices(z: np.ndarray, params: dict, odd: np.ndarray | None = None) -> dict:
    """Tilt · Bow · Scale-profile of one layer set with the estimators of bar_indices (same fits, same
    parity removal) but no SE / CI / label — the ④ playback prefixes (store.bar_prefix)."""
    z = np.asarray(z, dtype=float)
    tx, ty = np.asarray(params["tx"], dtype=float), np.asarray(params["ty"], dtype=float)
    alt = parity_alternation(z, tx, ty, odd)
    t = np.stack([tx - alt[:, 0], ty - alt[:, 1]], axis=1)
    g = _coef_cov(np.vander(z - z.mean(), 2, increasing=True), t)[0][1, :]
    u, _, half = _centered(z)
    V = np.vander(u, 3, increasing=True)
    h = _coef_cov(V, t)[0][2, :]
    k_bow = (z.max() - z.min() + 1) ** 2 / 4.0 / half**2
    s = (np.asarray(params["dx"], dtype=float) + np.asarray(params["dy"], dtype=float)) / 2.0
    return {"tilt_um_per_layer": float(np.linalg.norm(g)), "bow_um": float(np.linalg.norm(h) * k_bow),
            "scale_profile_um": float(-_coef_cov(V, s)[0][2, 0])}


def overlap_prefixes(d: np.ndarray, a: float, b: float, ks: list[int]) -> list[float]:
    """overlap_loss_um of the first k layers for each k in ks (ascending): overlap_indices' running intersection."""
    p = arms(a, b)
    xs = p[None, :, 0] + d[:, :, 0]
    ys = p[None, :, 1] + d[:, :, 1]
    out, inter, want = [], None, iter(ks)
    k_next = next(want, None)
    for k in range(len(d)):
        if inter is None or not inter.is_empty:
            q = Polygon(np.stack([xs[k], ys[k]], axis=1))
            if not q.is_valid:
                q = q.buffer(0)
            inter = q if inter is None else inter.intersection(q)
        while k_next is not None and k_next == k + 1:
            wmd, wcd = _mid_widths(inter, a, b)
            out.append(float(max(2 * a - wmd, 2 * b - wcd)))
            k_next = next(want, None)
    return out


def classify(f: dict, th: dict | None = None) -> tuple[str, list[str], list[str]]:
    """Two-tier rule-based shape label.

    Returns (label, confirmed kinds, weak kinds). For tilt/bow/twist/waist/barrel/zigzag:
    confirmed = |t| > t_min (3) and above the practical floor; weak = t_weak (2) < |t| <= t_min
    and above the floor. Weak signals never enter `label`. NaN indices (e.g. zigzag on an
    odd-only subset) never fire. The odd/even stagger is designed behaviour, not a kind.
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
    bend = f.get("s_shape_bend", np.nan)
    tier("s_shape", f.get("s_shape_um_t", np.nan), f.get("s_shape_um", np.nan) >= th.get("s_shape_um", np.inf)
         and np.isfinite(bend) and abs(bend) <= 0.6)
    sp = f["scale_profile_um"]
    tier("waist" if sp < 0 else "barrel", f["scale_profile_um_t"], abs(sp) >= th["scale_profile_um"])
    tier("zigzag", f["zigzag_um_per_100_t"], f["zigzag_um_per_100"] >= th["zigzag_um_per_100"])
    tier("twist", f["twist_um_per_100_t"], abs(f["twist_um_per_100"]) >= th["twist_um_per_100"])
    if f["period_amp_um"] >= th["periodic_amp_um"] and f["period_power_ratio"] >= th["periodic_power_ratio"]:
        confirmed.append("periodic")
    order = {k: i for i, k in enumerate(SHAPE_KINDS)}
    confirmed.sort(key=order.get)
    weak.sort(key=order.get)
    label = "normal" if not confirmed else confirmed[0] if len(confirmed) == 1 else "mixed"
    return label, confirmed, weak


def edge_bow(z: np.ndarray, d: np.ndarray, P: np.ndarray) -> dict:
    """B11 변 휨 (Edge bow, D2 2.22), 5 · 6 cameras only: a middle camera (|η| < 0.5 on a side) against the straight line
    joining the two corner cameras of its side, at its height: e = d_mid − (d_bottom + λ (d_top − d_bottom)),
    λ = (y_mid − y_bottom) / (y_top − y_bottom); outward (+) = along the side's x. Per side: the mean over layers
    (µm, HAC SE) and its trend (µm/100층, HAC); the index = the side with the larger |mean|. NaN with fewer cameras."""
    z = np.asarray(z, float)
    d = np.asarray(d, float)
    P = np.asarray(P, float)
    nan = {"edge_bow_um": float("nan"), "edge_bow_per_100": float("nan"), "edge_bow_side": None, "edge_bow_n_mid": 0}
    if d.ndim != 3 or d.shape[1] < 5 or not np.isfinite(P).all():
        return nan
    by = float(np.abs(P[:, 1]).max()) or 1.0
    best = None
    n_mid = 0
    for s in (-1.0, 1.0):
        side = [j for j in range(len(P)) if np.sign(P[j, 0]) == s]
        mids = [j for j in side if abs(P[j, 1]) < 0.5 * by]
        ends = [j for j in side if abs(P[j, 1]) >= 0.5 * by]
        if not mids or len(ends) < 2:
            continue
        top, bot = max(ends, key=lambda j: P[j, 1]), min(ends, key=lambda j: P[j, 1])
        for m in mids:
            n_mid += 1
            lam = (P[m, 1] - P[bot, 1]) / (P[top, 1] - P[bot, 1])
            e = s * (d[:, m, 0] - (d[:, bot, 0] + lam * (d[:, top, 0] - d[:, bot, 0])))
            ok = np.isfinite(e)
            if ok.sum() < 10:
                continue
            zz = z[ok] - z[ok].mean()
            coef, cov = _coef_cov(np.vander(zz, 2, increasing=True), e[ok])
            se = np.sqrt(np.clip(np.diag(cov), 0, None))
            r = {"mean": float(coef[0, 0]), "mean_se": float(se[0]), "slope": float(coef[1, 0]) * 100, "slope_se": float(se[1]) * 100,
                 "side": "MD+" if s > 0 else "MD−"}
            if best is None or abs(r["mean"]) > abs(best["mean"]):
                best = r
    if best is None:
        return {**nan, "edge_bow_n_mid": n_mid}
    out = {"edge_bow_side": best["side"], "edge_bow_n_mid": n_mid}
    _with_ci(out, "edge_bow_um", best["mean"], best["mean_se"])
    _with_ci(out, "edge_bow_per_100", best["slope"], best["slope_se"])
    return out


def add_event_kinds(row: dict, events: list[dict], th: dict | None = None) -> None:
    """B8: a confirmed step / kink event (the trend segmentation's HAC |t| > 3 and floor) on the tilt, scale or twist
    lane, at least the shape floor in size (step µm, kink µm/100층 change of slope), makes the bar 계단형 / 꺾임형 —
    added to its kinds and label (normal → that kind, else mixed). Not for a bar already 휨 / S자 / 주기 (the
    segmentation cuts a curve or a wave into kinked / stepped pieces)."""
    lab = (th or thresholds())["labels"]
    floor = {"step": lab.get("step_shape_um", 2.0), "kink": lab.get("kink_shape_um_per_100", 2.5)}
    kinds = [k for k in row.get("shape_kinds", "").split(",") if k]
    # a curve or a wave is cut into kinked / stepped pieces by the segmentation: the curve / wave already says it
    explained = {"bow", "s_shape", "periodic"} & set(kinds)
    for e in events:
        k = EVENT_KINDS.get(e.get("kind"))
        if (k and e.get("signal") in EVENT_SIGNALS and k not in kinds and not explained
                and abs(float(e.get("size") or 0.0)) >= floor[k]):
            kinds.append(k)
    if not kinds or kinds == [k for k in row.get("shape_kinds", "").split(",") if k]:
        return
    order = {k: i for i, k in enumerate(SHAPE_KINDS)}
    kinds.sort(key=order.get)
    row["shape_kinds"] = ",".join(kinds)
    if row.get("shape_label") not in (None, "unusable"):
        row["shape_label"] = kinds[0] if len(kinds) == 1 else "mixed"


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
        "zigzag": f["zigzag_um_per_100"] / lab["zigzag_um_per_100"],
        "scale": abs(f["scale_profile_um"]) / th["bsi"]["scale_ref_um"],
        "twist": abs(f["twist_um_per_100"]) / lab["twist_um_per_100"],
        "overlap": max(f["overlap_loss_um"], 0.0) / th["bsi"]["overlap_ref_um"],
    }
    terms = {k: (0.0 if not np.isfinite(v) else v) for k, v in terms.items()}
    return float(sum(w.get(k, 0.0) * v for k, v in terms.items()) / sum(w.get(k, 0.0) for k in terms))


def _bar_indices(z: np.ndarray, params: dict, d: np.ndarray, a: float, b: float, pitch_mm: float,
                 odd: np.ndarray | None = None) -> dict:
    """All indices of one layer set, including private '_*' vectors used for subset differences."""
    f = {}
    f.update(centre_indices(z, params["tx"], params["ty"], pitch_mm, odd))
    f.update(scale_indices(z, params["dx"], params["dy"], params["rot"], params["shear"]))
    f.update(overlap_indices(d, a, b))
    f["residual_rms_um"] = float(np.sqrt(np.mean(params["residual"] ** 2)))
    label, hits, weak = classify(f)
    f["shape_label"] = label
    f["shape_kinds"] = ",".join(hits)
    f["weak_kinds"] = ",".join(weak)
    f["bsi"] = bsi(f)
    return f


def _public(f: dict) -> dict:
    return {k: v for k, v in f.items() if not k.startswith("_")}


def bar_indices(z: np.ndarray, params: dict, d: np.ndarray, a: float, b: float, pitch_mm: float,
                odd: np.ndarray | None = None) -> dict:
    return _public(_bar_indices(z, params, d, a, b, pitch_mm, odd))


SUBSETS = ("odd", "even")
DIFF_KINDS = ("tilt", "bow", "waist_barrel", "twist")


def _diff_indices(fo: dict, fe: dict) -> dict:
    """Even − odd differences (D2 §3.6): vectors with summed covariances, scalars with √(se²+se²)."""
    out: dict = {}
    for name, key, dir_key in (("tilt", "tilt_um_per_layer", "tilt_dir_deg"), ("bow", "bow_um", "bow_dir_deg")):
        v = fe[f"_{name}_vec"] - fo[f"_{name}_vec"]
        cov = fe[f"_{name}_cov"] + fo[f"_{name}_cov"]
        _with_vector(out, f"diff__{key}", f"diff__{dir_key}", v, cov)
    for key in ("scale_profile_um", "twist_um_per_100"):
        se = float(np.hypot(fe[f"{key}_se"], fo[f"{key}_se"]))
        _with_ci(out, f"diff__{key}", fe[key] - fo[key], se)
    lab = thresholds()["labels"]
    t_min = lab["t_min"]
    kinds = []
    if out["diff__tilt_um_per_layer_t"] > t_min and out["diff__tilt_um_per_layer"] * 100 >= lab["tilt_um_per_100"]:
        kinds.append("tilt")
    if out["diff__bow_um_t"] > t_min and out["diff__bow_um"] >= lab["bow_um"]:
        kinds.append("bow")
    if abs(out["diff__scale_profile_um_t"]) > t_min and abs(out["diff__scale_profile_um"]) >= lab["scale_profile_um"]:
        kinds.append("waist_barrel")
    if abs(out["diff__twist_um_per_100_t"]) > t_min and \
            abs(out["diff__twist_um_per_100"]) >= lab["twist_um_per_100"]:
        kinds.append("twist")
    out["diff__kinds"] = ",".join(kinds)
    return out


def bar_indices_subsets(z: np.ndarray, params: dict, d: np.ndarray, a: float, b: float, pitch_mm: float,
                        odd: np.ndarray | None = None) -> dict:
    """Indices on all layers, odd layers only (odd__*), even layers only (even__*) and even − odd (diff__*).
    odd = the normalised odd column (D4); the layer numbers' parity when None."""
    z = np.asarray(z)
    o = z % 2 == 1 if odd is None else np.asarray(odd, dtype=bool)
    full = _bar_indices(z, params, d, a, b, pitch_mm, o)
    out = _public(full)
    subs = {}
    for name, mask in (("odd", o), ("even", ~o)):
        if mask.sum() < 10:
            continue
        p = {k: v[mask] for k, v in params.items()}
        subs[name] = _bar_indices(z[mask], p, d[mask], a, b, pitch_mm, o[mask])
        out.update({f"{name}__{k}": v for k, v in _public(subs[name]).items()})
    if len(subs) == 2:
        out.update(_diff_indices(subs["odd"], subs["even"]))
    return out


# Mean levels that cannot be observed before camera calibration (design §4.5).
UNOBSERVABLE_NOTE = "캘리브레이션 전 관측 불가"
UNOBSERVABLE = ["anisotropy_mean_um", "shear_mean_um", "rot_mean_um", "scale_mean_um"]

# Indices that must not change under any constant per-corner offset (design §4.5).
REFERENCE_INVARIANT = [
    "tilt_um_per_layer", "tilt_dir_deg", "bow_um", "zigzag_um_per_100", "parity_offset_error_um",
    "parity_offset_error_x_um", "parity_offset_error_y_um",
    "period_layers", "period_amp_um", "envelope_rms_um", "scale_profile_um", "scale_drift_um_per_100",
    "twist_um_per_100", "anisotropy_drift_um_per_100", "anisotropy_profile_um",
    "shear_drift_um_per_100", "overlap_loss_um", "union_gain_um",
]
