"""걸음 0 S7 자리 잡기 §1 (switch settleCard): the settling card's numbers — exported from what _settle already has, no new verdict.
The exported A is the roll's per_roll size (when found) · settled_at follows the fitted curve and SETTLED_FRAC · stop_at has one
entry a counted stop · the switch off → none of them (test_cause_contrib 11 checks the rest is as before)."""
from __future__ import annotations

import math
import sys
import warnings
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.causeanalysis import analyze as ca  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}
C = {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}


def _rolls(sid: str) -> list[dict]:
    warnings.simplefilter("ignore")
    return [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S)} for f in sy.scene_rolls(sid, size=10, seed=0)]


def test_settled_at_is_the_first_bar_under_half_the_least_effect():
    # (τ = 2 · A = 18 · least effect 2 → under 1 µm first at j = 6 → the 7th bar; the step 0's '5th' does not follow its own formula)
    assert ca._settled_at({"A": 18.0, "tau": 2.0}, 20, 2.0) == 7
    assert ca._settled_at({"A": -18.0, "tau": 2.0}, 20, 2.0) == 7
    assert ca._settled_at({"A": 0.4, "tau": 2.0}, 20, 2.0) == 1  # (already under it at the first bar)
    assert ca._settled_at(None, 20, 2.0) is None
    a, tau, me = 18.0, 2.0, 2.0
    k = ca._settled_at({"A": a, "tau": tau}, 20, me)
    assert abs(a) * math.exp(-(k - 1) / tau) < me * ca.SETTLED_FRAC <= abs(a) * math.exp(-(k - 2) / tau)


def test_the_exported_numbers_match_the_answer():
    for sid in ("X1", "X2"):
        f = ca._settle(_rolls(sid), S, C)
        assert f is not None, sid
        n = len(f["per_roll"])
        assert len(f["fit"]) == len(f["stop_at"]) == len(f["settled_at"]) == n
        for A, fit, k in zip(f["per_roll"], f["fit"], f["settled_at"]):
            if A:  # (found: its size is the fit's A · settled where the curve says)
                assert abs(fit["A"] - A) < 1e-3 and fit["tau"] > 0 and 6 <= fit["k0"] <= 12
                assert k == ca._settled_at({"A": fit["A"], "tau": fit["tau"]}, 999, S["min_effect_um"])
            elif A is not None:
                assert k is None
        assert sum(len(x) for x in f["stop_at"]) == f["stops"]


def test_the_switch_off_exports_nothing(monkeypatch):
    monkeypatch.setattr(ca, "SETTLE_CARD", False)
    f = ca._settle(_rolls("X1"), S, C)
    assert f is not None and not {"fit", "stop_at", "settled_at"} & set(f)
