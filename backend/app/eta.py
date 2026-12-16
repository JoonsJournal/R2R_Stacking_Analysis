"""U-204 차례 6 (걸음 0-b §4 · S7-181e §2): the time left from what this server has done — one function for every kind of work.

`eta(kind, size)` = size × the median seconds per unit of the last finished jobs of that kind (`config/eta_records.json`, written
by `record` at each job's end with the estimate it was given — the estimate and the actual side by side). No record yet: the
fixed rate measured on the development PC, said as '어림'. Units: rows (check · rebuild) · bars (recompute).
[모두 이 판에 맞추기] corrects the rest by the first one's actual speed (`corrected`).
"""
from __future__ import annotations

import json
import statistics
import threading
import time

from . import paths

# (measured here, 12/11: the check 49 s for 9,744,597 rows · the recompute ≈ 9 min for the seed's 27,749 bars (S4-19) ·
#  the rebuild = the load's processing after the download, site_stats' starting 0.07 ms a row)
FALLBACK = {"check": 49.0 / 9_744_597, "rebuild": 0.07 / 1000, "recompute": 540.0 / 27_749, "prep": 0.01,
            "prep_per_worker": 386.0 / (27_749 / 10), "plane": 420.0 / 227}  # (plane: 영향 ② [셈하기] per group — the big copy 227 groups 420 s, roll files made)  # (S7-187 §4: the precompute per bar a worker has — the big copy 386 s · 10 workers)
KEEP = 20
MIN_SIZE = {"check": 100_000, "rebuild": 100_000, "recompute": 500, "prep": 500, "prep_per_worker": 100, "plane": 3}  # (a small job says little of the speed — not recorded)
_LOCK = threading.Lock()


def _file():
    return paths.config_dir() / "eta_records.json"


def _load() -> list[dict]:
    try:
        return json.loads(_file().read_text(encoding="utf-8")) if _file().exists() else []
    except (OSError, ValueError):
        return []


def rate(kind: str) -> tuple[float, str, int]:
    """(seconds per unit, '기록' | '어림', how many records)."""
    xs = [r["seconds"] / r["size"] for r in _load() if r.get("kind") == kind and r.get("size") and r.get("seconds", 0) > 0][-KEEP:]
    if xs:
        return statistics.median(xs), "기록", len(xs)
    return FALLBACK.get(kind, 0.0), "어림", 0


def eta(kind: str, size: int) -> dict:
    r, basis, n = rate(kind)
    return {"s": round(size * r, 1), "basis": basis, "n": n}


def corrected(estimates: list[float], first_estimate: float, first_actual: float) -> list[float]:
    """The rest's estimates scaled by the first job's actual ÷ estimate (§9-4 ⑤ — '첫 것의 속도로 고침')."""
    k = first_actual / first_estimate if first_estimate > 0 else 1.0
    return [round(e * k, 1) for e in estimates]


def record(kind: str, size: int, seconds: float, expected: float | None = None) -> None:
    if size < MIN_SIZE.get(kind, 1) or seconds <= 0:
        return
    with _LOCK:
        xs = _load()
        xs.append({"kind": kind, "size": int(size), "seconds": round(float(seconds), 2), "expected": expected, "at": int(time.time())})
        f = _file()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(xs[-200:], ensure_ascii=False), encoding="utf-8")
