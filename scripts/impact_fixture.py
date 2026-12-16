"""The impact view's fixture (`?cardsheet=impact` — 검토 S8-15b §1): ② the plane of the test's six groups (two large with −3 %p ·
two large with none · one of 4 rolls · one not made) and ④ the waterfall of the test's rolls (Twist +3 %p on the much side) —
made by the very functions (impact/plane · impact/fall), the numbers the tests check.
Usage (backend's python): cd backend && env -u VIRTUAL_ENV uv run python ../scripts/impact_fixture.py"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "backend" / "tests")]

from app.impact.fall import fall  # noqa: E402
from app.impact.plane import plane  # noqa: E402
from test_impact_fall import _roll  # noqa: E402
from test_impact_plane import _phenom, _sum  # noqa: E402


def main() -> None:
    ph = _phenom()
    pl = plane(ph[["eq", "product"]], ph, _sum, "settle", "margin", {"margin": 2.0})
    pl["make"] = {"n": len(pl["waiting"]), "eta": {"s": 2.0 * len(pl["waiting"]), "basis": "어림", "n": 0}}
    rng = np.random.default_rng(1)
    fa = fall([_roll(i, 3.0, rng) for i in range(6)], "fixture")
    out = {"eq": "G1", "product": "P", "plane": pl, "fall": fa, "first": {"effect": -3.0, "state": "big"}}
    p = ROOT / "frontend" / "src" / "views" / "cause" / "fixtures" / "impact_g6.json"
    p.write_text(json.dumps(out, ensure_ascii=False, default=float), encoding="utf-8")
    print(p.name, "points", len(pl["points"]), "fall total", fa["total"])


if __name__ == "__main__":
    main()
