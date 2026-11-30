"""7단계 차례 7 걸음 3 (S7_차례7_걸음3_갈래별_자리 · 검토 S7-53 §1): the camera families' test data — the multi-roll scenes
(rolltrend_synth — the only synthetic layer values, U: '합성은 gen_synthetic 의 계획 + 시험의 장면') run through the cause
step, and the answer holds exactly what the screen's place (frontend views/cause/place.ts) reads, in its shape:
cam_flip tests.relation ['FPn X|Y'] · tests.rolls [{roll, flipped}] / cam_noise tests.T15 (a signal 0 ~ 7) · tests.rolls
[roll] / cam_step tests.step {signal 0 ~ 7, at_roll} / the rest per_roll (one per roll) · camera.channels (4 names)."""
from __future__ import annotations

import re

import pytest

from test_cause_analysis_scenes import fam, run


@pytest.fixture(scope="module")
def answers():
    return {sid: run(sid) for sid in ("X1", "X9", "X10", "X12")}


def test_cam_flip_names_its_camera_and_the_rolls(answers):
    a = answers["X9"]
    f = fam(a, "cam_flip")
    rolls = {r["roll"] for r in a["rolls"]}
    assert all(re.fullmatch(r"\S+ [XY]", x) for x in f["tests"]["relation"]) and f["tests"]["relation"]
    per = f["tests"]["rolls"]
    assert all(set(x) >= {"roll", "flipped"} and x["roll"] in rolls for x in per) and any(x["flipped"] for x in per)


def test_cam_noise_names_a_signal_and_loud_rolls(answers):
    a = answers["X10"]
    f = fam(a, "cam_noise")
    assert isinstance(f["tests"]["T15"], int) and 0 <= f["tests"]["T15"] < 8
    assert set(f["tests"]["rolls"]) <= {r["roll"] for r in a["rolls"]}


def test_cam_step_names_a_signal_and_a_roll_boundary(answers):
    a = answers["X12"]
    st = fam(a, "cam_step")["tests"]["step"]
    assert isinstance(st["signal"], int) and 0 <= st["signal"] < 8 and 0 < st["at_roll"] < len(a["rolls"])


def test_the_rest_one_value_per_roll_and_the_channel_names(answers):
    a = answers["X1"]
    assert len(fam(a, "settle")["per_roll"]) == len(a["rolls"])
    assert len(a["camera"]["channels"]) == 4
