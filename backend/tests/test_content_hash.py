"""The vectorised content hash gives exactly the former per-value pandas text (existing datasets keep
recognising their files as duplicates)."""

from __future__ import annotations

import hashlib

import numpy as np
import pandas as pd

from barshape import formats


def _old(layer, fp, grade, time):  # the former implementation (≤ 2026-11-07)
    def text(v):
        return pd.Series(v, dtype=object).map(lambda x: "" if x is None or (isinstance(x, float) and np.isnan(x)) else str(x))
    cols = [pd.Series(layer).astype(str)]
    if grade is not None:
        cols.append(text(grade))
    flat = fp.reshape(len(layer), -1)
    for j in range(flat.shape[1]):
        cols.append(pd.Series(np.round(flat[:, j], 6)).map(lambda x: format(x, ".6f")))
    if time is not None:
        cols.append(pd.Series(time).astype(str).fillna(""))
    rows = sorted(",".join(t) for t in zip(*cols))
    return hashlib.sha256("\n".join(rows).encode()).hexdigest()


def test_same_hash_as_before():
    rng = np.random.default_rng(0)
    for n, ch in ((1, 4), (37, 4), (300, 6)):
        layer = rng.integers(1, 600, n)
        fp = rng.normal(0, 500, (n, ch, 2))
        fp[0, 0, 0] = -0.0
        fp[-1, -1, 1] = np.nan
        fp[n // 2, 1, 0] = 1234.5678905
        grade = np.array(["A" if k % 3 else None for k in range(n)], dtype=object)
        time = pd.date_range("2026-11-05 08:00", periods=n, freq="4s").to_numpy()
        for g, t in ((grade, time), (None, None), (np.array(["1"] * n), None)):
            assert formats.content_hash(layer, fp, g, t) == _old(layer, fp, g, t)
