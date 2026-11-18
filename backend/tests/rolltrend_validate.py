"""RC6 3-4 (docs/RC6_DESIGN_ROLL_TREND.md 12, D23): the synthetic verification of the roll trend analyzer over a grid —
writes the pass table (JSON + Markdown). Decisive (D23): σ 1.5 µm, size ≥ 5 µm, bars ≥ 20, layers 150 · 300 · 555 →
each case found in ≥ 95 % of its rolls. Reported, not deciding: bars 8, σ 0.5 · 3.0, size 2, whole-µm values, rolls without a
trend (clean ≥ 95 %). Run: uv run python tests/rolltrend_validate.py <seeds> <out.json> (several processes)."""
from __future__ import annotations

import json
import sys
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_cases as rc  # noqa: E402
import rolltrend_synth as sy  # noqa: E402

DECISIVE = [dict(size=sz, sigma=1.5, nb=nb, layers=L) for sz in (5, 10) for nb in (20, 40) for L in (150, 300, 555)]
EXTRA = [dict(size=5, sigma=1.5, nb=8, layers=300), dict(size=5, sigma=0.5, nb=20, layers=300), dict(size=5, sigma=3.0, nb=20, layers=300),
         dict(size=2, sigma=1.5, nb=20, layers=300), dict(size=5, sigma=1.5, nb=20, layers=300, integer=True)]


def one(job):
    from app.rolltrend.cases import analyse
    from app.rolltrend.settings import settings
    cid, cond, seed, group = job
    r = analyse(sy.roll(cid, seed=seed, **cond), settings())
    return cid, group, json.dumps(cond, sort_keys=True), seed, [f["id"] for f in r.get("findings", [])], bool(r.get("enough"))


def main(seeds: int, out: str) -> None:
    ids = [c["id"] for c in rc.CASES if c["group"] != "D"]
    jobs = [(cid, c, s, "decisive") for cid in ids for c in DECISIVE for s in range(seeds)]
    jobs += [(cid, c, s, "extra") for cid in ids for c in EXTRA for s in range(seeds)]
    jobs += [("A16", {**c, "size": 0.0}, 1000 + s, "none") for c in DECISIVE + EXTRA for s in range(seeds)]  # no trend
    with Pool(8) as p:
        res = p.map(one, jobs, chunksize=8)
    Path(out).write_text(json.dumps(res), encoding="utf-8")


if __name__ == "__main__":
    main(int(sys.argv[1]), sys.argv[2])
