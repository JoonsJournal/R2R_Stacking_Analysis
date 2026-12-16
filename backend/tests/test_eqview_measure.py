"""7단계 차례 1 걸음 1 — L1 phenomenon labels per roll (S7_차례1_걸음0 §3 ⑦ · review S7-19 conditions 1 · 4).

⑦ the labels find what rc8's scenes planted (tests/rolltrend_synth — the answers are the scenes' own: which family each
scene plants, in every roll): planted ≥ 90 % · not planted ≤ 5 % · a roll too short is 'not seen', not 'not found'.
Condition 4: the rc8 helpers the labels call keep their names and arguments (rc8 itself is not changed — 0 lines)."""
from __future__ import annotations

import inspect
import sys
import warnings
from functools import cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.causeanalysis import analyze as ca  # noqa: E402
from app.eqview.eqpass import eqpass  # noqa: E402
from app.eqview.measure import FAMILIES, measure  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}  # (the scenes' scale — as test_cause_analysis_scenes)
C = {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}
# scene → the family it plants in its rolls (rolltrend_cases.SCENES' own words); X12: the step stays from roll 4 on
PLANT = {"X1": "settle", "X2": "settle", "X5": "sway", "X7": "radius", "X8": "radius", "X9": "cam_flip", "X10": "cam_noise", "X12": "cam_step", "X13": "jig", "X14": None}


@cache
def labels(sid: str) -> list[dict]:
    warnings.simplefilter("ignore")
    fs = sy.scene_rolls(sid, size=10, seed=0)
    rolls = [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in fs]
    ep = eqpass(rolls, S, C)
    return [{**measure(r, S, C), **ep[r["roll"]]} for r in rolls]


def test_planted_found_and_nothing_else():
    planted = hit = other = false = 0
    for sid, fam in PLANT.items():
        for i, lab in enumerate(labels(sid)):
            for k in FAMILIES:
                if k == fam and not (sid == "X12" and i < 3):
                    planted += 1
                    hit += lab[k]["hit"]
                elif k != fam:
                    other += 1
                    false += lab[k]["hit"]
    assert hit / planted >= 0.90, (hit, planted)
    assert false / other <= 0.05, (false, other)


def test_the_step_only_after_it():
    assert [lab["cam_step"]["hit"] for lab in labels("X12")] == [False, False, False, True, True, True]


def test_a_short_roll_is_not_seen():
    warnings.simplefilter("ignore")
    f = sy.scene_rolls("X1", size=10, seed=0, n_rolls=1)[0]
    f = {**f, "bars": f["bars"][:5]}
    m = measure({"roll": f["roll"], "model": None, "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]}, S, C)
    assert not m["settle"]["seen"] and not m["radius"]["seen"] and not m["jig"]["seen"] and not m["settle"]["hit"]
    assert m["sway"]["seen"]  # (5 bars of layers ≥ the window of 4)


def test_rc8_helpers_keep_their_shape():
    """Condition 4: the labels call rc8 by name — a rename or another argument there must fail here, not in the field."""
    want = {"_bars": 1, "_noise_ratio": 1, "_settle": 3, "_radius": 3, "_sway": 3, "_cam_noise": 3, "_jig": 3, "_cam_reads": 3, "_cam_step": 3}
    got = {k: len(inspect.signature(getattr(ca, k)).parameters) for k in want if hasattr(ca, k)}
    assert got == want, got


def test_a_family_that_fails_is_not_seen_and_none(monkeypatch):
    """Review S7-20 ①: a broken measurement must not read as 'seen, nothing found' (the map's palest colour)."""
    warnings.simplefilter("ignore")

    def boom(*a, **k):
        raise ValueError("broken")
    monkeypatch.setattr(ca, "_jig", boom)
    f = sy.scene_rolls("X13", size=10, seed=0, n_rolls=1)[0]
    m = measure({"roll": f["roll"], "model": None, "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]}, S, C)
    assert m["jig"]["err"] and not m["jig"]["seen"] and not m["jig"]["hit"]
    assert m["settle"]["seen"] and not m["settle"]["err"]  # (the others go on)


def test_radius_gives_its_outer_to_core_change():
    """걸음 0 견줌줄 §2: the radius family's row has the outer end → the core end of Sx · Sy (the card head's reckoning) — the
    tension scene X7 (Sx shrinks to the core · Sy grows): dx and dy of opposite signs on the rolls where radius stands (+3.3 · −1.2 — the card head's)."""
    import numpy as np
    rows = [r for r in labels("X7") if r["radius"]["hit"]]
    assert rows and all(r["radius"]["dx"] is not None and r["radius"]["dy"] is not None for r in rows)
    assert all(np.sign(r["radius"]["dx"]) == -np.sign(r["radius"]["dy"]) for r in rows if abs(r["radius"]["dx"]) > 0.5)
