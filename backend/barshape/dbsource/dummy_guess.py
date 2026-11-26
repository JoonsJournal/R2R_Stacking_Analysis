"""U-135 (review S5-14a · S5_U135_걸음0.md): a bar's dummy layers guessed from its FP, for the rows written before the site
recorded ADDITIONAL_DATUM (NULL). The dummies are stacked first and do not alternate odd / even as the product does
(AB stacking), so the first layers that do not alternate are the dummy candidates — taken only when skipping them really
closes the odd / even split the Datum would otherwise carry (the confirmation: a start that does not alternate for
another reason is left as it is).

The method of the reviewer's field tool (`docs/v070_review/tools/field_parity_gap.py`, `bar_stats` ② · ④) on the rows the
receiving end has: the cameras switched on only, the longest piece that starts at layer 1. numpy only; no engine file
is touched (U-93 · U-133)."""

from __future__ import annotations

import warnings
from dataclasses import dataclass

import numpy as np

HEAD = 40           # the alternation's start is looked for in the first this many layers
TAIL_FROM = 26      # "the later layers" (past the Datum's 20 and the dummies): the odd / even split is measured from here
MIN_TAIL = 8        # the later layers need this many odd and even layers each
STAGGER_MIN = 100.0  # µm — under this the bar has no stagger to tell alternation by (none · X stacking corrected)
DATUM_N = 20        # the engine's Datum: the first 20 layers, odd and even apart
M_MAX = 30          # a guess above this is not taken
NOISE_K = 8.0       # the stagger must stand this many times above the later layers' same-parity noise (review: a small
                    # stagger with noise read noise as a start that does not alternate)
OFF_MIN = 0.4       # a dummy run has at least one layer this far (× stagger) from its own parity's place
# the confirmation (S5_U135_걸음0 §3 — the synthetic 874's 93 starts that do not alternate: none passes)
G_BEFORE_MIN = 20.0  # µm
G_RATIO_MAX = 0.2
G_AFTER_MAX = 50.0   # µm


@dataclass(frozen=True)
class Guess:
    """`m`: the dummy layers to split off (None: not taken) · `why`: estimated · alternates (from layer 1 — no dummy
    seen) · unconfirmed (found, the split did not close) · not_dummy (off, but not as a dummy run — a lone jump · a first
    layer slightly off) · noisy (the stagger does not stand above the noise) · no_stagger · short · gaps · no_alternation · too_many ·
    no_piece · `found`: the m found before the confirmation · `g_before` / `g_after`: the odd / even split (µm) with the
    Datum at 1 ~ 20 and at m + 1 ~ m + 20 · `stagger`: the bar's odd / even stagger (µm)."""
    m: int | None
    why: str
    found: int | None = None
    g_before: float | None = None
    g_after: float | None = None
    stagger: float | None = None


def _sep(d: np.ndarray, tail: np.ndarray, odd: np.ndarray, layer: np.ndarray) -> np.ndarray:
    """(even − odd) in the later layers: the median over neighbouring layer pairs (k, k + 1) — steady against a jump or a
    slope — per camera, then the cameras' mean. (2,) µm."""
    pair = tail[:-1] & tail[1:] & (np.diff(layer) == 1) & (odd[:-1] != odd[1:])
    if pair.sum() >= 2 * MIN_TAIL:
        dd = d[1:] - d[:-1]                                  # (k + 1) − k
        dd = np.where(odd[1:, None, None], -dd, dd)[pair]    # k + 1 odd: turned over → (even − odd)
        return np.nanmean(np.nanmedian(dd, axis=0), axis=0)
    return np.nanmean(np.nanmedian(d[tail & ~odd], axis=0) - np.nanmedian(d[tail & odd], axis=0), axis=0)


def _from_datum(v: np.ndarray, layer: np.ndarray, odd: np.ndarray, lo: int, hi: int) -> np.ndarray:
    """Each layer less its own parity's Datum (the mean of lo < layer ≤ hi) — as the engine's deviation."""
    w = (layer > lo) & (layer <= hi)
    mo = np.nanmean(v[w & odd], axis=0, keepdims=True) if (w & odd).any() else np.zeros((1, *v.shape[1:]))
    me = np.nanmean(v[w & ~odd], axis=0, keepdims=True) if (w & ~odd).any() else np.zeros((1, *v.shape[1:]))
    return v - np.where(odd[:, None, None], mo, me)


def guess(layer_no: np.ndarray, fp: np.ndarray, enabled: np.ndarray) -> Guess:
    """`layer_no` (n,) the rows' LAYER_NO in time order (pieces start again at 1) · `fp` (n, cameras, 2) µm as in the DB ·
    `enabled` (n, cameras) the camera switched on for that row. Odd / even by the original layer number."""
    layer_no = np.asarray(layer_no, float)
    if not len(layer_no):
        return Guess(None, "no_piece")
    piece = np.concatenate([[0], np.cumsum(np.diff(layer_no) < 0)])
    best = None
    for k in np.unique(piece):
        sel = np.where(piece == k)[0]
        if np.isfinite(layer_no[sel[0]]) and layer_no[sel[0]] == 1 and (best is None or len(sel) > len(best)):
            best = sel
    if best is None:
        return Guess(None, "no_piece")
    order = best[np.argsort(layer_no[best], kind="stable")]
    layer = layer_no[order].astype(int)
    v = np.where(np.asarray(enabled, bool)[order][..., None], np.asarray(fp, float)[order], np.nan)
    odd = layer % 2 == 1
    tail = layer >= TAIL_FROM
    if (tail & odd).sum() < MIN_TAIL or (tail & ~odd).sum() < MIN_TAIL:
        return Guess(None, "short")
    with np.errstate(all="ignore"), warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        s2 = _sep(v, tail, odd, layer)
        if not np.isfinite(s2).all():
            return Guess(None, "short")
        ax = int(np.argmax(np.abs(s2)))
        s = float(abs(s2[ax]))
        if s < STAGGER_MIN:
            return Guess(None, "no_stagger", stagger=s)
        tv = np.nanmean(v[tail][:, :, ax], axis=1)  # (the later layers' own noise: same-parity neighbours k, k + 2)
        dd = tv[2:] - tv[:-2]
        dd = dd[np.isfinite(dd)]
        noise = float(1.4826 * np.median(np.abs(dd - np.median(dd)))) if len(dd) >= 8 else 0.0
        if s < NOISE_K * noise:
            return Guess(None, "noisy", stagger=s)
        head = min(HEAD, len(layer))
        if head < 8 or not (np.diff(layer[:head]) == 1).all():
            return Guess(None, "gaps", stagger=s)
        t = np.nanmean(v[:head, :, ax], axis=1)
        if int(np.isnan(t).sum()) > 3:
            return Guess(None, "gaps", stagger=s)
        alt = np.abs(np.diff(t)) > 0.5 * s                    # alt[j]: layers j and j + 1 (from 0) alternate
        j0 = next((j for j in range(len(alt) - 2) if alt[j] and alt[j + 1] and alt[j + 2]), None)
        if j0 is None:
            return Guess(None, "no_alternation", stagger=s)
        # refined: the odd and even places from the 20 layers just after the start (near ones — clear of a slope);
        # the product starts where four layers in a row sit at their own parity's place
        ho = odd[:head]
        near = np.zeros(head, bool)
        near[j0 + 2: j0 + 22] = True
        po, pe = np.nanmedian(t[near & ho]), np.nanmedian(t[near & ~ho])
        on = np.abs(t - np.where(ho, po, pe)) < 0.25 * s
        m = next((j for j in range(0, j0 + 3) if on[j: j + 4].all()), j0)
        if m == 0:
            return Guess(0, "alternates", found=0, stagger=s)
        # the dummy signature (review — a lone jump or a slightly off first layer is not a dummy run): the layers 1 … m
        # do not alternate among themselves, and at least one of them sits well off its own parity's place
        if alt[: max(0, m - 1)].any() or not (np.abs(t[:m] - np.where(ho[:m], po, pe)) >= OFF_MIN * s).any():
            return Guess(None, "not_dummy", found=m, stagger=s)
        if m > M_MAX:
            return Guess(None, "too_many", found=m, stagger=s)
        g_before = float(np.hypot(*_sep(_from_datum(v, layer, odd, 0, DATUM_N), tail, odd, layer)))
        tail2 = layer >= m + TAIL_FROM
        if (tail2 & odd).sum() < MIN_TAIL or (tail2 & ~odd).sum() < MIN_TAIL:
            return Guess(None, "short", found=m, g_before=g_before, stagger=s)
        g_after = float(np.hypot(*_sep(_from_datum(v, layer, odd, m, m + DATUM_N), tail2, odd, layer)))
    ok = (np.isfinite(g_before) and np.isfinite(g_after) and g_before >= G_BEFORE_MIN
          and g_after <= G_RATIO_MAX * g_before and g_after < G_AFTER_MAX)
    return Guess(m if ok else None, "estimated" if ok else "unconfirmed", found=m, g_before=g_before, g_after=g_after, stagger=s)
