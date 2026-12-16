"""L1 — one roll's phenomenon labels (S7_차례1_걸음0 §1-2 · the thresholds' sources: S7_차례1_문턱_출처.md).

Each label is rc8's own family measurement run on this roll alone (`causeanalysis.analyze._settle` … `_jig` with a
one-roll list): the same numbers, the same code — nothing copied (review S7-19 conditions 1 · 4). A label is a roll's
own reading, not the cause analysis' verdict (that one weighs the rolls together — condition 2).

→ per family `seen` (could it be read on this roll), `hit` (found), `v` (its size), `x` (its mode · camera · period).
"""
from __future__ import annotations

import logging
import warnings

import numpy as np

from ..causeanalysis import analyze as ca

log = logging.getLogger("r2r.eqview")
ROLL_FAMILIES = ("settle", "radius", "sway", "cam_noise", "jig")
EQ_FAMILIES = ("cam_flip", "cam_step")
FAMILIES = ROLL_FAMILIES + EQ_FAMILIES
# rc8's own minimum bar counts (analyze.py: _settle 6 · _radius 8 · _jig 12 — S7_차례1_문턱_출처 §1)
MIN_BARS = {"settle": 6, "radius": 8, "jig": 12}


def _num(x) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), 4)


def seen(roll: dict, cfg: dict) -> dict[str, bool]:
    """Could each family be read on this roll at all (a roll too short says 'not seen', never 'not found')."""
    n = len(ca._bars(roll["feat"]))
    lay = roll.get("layers") or []
    nr = ca._noise_ratio([roll])
    return {"settle": n >= MIN_BARS["settle"], "radius": n >= MIN_BARS["radius"], "jig": n >= MIN_BARS["jig"],
            "sway": bool(lay) and len(lay) >= cfg["sway"]["window_bars"],
            "cam_noise": nr is not None and bool(np.all(np.isfinite(nr)))}


def measure(roll: dict, s: dict, cfg: dict, only: frozenset | None = None) -> dict:
    """roll = {roll, model, feat (heavy step), analysis (light step), layers ([{layer, odd, v}])} → {family: {seen, hit, v, x}}.
    A family whose measurement fails is NOT 'seen and none' (review S7-20 ①): seen false · `err` true · one log line."""
    sn = seen(roll, cfg)
    one = [roll]
    out: dict[str, dict] = {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        for key, fn in (("settle", ca._settle), ("radius", ca._radius), ("sway", ca._sway), ("cam_noise", ca._cam_noise), ("jig", ca._jig)):
            if only is not None and key not in only:  # (U-201 ③: those families alone — the others not asked)
                continue
            r, err = None, False
            if sn[key]:
                try:
                    r = fn(one, s, cfg)
                except Exception as e:  # noqa: BLE001 — one family failing never stops the others (as analyze())
                    err = True
                    log.warning("L1 %s failed on roll %s: %s", key, roll.get("roll"), f"{type(e).__name__}: {e}"[:200])
            out[key] = {"seen": sn[key] and not err, "err": err, **_read(key, r)}
    return out


def _read(key: str, r: dict | None) -> dict:
    """The roll's hit · size · mode from rc8's family result of a one-roll list."""
    if r is None:
        return {"hit": False, "v": None, "x": None}
    per = (r.get("per_roll") or [None])[0]
    if key == "settle":  # (rc8 keeps a roll's size when |A| ≥ 0.3 × the smallest effect, else 0)
        return {"hit": bool(per), "v": _num(per), "x": r.get("mode")}
    if key == "radius":  # (걸음 0 견줌줄 §2: + the outer end → the core end of Sx · Sy start values — the card head's own reckoning)
        sx, sy = ((r.get("sx") or [[]])[0] or []), ((r.get("sy") or [[]])[0] or [])
        end = lambda v: _num(float(np.median(v[-3:])) - float(np.median(v[:2]))) if len(v) >= 5 else None  # noqa: E731
        return {"hit": per is not None, "v": _num(per), "x": f"{r.get('mode')}:{r['tests'].get('shape') or ''}", "dx": end(sx), "dy": end(sy)}
    if key == "sway":  # (사행 §8 굳힘 2: 'small' · 'parity' — not a hit; its size and a mark kept)
        if r.get("note"):
            return {"hit": False, "v": _num(r.get("amp")), "x": f"{r.get('period') or ''}·{'작음' if r['note'] == 'small' else '홀짝'}"}
        return {"hit": True, "v": _num(per), "x": str(r.get("period") or r.get("period_layers") or "")}
    if key == "cam_noise":
        rat = r.get("ratio") or []
        top = r["tests"].get("T15")
        return {"hit": True, "v": _num(rat[top]) if top is not None and top < len(rat) else None, "x": str(top)}
    if key == "jig":
        return {"hit": per is not None, "v": None, "x": str(r["tests"].get("T16"))}
    return {"hit": False, "v": None, "x": None}
