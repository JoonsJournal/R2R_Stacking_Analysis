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


SIZE_RANGE = (10.0, 2000.0)  # mm: a typing slip outside this is refused (the values themselves come from the user)


def parse_text(text: str) -> tuple[dict, list[str]]:
    """PLAN I7: pasted or loaded lines → the file's content. Each line "<name or pattern> <side mm>" (tab, comma,
    spaces or ':'); a name with * ? [ ] is a rule (fnmatch, in order), else an exact name; '#' starts a comment.
    Returns ({equipments, rules}, problems) — nothing is written here."""
    import re
    eq: dict[str, float] = {}
    rules: list[dict] = []
    bad: list[str] = []
    for n, raw in enumerate(text.splitlines(), start=1):
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        parts = [p for p in re.split(r"[\t,:;]+|\s{1,}", line) if p]
        if len(parts) > 2 and parts[-1].lower() == "mm":  # "EQ02, 440 mm"
            parts = parts[:-1]
        if len(parts) < 2:
            bad.append(f"{n}줄: 이름과 규격(mm) 두 칸이 필요합니다 — {raw.strip()!r}")
            continue
        name, val = " ".join(parts[:-1]), parts[-1].lower().removesuffix("mm")
        try:
            mm = float(val)
        except ValueError:
            bad.append(f"{n}줄: 규격이 숫자가 아닙니다 — {parts[-1]!r}")
            continue
        if not SIZE_RANGE[0] <= mm <= SIZE_RANGE[1]:
            bad.append(f"{n}줄: 규격 {mm:g} mm 는 {SIZE_RANGE[0]:g}~{SIZE_RANGE[1]:g} mm 밖입니다")
            continue
        if any(c in name for c in "*?["):
            rules.append({"match": name, "size_mm": mm})
        else:
            if name in eq and eq[name] != mm:
                bad.append(f"{n}줄: {name} 이(가) 두 번 — {eq[name]:g} 와 {mm:g}")
            eq[name] = mm
    return {"equipments": eq, "rules": rules}, bad


def to_text(cfg: dict) -> str:
    lines = [f"{k}\t{v:g}" for k, v in (cfg.get("equipments") or {}).items()]
    lines += [f"{r['match']}\t{float(r['size_mm']):g}" for r in cfg.get("rules") or [] if isinstance(r, dict) and r.get("match")]
    return "\n".join(lines)


def save(cfg: dict) -> None:
    """Write config/equipment_sizes.yaml (the previous file kept as .bak)."""
    f = paths.config_dir() / FILE
    f.parent.mkdir(parents=True, exist_ok=True)
    if f.exists():
        f.with_suffix(".yaml.bak").write_text(f.read_text(encoding="utf-8"), encoding="utf-8")
    head = "# PLAN I7: written by ① 설비 규격 — exact names first, then the first matching pattern (mm = the full side)\n"
    f.write_text(head + yaml.safe_dump(cfg, allow_unicode=True, sort_keys=False), encoding="utf-8")
