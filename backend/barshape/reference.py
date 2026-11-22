"""Reference hierarchy R0 / R0' / R1 and epoch segmentation (design v0.3 §3.4)."""

from __future__ import annotations

import warnings

import numpy as np
import pandas as pd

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


# The calculation reference (D2 §2.1): the standard Datum only — per corner, the mean of the odd and of
# the even layers among layers 1…N. It is a constant per corner and parity, so the reference-invariant
# indices (indices.REFERENCE_INVARIANT) do not depend on N. The references of rc3 and before (median =
# bar median, mean = layers 1…N, raw = vs layer 1, early = median of the first N) are read as datum.
REFERENCE_KINDS = ("datum",)
LEGACY_REFS = ("median", "mean", "raw", "early")
DATUM_N = 20  # standard Datum: layers 1…20, odd and even averaged apart (10 each)
DATUM_N_MIN, DATUM_N_MAX = 4, 100


def normalize_ref(kind: str | None) -> str:
    """Saved URLs / browser settings / view_settings.json of rc3 may hold an older reference → datum."""
    if kind is None or kind in REFERENCE_KINDS or kind in LEGACY_REFS:
        return "datum"
    raise ValueError(kind)


def datum_n(n: int | None) -> int:
    """N of the Datum: default 20, even (an odd N goes down by one), 4…100."""
    if n is None:
        return DATUM_N
    n = int(n) - int(n) % 2
    return max(DATUM_N_MIN, min(DATUM_N_MAX, n))


def reference_n(kind: str, n: int | None, n_layers: int | None = None) -> int:
    """Layers 1…N behind the Datum (n_layers is not used: a short bar just has fewer layers there)."""
    normalize_ref(kind)
    return datum_n(n)


def odd_of(layer_idx: np.ndarray, odd: np.ndarray | None = None) -> np.ndarray:
    """The odd / even layers: the normalised odd column (LAYER_NAME first, else LAYER_NO — D1 §15), or the
    layer numbers' parity when a source has none (files, datasets loaded before rc5)."""
    return np.asarray(layer_idx) % 2 == 1 if odd is None else np.asarray(odd, dtype=bool)


def datum_parts(d: np.ndarray, layer_idx: np.ndarray, n: int | None = None,
                odd: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray, int, int]:
    """Standard Datum: per corner, the mean of the odd layers among layers 1…N (N = 20 → 1, 3, …, 19) and of
    the even ones (2, 4, …, 20). (odd mean (1, m, 2), even mean (1, m, 2), n odd, n even) — layers that
    are missing (camera off at the start, a short bar) are just not there; NaN values (camera off) are
    left out per corner."""
    m = datum_n(n)
    li = np.asarray(layer_idx)
    first = li <= m
    o = odd_of(li, odd)
    odd, even = first & o, first & ~o
    with np.errstate(all="ignore"), warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # an all-NaN point (camera off): its Datum is NaN
        mo = np.nanmean(d[odd], axis=0, keepdims=True) if odd.any() else np.zeros((1, *d.shape[1:]))
        me = np.nanmean(d[even], axis=0, keepdims=True) if even.any() else np.zeros((1, *d.shape[1:]))
    return mo, me, int(odd.sum()), int(even.sum())


def datum_info(d: np.ndarray, layer_idx: np.ndarray, design: bool, n: int | None = None,
               odd: np.ndarray | None = None) -> dict:
    """Layers behind the Datum, whether it is stable (N/2 odd and N/2 even) and the deviation from
    the design stagger = (even Datum − odd Datum) of d, where d already has the design stagger removed
    (pattern_nominal offset, or AB_STACK for the DB) — None when the bar has no design value."""
    mo, me, no, ne = datum_parts(d, layer_idx, n, odd)
    half = datum_n(n) // 2
    dev = (me - mo)[0] if design else None
    return {"n": datum_n(n), "odd": no, "even": ne, "unstable": no < half or ne < half,
            "deviation_um": None if dev is None else [[round(float(v), 3) for v in c] for c in dev],
            "deviation_mean_um": None if dev is None else [round(float(np.nanmean(dev[:, 0])), 3),
                                                          round(float(np.nanmean(dev[:, 1])), 3)]}


def reference_shift(d: np.ndarray, kind: str = "datum", n: int | None = None,
                    layer_idx: np.ndarray | None = None, odd: np.ndarray | None = None) -> np.ndarray:
    """Per-corner constant per parity so that d − c is the displacement from the standard Datum, for
    d = FP′ − R0 (bar-median displacements, design offset already removed): each layer minus the Datum
    of its own parity — shape (n_layers, 4, 2). The stagger between odd and even layers is absorbed by the
    two Datums, so the result is the same whether or not the design stagger was removed first."""
    normalize_ref(kind)
    if layer_idx is None:
        raise ValueError("datum needs the layer numbers (odd / even)")
    mo, me, _, _ = datum_parts(d, layer_idx, n, odd)
    return np.where(odd_of(layer_idx, odd)[:, None, None], mo, me)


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


def equipment_epochs(g: pd.DataFrame, r0_cols: list[str], maintenance: pd.DataFrame, tol: float,
                     time_based: bool, th: dict | None = None) -> list[dict]:
    """Epoch boundaries of one equipment, shared by all its products (D1 §7).

    Candidates are detected per product on its own ordered series of usable valid bars (camera
    re-alignment is an equipment event, but mark positions differ per product). Each detection
    carries its boundary interval [end of the product's last old bar, start of its first new bar]:
    the re-alignment happened somewhere inside. maintenance.csv entries come first (point
    interval); detections within `tol` confirm them; detections within `tol` of each other merge
    into one boundary whose interval is the intersection of the products' intervals (the union if
    they do not overlap). `own[product]` keeps each detecting product's first new bar.

    g: rows of one equipment with columns product, pos / end_pos (float: epoch seconds or bar
    number), bar_id, status, too_short and r0_cols. Products are labelled by `label_product`.
    """
    th = th or {}
    events: list[dict] = []
    for product, h in g.groupby("product", sort=True):
        use = h[(h["status"] == "valid") & ~h["too_short"]].sort_values("pos")
        if len(use) < 2:
            continue
        B = use[r0_cols].to_numpy(dtype=float)
        det = {k: th[k] for k in ("jump_um", "min_channels", "window", "min_side") if k in th}
        for ev in detect_epochs(B, np.arange(len(use)), **det):
            k = ev["bar_after"]
            row = use.iloc[k]
            events.append({"pos": float(row["pos"]), "lo": float(use.iloc[k - 1]["end_pos"]), "hi": float(row["pos"]),
                           "product": str(product), "bar_after": int(row["bar_id"]), "jump_um": ev["jump_um"]})
    bounds: list[dict] = []
    for _, r in maintenance.iterrows():
        if time_based:
            if "date" not in r or pd.isna(r.get("date")):
                continue
            pos = pd.Timestamp(r["date"]).timestamp()
        else:
            if pd.isna(r.get("bar_after")):
                continue
            pos = float(r["bar_after"])
        bounds.append({"pos": pos, "lo": pos, "hi": pos, "source": "maintenance", "confirmed_by_detection": False,
                       "detected_in": [], "own": {}, "jump_um": [],
                       "bar_after": int(r["bar_after"]) if not pd.isna(r.get("bar_after", np.nan)) else -1})
    for ev in sorted(events, key=lambda e: e["pos"]):
        near = [b for b in bounds if abs(b["pos"] - ev["pos"]) <= tol]
        if near:
            b = min(near, key=lambda b: abs(b["pos"] - ev["pos"]))
            b["confirmed_by_detection"] = True
            if ev["product"] not in b["detected_in"]:
                b["detected_in"].append(ev["product"])
            b["own"][ev["product"]] = ev["pos"]
            if not b["jump_um"]:
                b["jump_um"] = ev["jump_um"]
            if b["source"] == "auto":
                lo, hi = max(b["lo"], ev["lo"]), min(b["hi"], ev["hi"])
                b["lo"], b["hi"] = (lo, hi) if lo <= hi else (min(b["lo"], ev["lo"]), max(b["hi"], ev["hi"]))
                if ev["pos"] < b["pos"]:
                    b["pos"], b["bar_after"] = ev["pos"], ev["bar_after"]
        else:
            bounds.append({"pos": ev["pos"], "lo": ev["lo"], "hi": ev["hi"], "source": "auto",
                           "confirmed_by_detection": True, "detected_in": [ev["product"]], "own": {ev["product"]: ev["pos"]},
                           "jump_um": ev["jump_um"], "bar_after": ev["bar_after"]})
    return sorted(bounds, key=lambda b: b["pos"])


def _l1_split(B: np.ndarray) -> int:
    """Index of the first row of the second segment minimising the two-segment L1 cost."""
    best, cost = 1, np.inf
    for s in range(1, len(B)):
        c = (np.abs(B[:s] - np.median(B[:s], axis=0)).sum() + np.abs(B[s:] - np.median(B[s:], axis=0)).sum())
        if c < cost:
            best, cost = s, c
    return best


def _self_split(gp, pos, end, usable, lo, hi, r0_cols, min_side, self_jump_um, min_channels) -> float | None:
    """Own boundary of a product around [lo, hi]: L1 split over the last/first min_side usable bars
    outside the interval plus the bars inside, accepted if the step is visible in this product."""
    order = np.argsort(pos)
    before = [i for i in order if usable[i] and end[i] <= lo]
    after = [i for i in order if usable[i] and pos[i] >= hi]
    if len(before) < min_side or len(after) < min_side:
        return None
    inside = [i for i in order if usable[i] and end[i] > lo and pos[i] < hi]
    win = before[-min_side:] + inside + after[:min_side]
    W = gp.iloc[win][r0_cols].to_numpy(dtype=float)
    s = _l1_split(W)
    step = np.abs(np.median(W[s:], axis=0) - np.median(W[:s], axis=0))
    return float(pos[win[s]]) if (step > self_jump_um).sum() >= min_channels else None


def label_product(gp: pd.DataFrame, bounds: list[dict], r0_cols: list[str], min_side: int = EPOCH_MIN_SIDE,
                  self_jump_um: float = EPOCH_JUMP_UM / 2, min_channels: int = EPOCH_MIN_CHANNELS
                  ) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """Epoch index per row of one product, 'epoch uncertain' flags and the evidence per boundary.

    evidence: detected (this product's own step) | maintenance (point in time) | self (not
    detected here, but ≥ min_side usable bars on both sides of the interval and the product's own
    two-segment L1 split shows a step > self_jump_um in ≥ min_channels channels: that split decides)
    | propagated (boundary from another product: rows overlapping the interval [lo, hi] get the
    flag 'epoch 불확실').
    """
    product = gp["product"].iloc[0]
    pos, end = gp["pos"].to_numpy(float), gp["end_pos"].to_numpy(float)
    usable = ((gp["status"] == "valid") & ~gp["too_short"]).to_numpy()
    labels = np.zeros(len(gp), int)
    uncertain = np.zeros(len(gp), bool)
    evidence = []
    for b in bounds:
        if product in b["own"]:
            new, kind = pos >= b["own"][product], "detected"
        elif b["source"] == "maintenance":
            new, kind = pos >= b["pos"], "maintenance"
        else:
            lo, hi = b["lo"], b["hi"]
            mid = (end > lo) & (pos < hi)
            cut = _self_split(gp, pos, end, usable, lo, hi, r0_cols, min_side, self_jump_um, min_channels)
            if cut is not None:
                new, kind = pos >= cut, "self"
            else:
                new, kind = pos >= (lo + hi) / 2.0, "propagated"
                uncertain |= mid
        labels += new.astype(int)
        evidence.append(kind)
    return labels, uncertain, evidence
