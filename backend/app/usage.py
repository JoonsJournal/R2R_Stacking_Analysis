"""RC5 2.7: how often each chart tool button and shortcut is used — counts only (no viewer, no time, no dataset), so
the defaults (the tool, the zoom key) can be tuned from use. The screens send what they counted every 30 s
(POST /ops/usage); the totals live in logs/usage_counts.json and go to analysis_stats.xlsx as "조작 사용"."""

from __future__ import annotations

import json
import re
import threading

from . import paths

KEY = re.compile(r"^[a-z0-9_]{1,24}(\.[a-z0-9_+-]{1,24}){0,2}$")  # e.g. "tool.zoom", "key.zoom+wheel", "fprun.value_fit"
MAX_PER_CALL = 10_000
_lock = threading.Lock()


def _path():
    return paths.logs_dir() / "usage_counts.json"


def counts() -> dict[str, int]:
    try:
        d = json.loads(_path().read_text(encoding="utf-8"))
        return {k: int(v) for k, v in d.items() if KEY.match(k)} if isinstance(d, dict) else {}
    except (OSError, ValueError, TypeError):
        return {}


def add(new: dict) -> dict[str, int]:
    """Add one screen's counts; unknown-looking keys and silly numbers are dropped."""
    good = {k: int(v) for k, v in (new or {}).items()
            if isinstance(k, str) and KEY.match(k) and isinstance(v, int) and not isinstance(v, bool) and 0 < v <= MAX_PER_CALL}
    with _lock:
        cur = counts()
        for k, v in good.items():
            cur[k] = cur.get(k, 0) + v
        p = _path()
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(dict(sorted(cur.items())), ensure_ascii=False), encoding="utf-8")
        tmp.replace(p)
    return cur
