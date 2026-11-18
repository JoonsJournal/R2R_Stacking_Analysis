"""RC6 3-4 · 4-7 (docs/RC6_DESIGN_ROLL_TREND.md 12, D23, 검토 R3-1 · R3-2): the synthetic verification of the roll trend
analyzer over a grid — the results as JSON for rolltrend_report.py. Decisive (D23): σ 1.5 µm, size 5 · 10 µm, bars 20 · 40,
layers 150 · 300 · 555 → each case found in ≥ 95 % of its rolls, and a case not put in shows up in ≤ 10 % (those that come
with it by definition aside). Also 12's other lines: the reset ratio within ±10 %p, the wording's words, the outlier bars
caught (≥ 90 %) and wrongly caught (≤ 5 % of the bars), the discrimination tests (T1 · T3 · T4), and mixed rolls (two cases,
a junk bar, layer counts varying). Reported, not deciding: bars 8 · 12 · 16, σ 0.5 · 3.0, size 2, whole-µm values, rolls
without a trend. Run: uv run python tests/rolltrend_validate.py <seeds> <out.json> (several processes)."""
from __future__ import annotations

import json
import sys
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_cases as rc  # noqa: E402
import rolltrend_synth as sy  # noqa: E402

DECISIVE = [dict(size=sz, sigma=1.5, nb=nb, layers=L) for sz in (5, 10) for nb in (20, 40) for L in (150, 300, 555)]
EXTRA = [dict(size=5, sigma=1.5, nb=8, layers=300), dict(size=5, sigma=1.5, nb=12, layers=300), dict(size=5, sigma=1.5, nb=16, layers=300),
         dict(size=5, sigma=0.5, nb=20, layers=300), dict(size=5, sigma=3.0, nb=20, layers=300),
         dict(size=2, sigma=1.5, nb=20, layers=300), dict(size=5, sigma=1.5, nb=20, layers=300, integer=True)]
MIXED = [dict(size=5, sigma=1.5, nb=nb, layers=L) for nb in (20, 40) for L in (150, 300)]
PAIRS = [("A1", "B3"), ("A3", "B12"), ("A17", "B1"), ("A1", "B5"), ("A7", "B8"), ("A2", "B9"), ("A5", "B6"), ("A16", "B2"), ("A10", "B4"), ("A15", "B10")]


def one(job):
    from app.rolltrend.cases import analyse
    from app.rolltrend.settings import settings
    cid, cond, seed, group = job
    s = settings()
    if group == "extra" and cond.get("nb", 20) < 20:  # 검토 R3-3: what a case can do on fewer bars — measured with the bar rule off
        s = {**s, "case_min_bars": {}}
    r = analyse(sy.roll(cid, seed=seed, **cond), s)
    w = r.get("wording") or {}
    sh = w.get("shares") or {}
    main = max(sh, key=sh.get) if sh else None
    rho = ((r.get("reset") or {}).get(main) or {}).get("rho") if main else None
    if rho is None:
        b = next((f for f in r.get("findings", []) if f["id"] in ("B2", "B4")), None)
        rho = (r.get("rho_all") or {}).get((b or {}).get("mode") or "Sx" if b else main) if b else None
    tests = {t["id"]: t.get("result") for t in r.get("tests", [])}
    return {"cid": cid, "group": group, "cond": json.dumps(cond, sort_keys=True), "seed": seed, "found": [f["id"] for f in r.get("findings", [])],
            "enough": bool(r.get("enough")), "words": w.get("words") or [], "kind": w.get("kind"), "rho": rho,
            "tests": {k: tests.get(k) for k in ("T1", "T3", "T4")}, "outliers": [o["uid"] for o in r.get("outlier_bars", [])]}


def jobs(seeds: int) -> list:
    ids = [c["id"] for c in rc.CASES if c["group"] != "D"]
    j = [(cid, c, s, "decisive") for cid in ids for c in DECISIVE for s in range(seeds)]
    j += [(cid, c, s, "extra") for cid in ids for c in EXTRA for s in range(seeds)]
    j += [("A16", {**c, "size": 0.0}, 1000 + s, "none") for c in DECISIVE + EXTRA for s in range(seeds)]  # no trend
    j += [(a, {**c, "mix": b}, 2000 + s, "mix") for a, b in PAIRS for c in MIXED for s in range(seeds)]
    for s in range(seeds):  # outlier bars: 1 ~ 3 at chosen bars, on a roll without and with a trend
        for c in MIXED:
            nb = c["nb"]
            out = [(int(nb * f), k) for f, k in ((0.3, "start"), (0.55, "slope"), (0.8, "start"))][: 1 + s % 3]
            j += [("A16", {**c, "size": 0.0, "out": out}, 3000 + s, "outlier"), ("A1", {**c, "out": out}, 3500 + s, "outlier")]
    j += [(cid, {**c, "ng": 1}, 4000 + s, "ng") for cid in ("A1", "A3", "B3", "B5", "B12", "A17") for c in MIXED for s in range(seeds)]
    j += [(cid, {**c, "vary_len": True}, 5000 + s, "lens") for cid in ("A1", "A3", "A17", "B1", "B5", "A10") for c in MIXED for s in range(seeds)]
    j += [(cid, {**c, "size": sz}, 6000 + s, "t1") for cid in ("A6", "A5", "A3", "B12") for sz in (2, 5, 10) for c in MIXED for s in range(seeds)]  # (검토 R4-3)
    return j


def main(seeds: int, out: str) -> None:
    with Pool(8) as p:
        res = p.map(one, jobs(seeds), chunksize=8)
    Path(out).write_text(json.dumps(res), encoding="utf-8")


if __name__ == "__main__":
    main(int(sys.argv[1]), sys.argv[2])
