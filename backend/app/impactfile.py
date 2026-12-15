"""영향 보기 ② 우선순위 평면의 재료 (걸음 0 영향보기 ② ④ §1-3 · rc9): an equipment × model's impact summary kept in the data
set folder (<ds>/impact/<key>.json) — the cells of ① (effect · lo · hi · p · q · state · n_rolls), n_rolls · n_bars and ④'s
fall; not the pairs · bins · size (the window makes them when it opens that group). The key = the cause answer file's key it was
made from (the rolls' content in it) + IMPACT_V + the roll-trend settings' digest. The same files' way as the cause answers
(causefile — written whole · an index of what each is of · the least recently read pruned past MAX)."""
from __future__ import annotations

import hashlib
from pathlib import Path

from . import causefile

DIR = "impact"
IMPACT_V = 1
MAX = 500
KEEP = ("cells", "n_rolls", "n_bars", "fall", "order", "ys", "marks")


def key(cause_key: str, rt_digest: str) -> str:
    return hashlib.sha1(f"{cause_key}|{IMPACT_V}|{rt_digest}".encode()).hexdigest()[:16]


def summary(answer: dict) -> dict:
    """The parts of an _impact answer the plane reads."""
    return {k: answer.get(k) for k in KEEP}


def write(ds: Path | None, k: str, answer: dict, of: dict) -> Path | None:
    return causefile.write(ds, k, summary(answer), of, dir_=DIR, max_=MAX)


def read(ds: Path | None, k: str) -> dict | None:
    return causefile.read(ds, k, dir_=DIR)


def index(ds: Path | None) -> dict:
    return causefile.index(ds, dir_=DIR)


def clear(ds: Path | None) -> int:
    return causefile.clear(ds, dir_=DIR)
