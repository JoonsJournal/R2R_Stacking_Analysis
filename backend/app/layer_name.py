"""The one place a layer's number becomes what a person reads (U-133 ADDITIONAL_DATUM · review S5-5 §3).

The engine counts a bar's product layers from 1. When the source marks the first n layers of a bar as dummies
(ADDITIONAL_DATUM — split off when the rows are received, kept in the bar's `src["dummy"]`), a person reads the
machine's number: internal + n. No bar carries a dummy yet (the receiving code waits for the field's answer), so
n = 0 everywhere and every sentence reads exactly as before.
"""
from __future__ import annotations

import json
import re


def dummy_of(src) -> int:
    """A bar's dummy-layer count from its `src` (a dict or the stored JSON text) — 0 when absent."""
    if isinstance(src, str):
        try:
            src = json.loads(src) if src else {}
        except ValueError:
            return 0
    d = (src or {}).get("dummy") if isinstance(src, dict) else None
    try:
        return max(0, int((d or {}).get("n") or 0)) if isinstance(d, dict) else 0
    except (TypeError, ValueError):
        return 0


def bar_dummy(uid: str) -> int:
    """The dummy-layer count of a loaded bar (0 when unknown)."""
    from .store import store  # (lazy: the store imports the analysis modules that import this one)
    bf = getattr(store, "bf", None)
    if bf is None or "src" not in getattr(bf, "columns", ()):
        return 0
    rows = bf[bf.uid == uid]
    return dummy_of(rows.iloc[0]["src"]) if len(rows) else 0


def shown(k, n: int = 0) -> int:
    """The number a person reads for internal layer k."""
    return int(k) + int(n or 0)


def name(k, n: int = 0) -> str:
    """'{k}층' as a person reads it."""
    return f"{shown(k, n)}층"


def span(a, b, n: int = 0) -> str:
    """'{a}~{b}층' (one layer: '{a}층') as a person reads it."""
    return name(a, n) if int(a) == int(b) else f"{shown(a, n)}~{shown(b, n)}층"


_LAYER = re.compile(r"(?<![\d/.])(\d+)층")


def rewrite(text: str, n: int) -> str:
    """A sentence the engine wrote with internal layer numbers ('{k}층'), as a person reads it (review S5-5 B5 —
    the engine's text is not changed there). Rates ('µm/100층') are left alone; n = 0 returns the text as it is."""
    if not n or not isinstance(text, str):
        return text
    return _LAYER.sub(lambda m: name(int(m.group(1)), n), text)
