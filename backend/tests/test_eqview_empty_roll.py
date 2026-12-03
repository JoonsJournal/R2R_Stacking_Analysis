"""Review S7-84b §1 · §2 — a roll with no bar to read (all camera OFF · too few layers) left out of the camera's start-value
jump, not the whole equipment: ① no empty roll — the same answer as before (the step's rolls · its place) ② an empty roll
mixed in — the other rolls' answer unchanged · the empty roll not seen ③ empty rolls only enough left — 'cannot tell'
④ the cause analysis keeps its 'start value jumps' family and says the left-out rolls ⑤ the two known warnings stay quiet."""
from __future__ import annotations

import copy
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.causeanalysis import analyze as ca  # noqa: E402
from app.eqview.eqpass import eqpass  # noqa: E402
from app.eqview.split import _p  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}  # (the scenes' scale — as test_eqview_measure)
C = {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}


def _rolls() -> list[dict]:
    warnings.simplefilter("ignore")
    fs = sy.scene_rolls("X12", size=10, seed=0)  # (X12: one camera's start value steps from roll 4 on and stays)
    return [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in fs]


def _empty(r: dict, name: str) -> dict:
    """The same roll with every bar left out (as a roll whose cameras were all OFF)."""
    e = copy.deepcopy(r)
    e["roll"] = name
    e["feat"] = {**e["feat"], "roll": name, "bars": [{**b, "skip": True} for b in e["feat"]["bars"]]}
    return e


def test_no_empty_roll_same_answer():
    rolls = _rolls()
    use, idx = ca._usable_rolls(rolls)
    assert use == rolls and idx == list(range(len(rolls)))
    ep = eqpass(rolls, S, C)
    st = ca._cam_step(rolls, S, C)  # (rc8's own, called as it is)
    assert st is not None
    hits = [r["roll"] for r in rolls if ep[r["roll"]]["cam_step"]["hit"]]
    assert hits and rolls.index(next(r for r in rolls if r["roll"] == hits[0])) >= st["tests"]["step"]["at_roll"]
    assert all(ep[r["roll"]]["cam_step"]["seen"] and "err" not in ep[r["roll"]]["cam_step"] for r in rolls)


def test_empty_roll_mixed_in_changes_nothing_else():
    rolls = _rolls()
    before = eqpass(rolls, S, C)
    mixed = rolls[:2] + [_empty(rolls[2], "EMPTY")] + rolls[2:]
    with warnings.catch_warnings():
        warnings.simplefilter("error")  # (no 'inhomogeneous shape' · no log line — the step is read)
        after = eqpass(mixed, S, C)
    for r in rolls:
        assert after[r["roll"]]["cam_step"] == before[r["roll"]]["cam_step"], r["roll"]
    assert after["EMPTY"]["cam_step"]["seen"] is False and after["EMPTY"]["cam_step"]["hit"] is False
    assert "err" not in after["EMPTY"]["cam_step"]


def test_too_few_rolls_with_bars_cannot_tell():
    rolls = _rolls()[:3] + [_empty(_rolls()[3], f"E{i}") for i in range(3)]
    ep = eqpass(rolls, S, C)
    assert all(not v["cam_step"]["seen"] and not v["cam_step"]["hit"] and "err" not in v["cam_step"] for v in ep.values())
    assert "넷부터" in ep[rolls[0]["roll"]]["cam_step"]["why"]


def test_cause_analysis_keeps_the_family():
    rolls = _rolls()
    plain = {f["key"]: f for f in ca.analyze(rolls, S, C)["families"]}
    mixed = rolls[:2] + [_empty(rolls[2], "EMPTY")] + rolls[2:]
    got = {f["key"]: f for f in ca.analyze(mixed, S, C)["families"]}
    assert "cam_step" in plain and "cam_step" in got  # (before: the empty roll's error dropped the family without a word)
    at0, at1 = plain["cam_step"]["tests"]["step"]["at_roll"], got["cam_step"]["tests"]["step"]["at_roll"]
    assert mixed[at1]["roll"] == rolls[at0]["roll"]  # (the place back on the given rolls)
    assert got["cam_step"]["tests"]["step"]["left_out"] == ["EMPTY"] and "1개는 빼고 봄" in got["cam_step"]["note"]
    assert "left_out" not in plain["cam_step"]["tests"]["step"] and "note" not in plain["cam_step"]


def _scene(sid: str) -> list[dict]:
    warnings.simplefilter("ignore")
    fs = sy.scene_rolls(sid, size=10, seed=0)
    return [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in fs]


def test_sway_roll_without_layers_left_out():
    """Review S7-85 §1 ②: a roll without layer data no longer takes the meander family away for all."""
    rolls = _scene("X5")  # (X5: the meander planted)
    plain = {f["key"]: f for f in ca.analyze(rolls, S, C)["families"]}
    assert "sway" in plain and "note" not in plain["sway"] and "left_out" not in plain["sway"]
    direct = ca._sway(rolls, S, C)
    assert plain["sway"]["per_roll"] == direct["per_roll"]  # (no roll left out — the answer as before)
    bare = {**copy.deepcopy(rolls[3]), "roll": "NOLAYERS", "layers": []}
    mixed = rolls[:3] + [bare] + rolls[3:]
    assert ca._sway(mixed, S, C) is None  # (rc8's own: one roll without layers — the family gone)
    got = {f["key"]: f for f in ca.analyze(mixed, S, C)["families"]}
    assert "sway" in got and got["sway"]["left_out"] == ["NOLAYERS"] and "1개는 빼고 봄" in got["sway"]["note"]
    assert len(got["sway"]["per_roll"]) == len(mixed) and got["sway"]["per_roll"][3] is None and got["sway"]["ridges"][3] == []
    assert [x for i, x in enumerate(got["sway"]["per_roll"]) if i != 3] == plain["sway"]["per_roll"]


def test_known_warnings_quiet():
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        assert ca._noise_ratio([{"feat": {"bars": [{"f": {"sigma": [0.0] * 8}}]}}]) is None  # (all 0 — no ratio)
        p = _p(np.array([0.5, 0.0]), np.array([[1.0, 2.0]]))  # (one draw — no spread)
    assert np.all(p == 1.0)
