"""만약 보기 걸음 1 (§1 · §3): the assumption's definition (canonical) · its key · the run over the bars of a scope.

A bar is LEFT OUT (counted, by reason) when: it has no margin of ours (file bar) · no layers 1 ~ 20 (no Datum) · its final grade
is E (slope) in the DB · the DB's final grade differs from ours · 'now' rejudged differs from our stored grade (the same rule
must give the same grade — else something is off and the bar is not used)."""
from __future__ import annotations

import hashlib
import json
from collections.abc import Callable

import numpy as np

from . import ASSUME_V, judge, transforms

GR = "ABCDE"


def canonical(defn: dict | None) -> dict:
    steps = [dict(sorted(s.items())) for s in ((defn or {}).get("steps") or []) if s.get("kind") and s.get("kind") != "none"]
    for s in steps:
        if s["kind"] not in transforms.KINDS:
            raise ValueError(f"가정 '{s['kind']}' 는 아직 없음(만약 보기 걸음 2)")
    return {"steps": steps}


def key(defn: dict | None, engine_key: str, ds_stamp: str) -> str:
    """sha1(the definition (sorted) · the engine key · the data set's stamp · ASSUME_V) — the first 16."""
    s = json.dumps({"d": canonical(defn), "e": engine_key, "s": ds_stamp, "v": ASSUME_V}, sort_keys=True, ensure_ascii=False)
    return hashlib.sha1(s.encode()).hexdigest()[:16]


def _final_letter(g) -> str | None:
    a = np.asarray(g, float)
    ok = np.isfinite(a)
    return GR[int(a[ok][-1]) - 1] if ok.any() and 1 <= int(a[ok][-1]) <= 5 else None


def run(bars: list[dict], defn: dict | None, inputs: Callable[[str], dict | None], ours: Callable[[str], str | None],
        progress: Callable[[int, int], None] | None = None, stop: Callable[[], bool] | None = None) -> tuple[list[dict], dict]:
    """bars: [{uid, roll, eq, product}] → (rows of the judged bars, {reason: count} of the left-out). Stops between bars."""
    d = canonical(defn)
    rows, out = [], {}
    for i, b in enumerate(bars):
        if stop and stop():
            break
        if progress:
            progress(i, len(bars))
        x = inputs(b["uid"])
        why = None
        if x is None:
            why = "no_margin"
        else:
            db = _final_letter(x.get("dbg", []))
            mine = ours(b["uid"])
            if db == "E":
                why = "grade_e"
            elif mine is None:
                why = "no_datum"
            elif db is not None and db != mine:
                why = "db_differs"
        if why is None:
            r = judge.judge(x, transforms.apply(x, d) if d["steps"] else None)
            if r["grade0"] != mine:
                why = "now_differs"
            else:
                rows.append({"uid": b["uid"], "roll": b.get("roll"), "eq": b.get("eq"), "product": b.get("product"),
                             **{k: r[k] for k in ("grade0", "grade1", "margin0", "margin1", "drop0", "drop1", "changed")}})
        if why:
            out[why] = out.get(why, 0) + 1
    if progress:
        progress(len(bars), len(bars))
    return rows, out


def summary(rows: list[dict], left: dict) -> dict:
    """The sums the window shows: the grade flow 4 × 4 (now → assumed) · the shares of B-or-worse and C-or-worse now / assumed ·
    per roll · the left-out by reason."""
    flow = {a: {b: 0 for b in "ABCD"} for a in "ABCD"}
    for r in rows:
        if r["grade0"] in flow and r["grade1"] in flow:
            flow[r["grade0"]][r["grade1"]] += 1
    n = len(rows)
    share = lambda col, worst: round(sum(1 for r in rows if r[col] and r[col] >= worst) / n, 6) if n else None  # noqa: E731
    per = {}
    for r in rows:
        p = per.setdefault(r["roll"], {"n": 0, "up": 0, "down": 0})
        p["n"] += 1
        if r["grade1"] and r["grade0"] and r["grade1"] < r["grade0"]:
            p["up"] += 1
        elif r["grade1"] and r["grade0"] and r["grade1"] > r["grade0"]:
            p["down"] += 1
    return {"n": n, "flow": flow, "le_b": [share("grade0", "B"), share("grade1", "B")], "le_c": [share("grade0", "C"), share("grade1", "C")],
            "up": sum(v["up"] for v in per.values()), "down": sum(v["down"] for v in per.values()), "same": n - sum(v["up"] + v["down"] for v in per.values()),
            "per_roll": per, "left": left}
