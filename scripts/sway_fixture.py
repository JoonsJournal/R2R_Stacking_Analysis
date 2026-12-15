"""The sway card's fixture (`?cardsheet=sway` — frontend/src/views/cause/fixtures/sway_<scene>.json) made again from the scene
with the cause step's own _sway (걸음 0 사행 셈 S-1 ~ S-3 · rc9: the old file was made by the code before the fix). The flow
thinned to ≤ 1,200 points a roll (the file's size) · places (x_kind 'place') · no NG · no times (as the first file).
Usage (backend's python): cd backend && env -u VIRTUAL_ENV uv run python ../scripts/sway_fixture.py [X5]"""
from __future__ import annotations

import json
import sys
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "backend" / "tests")]

import rolltrend_synth as sy  # noqa: E402
from app.causeanalysis import analyze as ca  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402


def main(sid: str = "X5") -> None:
    warnings.simplefilter("ignore")
    S = {**settings(), "min_effect_um": 1.0}
    fs = sy.scene_rolls(sid, size=10, seed=0)
    rolls = [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in fs]
    fam = ca._sway(rolls, S, {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}})
    fam.pop("starts", None)
    fam["flow"] = [p[:: max(1, -(-len(p) // 1200))] for p in fam["flow"]]
    fam.update({"x_kind": "place", "ng_roll": [None] * len(rolls)})
    out = {"equip_id": f"SYN-{sid}", "rolls": [{"roll": r["roll"], "t0": None} for r in fs], "family": fam}
    p = ROOT / "frontend" / "src" / "views" / "cause" / "fixtures" / f"sway_{sid.lower()}.json"
    p.write_text(json.dumps(out, ensure_ascii=False, default=float), encoding="utf-8")
    print(p.name, "per_roll", [round(a, 2) if a else None for a in fam["per_roll"]], "pp", fam["pp"], "period", fam.get("period"))


if __name__ == "__main__":
    main(*(sys.argv[1:] or ["X5"]))
