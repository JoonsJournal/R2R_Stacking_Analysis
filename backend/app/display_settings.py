"""PLAN O8 하한·표시 한계 설정 (rc4 D-6): the display table edited on screen instead of in JSON — kept as overrides in
the config folder (config/display_overrides.json, survives a new version in the shared folder), every change in a
history (config/display_history.jsonl) that can be undone. app/display.json stays the built-in default.

Editable: per index the caution / warning limits (`metrics.<key>.caution|warning`), the quality score weights
(`quality_weights.A…E`), the comparison's sample levels (`compare_levels.*`), the chart controls (`interaction.*`,
RC5 2.7 — a choice from a fixed list each). The engine floors (barshape
thresholds.json labels) are shown read-only with the D3 tool next to them — the current data's distribution and the
share of bars over each floor — and are never changed here (a change would recompute every dataset).
"""

from __future__ import annotations

import copy
import json
from datetime import datetime
from pathlib import Path

from . import paths

BASE = Path(__file__).with_name("display.json")
EDIT_TOP = ("metrics", "quality_weights", "compare_levels", "interaction", "calc")
CALC_NUM = {"link_iqr_max": (0.2, 5.0)}  # (검토 S8-13a §3: the linking rate's scatter limit)
CALC = {"precompute_phenom": (True, False)}  # (U-201 ② · 검토 S7-163a: the phenomena labels made in the background when a load ends)
INTERACTION = {"zoom_key": ("auto", "ctrl", "meta"), "wheel_plain": ("scroll",), "default_tool": ("select", "pan", "zoom", "bar"),  # (bar: an rc5 setting, read as select)
               "dblclick": ("open_bar",), "auto_value_fit": (True, False),
               "fit_trim": (True, False), "equal_scale": (True, False), "axis_keys": ("role", "screen")}
INTERACTION_NUM = {"fit_fill": (0.5, 0.98), "fit_min_span_um": (0.01, 1000.0), "anim_speed_max": (30, 3840), "anim_trail_sec": (0.0, 5.0)}  # (anim_speed_max: RC6 ANIMATION 7.2, layers / s)  # RC6 4.7: the value fit's share of the axis, its narrowest span


def _overrides_path() -> Path:
    return paths.config_dir() / "display_overrides.json"


def _history_path() -> Path:
    return paths.config_dir() / "display_history.jsonl"


def base() -> dict:
    return json.loads(BASE.read_text(encoding="utf-8"))


def overrides() -> dict:
    try:
        d = json.loads(_overrides_path().read_text(encoding="utf-8"))
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _merge(a: dict, b: dict) -> dict:
    out = copy.deepcopy(a)
    for k, v in b.items():
        out[k] = _merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def display() -> dict:
    """The display table in use: app/display.json with the screen's overrides."""
    return _merge(base(), overrides())


def _flat(d: dict, pre: str = "") -> dict:
    out = {}
    for k, v in d.items():
        if k.startswith("_"):
            continue
        p = f"{pre}.{k}" if pre else k
        if isinstance(v, dict):
            out.update(_flat(v, p))
        else:
            out[p] = v
    return out


def validate(ov: dict) -> list[str]:
    bad = []
    merged = _merge(base(), ov)
    for top in ov:
        if top not in EDIT_TOP:
            bad.append(f"{top}: 화면에서 바꿀 수 없는 항목")
    for k, v in _flat(ov.get("interaction") or {}).items():
        if k in INTERACTION_NUM:
            lo, hi = INTERACTION_NUM[k]
            if not isinstance(v, (int, float)) or isinstance(v, bool) or not lo <= v <= hi:
                bad.append(f"interaction.{k}: {lo:g} ~ {hi:g} 사이의 숫자 ({v!r})")
            continue
        if k not in INTERACTION or v not in INTERACTION[k] or (isinstance(v, bool) != isinstance(INTERACTION[k][0], bool)):
            bad.append(f"interaction.{k}: {INTERACTION.get(k, '없는 항목')} 중 하나 ({v!r})")
    for k, v in (ov.get("calc") or {}).items():
        if k in CALC_NUM:  # (a number in its range)
            lo, hi = CALC_NUM[k]
            if not isinstance(v, (int, float)) or isinstance(v, bool) or not lo <= v <= hi:
                bad.append(f"calc.{k}: {lo:g} ~ {hi:g} 사이의 숫자 ({v!r})")
            continue
        if k not in CALC or v not in CALC[k] or not isinstance(v, bool):
            bad.append(f"calc.{k}: {CALC.get(k, '없는 항목')} 중 하나 ({v!r})")
    for path, v in _flat({k: ov[k] for k in ov if k in EDIT_TOP and k not in ("interaction", "calc")}).items():
        if not isinstance(v, (int, float)) or isinstance(v, bool) or v != v:
            bad.append(f"{path}: 숫자가 아님 ({v!r})")
    for key, m in (merged.get("metrics") or {}).items():
        if isinstance(m, dict) and isinstance(m.get("caution"), (int, float)) and isinstance(m.get("warning"), (int, float)):
            lower = m.get("lower") is True
            if (m["warning"] < m["caution"]) if not lower else (m["warning"] > m["caution"]):
                bad.append(f"metrics.{key}: 경고는 주의보다 {'낮아야' if lower else '높아야'} 합니다")
    lv = merged.get("compare_levels") or {}
    if lv and not (0 < lv.get("show_min_bars", 1) <= lv.get("judge_min_bars", 1) and 0 < lv.get("show_min_rolls", 1) <= lv.get("judge_min_rolls", 1)):
        bad.append("compare_levels: 표본 적음 기준 ≤ 판정 기준, 모두 1 이상")
    return bad


def history(n: int = 50) -> list[dict]:
    try:
        lines = _history_path().read_text(encoding="utf-8").splitlines()[-n:]
    except OSError:
        return []
    return [json.loads(x) for x in lines if x.strip()][::-1]


def save(ov: dict, note: str | None = None) -> dict:
    """Write the overrides (a full replacement) and one history line with what changed (old → new)."""
    if not isinstance(ov, dict) or any(not isinstance(v, dict) for v in ov.values()):  # (RC7 묶음 7: a wrong shape is 422, not 500)
        raise ValueError("바꿀 값은 {항목: {이름: 값}} 모양이어야 함")
    bad = validate(ov)
    if bad:
        raise ValueError("\n".join(bad))
    before, after = _flat(display()), _flat(_merge(base(), ov))
    changes = [{"path": k, "old": before.get(k), "new": after.get(k)} for k in sorted(set(before) | set(after))
               if before.get(k) != after.get(k) and k.split(".")[0] in EDIT_TOP]
    p = _overrides_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    prev = overrides()
    p.write_text(json.dumps(ov, ensure_ascii=False, indent=1), encoding="utf-8")
    if changes:
        with _history_path().open("a", encoding="utf-8") as fh:
            fh.write(json.dumps({"at": datetime.now().isoformat(timespec="milliseconds"), "changes": changes, "note": note,
                                 "previous": prev}, ensure_ascii=False) + "\n")
    return {"changes": changes}


def revert(at: str | None) -> dict:
    """Undo: back to the overrides before the history entry `at` (None = the built-in values, no overrides)."""
    if at is None:
        return save({}, note="기본값으로")
    h = next((x for x in history(10**6) if x["at"] == at), None)
    if h is None:
        raise KeyError(at)
    return save(h.get("previous") or {}, note=f"{at} 의 변경 되돌림")


# D3 재보정 도구 (tool only): the engine floors next to the current data
FLOORS = {"tilt_um_per_100": ("tilt_um_per_layer", 100.0, False), "bow_um": ("bow_um", 1.0, False),
          "twist_um_per_100": ("twist_um_per_100", 1.0, True), "scale_profile_um": ("scale_profile_um", 1.0, True),
          "zigzag_um_per_100": ("zigzag_um_per_100", 1.0, False), "s_shape_um": ("s_shape_um", 1.0, False)}
NAME_KEY = {"tilt_um_per_100": "tilt", "bow_um": "bow", "twist_um_per_100": "twist", "scale_profile_um": "scale_profile",
            "zigzag_um_per_100": "zigzag", "s_shape_um": "s_shape"}


def floors_tool() -> dict:
    """Each floor of barshape/thresholds.json labels with the current dataset's valid bars: n, p50 · p90 · p95 of the
    index and the share of bars at or over the floor (what a floor would label). No value is changed."""
    import numpy as np
    import pandas as pd

    from barshape import indices, labels

    from .store import store
    lab = indices.thresholds()["labels"]
    bf = store.bf
    v = bf[(bf["status"] == "valid") & bf["usable"].astype(bool)] if len(bf) else bf
    out = []
    for k, (col, scale, ab) in FLOORS.items():
        if k not in lab:
            continue
        s = pd.to_numeric(v[col], errors="coerce").dropna() * scale if col in v else pd.Series(dtype=float)
        s = s.abs() if ab else s
        q = (lambda p: float(np.percentile(s, p)) if len(s) else None)  # noqa: E731
        out.append({"key": k, "name": labels.name(NAME_KEY[k]), "floor": float(lab[k]), "n": int(len(s)),
                    "p50": q(50), "p90": q(90), "p95": q(95), "over": float((s >= lab[k]).mean()) if len(s) else None})
    return {"floors": out, "t_min": float(lab["t_min"]), "t_weak": float(lab["t_weak"]),
            "note": "도구만 — 하한 값은 바꾸지 않습니다 (barshape/thresholds.json, 바꾸면 모든 데이터셋을 다시 계산)"}
