"""Reference hierarchy R0 / R0' / R1 and epoch segmentation (design v0.3 §3.4)."""

from __future__ import annotations

import numpy as np

EPOCH_JUMP_UM = 50.0
EPOCH_MIN_CHANNELS = 2
EPOCH_WINDOW = 5
EPOCH_MIN_SIDE = 3


def r0_median(fp: np.ndarray) -> np.ndarray:
    """R0_i: per-corner/axis median over layers. fp (N, 4, 2) -> (4, 2)."""
    return np.median(fp, axis=0)


def r0_early(fp: np.ndarray, n: int = 20) -> np.ndarray:
    """R0'_i: median of the first n layers (for 'how far did it drift while stacking')."""
    return np.median(fp[: max(1, n)], axis=0)


def displacement(fp: np.ndarray, ref: np.ndarray) -> np.ndarray:
    """L_i(k) = FP_i(k) - ref_i."""
    return fp - ref[None]


def step_statistic(B: np.ndarray, window: int = EPOCH_WINDOW, min_side: int = EPOCH_MIN_SIDE) -> np.ndarray:
    """ΔB(n) = median(B[n..n+w-1]) − median(B[n-w..n-1]) per channel.

    B: (n_bars, n_ch) ordered by bar. Windows are truncated at the ends; positions
    with fewer than `min_side` bars on either side are NaN.
    """
    n = len(B)
    out = np.full(B.shape, np.nan)
    for j in range(1, n):
        left = B[max(0, j - window): j]
        right = B[j: j + window]
        if len(left) >= min_side and len(right) >= min_side:
            out[j] = np.median(right, axis=0) - np.median(left, axis=0)
    return out


def detect_epochs(B: np.ndarray, bar_ids: np.ndarray, jump_um: float = EPOCH_JUMP_UM,
                  min_channels: int = EPOCH_MIN_CHANNELS, window: int = EPOCH_WINDOW,
                  min_side: int = EPOCH_MIN_SIDE) -> list[dict]:
    """Persistent-step epoch detection on bar placement B_i(n) (= per-bar R0, 8 channels).

    A bar n is a candidate when >= `min_channels` channels have |ΔB(n)| > `jump_um`.
    Because the median windows make ΔB flat over ±(w/2) bars around a clean step,
    each contiguous candidate run is reduced to one boundary: the split inside the
    run that minimises the two-segment L1 cost (robust local maximum of the step).
    Returns [{bar_after, jump_um (8,), channels}] where bar_after is the first bar of the new epoch.
    """
    B = np.asarray(B, dtype=float).reshape(len(B), -1)
    bar_ids = np.asarray(bar_ids)
    d = step_statistic(B, window, min_side)
    big = np.abs(np.nan_to_num(d)) > jump_um
    cand = big.sum(axis=1) >= min_channels
    events = []
    j = 0
    while j < len(B):
        if not cand[j]:
            j += 1
            continue
        k = j
        while k + 1 < len(B) and cand[k + 1]:
            k += 1
        lo, hi = max(0, j - window), min(len(B), k + window)
        ch = big[j: k + 1].any(axis=0)
        best, best_cost = j, np.inf
        for s in range(j, k + 1):
            left, right = B[lo:s, ch], B[s:hi, ch]
            if len(left) == 0 or len(right) == 0:
                continue
            cost = (np.abs(left - np.median(left, axis=0)).sum()
                    + np.abs(right - np.median(right, axis=0)).sum())
            if cost < best_cost:
                best, best_cost = s, cost
        events.append({"bar_after": int(bar_ids[best]), "jump_um": np.nan_to_num(d[best]).tolist(),
                       "channels": int(big[best].sum())})
        j = k + 1
    return events


def merge_epochs(detected: list[dict], maintenance_bars: list[int], tol: int = 2) -> list[dict]:
    """Maintenance log takes priority; detections within ±tol bars are merged into it."""
    out = [{"bar_after": int(b), "source": "maintenance", "confirmed_by_detection": False}
           for b in sorted(set(maintenance_bars))]
    for ev in detected:
        match = next((o for o in out if o["source"] == "maintenance"
                      and abs(o["bar_after"] - ev["bar_after"]) <= tol), None)
        if match:
            match["confirmed_by_detection"] = True
            match["detected_bar_after"] = ev["bar_after"]
            match["jump_um"] = ev["jump_um"]
        else:
            out.append({"bar_after": ev["bar_after"], "source": "auto", "jump_um": ev["jump_um"],
                        "confirmed_by_detection": True})
    return sorted(out, key=lambda o: o["bar_after"])


def epoch_labels(bar_ids: np.ndarray, boundaries: list[int]) -> np.ndarray:
    """Epoch index per bar given sorted boundary bars (first bar of each new epoch)."""
    return np.searchsorted(np.asarray(sorted(boundaries)), np.asarray(bar_ids), side="right")


def r1_baseline(B: np.ndarray, epochs: np.ndarray) -> np.ndarray:
    """R1: per equipment-epoch median of bar placement. Returns R1 per bar, same shape as B."""
    B = np.asarray(B, dtype=float)
    out = np.empty_like(B)
    for e in np.unique(epochs):
        m = epochs == e
        out[m] = np.median(B[m], axis=0)
    return out
