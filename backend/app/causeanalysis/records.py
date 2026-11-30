"""RC6 7-5' 자료 넣는 곳 (RC6_DESIGN_ROLL_TREND 자료 사전 D7 · D8 · D14, RC6_CAUSE_ANALYSIS 6.11): what the user writes by
hand, per dataset (data/datasets/<id>/), never measurements —
  roll_history.json   {eq|roll: {made, stored_days, print_lot, wound, core_mm, outer_mm, memo}}   (D7 · D14)
  equip_records.json  [{id, eq, at, kind, memo}]  kind: stop · maintenance · camera · other           (D8)
The cause step reads the rolls' sizes (T17) from the history; the timeline shows the records."""
from __future__ import annotations

import hashlib
import json
import uuid

from ..store import store

KINDS = ("stop", "maintenance", "camera", "consumable", "other")  # (consumable: 소모품 교체 — 검토 R6-2)
WOUND = ("", "outer_first", "outer_last")  # (the outside of the roll is where printing started · ended)
HIST_FIELDS = {"made": str, "stored_days": float, "print_lot": str, "wound": str, "core_mm": float, "outer_mm": float, "memo": str}


def _dir():
    d = store.data
    if d is None:
        return None
    return store.registry.path(d.info["id"])


def _read(name: str, empty):
    p = _dir()
    if p is None or not (p / name).exists():
        return empty
    return json.loads((p / name).read_text(encoding="utf-8"))


def _write(name: str, obj) -> None:
    p = _dir()
    if p is None:
        raise ValueError("no dataset")
    tmp = p / (name + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(p / name)


def digest() -> str:
    """For the cause step's mark: changes when either file changes."""
    h = hashlib.sha1()
    for n in ("roll_history.json", "equip_records.json"):
        h.update(json.dumps(_read(n, None), sort_keys=True, ensure_ascii=False).encode())
    return h.hexdigest()[:12]


def history(eq: str, rolls: list[str] | None = None) -> dict[str, dict]:
    all_ = _read("roll_history.json", {})
    out = {k.split("|", 1)[1]: v for k, v in all_.items() if k.startswith(eq + "|")}
    return {r: out.get(r, {}) for r in rolls} if rolls is not None else out


def set_history(eq: str, roll: str, row: dict) -> dict:
    clean: dict = {}
    for k, typ in HIST_FIELDS.items():
        v = row.get(k)
        if v in (None, ""):
            continue
        try:
            clean[k] = typ(v)
        except (TypeError, ValueError) as e:
            raise ValueError(f"{k}: 숫자가 아님 ({v!r})") from e
    if clean.get("wound", "") not in WOUND:
        raise ValueError("감긴 방향은 '바깥 = 인쇄의 시작' 또는 '바깥 = 인쇄의 끝'")
    for k in ("core_mm", "outer_mm", "stored_days"):
        if k in clean and not clean[k] > 0 and k != "stored_days":
            raise ValueError(f"{k}: 0 보다 커야 함")
    # RC7 묶음 7 (표적 · 입력): values a roll can have — a typo (1e308 mm, −1 days, month 13) is said, not stored and used
    for k, lo, hi, what in (("core_mm", 1, 5000, "심 지름(mm)"), ("outer_mm", 1, 5000, "바깥 지름(mm)"), ("stored_days", 0, 3650, "보관 일수")):
        if k in clean and not lo <= clean[k] <= hi:
            raise ValueError(f"{what}은 {lo} ~ {hi}")
    if "made" in clean:
        from datetime import date
        try:
            date.fromisoformat(str(clean["made"])[:10])
        except ValueError as e:
            raise ValueError(f"만든 날은 YYYY-MM-DD ({clean['made']!r})") from e
    if "core_mm" in clean and "outer_mm" in clean and not clean["core_mm"] < clean["outer_mm"]:
        raise ValueError("심 지름은 바깥 지름보다 작아야 함")
    all_ = _read("roll_history.json", {})
    if clean:
        all_[f"{eq}|{roll}"] = clean
    else:
        all_.pop(f"{eq}|{roll}", None)
    _write("roll_history.json", all_)
    return clean


def roll_dims(eq: str, rolls: list[str]) -> dict | None:
    """D14 the rolls' core and outer diameters → the cause step's roll_dims (the median over the rolls that have both)."""
    h = history(eq, rolls)
    pairs = [(v["core_mm"], v["outer_mm"]) for v in h.values() if v.get("core_mm") and v.get("outer_mm")]
    if not pairs:
        return None
    pairs.sort()
    core, outer = pairs[len(pairs) // 2]
    return {"core_mm": core, "outer_mm": outer, "n": len(pairs)}


def records(eq: str) -> list[dict]:
    return sorted([r for r in _read("equip_records.json", []) if r.get("eq") == eq], key=lambda r: r.get("at", ""))


def records_of(eqs: list[str] | None) -> dict[str, list[dict]]:
    """7단계 차례 3 걸음 3: the records of many equipment at once (the timeline's marks — one read, not one per row)."""
    want = set(eqs) if eqs else None
    out: dict[str, list[dict]] = {}
    for r in sorted(_read("equip_records.json", []), key=lambda r: r.get("at", "")):
        if want is None or r.get("eq") in want:
            out.setdefault(str(r.get("eq")), []).append(r)
    return out


def add_record(eq: str, item: dict) -> dict:
    kind = item.get("kind")
    if kind not in KINDS:
        raise ValueError("종류는 긴 정지 · 유지보수 · 카메라 조정 · 소모품 교체 · 기타")
    at = str(item.get("at") or "")
    if len(at) < 10:
        raise ValueError("날짜(YYYY-MM-DD) 또는 날짜와 시각이 필요함")
    try:  # (RC7 묶음 7: a real date and time — "2026-99-99T25:61" passed the length check and was compared with roll times as text)
        from datetime import datetime
        datetime.fromisoformat(at)
    except ValueError as e:
        raise ValueError(f"없는 날짜 · 시각 ({at!r}) — YYYY-MM-DD 또는 YYYY-MM-DDTHH:MM") from e
    row = {"id": uuid.uuid4().hex[:12], "eq": eq, "at": at[:19], "kind": kind, "memo": str(item.get("memo") or "")[:1000]}
    all_ = _read("equip_records.json", [])
    all_.append(row)
    _write("equip_records.json", all_)
    return row


def delete_record(eq: str, rid: str) -> bool:
    all_ = _read("equip_records.json", [])
    keep = [r for r in all_ if not (r.get("eq") == eq and r.get("id") == rid)]
    _write("equip_records.json", keep)
    return len(keep) < len(all_)
