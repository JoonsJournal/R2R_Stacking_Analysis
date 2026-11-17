"""The analyzer's settings: app/rolltrend.json (built in) with config/rolltrend_overrides.json over it (same names)."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from .. import paths

BASE = Path(__file__).resolve().parent.parent / "rolltrend.json"


def _merge(a: dict, b: dict) -> dict:
    out = dict(a)
    for k, v in b.items():
        out[k] = _merge(a[k], v) if isinstance(v, dict) and isinstance(a.get(k), dict) else v
    return out


def settings() -> dict:
    s = json.loads(BASE.read_text(encoding="utf-8"))
    p = paths.config_dir() / "rolltrend_overrides.json"
    if p.exists():
        try:
            s = _merge(s, json.loads(p.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass  # a broken override: the built-in values (the screen says so later)
    s.pop("_doc", None)
    return s


def digest(s: dict | None = None) -> str:
    """The settings' hash — part of a stored roll's key (a changed value makes the features again)."""
    return hashlib.sha1(json.dumps(s or settings(), sort_keys=True).encode()).hexdigest()[:12]
