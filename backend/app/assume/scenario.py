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


def _sway_v() -> int:  # (검토 S8-15 §3: swayClean on → P1's wave is another — the results' key)
    from ..causeanalysis.analyze import sway_v
    return sway_v()

GR = "ABCDE"


def canonical(defn: dict | None) -> dict:
    steps = [dict(sorted(s.items())) for s in ((defn or {}).get("steps") or []) if s.get("kind") and s.get("kind") != "none"]
    for s in steps:
        if s["kind"] not in transforms.KINDS:
            raise ValueError(f"가정 '{s['kind']}' 는 아직 없음(만약 보기 걸음 2)")
        if s["kind"] == "M4" and s.get("base", "mid") not in ("mid", "trend"):
            raise ValueError("M4 의 base 는 mid · trend")
        if s["kind"] == "M1":  # (rc7: a camera 0 ~ 3 · 90 · 180 · 270 · the span's rolls by name — sorted, so the key does not move)
            if int(s.get("cam", -1)) not in range(4) or int(s.get("turn", 0)) not in transforms.TURN_BACK:
                raise ValueError("M1 은 카메라 0 ~ 3 · 각도 90 · 180 · 270")
            s["rolls"] = sorted(str(r) for r in s.get("rolls") or [])
        if s["kind"] == "P4" and not 0.0 <= float(s.get("keep", -1)) <= 1.0:
            raise ValueError("P4 의 남길 몫은 0 ~ 1")
    if any(s["kind"] == "M4" and s.get("base") == "trend" for s in steps) and len(steps) > 1:
        raise ValueError("M4 추세 절편은 혼자만(층마다의 줄이 없음 — rc7)")
    return {"steps": steps}


def key(defn: dict | None, engine_key: str, ds_stamp: str, scope: dict | None = None, extra: dict | None = None) -> str:
    """sha1(the definition (sorted) · the scope (equipment · model · rolls) · extra (a curve's camera · axis) · the engine key · the
    data set's stamp · ASSUME_V) — the first 16. (12/6: without the scope, two equipments' runs shared one file — found by the curve.)"""
    sc_ = {"eq": (scope or {}).get("eq"), "product": (scope or {}).get("product"), "rolls": sorted(str(r) for r in (scope or {}).get("rolls") or [])}
    s = json.dumps({"d": canonical(defn), "scope": sc_, "x": extra or {}, "e": engine_key, "s": ds_stamp, "v": ASSUME_V, "sw": _sway_v()}, sort_keys=True, ensure_ascii=False)
    return hashlib.sha1(s.encode()).hexdigest()[:16]


def _final_letter(g) -> str | None:
    a = np.asarray(g, float)
    ok = np.isfinite(a)
    return GR[int(a[ok][-1]) - 1] if ok.any() and 1 <= int(a[ok][-1]) <= 5 else None


def left_out(x: dict | None, mine: str | None) -> str | None:
    """The reason a bar is not used (None: used) — the same for every run and curve."""
    if x is None:
        return "no_margin"
    db = _final_letter(x.get("dbg", []))
    if db == "E":
        return "grade_e"
    if mine is None:
        return "no_datum"
    if db is not None and db != mine:
        return "db_differs"
    return None


def _is_trend(d: dict) -> bool:
    """M4 with the trend intercept (검토 S7-127: barshape's public whatif.rebase gives its last grade · margin — no layer line,
    so it stands alone; with other assumptions: refused in canonical)."""
    return any(s["kind"] == "M4" and s.get("base") == "trend" for s in d["steps"])


def _m4_trend(x: dict) -> dict:
    from barshape import whatif
    now = judge.judge(x)
    r = whatif.rebase(x["z"], x["odd"], x["d"], x["lp"], x["wp"], x["L"], x["W"], x["A"], x["B"], x["C"], x["variant"])["trend"]
    if r.get("status") != "ok":
        raise transforms.LeftOut("under_40")
    g1, m1 = r["final_grade"], r["final_margin"]
    return {**{k: now[k] for k in ("grade0", "margin0", "drop0")}, "grade1": g1, "margin1": m1, "drop1": None,
            "changed": g1 != now["grade0"] or (m1 is not None and now["margin0"] is not None and abs(m1 - now["margin0"]) > 1e-9)}


def run(bars: list[dict], defn: dict | None, inputs: Callable[[str], dict | None], ours: Callable[[str], str | None],
        progress: Callable[[int, int], None] | None = None, stop: Callable[[], bool] | None = None,
        twist: Callable[[str, list[dict], str | None], dict] | None = None) -> tuple[list[dict], dict]:
    """bars: [{uid, roll, eq, product}] → (rows of the judged bars, {reason: count} of the left-out). Stops between bars."""
    d = canonical(defn)
    m1 = [a for a in d.get("steps") or [] if a.get("kind") == "M1"]  # (걸음 0 판 8 §3: an M1 scenario's rows carry twist · tilt now / assumed)
    rows, out = [], {}
    for i, b in enumerate(bars):
        if stop and stop():
            break
        if progress:
            progress(i, len(bars))
        x = inputs(b["uid"])
        mine = ours(b["uid"])
        why = left_out(x, mine)
        if why is None:
            try:
                r = _m4_trend(x) if _is_trend(d) else judge.judge(x, transforms.apply(x, d, roll=b.get("roll")) if d["steps"] else None)
            except transforms.LeftOut as e:
                why, r = str(e), None
        if why is None:
            if r["grade0"] != mine:
                why = "now_differs"
            else:
                rows.append({"uid": b["uid"], "roll": b.get("roll"), "eq": b.get("eq"), "product": b.get("product"),
                             **{k: r[k] for k in ("grade0", "grade1", "margin0", "margin1", "drop0", "drop1", "changed")},
                             "outside": transforms.outside(d, b.get("roll")),  # (rc7 M1: judged as it is — outside the span)
                             **(twist(b["uid"], m1, b.get("roll")) if twist and m1 else {})})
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
            "per_roll": per, "left": left, "outside": sum(1 for r in rows if r.get("outside"))}


def eq_sigma(bars: list[dict], inputs: Callable[[str], dict | None], cam: int, axis: int) -> dict:
    """The equipment's σ now and σ_c (shaken together — the floor) for one camera · axis: the medians over its bars (§2-1)."""
    now, sc_ = [], []
    for b in bars:
        x = inputs(b["uid"])
        if x is None:
            continue
        try:
            p = transforms.m2_parts(x, transforms.col(x, cam), axis)
        except transforms.LeftOut:
            continue
        now.append(p["s_now"])
        sc_.append(p["s_c"])
    return {"sigma": float(np.median(now)) if now else None, "sigma_c": float(np.median(sc_)) if sc_ else None, "n": len(now)}


def curve(bars: list[dict], cam: int, axis: int, targets: list[float], eq_s: float, inputs: Callable[[str], dict | None],
          ours: Callable[[str], str | None], stop: Callable[[], bool] | None = None, progress: Callable[[int, int], None] | None = None) -> dict:
    """M2's target curve (만약 보기 ④): per target the B- and C-or-worse shares now / assumed · the bars changed — each bar's parts
    computed once, judged once per target. Bars left out as in run()."""
    pts = [{"target": t, "le_b": 0, "le_c": 0, "up": 0, "down": 0} for t in targets]
    n, left, b0, c0 = 0, {}, 0, 0
    for i, b in enumerate(bars):
        if stop and stop():
            break
        if progress:
            progress(i, len(bars))
        x = inputs(b["uid"])
        mine = ours(b["uid"])
        why = left_out(x, mine)
        if why is None:
            try:
                parts = transforms.m2_parts(x, transforms.col(x, cam), axis)
            except transforms.LeftOut as e:
                why = str(e)
        if why is None:
            now = judge.rejudge(x, np.asarray(x["actual"], float))
            g0 = judge._final(now["grade"])
            if g0 != mine:
                why = "now_differs"
        if why:
            left[why] = left.get(why, 0) + 1
            continue
        n += 1
        b0 += g0 >= "B"
        c0 += g0 >= "C"
        for pt in pts:
            a1, _ = transforms.m2_apply(np.asarray(x["actual"], float), parts, transforms.col(x, cam), axis, pt["target"], eq_s)
            g1 = judge._final(judge.rejudge(x, a1)["grade"])
            pt["le_b"] += (g1 or "A") >= "B"
            pt["le_c"] += (g1 or "A") >= "C"
            pt["up"] += bool(g1 and g1 < g0)
            pt["down"] += bool(g1 and g1 > g0)
    for pt in pts:
        pt["le_b"] = round(pt["le_b"] / n, 6) if n else None
        pt["le_c"] = round(pt["le_c"] / n, 6) if n else None
    return {"n": n, "now": {"le_b": round(b0 / n, 6) if n else None, "le_c": round(c0 / n, 6) if n else None}, "points": pts, "left": left}


def first(bars: list[dict], cands: list[dict], inputs: Callable[[str], dict | None], ours: Callable[[str], str | None],
          stop: Callable[[], bool] | None = None, progress: Callable[[int, int], None] | None = None, keep_uids: int = 200) -> list[dict]:
    """판 7 ⑤ '무엇부터 고칠까' (S8-6a §2-2): each candidate (a canonical one-step scenario) judged ALONE over the same bars — one
    pass: a bar's inputs read once, then per candidate the very rule of run() (its own left-out · 'now' must equal ours) → per
    candidate its n · left · le_b / le_c [now, after] over ITS bars (the denominators differ — M4's under_40, M2's no_sigma …) ·
    up / down · the changed bars' uids (keep_uids). A candidate's numbers equal run() + summary() of it alone."""
    ds = [canonical(c) for c in cands]
    acc = [{"n": 0, "left": {}, "b0": 0, "b1": 0, "c0": 0, "c1": 0, "up": 0, "down": 0, "changed": []} for _ in ds]
    for i, b in enumerate(bars):
        if stop and stop():
            break
        if progress:
            progress(i, len(bars))
        x = inputs(b["uid"])
        mine = ours(b["uid"])
        base = left_out(x, mine)
        for d, a in zip(ds, acc):
            why, r = base, None
            if why is None:
                try:
                    r = _m4_trend(x) if _is_trend(d) else judge.judge(x, transforms.apply(x, d, roll=b.get("roll")) if d["steps"] else None)
                except transforms.LeftOut as e:
                    why = str(e)
            if why is None and r["grade0"] != mine:
                why = "now_differs"
            if why:
                a["left"][why] = a["left"].get(why, 0) + 1
                continue
            g0, g1 = r["grade0"], r["grade1"]
            a["n"] += 1
            a["b0"] += bool(g0 and g0 >= "B")
            a["c0"] += bool(g0 and g0 >= "C")
            a["b1"] += bool(g1 and g1 >= "B")
            a["c1"] += bool(g1 and g1 >= "C")
            if g1 and g0 and g1 != g0:
                a["up" if g1 < g0 else "down"] += 1
                if len(a["changed"]) < keep_uids:
                    a["changed"].append(str(b["uid"]))
    if progress:
        progress(len(bars), len(bars))
    out = []
    for d, a in zip(ds, acc):
        n = a["n"]
        sh = (lambda v: round(v / n, 6) if n else None)  # noqa: E731
        out.append({"defn": d, "n": n, "left": a["left"], "le_b": [sh(a["b0"]), sh(a["b1"])], "le_c": [sh(a["c0"]), sh(a["c1"])],
                    "up": a["up"], "down": a["down"], "changed": a["changed"]})
    return out
