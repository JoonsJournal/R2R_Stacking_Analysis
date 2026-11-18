"""RC6 6-2 원인 단계 on the multi-roll scenes (docs/RC6_CAUSE_ANALYSIS.md 10, rolltrend_cases.SCENES; the full grid is
tests/cause_validate.py): one seed each — the verdict's side, the first candidate, the tests, the size's shares, one roll's
bound, nothing found, nothing in the dictionary."""
from __future__ import annotations

import sys
import warnings
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.causeanalysis.analyze import analyze, settings as csettings  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = settings()
C = {**csettings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}


def run(sid: str, n_rolls: int | None = None) -> dict:
    warnings.simplefilter("ignore")
    rolls = sy.scene_rolls(sid, size=10, seed=0, n_rolls=n_rolls)
    return analyze([{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in rolls], S, C)


def fam(a: dict, key: str) -> dict:
    return next(f for f in a["families"] if f["key"] == key)


@pytest.mark.parametrize("sid,key,verdict,top", [
    ("X1", "settle", "설비 쪽 가능성이 높음", "E14"), ("X2", "settle", "롤 쪽 가능성이 높음", "R13"),
    ("X7", "radius", "설비 쪽 가능성이 높음", "E5"), ("X8", "radius", "롤 쪽 가능성이 높음", "R11"),
    ("X9", "cam_flip", "측정(카메라)일 가능성 — 실제 변형이 아닐 수 있음", "M1"), ("X11", "cam_noise", "롤 쪽 가능성이 높음", "R10"),
])
def test_scene_side_and_first_candidate(sid, key, verdict, top):
    f = fam(run(sid), key)
    assert f["verdict"] == verdict and f["candidates"][0]["id"] == top, (f["verdict"], [c["id"] for c in f["candidates"]])


def test_settling_tests_and_the_shares():
    f = fam(run("X1"), "settle")
    assert f["tests"]["T4"] == "again" and f["tests"]["T5"] == "same" and f["tests"]["T13"] == "same" and f["tests"]["T14"] == "grows"
    assert abs(fam(run("X3"), "settle")["share"]["share"] - 0.80) <= 0.15  # (12.1 #11: common 8 · spread 4 → 80 % ± 10)


def test_one_roll_cannot_tell():
    a = run("X1", n_rolls=1)
    f = fam(a, "settle")
    assert a["level"] == 1 and f["verdict"].startswith("가를 수 없음") and all(c["p"] <= 0.60 + 1e-9 for c in f["candidates"])


def test_nothing_and_nothing_in_the_dictionary():
    assert run("X14")["none"]
    a = run("X15")
    assert a["unexplained"] and not a["families"] and a["verdict"] == "사전에 맞는 후보가 없음"


@pytest.mark.parametrize("sid", ["X3", "X9", "X10"])
def test_no_by_product_says_high_on_another_side(sid):
    """a phenomenon not put in never says "가능성이 높음" (X9 · X10: the meander base is no roll-position shape; X3: the
    settling's per-roll sizes are no camera step); the camera table reads 1 for the cameras that move with the others."""
    a = run(sid)
    keys = [f["key"] for f in a["families"]]
    assert "cam_step" not in keys or sid == "X12"
    assert all(f["key"] in ("settle", "cam_flip", "cam_noise") for f in a["families"]), keys
    if sid == "X9":
        rel = a["camera"]["relation"]
        assert rel[2][0] <= -0.6 and all(abs(rel[c][0] - 1) < 0.3 for c in (0, 1, 3))
