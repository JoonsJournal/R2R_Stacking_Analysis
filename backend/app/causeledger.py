"""U-175 (검토 S7-85c §4) — the cause ledger (원인 장부): each equipment's latest cause analysis, summed up, so the maps can say
it (a chip on the equipment's row · a ring on its phenomena's cells) without asking the analysis again.

One small file in the data set's folder (`cause_ledger.json`) — kept over a restart, dropped when the data set's stamp
changes. Written when a cause answer is made (main._cause — the analysis as it is: no new reckoning, its verdict rule as
it is); an entry that says the same as the one kept is not written again (the maps are not asked again for nothing).
The cause analysis is never run by itself (U-166 ④) — an equipment without an entry has no chip.
"""
from __future__ import annotations

import json
import threading
from datetime import datetime
from pathlib import Path

FILE = "cause_ledger.json"
_lock = threading.Lock()
_ver = {"n": 0}  # (bumped on every write — the maps' settings stamp: they ask again)


def summary(res: dict, product: str, rolls: list[str], excluded: bool) -> dict:
    """The entry of one cause answer: its verdict · the leading side of its first family (and that side's share) · the
    families' keys (→ the map's phenomenon columns) · the model · the rolls · whether bars were left out · when."""
    fams = [f for f in res.get("families") or [] if f.get("key")]
    sides = (fams[0].get("sides") or {}) if fams else {}
    side = max(sides, key=lambda k: (sides[k] or {}).get("p") or 0) if sides else None
    return {"verdict": str(res.get("verdict") or ""), "side": side, "pct": (sides.get(side) or {}).get("pct") if side else None,
            "keys": [f["key"] for f in fams], "product": product, "rolls": list(rolls), "excluded": bool(excluded),
            "at": datetime.now().isoformat(timespec="seconds")}


def _load(p: Path) -> dict:
    try:
        return json.loads((p / FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def read(p: Path | None, stamp: str) -> dict[str, dict]:
    """The entries of this data set (another stamp: none — the data set changed)."""
    if p is None:
        return {}
    d = _load(p)
    return d.get("eqs", {}) if d.get("stamp") == stamp else {}


def read_models(p: Path | None, stamp: str) -> dict[str, dict]:
    """(검토 S7-126 · 7-나 걸음 2) the latest entry per equipment × model — keys 'EQ|MODEL'. An older file without them: {} (the
    readers fall back to the equipment's latest, tagged as another model's)."""
    if p is None:
        return {}
    d = _load(p)
    return d.get("models", {}) if d.get("stamp") == stamp else {}


def write(p: Path | None, stamp: str, eq: str, entry: dict) -> bool:
    """Keep `entry` as the equipment's latest — and as its model's latest (검토 S7-126: added beside, the equipment's kept as it
    was) — True when it says something new (the version moves)."""
    if p is None:
        return False
    with _lock:
        d = _load(p)
        mine = d.get("stamp") == stamp
        eqs = d.get("eqs", {}) if mine else {}
        models = d.get("models", {}) if mine else {}
        mk = f"{eq}|{entry.get('product') or ''}"
        strip = lambda e: {k: v for k, v in (e or {}).items() if k != "at"}  # noqa: E731
        if strip(eqs.get(eq)) == strip(entry) and strip(models.get(mk)) == strip(entry):
            return False
        eqs[eq] = entry
        models[mk] = entry
        tmp = p / (FILE + ".tmp")
        tmp.write_text(json.dumps({"stamp": stamp, "eqs": eqs, "models": models}, ensure_ascii=False), encoding="utf-8")
        tmp.replace(p / FILE)
        _ver["n"] += 1
        return True


def version() -> int:
    return _ver["n"]
