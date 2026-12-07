"""L1 — the equipment pass: cam_flip · cam_step are the camera's own, read over ALL of an equipment's rolls in the data
set (time order) — never over a window's target, so a roll's label does not change with what is asked (S7_차례1_걸음0
§1-2 · §1-5 ③). rc8's own `_cam_reads` · `_cam_step` are called as they are (S7-19 condition 4).
"""
from __future__ import annotations

import logging
import warnings

import numpy as np

from ..causeanalysis import analyze as ca

log = logging.getLogger("r2r.eqview")
MIN_ROLLS_STEP = 4  # rc8 analyze.py _cam_step: `len(rolls) < 4` (S7_차례1_문턱_출처 §1)


def eqpass(rolls: list[dict], s: dict, cfg: dict) -> dict[str, dict]:
    """rolls: one equipment's rolls in time order ({roll, feat, …}) → {roll: {cam_flip: {seen, hit, x}, cam_step: {…}}}."""
    # (review S7-84b §1: the step is read over the rolls that have bars to read — a roll of none is left out, not the equipment)
    use, idx = ca._usable_rolls(rolls)
    out = {r["roll"]: {"cam_flip": {"seen": False, "hit": False, "x": None}, "cam_step": {"seen": len(use) >= MIN_ROLLS_STEP, "hit": False, "x": None}} for r in rolls}
    if not rolls:
        return out
    keep = set(idx)
    for i, r in enumerate(rolls):
        if i not in keep:
            out[r["roll"]]["cam_step"].update(seen=False, why="쓸 bar 가 없음")
        elif len(use) < MIN_ROLLS_STEP <= len(rolls):
            out[r["roll"]]["cam_step"]["why"] = f"판단 못 함 — 쓸 bar 가 있는 롤 {len(use)}개(넷부터)"
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        try:
            rd = ca._cam_reads(rolls, s, cfg)
        except Exception as e:  # noqa: BLE001 — not 'seen and none' (review S7-20 ①): err, never seen
            rd = None
            log.warning("L1 cam_flip failed on %d rolls: %s", len(rolls), f"{type(e).__name__}: {e}"[:200])
            for o in out.values():
                o["cam_flip"]["err"] = True
        from ..causeanalysis import camturn
        if rd is not None and camturn.CAM_TURN:  # (U-196: hit = a roll inside a turned stretch · a mirror · one axis: seen, not hit — said)
            try:
                jt = ca._cam_turns(rolls, s, cfg)
            except Exception as e:  # noqa: BLE001 — as above
                jt = None
                log.warning("L1 cam_turn failed on %d rolls: %s", len(rolls), f"{type(e).__name__}: {e}"[:200])
            if jt is not None:
                for pr in jt["per_roll"]:
                    out[pr["roll"]]["cam_flip"]["seen"] = True
                for t in jt["turn"]:
                    for r in t["rolls"]:
                        o = out[r]["cam_flip"]
                        o["hit"], o["x"] = True, " · ".join(filter(None, [o["x"], f"{t['camera']} {t['turn']}°"]))
                for m in jt["mirror"] + jt["only_axis"]:
                    for r in m["rolls"]:
                        out[r]["cam_flip"]["not_turn"] = out[r]["cam_flip"].get("not_turn", 0) + 1
                rd = None  # (the per-axis reading below is the switch-off way)
        if rd is not None:
            keep = {f"{rd['names'][c]} {'XY'[ax]}" for c, ax in rd["flips"]}
            for pr in rd["per_roll"]:
                o = out[pr["roll"]]["cam_flip"]
                o["seen"] = True
                hit = sorted(keep & set(pr["flipped"]))
                o["hit"], o["x"] = bool(hit), " · ".join(hit) or None
        st = None
        if len(use) >= MIN_ROLLS_STEP:
            try:
                st = ca._cam_step(use, s, cfg)
            except Exception as e:  # noqa: BLE001 — as above
                st = None
                log.warning("L1 cam_step failed on %d rolls: %s", len(use), f"{type(e).__name__}: {e}"[:200])
                for r in use:
                    out[r["roll"]]["cam_step"]["seen"], out[r["roll"]]["cam_step"]["err"] = False, True
        if st is not None:
            at = st["tests"]["step"]["at_roll"]
            sig = st["tests"]["step"]["signal"]
            y = np.asarray(st["series"], float)
            before = float(np.nanmean(y[:at]))
            size = float(np.nanmean(y[at:]) - before) if st["facts"].get("step_stays") else float(y[at] - before)
            names = use[0]["feat"].get("channels") or ["FP1", "FP2", "FP3", "FP4"]
            for i, r in enumerate(use):  # (the places are the used rolls') after the change point: kept (stays) or until it comes back (rc8's 0.5 × size)
                if i >= at and abs(y[i] - before) >= 0.5 * abs(size):
                    o = out[r["roll"]]["cam_step"]
                    o["hit"], o["x"] = True, f"{names[sig % 4]} {'XY'[sig // 4]}"
    return out
