"""RC8 묶음 E (U-12 ~ U-17, REVIEW_NOTE_1120_1824): the size that matters for the growth inside a bar is a share of that bar's
design margin, not one µm for every product.

- The bar's design margins L · W are the DB's L_MARGIN · W_MARGIN of its layers (the layers table; read only — barshape stays
  as it is). They are read here in the light step, so the kept heavy features (and the 874 rolls of the site-scale seed) stay valid.
- Which margin an axis uses is the engine's own pairing (barshape/margin.point_rates): Y stacking L ↔ Y · W ↔ X, X stacking
  L ↔ X · W ↔ Y (the bar's margin_variant); unknown → the smaller of L and W (U-13). The signals are 4 X then 4 Y, and every
  mode moves one axis (Tx Sx Ax Kx: X, the rest Y).
- No design margin (file data): the µm floor `min_effect_um` (U-14).
- U-15 four levels of the margin used: 없음 < 2 %p ≤ 작음 < 5 %p ≤ 큼 < 10 %p ≤ 등급 한 칸 (`effect_levels_pct`).
- U-17: only the growth inside a bar. The start value's flow keeps the µm floor.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from ..store import store

LEVELS = ("none", "small", "big", "grade")
LEVEL_WORDS = {"none": "없음", "small": "작음", "big": "큼", "grade": "등급 한 칸", None: "µm 기준"}


def _layer_margins(eq: str) -> pd.DataFrame:
    """uid → L, W (the median over the bar's layers; NaN when the DB gave none)."""
    from barshape import dataset
    v = store.view
    d = v.data if v is not None else None
    cols = ["uid", "l_margin", "w_margin"]
    df = pd.DataFrame(columns=cols)
    if d is not None and getattr(d, "lazy_path", None) is not None:
        f = dataset.Path(d.lazy_path) / dataset.PARTS / dataset._part_dir(eq) / "layers.parquet"
        if f.exists():
            try:
                df = pd.read_parquet(f, columns=cols)
            except (KeyError, ValueError, OSError):  # (a file source: no margin columns)
                df = pd.DataFrame(columns=cols)
    elif d is not None and getattr(d, "layers", None) is not None and len(d.layers) and set(cols) <= set(d.layers.columns):
        lt = d.layers
        df = lt.loc[lt["equip_id"] == eq, cols] if "equip_id" in lt else lt[cols]
    if not len(df):
        return pd.DataFrame(columns=["L", "W"])
    g = df.groupby("uid", sort=False).agg(L=("l_margin", "median"), W=("w_margin", "median"))
    return g.astype(float)


def bar_margins(eq: str) -> dict[str, tuple[float, float]]:
    """uid → (margin of the X axis, of the Y axis) in µm; NaN when the bar has no design margin."""
    def make() -> dict:
        lw = _layer_margins(eq)
        bf = store.bf
        var = {}
        if bf is not None and len(bf) and "margin_variant" in bf:
            sub = bf[bf["equip_id"] == eq] if "equip_id" in bf else bf
            var = dict(zip(sub["uid"], sub["margin_variant"]))
        out = {}
        for uid, r in lw.iterrows():
            L, W = float(r["L"]), float(r["W"])
            L = L if np.isfinite(L) and L > 0 else np.nan
            W = W if np.isfinite(W) and W > 0 else np.nan
            v = var.get(uid)
            if v == "Y":
                out[uid] = (W, L)
            elif v == "X":
                out[uid] = (L, W)
            else:
                m = np.nanmin([L, W]) if np.isfinite([L, W]).any() else np.nan
                out[uid] = (m, m)
        return out
    return store.memo(("rt_margin", eq), make)


def per_signal(feat: dict, bars: list[dict]) -> np.ndarray:
    """[bars × 8] the design margin (µm) each signal's growth is measured against (NaN: none)."""
    mg = bar_margins(feat["equip_id"]) if feat.get("equip_id") and not all(b.get("margin") for b in bars) else {}
    out = np.full((len(bars), 8), np.nan)
    for i, b in enumerate(bars):
        mx, my = b["margin"] if b.get("margin") else mg.get(b["uid"], (np.nan, np.nan))  # (a bar may carry its own: the scenes)
        out[i, :4], out[i, 4:] = mx, my
    return out


def floor_um(feat: dict, bars: list[dict], s: dict) -> np.ndarray:
    """[bars × 8] the smallest growth that matters: the margin × min_effect_pct, else min_effect_um (U-12 · U-14)."""
    m = per_signal(feat, bars)
    return np.where(np.isfinite(m), m * s["min_effect_pct"] / 100.0, s["min_effect_um"])


def pct_used(E: np.ndarray, margin: np.ndarray) -> np.ndarray:
    """The design margin the growth uses, %p (NaN without a margin)."""
    with np.errstate(invalid="ignore", divide="ignore"):
        return np.where(np.isfinite(margin) & (margin > 0), 100.0 * np.abs(E) / margin, np.nan)


def bounds(s: dict) -> tuple[float, float, float]:
    """U-15 · U-34: the bounds 없음 | 작음 | 큼 | 등급 한 칸 (%p). The first is always min_effect_pct (a growth below it is no
    trend, so it is 없음 — one value to try 1 · 2 · 3 % with); effect_levels_pct gives only the other two."""
    lv = s["effect_levels_pct"]
    return float(s["min_effect_pct"]), float(lv[-2]), float(lv[-1])


def level(pct: float | None, s: dict) -> str | None:
    """U-15: 없음 · 작음 · 큼 · 등급 한 칸 — None without a margin (the µm floor decides alone)."""
    if pct is None or not np.isfinite(pct):
        return None
    a, b, c = bounds(s)
    return "none" if pct < a else "small" if pct < b else "big" if pct < c else "grade"


def outlier_floors(feat: dict, bars: list[dict], s: dict, n_med: float) -> dict:
    """U-33: the floors of the outlier-bar spreads (start µm · slope µm/100 layers · shape · jitter µm). With a design margin:
    a cut of outlier_floor_pct (None: min_effect_pct) of the roll's median margin — the start, shape and jitter floors
    cut / k, the slope's over the bar's layers (NOTE_1121_R8 R8-2, as measured there). 0 or no design margin: the floors
    before (min_effect_um / k · 0.1 · 0.2 · 0.2)."""
    k = s["outlier_k"]
    from .features import SIGMA_R  # (U-194: the jitter floor moves with the σ constant — the marks stay)
    old = {"start": s["min_effect_um"] / k, "slope": 0.1, "shape": 0.2, "jitter": 0.2 * SIGMA_R, "pct": None, "margin_um": None}
    pct = s.get("outlier_floor_pct")
    pct = s["min_effect_pct"] if pct is None else float(pct)
    if pct <= 0 or not bars:
        return old
    m = per_signal(feat, bars)
    if not np.isfinite(m).any():
        return old
    cut = pct / 100.0 * float(np.nanmedian(m))
    return {"start": cut / k, "slope": cut * 100.0 / max(n_med, 1.0) / k, "shape": cut / k, "jitter": cut / k * SIGMA_R, "pct": pct,
            "margin_um": round(float(np.nanmedian(m)), 1)}


def mode_margin(mode: str, mx: float, my: float) -> float:
    """The margin of the axis a mode moves (every mode moves one: …x → X, …y → Y)."""
    return mx if mode.endswith("x") else my
