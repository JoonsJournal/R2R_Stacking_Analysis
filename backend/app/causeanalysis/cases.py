"""RC6 6.11 확정 사례: what the user found when they checked a candidate — 맞음 · 아님 · 모름 with a note, per dataset
(data/datasets/<id>/cause_cases.json; never the measurements). Read back on ⑤ next to the candidate and in [자료]. Each row
has an id (RC7 N10: fast clicks piled rows up that could not be taken back) — a row kept before ids has one from its content.
"""
from __future__ import annotations

import hashlib
import json
import threading
import uuid
from datetime import datetime, timezone

from ..store import store

ANSWERS = ("맞음", "아님", "모름")
_lock = threading.Lock()  # (one read-change-write at a time: two quick answers both kept, none lost)


def _path():
    d = store.data
    if d is None:
        return None
    return store.registry.path(d.info["id"]) / "cause_cases.json"


def load(eq: str | None = None) -> list[dict]:
    p = _path()
    if p is None or not p.exists():
        return []
    rows = json.loads(p.read_text(encoding="utf-8"))
    for r in rows:
        r.setdefault("id", hashlib.sha1(json.dumps(r, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12])
    return [r for r in rows if eq is None or r.get("eq") == eq]


def _write(p, rows: list[dict]) -> None:
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(p)


def add(eq: str, item: dict) -> dict:
    if item.get("answer") not in ANSWERS:
        raise ValueError(f"answer must be one of {ANSWERS}")
    p = _path()
    if p is None:
        raise ValueError("no dataset")
    row = {"id": uuid.uuid4().hex[:12], "eq": eq, "family": str(item.get("family") or ""), "candidate": str(item.get("candidate") or ""), "answer": item["answer"],
           "memo": str(item.get("memo") or "")[:2000], "rolls": [str(r) for r in item.get("rolls") or []][:200],
           "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    with _lock:
        rows = load()
        # RC8 F · I5: the screen says "again" when the person gave the same answer to the same candidate of the same rolls
        # within a minute (no memo) — that line's time is renewed, no second line ([비슷한 사례] does not count it twice).
        # Answers sent together without it are all kept (RC7 N10).
        last = rows[-1] if rows else None
        if item.get("again") and last is not None and not row["memo"] and not last.get("memo") and all(last.get(k) == row[k] for k in ("eq", "family", "candidate", "answer", "rolls")):
            try:
                again = (datetime.now(timezone.utc) - datetime.fromisoformat(last["at"])).total_seconds() <= 60
            except (KeyError, ValueError):
                again = False
            if again:
                last["at"] = row["at"]
                _write(p, rows)
                return last
        rows.append(row)
        _write(p, rows)
    return row


def delete(eq: str, cid: str) -> bool:
    """Take one row back (this equipment's). → whether it was there."""
    p = _path()
    if p is None:
        return False
    with _lock:
        rows = load()
        keep = [r for r in rows if not (r.get("eq") == eq and r["id"] == cid)]
        if len(keep) == len(rows):
            return False
        _write(p, keep)
    return True
