"""Optional design size per equipment (v0.6, PLAN I6) — display references only.

config/equipment_sizes.yaml (git- and bundle-ignored, R2R_CONFIG_DIR; template equipment_sizes.example.yaml):
  equipments: {<equipment name>: <side mm>}          exact names first
  rules: [{match: "<glob>", size_mm: <side mm>}]     then the first matching name pattern (fnmatch)
The side is the full design square (220 / 330 / 440 mm = 2a). Every engine index is in µm and size-free;
a configured size only adds ppm / µrad / area-ratio references next to the µm values on screen. Not part
of the engine cache key. No file / no match → None (the screen shows µm only)."""

from __future__ import annotations

import fnmatch

import yaml

from . import paths

FILE = "equipment_sizes.yaml"


def load() -> dict:
    """The parsed file ({} when absent or unreadable — a reference display must never break a screen)."""
    f = paths.config_dir() / FILE
    if not f.exists():
        return {}
    try:
        d = yaml.safe_load(f.read_text(encoding="utf-8")) or {}
    except (OSError, yaml.YAMLError):
        return {}
    return d if isinstance(d, dict) else {}


def size_mm(equip: str | None, cfg: dict | None = None) -> float | None:
    """The configured side (mm) of an equipment, or None."""
    if not equip:
        return None
    cfg = load() if cfg is None else cfg
    exact = cfg.get("equipments") or {}
    v = exact.get(str(equip))
    if v is None:
        for r in cfg.get("rules") or []:
            if isinstance(r, dict) and r.get("match") and fnmatch.fnmatchcase(str(equip), str(r["match"])):
                v = r.get("size_mm")
                break
    try:
        v = float(v) if v is not None else None
    except (TypeError, ValueError):
        return None
    return v if v and v > 0 else None
