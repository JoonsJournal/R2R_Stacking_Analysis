"""The analyzer's settings: app/rolltrend.json (built in) with config/rolltrend_overrides.json over it (same names)."""
from __future__ import annotations

import copy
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


def _stamp(p: Path) -> tuple:
    try:
        st = p.stat()
        return (str(p), st.st_mtime_ns, st.st_size)
    except OSError:
        return (str(p), None, None)


# 검토 R5-4: read once per change of either file, not on every call — heavy.key() asks per roll, and on Windows reading
# two small files thousands of times made [더 계산] 3.3 s a roll on the production PC (0.29 s on the development PC)
_memo: dict = {"stamp": None, "s": None, "digest": None}


def _load() -> dict:
    s = json.loads(BASE.read_text(encoding="utf-8"))
    p = paths.config_dir() / "rolltrend_overrides.json"
    if p.exists():
        try:
            s = _merge(s, json.loads(p.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass  # a broken override: the built-in values (the screen says so later)
    s.pop("_doc", None)
    return s


def _current() -> dict:
    stamp = (_stamp(BASE), _stamp(paths.config_dir() / "rolltrend_overrides.json"))
    if _memo["stamp"] != stamp:
        s = _load()
        _memo.update(stamp=stamp, s=s, digest=hashlib.sha1(json.dumps(s, sort_keys=True).encode()).hexdigest()[:12])
    return _memo


def settings() -> dict:
    return copy.deepcopy(_current()["s"])  # (a caller may change its copy)


def digest(s: dict | None = None) -> str:
    """The settings' hash — part of a stored roll's key (a changed value makes the features again)."""
    if not s:  # (as before: none or empty = the current settings)
        return _current()["digest"]
    return hashlib.sha1(json.dumps(s, sort_keys=True).encode()).hexdigest()[:12]
