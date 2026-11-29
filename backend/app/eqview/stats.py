"""The maps' small statistics (S7_차례1_걸음0 §2 · §3 ③ ⑪): Wilson's interval of a share (a cell of few rolls — the
normal approximation gives 0 / 5 a width of 0), Benjamini–Hochberg (FDR — the engine's own `barshape.compare._bh`, called:
one rule in the app), and a roll-level resampling whose seed comes from the answer's stamp (the same answer, the same
interval)."""
from __future__ import annotations

import hashlib
import math
from typing import Callable, Sequence

import numpy as np

from barshape.compare import _bh

Z95 = 1.959963984540054


def wilson(k: int, n: int, z: float = Z95) -> tuple[float, float] | None:
    """The 95 % interval of k / n (None when n = 0)."""
    if n <= 0:
        return None
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, c - h), min(1.0, c + h)


def bh(p: Sequence[float]) -> np.ndarray:
    """q-values (Benjamini–Hochberg) — barshape.compare._bh; NaN p stay NaN."""
    a = np.asarray(p, float)
    out = np.full(len(a), np.nan)
    ok = np.isfinite(a)
    if ok.any():
        out[ok] = _bh(a[ok])
    return out


def seed_of(stamp: str) -> int:
    return int(hashlib.sha1(stamp.encode()).hexdigest()[:8], 16)


def boot(groups: Sequence[Sequence[float]], stat: Callable[[list[Sequence[float]]], float], stamp: str, n: int = 400) -> tuple[float, float] | None:
    """A 95 % interval of stat over rolls drawn again with replacement (a roll is the unit — its bars move together)."""
    if not groups:
        return None
    rng = np.random.default_rng(seed_of(stamp))
    vals = []
    for _ in range(n):
        pick = rng.integers(0, len(groups), len(groups))
        v = stat([groups[i] for i in pick])
        if v is not None and np.isfinite(v):
            vals.append(v)
    if not vals:
        return None
    return float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5))
