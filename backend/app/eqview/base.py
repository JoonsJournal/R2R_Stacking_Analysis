"""rc6 '성분 바탕' (걸음 0 `S7_rc6_걸음0_성분_바탕` · U-174 · U-173): per equipment × model, from the roll trend's kept files only
(rolltrend/heavy — no layer read again): each bar's shape x_b = trace − D [8 signals × 40 bins] (the bar's place in %),
the common shape P_ep (all usable bars' median — the data set's whole, the equipment × model's habit), each roll's shape
P_roll, per bar its correlation · '보통의 n 배' · size ratio against its roll and against the equipment × model — and,
from that table only (no reckoning), the representative bar · the most different bar · ★ the representative roll · ◆/◇
the most different roll (repetition only — the flow is the roll's own: field 12/3 G).

Definitions as the field survey's code (`docs/v070_review/tools/field_similar.py` — I · D lines) — the thresholds stand on
its numbers. Pure: no I/O (partsbase keeps · main asks). The engine (barshape) untouched.
"""
from __future__ import annotations

import numpy as np

from .parts import AGREE_R, _quiet

S, BINS = 8, 40                 # (8 signals — 4 cameras × X · Y · 40 bins of the bar's place)
BASE_VERSION = 1
MIN_ROLL_BARS = 5               # (a roll's shape — field_similar MIN_BARS)
MIN_EP_BARS = 20                # (the common shape — field_similar I line)
LOO_BARS = 20                   # (under this many bars in a roll, a bar is held against the others' median — S7-61 §2)
AGREE_MIN = 60.0                # (agreement under this % → no representative: 'split')
WEAK_R, NONE_R = 0.8, 0.5       # (the picked bar's correlation: under 0.8 '약함' · under 0.5 none)
S_MAX = 2.0                     # ('보통의 n 배' at 2 or more — not a candidate · ◆ from 2)
SIZE_LO, SIZE_HI = 0.8, 1.25    # (size ratio against the equipment × model's — a candidate between)
LAYERS_TOL = 0.10               # (n_layers off the group's median by more — '층 수 다름', not a candidate)
MIN_RANK_ROLLS = 3              # (★ ◆ ◇ from three rolls compared)


def _num(x) -> np.ndarray:
    return np.array([[np.nan if v is None else v for v in row] for row in x], float) if x and isinstance(x[0], list) \
        else np.array([np.nan if v is None else v for v in (x or [])], float)


def _center(v: np.ndarray) -> np.ndarray:
    """Each signal less its own 40 bins' mean (the shape only) — v [..., 320]."""
    a = v.reshape(*v.shape[:-1], S, v.shape[-1] // S)
    return (a - a.mean(-1, keepdims=True)).reshape(v.shape)


def _unit(v: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return np.where(n > 0, v / np.where(n > 0, n, 1), 0.0)


def _r(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Correlation over the 320 bins whole (each centred per signal) — rows of a against b (one shape or rows)."""
    return (_unit(_center(a)) * _unit(_center(b))).sum(-1)


def _norm(v: np.ndarray) -> np.ndarray:
    return np.linalg.norm(_center(v), axis=-1)


def _dist(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """µm: √mean((a − b)²) over the 320 bins — not centred (field_similar D line)."""
    return np.sqrt(((a - b) ** 2).mean(-1))


def reduce(h: dict) -> dict:
    """A kept roll → every bar's row (order · uid · label · status · n_layers · t0 · gap · why left out) and the usable bars'
    shapes x_b [n × 320] (field_similar.reduce_roll's rule: `f` · no `skip` · trace [8 × 40] · D [8] · all finite)."""
    rows, X, use = [], [], []
    for i, b in enumerate(h.get("bars") or []):
        f, why = b.get("f"), b.get("skip")
        row = {"i": i, "uid": str(b.get("uid")), "label": str(b.get("label") or ""), "status": str(b.get("status") or ""),
               "n_layers": b.get("n_layers") or (f or {}).get("n_layers"), "t0": b.get("t0"), "gap": b.get("gap_before_min"), "why": why or None}
        if f and not why:
            tr, d = _num(f.get("trace")), _num(f.get("D"))
            if tr.shape == (S, BINS) and d.shape == (S,):
                rel = tr - d[:, None]
                if np.isfinite(rel).all():
                    X.append(rel.reshape(-1).astype(np.float32))
                    use.append(i)
                else:
                    row["why"] = "값 없음"
            else:
                row["why"] = "모양 없음"
        elif not f and not why:
            row["why"] = "모양 없음"
        rows.append(row)
    return {"roll": str(h.get("roll")), "eq": str(h.get("equip_id")), "model": str(h.get("product")), "rows": rows,
            "X": np.asarray(X, np.float32).reshape(-1, S * BINS), "use": use}


def build(rolls: list[dict], gap_minutes: float) -> dict:
    """One equipment × model's base from its reduced rolls (time order): the shapes and every bar's numbers."""
    rolls = [r for r in rolls]
    allX = np.concatenate([r["X"] for r in rolls]).astype(float) if rolls else np.zeros((0, S * BINS))
    n_all = len(allX)
    out: dict = {"version": BASE_VERSION, "n_rolls": len(rolls), "n_bars": n_all, "rolls": [], "bars": []}
    nl = [row["n_layers"] for r in rolls for k, row in enumerate(r["rows"]) if row["i"] in r["use"] and row["n_layers"]]
    med_layers = float(np.median(nl)) if nl else None
    pe = None
    if n_all >= MIN_EP_BARS:
        pe = _quiet(np.median, allX, axis=0)
        rep = _r(allX, pe)
        out.update(P_ep=np.round(pe, 4).tolist(), band=[np.round(_quiet(np.quantile, allX, q, axis=0), 4).tolist() for q in (0.25, 0.75)],
                   agree=round(100.0 * float((rep >= AGREE_R).mean()), 3), near=round(float(rep.max()), 4))
        d_ep = _dist(allX, pe)
        m_ep = float(np.median(d_ep))
        size_pe = float(_norm(pe))
    at = 0
    for ri, r in enumerate(rolls):
        X = r["X"].astype(float)
        n = len(X)
        roll = {"roll": r["roll"], "n": n, "n_rows": len(r["rows"])}
        pr = None
        if n >= MIN_ROLL_BARS:
            pr = _quiet(np.median, X, axis=0)
            roll["P_roll"] = np.round(pr, 4).tolist()
            if pe is not None and n_all - n >= MIN_EP_BARS:  # (q: the roll against the common shape without it — §2-3)
                rest = np.concatenate([rolls[j]["X"] for j in range(len(rolls)) if j != ri]).astype(float)
                roll["q"] = round(float(_r(pr, _quiet(np.median, rest, axis=0))), 4)
        out["rolls"].append(roll)
        if pr is not None:
            d_roll = _dist(X, pr)
            m_roll = float(np.median(d_roll))
            if n < LOO_BARS:  # (a bar against the others' median — its own pulls the median toward it)
                r_roll = np.array([_r(X[k], _quiet(np.median, np.delete(X, k, axis=0), axis=0)) for k in range(n)]) if n > 1 else np.full(n, np.nan)
            else:
                r_roll = _r(X, pr)
            size_roll = _norm(X) / max(float(_norm(pr)), 1e-12)
        prev_short = False
        for k, row in enumerate(r["rows"]):
            u = row["i"] in r["use"]
            j = r["use"].index(row["i"]) if u else None
            restart = k == 0 or (row["gap"] is not None and row["gap"] >= gap_minutes) or prev_short
            prev_short = row["why"] == "층 수 부족"
            b = {"uid": row["uid"], "roll": r["roll"], "order": k, "label": row["label"], "t0": row["t0"], "status": row["status"],
                 "n_layers": row["n_layers"], "gap": row["gap"], "why": row["why"], "restart": bool(restart),
                 "layers_off": bool(med_layers and row["n_layers"] and abs(row["n_layers"] - med_layers) > LAYERS_TOL * med_layers)}
            if u:
                x = X[j]
                if pr is not None:
                    b.update(r_roll=round(float(r_roll[j]), 3) if np.isfinite(r_roll[j]) else None, s_roll=round(float(d_roll[j] / m_roll), 3) if m_roll > 0 else None,
                             size_roll=round(float(size_roll[j]), 3))
                if pe is not None:
                    b.update(r_ep=round(float(_r(x, pe)), 3), s_ep=round(float(d_ep[at + j] / m_ep), 3) if m_ep > 0 else None,
                             size_ep=round(float(_norm(x) / max(size_pe, 1e-12)), 3))
            out["bars"].append(b)
        at += n
    return out


def _major(bars: list[dict]) -> str | None:
    st = [b["status"] for b in bars if b.get("why") is None and b.get("status")]
    return max(set(st), key=st.count) if st else None


def _cand(b: dict, major: str | None, ok_roll, excluded: set, ep: bool) -> bool:
    if b.get("why") is not None or b["restart"] or b["layers_off"] or b["uid"] in excluded or not ok_roll(b["roll"]):
        return False
    if major is not None and b["status"] != major:
        return False
    s_r, s_e = b.get("s_roll"), b.get("s_ep")
    if s_r is None or s_r >= S_MAX:
        return False
    if ep:
        sz = b.get("size_ep")
        return s_e is not None and s_e < S_MAX and sz is not None and SIZE_LO <= sz <= SIZE_HI
    sz = b.get("size_roll")
    return sz is not None and SIZE_LO <= sz <= SIZE_HI


def _pick(c: list[dict], key: str) -> dict | None:
    c = [b for b in c if b.get(key) is not None]
    if not c:
        return None
    return max(c, key=lambda b: (b[key], str(b.get("t0") or "")))


def rep(base: dict | None, rolls_in: set[str] | None = None, excluded: set[str] | None = None) -> dict:
    """Pick from the base's table (no reckoning): the equipment × model's representative bar · its most different bar ·
    ★ the representative roll · the most different roll (◆ at 2 × the usual or more · ◇ under) · per roll its own.
    rolls_in: the rolls inside the explorer's filter (the candidates only — the common shape is the data set's whole)."""
    if not base:
        return {"why": "missing"}
    ex = excluded or set()
    ok_roll = (lambda r: r in rolls_in) if rolls_in is not None else (lambda r: True)
    bars = base["bars"]
    out: dict = {"n_rolls": base["n_rolls"], "n_bars": base["n_bars"], "agree": base.get("agree"), "rolls": {}}
    major = _major(bars)
    if base["n_bars"] < MIN_EP_BARS or base.get("P_ep") is None:
        out["why"] = "few"
    elif (base.get("agree") or 0) < AGREE_MIN:
        out["why"] = "split"
    else:
        cand = [b for b in bars if _cand(b, major, ok_roll, ex, True)]
        p = _pick(cand, "r_ep")
        if p is None or p["r_ep"] < NONE_R:
            out["why"] = "none"
        else:
            out["why"] = None
            out["bar"] = {"uid": p["uid"], "roll": p["roll"], "label": p["label"], "r": p["r_ep"], "size": p.get("size_ep"), "n_cand": len(cand), "weak": p["r_ep"] < WEAK_R}
        far = [b for b in bars if b.get("s_ep") is not None and ok_roll(b["roll"])]
        if far:
            f = max(far, key=lambda b: b["s_ep"])
            out["far"] = {"uid": f["uid"], "roll": f["roll"], "label": f["label"], "s": f["s_ep"]}
    # ★ ◆ ◇ — the rolls with q (five bars · the rest twenty) inside the filter
    qs = [r for r in base["rolls"] if r.get("q") is not None and ok_roll(r["roll"])]
    if len(qs) >= MIN_RANK_ROLLS:
        last = {b["roll"]: str(b.get("t0") or "") for b in bars}
        star = max(qs, key=lambda r: (r["q"], last.get(r["roll"], "")))
        low = min(qs, key=lambda r: r["q"])
        med = float(np.median([1 - r["q"] for r in qs]))
        times = (1 - low["q"]) / med if med > 0 else None
        out["star"] = {"roll": star["roll"], "q": star["q"]}
        out["diff"] = {"roll": low["roll"], "q": low["q"], "times": round(times, 2) if times is not None else None,
                       "mark": "◆" if times is not None and times >= S_MAX else "◇"}
    else:
        out["rank_why"] = f"롤 {len(qs)}개 — {MIN_RANK_ROLLS}개부터"
    for r in base["rolls"]:
        mine = [b for b in bars if b["roll"] == r["roll"]]
        o: dict = {"q": r.get("q"), "n": r["n"]}
        if r.get("P_roll") is None:
            o["why"] = "few"
        else:
            maj = _major(mine)
            c = [b for b in mine if _cand(b, maj, lambda _r: True, ex, False)]
            p = _pick(c, "r_roll")
            if p is None or p["r_roll"] < NONE_R:
                o["why"] = "none"
            else:
                o["bar"] = {"uid": p["uid"], "label": p["label"], "r": p["r_roll"], "n_cand": len(c), "weak": p["r_roll"] < WEAK_R}
            f = [b for b in mine if b.get("s_roll") is not None]
            if f:
                g = max(f, key=lambda b: b["s_roll"])
                o["far"] = {"uid": g["uid"], "label": g["label"], "s": g["s_roll"]}
        out["rolls"][r["roll"]] = o
    return out
