"""Moving-window pooled profiles across consecutive bars (design v0.3 §5.2).

Single-bar detection of a waist is noise-limited (~44 ppm at |t|>3 for σ=1.5 µm, a=5000,
600 layers). Averaging the layer profiles s̄(z), c(z) of k consecutive bars — only within
one epoch and one roll — reduces the noise by ~√k so trends below that limit become visible.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from . import indices

# metric -> (index key in indices output, display scale, unit)
POOLED_METRICS = {
    "scale_profile": ("scale_profile_ppm", 1.0, "ppm"),
    "tilt": ("tilt_um_per_layer", 100.0, "µm/100층"),
    "bow": ("bow_um", 1.0, "µm"),
    "twist": ("twist_urad_per_layer", 1.0, "µrad/층"),
}
SERIES = ("tx", "ty", "sx", "sy", "theta", "gamma")


@dataclass
class BarSeries:
    bar_id: int
    segment: tuple  # (product, epoch_id, roll_id): windows never cross segments
    layer_idx: np.ndarray
    series: dict  # name -> per-layer array (same order as layer_idx)
    odd: np.ndarray | None = None  # the normalised odd column (D4), None = the layer numbers' parity


def mean_odd(bars: list[BarSeries], grid: np.ndarray) -> np.ndarray:
    """Odd layers of the common grid: the bars' odd column at each layer number (majority), else the parity."""
    votes, n = np.zeros(len(grid)), np.zeros(len(grid))
    for b in bars:
        o = np.asarray(b.layer_idx) % 2 == 1 if b.odd is None else np.asarray(b.odd, dtype=bool)
        at = np.searchsorted(grid, b.layer_idx)
        np.add.at(votes, at, o.astype(float))
        np.add.at(n, at, 1.0)
    return np.where(n > 0, votes > n / 2, grid % 2 == 1)


def mean_profile(bars: list[BarSeries]) -> tuple[np.ndarray, dict]:
    """Average per-layer series of several bars (callers pass only in_pooling bars: valid, consistent layer count) on the common integer layer grid."""
    lo = int(min(b.layer_idx.min() for b in bars))
    hi = int(max(b.layer_idx.max() for b in bars))
    grid = np.arange(lo, hi + 1)
    out = {}
    for name in SERIES:
        stack = np.stack([np.interp(grid, b.layer_idx, b.series[name]) for b in bars])
        out[name] = stack.mean(axis=0)
    return grid, out


def pooled_index(bars: list[BarSeries], metric: str, pitch_mm: float = 10.0) -> dict:
    """Index of the mean profile with HAC SE, t, 95% CI (display units) and tier."""
    key, scale, _ = POOLED_METRICS[metric]
    z, s = mean_profile(bars)
    if metric in ("tilt", "bow"):
        f = indices.centre_indices(z, s["tx"], s["ty"], pitch_mm, mean_odd(bars, z))
    else:
        f = indices.scale_indices(z, s["sx"], s["sy"], s["theta"], s["gamma"])
    lab = indices.thresholds()["labels"]
    t = f[f"{key}_t"]
    tier = "confirmed" if abs(t) > lab["t_min"] else "weak" if abs(t) > lab["t_weak"] else "none"
    return {
        "value": f[key] * scale, "se": f[f"{key}_se"] * scale, "t": t,
        "ci95_lo": f[f"{key}_ci95_lo"] * scale, "ci95_hi": f[f"{key}_ci95_hi"] * scale, "tier": tier,
    }


def pooled_windows(bars: list[BarSeries], metric: str, k: int = 10, pitch_mm: float = 10.0) -> list[dict]:
    """Sliding windows of k consecutive bars (step 1) inside each (epoch, roll) segment.

    Segments shorter than k yield a single window of all their bars (n_bars < k).
    Note: c(z)-based metrics average vectors, so tilts in different directions partly cancel —
    the pooled value describes the mean shape, not the mean magnitude.
    """
    bars = sorted(bars, key=lambda b: b.bar_id)
    out = []
    i = 0
    while i < len(bars):
        j = i
        while j + 1 < len(bars) and bars[j + 1].segment == bars[i].segment:
            j += 1
        seg = bars[i: j + 1]
        starts = range(0, max(1, len(seg) - k + 1))
        for st in starts:
            win = seg[st: st + k]
            r = pooled_index(win, metric, pitch_mm)
            r.update({"bar_from": win[0].bar_id, "bar_to": win[-1].bar_id, "n_bars": len(win),
                      "center": float(np.mean([b.bar_id for b in win])),
                      "epoch_id": seg[0].segment[-2], "roll_id": seg[0].segment[-1]})
            out.append(r)
        i = j + 1
    return out
