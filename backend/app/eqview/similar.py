"""rc9 '비슷한 것 찾기 (시험)' (걸음 0 `S8_rc9_step0_similar`): light reckoning on the kept parts base (`eqview/base` —
`<data set>/partsbase/`) only — no new heavy step, no fixed threshold (rows put in order · 2 × and 3 × are scale marks).

§1 [이상 bar]: every bar's '보통의 몇 배' against its roll's shape (s_roll) and the equipment × model's (s_ep), as the base
keeps them when all eight signals are used; cameras · axes narrowed → the same numbers again over those signals only, from
the roll files' bar traces (read, never made). §1 ③: one bar's eight signals over its roll's shape and 25 ~ 75 % band.
§2 [찾기] (the computation only): the distance between two groups' common shapes, the noise floor (the middle of a group's
rolls' distance from its own common shape), the times (d ÷ max(f_A, f_B)), the likeness r, the size ratio, the groups left
out (no common shape · agreement under 60 %).
§4 공통 모양 3D: the common shape as one bar of 40 cells — per cell the four cameras' (dx, dy) · its band · the middle layer
count · a chosen roll's own shape.

Pure: no I/O — main reads the bases and the roll files. The engine (barshape) untouched.
"""
from __future__ import annotations

import numpy as np

from .base import AGREE_MIN, BINS, S, _num, _quiet

N_CAMS = 4
AXES = {"x": (0,), "y": (1,), "xy": (0, 1)}
ODD_MAX_BARS = 3000              # (one band: at most this many bars — over: the latest rolls first + one line)
MARKS = (2.0, 3.0)               # ('보통의 2 배 · 3 배' — scale marks, not thresholds)


# ---- signals ------------------------------------------------------------------------------------------------------------

def signals(cams: str = "1111", axes: str = "xy") -> list[int]:
    """The signals kept (0 ~ 7 — the roll file's order: FP1 X · FP2 X · FP3 X · FP4 X · FP1 Y · … · FP4 Y).
    cams: four '1'/'0' (FP1 ~ FP4) · axes: 'x' · 'y' · 'xy'. Bad input → ValueError."""
    if len(cams) != N_CAMS or set(cams) - {"0", "1"}:
        raise ValueError("cams= four of 0 · 1 (FP1 ~ FP4)")
    if axes not in AXES:
        raise ValueError("axes= x · y · xy")
    out = [a * N_CAMS + c for a in AXES[axes] for c in range(N_CAMS) if cams[c] == "1"]
    if not out:
        raise ValueError("at least one camera")
    return sorted(out)


def columns(sig: list[int]) -> np.ndarray:
    """The 320 cells' columns of those signals (40 bins each)."""
    return np.concatenate([np.arange(s * BINS, (s + 1) * BINS) for s in sig]) if sig else np.zeros(0, int)


def is_all(sig: list[int]) -> bool:
    return list(sig) == list(range(S))


def _sub(v: np.ndarray, sig: list[int]) -> np.ndarray:
    return np.asarray(v, float)[..., columns(sig)]


def _center(v: np.ndarray, k: int) -> np.ndarray:
    a = v.reshape(*v.shape[:-1], k, BINS)
    return (a - a.mean(-1, keepdims=True)).reshape(v.shape)


# ---- §2: distance · floor · times · likeness · size ---------------------------------------------------------------------

def dist(a, b, sig: list[int] | None = None) -> float:
    """µm: d = √mean((a − b)²) over the chosen signals' cells (not centred — the base's distance)."""
    sig = list(range(S)) if sig is None else sig
    x, y = _sub(a, sig), _sub(b, sig)
    return float(np.sqrt(np.mean((x - y) ** 2)))


def floor(base: dict | None, sig: list[int] | None = None) -> float | None:
    """The noise floor f: the middle of the group's rolls' distance from its own common shape (P_roll ↔ P_ep) — None when
    there is no common shape or no roll shape."""
    if not base or base.get("P_ep") is None:
        return None
    pe = _num(base["P_ep"]).reshape(-1)
    ds = [dist(_num(r["P_roll"]).reshape(-1), pe, sig) for r in base.get("rolls") or [] if r.get("P_roll") is not None]
    return float(np.median(ds)) if ds else None


def times(d: float | None, fa: float | None, fb: float | None) -> float | None:
    """꼴 거리 (몇 배) = d ÷ max(f_A, f_B) — None without a floor above 0."""
    fs = [f for f in (fa, fb) if f is not None and np.isfinite(f)]
    m = max(fs) if fs else 0.0
    return None if d is None or m <= 0 else float(d / m)


FLAT_UM = 1e-6   # (a form whose RMS about its signals' own means is below this — flat: no likeness · no size ratio)


def _form(v: np.ndarray) -> float | None:
    """The form's norm (each signal's mean taken out) — None when it is flat (RMS under FLAT_UM) or not finite."""
    n = float(np.linalg.norm(v))
    return n if np.isfinite(n) and v.size and n / np.sqrt(v.size) > FLAT_UM else None


def likeness(a, b, sig: list[int] | None = None) -> float | None:
    """닮음 r: the correlation of the two shapes with each signal's own mean taken out (the form only) — None when either
    form is flat (zero variance: r cannot be told — shown '—', never 0)."""
    sig = list(range(S)) if sig is None else sig
    x, y = _center(_sub(a, sig), len(sig)), _center(_sub(b, sig), len(sig))
    nx, ny = _form(x), _form(y)
    if nx is None or ny is None:
        return None
    r = float((x * y).sum() / (nx * ny))
    return r if np.isfinite(r) else None


def size_ratio(a, b, sig: list[int] | None = None) -> float | None:
    """크기 비 ‖P_B‖ ÷ ‖P_A‖ — each signal's mean taken out (the base's size: the form's size, not the offset's)."""
    sig = list(range(S)) if sig is None else sig
    na, nb = _form(_center(_sub(a, sig), len(sig))), float(np.linalg.norm(_center(_sub(b, sig), len(sig))))
    return None if na is None or not np.isfinite(nb) else nb / na


def left_why(base: dict | None) -> str | None:
    """Why a group is not compared: 'missing' (no base) · 'few' (no common shape — under 20 bars) · 'split' (agreement
    under 60 % — '공통 모양이 서지 않음'); None: compared."""
    if not base:
        return "missing"
    if base.get("P_ep") is None:
        return "few"
    if (base.get("agree") or 0) < AGREE_MIN:
        return "split"
    return None


def near(me: tuple[str, str], bases: dict[tuple[str, str], dict | None], sig: list[int] | None = None, cross: bool = False) -> dict:
    """§2 '가까운 차례': the group `me` against the others (the same model only, or every model when `cross`) — ordered by
    the times (small first). bases: (eq, model) → base (None: no base yet)."""
    sig = list(range(S)) if sig is None else sig
    a = bases.get(me)
    out: dict = {"me": {"eq": me[0], "model": me[1], "why": left_why(a)}, "near": [], "left": [], "missing": []}
    if a:
        out["me"].update(n_rolls=a.get("n_rolls"), n_bars=a.get("n_bars"), agree=a.get("agree"))
    if out["me"]["why"]:
        return out
    pa = _num(a["P_ep"]).reshape(-1)
    fa = floor(a, sig)
    out["me"]["floor"] = None if fa is None else round(fa, 4)
    for k, b in bases.items():
        if k == me or (not cross and k[1] != me[1]):
            continue
        why = left_why(b)
        if why == "missing":
            out["missing"].append({"eq": k[0], "model": k[1]})
            continue
        if why:
            out["left"].append({"eq": k[0], "model": k[1], "why": why, "n_rolls": b.get("n_rolls"), "agree": b.get("agree")})
            continue
        pb = _num(b["P_ep"]).reshape(-1)
        d = dist(pa, pb, sig)
        tm = times(d, fa, floor(b, sig))
        r, sz = likeness(pa, pb, sig), size_ratio(pa, pb, sig)
        out["near"].append({"eq": k[0], "model": k[1], "times": None if tm is None else round(tm, 3), "d": round(d, 4),
                            "r": None if r is None else round(r, 3), "size": None if sz is None else round(sz, 3),
                            "n_rolls": b.get("n_rolls"), "agree": b.get("agree")})
    out["near"].sort(key=lambda x: (x["times"] is None, x["times"] if x["times"] is not None else 0.0, x["d"]))
    return out


# ---- §1: the odd bars -----------------------------------------------------------------------------------------------------

def rescore(base: dict, reduced: list[dict], sig: list[int]) -> dict[str, tuple[float | None, float | None]]:
    """The bars' '보통의 몇 배' again over the chosen signals only (cameras · axes narrowed): against the roll's shape (the
    base's P_roll) and the common shape (P_ep) — each divided by the middle distance of its own (the roll's bars · every
    bar). reduced: the group's rolls through base.reduce (the roll files' traces). → uid → (s_roll, s_ep)."""
    cols = columns(sig)
    pr_of = {r["roll"]: _num(r["P_roll"]).reshape(-1)[cols] for r in base.get("rolls") or [] if r.get("P_roll") is not None}
    pe = _num(base["P_ep"]).reshape(-1)[cols] if base.get("P_ep") is not None else None
    out: dict[str, list] = {}
    uids_all, x_all = [], []
    for r in reduced:
        X = np.asarray(r["X"], float)
        if not len(X):
            continue
        X = X[:, cols]
        uids = [r["rows"][i]["uid"] for i in r["use"]]
        pr = pr_of.get(r["roll"])
        if pr is not None:
            d = np.sqrt(((X - pr) ** 2).mean(-1))
            m = float(np.median(d))
            for u, v in zip(uids, d, strict=True):
                out[u] = [round(float(v / m), 3) if m > 0 else None, None]
        uids_all += uids
        x_all.append(X)
    if pe is not None and x_all:
        X = np.concatenate(x_all)
        d = np.sqrt(((X - pe) ** 2).mean(-1))
        m = float(np.median(d))
        for u, v in zip(uids_all, d, strict=True):
            out.setdefault(u, [None, None])[1] = round(float(v / m), 3) if m > 0 else None
    return {u: (v[0], v[1]) for u, v in out.items()}


def _over(vals: list[float | None], at: float) -> int:
    return sum(1 for v in vals if v is not None and v >= at)


def odd(base: dict, rolls_in: set[str] | None = None, scores: dict[str, tuple] | None = None, limit: int = ODD_MAX_BARS) -> dict:
    """§1 답: the base's bars by roll (time order) with their numbers — s = '보통의 몇 배' against the roll · s_ep against
    the equipment × model (scores: the narrowed signals' instead) · the counts over the 2 × · 3 × marks. rolls_in: the
    picked rolls only. Over `limit` bars: the latest rolls first, the others said (cut)."""
    by: dict[str, list[dict]] = {}
    for b in base.get("bars") or []:
        by.setdefault(str(b["roll"]), []).append(b)
    order = [str(r["roll"]) for r in base.get("rolls") or [] if rolls_in is None or str(r["roll"]) in rolls_in]
    keep, n = [], 0
    for roll in reversed(order):  # (the latest rolls first — one roll at least)
        k = len(by.get(roll, []))
        if keep and n + k > limit:
            break
        keep.append(roll)
        n += k
    keep.reverse()
    cut = [r for r in order if r not in set(keep)]
    rolls = []
    for roll in keep:
        rows = []
        for b in sorted(by.get(roll, []), key=lambda x: x["order"]):
            s, se = (scores.get(b["uid"], (None, None)) if scores is not None else (b.get("s_roll"), b.get("s_ep")))
            if b.get("why") is not None:
                s = se = None
            rows.append({"uid": b["uid"], "label": b.get("label"), "order": b["order"], "s": s, "s_ep": se, "r": b.get("r_roll"),
                         "gap": b.get("gap"), "restart": bool(b.get("restart")), "why": b.get("why"), "layers_off": bool(b.get("layers_off")),
                         "status": b.get("status"), "t0": b.get("t0")})
        t0 = next((x["t0"] for x in rows if x.get("t0")), None)
        rolls.append({"roll": roll, "t0": t0, "n": len(rows), "bars": rows})
    allb = [x for r in rolls for x in r["bars"]]
    s_all, e_all = [x["s"] for x in allb], [x["s_ep"] for x in allb]
    return {"rolls": rolls, "n_bars": len(allb), "n_scored": sum(1 for v in s_all if v is not None),
            "over2": _over(s_all, MARKS[0]), "over3": _over(s_all, MARKS[1]),
            "over2_ep": _over(e_all, MARKS[0]), "over3_ep": _over(e_all, MARKS[1]),
            "restart2": sum(1 for x in allb if x["restart"] and x["s"] is not None and x["s"] >= MARKS[0]),
            "cut": {"n_rolls": len(cut), "n_bars": sum(len(by.get(r, [])) for r in cut)} if cut else None}


def bar_overlay(reduced: dict, uid: str, sig: list[int] | None = None) -> dict | None:
    """§1 ③: one bar's eight signals [8 × 40] (its trace less its datum) over its roll's shape (the bars' median) and the
    25 ~ 75 % band — from that roll's file. None: the bar has no shape. Signals not chosen come as None rows."""
    sig = list(range(S)) if sig is None else sig
    rows = reduced["rows"]
    i = next((k for k, r in enumerate(rows) if r["uid"] == uid), None)
    if i is None or i not in reduced["use"]:
        return None
    X = np.asarray(reduced["X"], float).reshape(-1, S, BINS)
    x = X[reduced["use"].index(i)]
    keep = set(sig)
    def rnd(a):  # noqa: E306
        return [np.round(a[s], 3).tolist() if s in keep else None for s in range(S)]
    out: dict = {"uid": uid, "roll": reduced["roll"], "x": rnd(x), "n": int(len(X)), "signals": sorted(keep)}
    if len(X) >= 5:  # (base.MIN_ROLL_BARS — a roll's shape from five bars)
        out["P_roll"] = rnd(_quiet(np.median, X, axis=0))
        out["band"] = [rnd(_quiet(np.quantile, X, q, axis=0)) for q in (0.25, 0.75)]
    return out


# ---- §2 left top: the common shapes drawn (read only) ---------------------------------------------------------------------

def shapes(base: dict | None, sig: list[int] | None = None, band: bool = True) -> dict | None:
    """§2 ④ the group's common shape as eight rows [8 × 40] (P_ep — signals not chosen come as None) and its 25 ~ 75 % band;
    None without a common shape. Read from the kept base — nothing made."""
    if not base or base.get("P_ep") is None:
        return None
    sig = list(range(S)) if sig is None else sig
    keep = set(sig)

    def rows(v) -> list:
        a = _num(v).reshape(S, BINS)
        return [np.round(a[s], 3).tolist() if s in keep else None for s in range(S)]
    out: dict = {"P_ep": rows(base["P_ep"]), "n_rolls": base.get("n_rolls"), "n_bars": base.get("n_bars"), "agree": base.get("agree")}
    if band and base.get("band"):
        out["band"] = [rows(q) for q in base["band"]]
    return out


# ---- §4: the common shape in 3D (read only) -------------------------------------------------------------------------------

CORNER_ORDER = ("TL", "BL", "TR", "BR")  # (the signals' cameras FP1 ~ FP4 — the roll file's order · rolltrend/heavy `use`)


def _corners(v) -> list:
    """[8 × 40] signals → [40][4][2] µm: per bin the four cameras' (dx, dy) — signal c is camera c's X, 4 + c its Y."""
    a = _num(v).reshape(S, BINS)
    return np.round(np.stack([a[:N_CAMS].T, a[N_CAMS:].T], axis=-1), 3).tolist()


def shape3d(base: dict | None, roll: str | None = None) -> dict | None:
    """§4 the common shape P_ep stacked as one bar: {bins, corners [40][4][2], band [2][40][4][2] (25 · 75 %), n_layers (the
    middle of the usable bars'), n_bars, uid (the bar nearest the common shape — its design frame lends the 3D its size),
    roll? [40][4][2] (that roll's P_roll · none: roll_why)}. None without a common shape. Read only — nothing made."""
    if not base or base.get("P_ep") is None:
        return None
    use = [b for b in base.get("bars") or [] if b.get("why") is None]
    nl = [float(b["n_layers"]) for b in use if b.get("n_layers")]
    near = min((b for b in use if b.get("s_ep") is not None), key=lambda b: b["s_ep"], default=None)
    out: dict = {"bins": BINS, "cams": list(CORNER_ORDER), "corners": _corners(base["P_ep"]), "n_layers": float(np.median(nl)) if nl else None,
                 "n_bars": base.get("n_bars"), "n_rolls": base.get("n_rolls"), "uid": near["uid"] if near else None}
    if base.get("band"):
        out["band"] = [_corners(q) for q in base["band"]]
    if roll:
        r = next((x for x in base.get("rolls") or [] if x.get("roll") == roll), None)
        if r is not None and r.get("P_roll") is not None:
            out.update(roll=_corners(r["P_roll"]), roll_name=roll, roll_n=r.get("n"))
        else:
            out.update(roll=None, roll_name=roll, roll_why="none" if r is None else "few")
    return out


# ---- §3: the shape's control chart ----------------------------------------------------------------------------------------

CHART_K = 4.45         # (limit = middle + 4.45 × MAD — U-140's '3σ 맞먹음': 3 × 1.4826)
CHART_MIN_ROLLS = 5    # (fewer rolls with a shape → no limit: '롤이 적어 금 없음')
CHART_MIN_DRAWN = 2    # (fewer rolls with a shape → no chart: 'few' — one roll IS the common shape, its distance 0 says nothing)
SHIFT_RUN = 2          # (a boundary followed at once by this many rolls outside → '경계 뒤로 모양이 바뀜')


def _when(s):
    from .before_after import _t
    return _t(s)


def _first_t0(base: dict) -> dict[str, str]:
    out: dict[str, str] = {}
    for b in base.get("bars") or []:
        r = str(b.get("roll"))
        if b.get("t0") and r not in out:
            out[r] = str(b["t0"])
    return out


def chart(base: dict | None, epochs: list[dict] | None = None, sig: list[int] | None = None, t0s: dict[str, str] | None = None) -> dict:
    """§3 '모양의 관리도': each roll's distance from the group's common shape d_r = dist(P_roll, P_ep) (the chosen signals) in
    time order (fewer than two rolls with a shape: none — why 'few', n_shaped; 'flat' only when the rolls' distances are 0)
    · times = d_r ÷ median(d_r) · the limit = median(times) + 4.45 × MAD(times) (≥ 5 rolls — else none, 'few') ·
    the rolls outside (times above the limit) · per roll the days since the nearest boundary before it · the boundaries
    (epochs: [{at, source, …}] — the camera periods' and the equipment records') sorted · `shift`: the boundaries right after
    which SHIFT_RUN rolls or more in a row are outside (a reading, not a verdict). t0s: roll → its start (the roll table's;
    else the base's first bar time)."""
    sig = list(range(S)) if sig is None else sig
    eps = sorted(({**e, "at": str(e["at"])} for e in (epochs or []) if e.get("at") and _when(e["at"]) is not None), key=lambda e: _when(e["at"]))
    out: dict = {"rolls": [], "mid": None, "limit": None, "limit_um": None, "few": True, "why": None, "epochs": eps, "n_out": 0, "last_out": None, "shift": []}
    if not base:
        out["why"] = "missing"
        return out
    starts = {**_first_t0(base), **(t0s or {})}
    pe = _num(base["P_ep"]).reshape(-1) if base.get("P_ep") is not None else None
    rows = []
    for r in base.get("rolls") or []:
        name = str(r["roll"])
        d = dist(_num(r["P_roll"]).reshape(-1), pe, sig) if pe is not None and r.get("P_roll") is not None else None
        rows.append({"roll": name, "t0": starts.get(name), "n": r.get("n_rows", r.get("n")), "n_use": r.get("n"),
                     "d": None if d is None else round(d, 4), "q": r.get("q"), "times": None, "out": False, "since": None})
    big = _when("9999-12-31T00:00:00")
    rows.sort(key=lambda x: _when(x["t0"]) or big)  # (stable — no time: the base's order, at the end)
    out["rolls"] = rows
    if pe is None:
        out["why"] = "few_bars"
        return out
    ds = [x["d"] for x in rows if x["d"] is not None]
    if len(ds) < CHART_MIN_DRAWN:
        out.update(why="few", n_shaped=len(ds))
        return out
    mid = float(np.median(ds))
    if mid <= 0:
        out["why"] = "flat"
        return out
    out["mid"] = round(mid, 4)
    for x in rows:
        x["times"] = None if x["d"] is None else round(x["d"] / mid, 3)
    tv = np.array([x["times"] for x in rows if x["times"] is not None], float)
    if len(tv) >= CHART_MIN_ROLLS:
        m = float(np.median(tv))
        lim = m + CHART_K * float(np.median(np.abs(tv - m)))
        out.update(limit=round(lim, 3), limit_um=round(lim * mid, 4), few=False)
        for x in rows:
            x["out"] = x["times"] is not None and x["times"] > lim
    else:
        out["why"] = "few_rolls"
    for x in rows:
        t = _when(x["t0"])
        prev = [e for e in eps if t is not None and _when(e["at"]) <= t]
        if prev:
            x["since"] = round((t - _when(prev[-1]["at"])).total_seconds() / 86400.0, 1)
            x["since_at"] = prev[-1]["at"]
    outs = [x for x in rows if x["out"]]
    out["n_out"] = len(outs)
    out["last_out"] = max((x["t0"] for x in outs if x["t0"]), key=lambda s: _when(s), default=None)
    for e in eps:
        after = [x for x in rows if x["times"] is not None and _when(x["t0"]) is not None and _when(x["t0"]) >= _when(e["at"])]
        run = 0
        for x in after:
            if not x["out"]:
                break
            run += 1
        if run >= SHIFT_RUN:
            out["shift"].append({"at": e["at"], "n": run})
    return out
