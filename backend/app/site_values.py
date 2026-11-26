"""U-133 (review S5-14b §3 ② — the user 11/25: the dummies are left out of the grades and the other sums): a bar with
dummy layers (`src.dummy.n ≥ 1` — recorded or estimated) has the site's GRADE · MARGIN counted from its dummies on (the
site's cumulative minimum runs over them — NOTE_1125d §9 [7]). Such a bar uses ours (`grade_calc` · `margin_calc` · the
per-point rates) everywhere; the site's are kept beside (`grade_site` · `margin_site`) for the words that name them.

One rule, one place: `mask` on the layer tables where the server reads them — the store's parts (every screen: matrix ·
FP run chart · margin · the bar's detail · explanations — the old frame's too) and the saved summary's build. A bar
without dummies is not touched: every number as before."""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

# the site's counted values — the design margins l_margin · w_margin (µm) and the grade limits grade_a · b · c stay:
# they are the bar's design, not values counted over its layers
RULE = 1  # (the summary's signature — a data set with dummy bars makes its tables again once)
SITE = ("grade", "margin", *[f"{lw}_margin{i}" for i in range(1, 7) for lw in ("l", "w")])
KEEP = ("grade", "margin")  # (kept beside as *_site)


def dummy_uids(segments: pd.DataFrame | None) -> frozenset[str]:
    """The uids whose segment `src` names dummy layers (n ≥ 1)."""
    if segments is None or not len(segments) or "src" not in segments or "uid" not in segments:
        return frozenset()
    out = set()
    for uid, s in zip(segments["uid"], segments["src"]):
        if isinstance(s, str) and '"dummy"' in s:
            try:
                d = (json.loads(s) or {}).get("dummy") or {}
            except ValueError:
                continue
            if isinstance(d, dict) and int(d.get("n") or 0) >= 1:
                out.add(str(uid))
    return frozenset(out)


def mask(df: pd.DataFrame | None, uids: frozenset[str]) -> pd.DataFrame | None:
    """The layer table with the site's values of the dummy bars blanked (kept beside as *_site); as it is when none."""
    if df is None or not uids or not len(df) or "uid" not in df:
        return df
    m = df["uid"].astype(str).isin(uids).to_numpy()
    if not m.any():
        return df
    df = df.copy()
    for c in SITE:
        if c in df:
            if c in KEEP:
                df[f"{c}_site"] = df[c]
            if pd.api.types.is_numeric_dtype(df[c]):  # (a number column: NaN — the others' values untouched)
                col = df[c].astype(float)
                col[m] = np.nan
            else:  # (text — parquet's str grades '1' … '5' or '': None there, the others' text as it was)
                col = df[c].astype(object)
                col[m] = None
            df[c] = col
    return df
