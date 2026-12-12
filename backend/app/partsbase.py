"""rc6 '성분 바탕' (걸음 0 §3): the bases kept per data set — `<data set>/partsbase/<eq · model key>.json` per equipment × model
({eq, model, stamp, used, total, base}) — the same shape as the cause ledger (causeledger): read · write (atomic) · a
version the answers' memo and the windows' stamp carry. A failed write is one log line (the caller's). The stamp = the
kept roll files' keys (rolltrend/heavy.key) + base.BASE_VERSION: a roll made again, a setting changed → made again.
"""
from __future__ import annotations

import hashlib
import json
import threading
from pathlib import Path

DIR = "partsbase"
# U-176 · 검토 S7-87b §3-2 — the one switch (repOn): off → nothing is made or written (no L1-end step · make refused);
# the reads answer what is kept (none). On in the rc6 branch; merged into rc5 off until its four steps are accepted.
ON = True  # (rc5: on — 검토 S7-98 §1 (12/4): the four steps accepted · REP.on with it)
_lock = threading.Lock()
_ver = {"n": 0}
_cache: dict[str, tuple[float, dict]] = {}


def _name(eq: str, model: str) -> str:
    return hashlib.sha1(f"{eq}|{model}".encode()).hexdigest()[:16] + ".json"


def stamp_of(keys: list[str], version: int) -> str:
    return hashlib.sha1(("|".join(sorted(keys)) + f"|v{version}").encode()).hexdigest()[:16]


def read(p: Path | None, eq: str, model: str) -> dict | None:
    if p is None:
        return None
    f = p / DIR / _name(eq, model)
    try:
        m = f.stat().st_mtime
    except OSError:
        return None
    hit = _cache.get(str(f))
    if hit and hit[0] == m:
        return hit[1]
    try:
        rec = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    _cache[str(f)] = (m, rec)
    return rec


def write(p: Path | None, eq: str, model: str, stamp: str, base: dict, used: int, total: int) -> bool:
    if p is None:
        return False
    with _lock:
        from .store import DELETED
        if p.name in DELETED:  # (a data set deleted meanwhile — its folder is not made again)
            return False
        d = p / DIR
        d.mkdir(parents=True, exist_ok=True)
        f = d / _name(eq, model)
        tmp = d / (f.name + ".tmp")
        tmp.write_text(json.dumps({"eq": eq, "model": model, "stamp": stamp, "used": used, "total": total, "base": base}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        tmp.replace(f)
        _ver["n"] += 1
        return True


def version() -> int:
    return _ver["n"]
