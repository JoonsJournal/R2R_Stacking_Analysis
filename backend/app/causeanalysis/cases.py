"""RC6 6.11 확정 사례: what the user found when they checked a candidate — 맞음 · 아님 · 모름 with a note, per dataset
(data/datasets/<id>/cause_cases.json; never the measurements). Read back on ⑤ next to the candidate and in [자료]."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from ..store import store

ANSWERS = ("맞음", "아님", "모름")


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
    return [r for r in rows if eq is None or r.get("eq") == eq]


def add(eq: str, item: dict) -> dict:
    if item.get("answer") not in ANSWERS:
        raise ValueError(f"answer must be one of {ANSWERS}")
    p = _path()
    if p is None:
        raise ValueError("no dataset")
    rows = load()
    row = {"eq": eq, "family": str(item.get("family") or ""), "candidate": str(item.get("candidate") or ""), "answer": item["answer"],
           "memo": str(item.get("memo") or "")[:2000], "rolls": [str(r) for r in item.get("rolls") or []][:200],
           "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    rows.append(row)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(p)
    return row
