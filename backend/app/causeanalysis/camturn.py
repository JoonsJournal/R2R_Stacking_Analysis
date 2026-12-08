"""U-196 (걸음 0 S7_rc6_카메라_회전 · 사용자 12/7): a camera's direction is judged as an installation — turned 90 · 180 · 270°
moves *both* axes; one axis alone opposite (or the axes swapped) cannot come from a turn (a mirror setting or another
problem). Read from the roll trend files only (each bar's growth E and the start values' step ΔD — as the camera relation
always was); no layer read · barshape's public leave_one_out only.

  moves      M [n × 4 × 2] — per move, per camera, (x, y)
  reference  r(c) — what camera c would have seen were it right: the sheet's fit (shift · turn · even stretch) on the other
             three, read at c's design place (leave_one_out — linear, so it holds for moves). No design place: the others'
             median per axis (said).
  scores     four cross sums S_xx · S_yy · S_xy · S_yx fix the eight hypotheses (pairs differ by the sign only)
  readable   per axis, as the camera relation's rule (the reference's move RMS ≥ ½ the smallest effect and ≥ read_k ÷ R ×
             that camera's layer jitter); both readable and not moving together → the eight told apart; one axis → four
             groups only (said so — never 'turned', never 'one axis opposite')
  time       an installation lasts: a state read on two rolls or more in a row is a stretch; one roll between two equal
             stretches is a stray reading; K = the stretches' changes — K ≥ 3 is no installation
"""
from __future__ import annotations

import numpy as np
from barshape import decompose

from ..rolltrend.features import SIGMA_R

CAM_TURN = True  # (switch — off: the camera relation as before, per axis)
HYP = ("ok", "r180", "r90", "r270", "mirror_x", "mirror_y", "swap", "swap_neg")
TURN = {"r90": 90, "r180": 180, "r270": 270}
MIRROR = ("mirror_x", "mirror_y", "swap", "swap_neg")
# one axis readable: the four groups that can be told apart (the readable axis · the group → the hypotheses in it)
GROUPS = {0: {"ok": ("ok", "mirror_y"), "x_opp": ("r180", "mirror_x"), "g90": ("r90", "swap_neg"), "g270": ("r270", "swap")},
          1: {"ok": ("ok", "mirror_x"), "y_opp": ("r180", "mirror_y"), "g90": ("r90", "swap"), "g270": ("r270", "swap_neg")}}
BOOT, SEED = 200, 7


def design_places(feat: dict) -> np.ndarray | None:
    """The four cameras' design places from the roll file (its corner signs · lever arms — heavy.py's channel order)."""
    xi, eta, a, b = feat.get("xi"), feat.get("eta"), feat.get("a"), feat.get("b")
    if not xi or not eta or a is None or b is None or len(xi) != 4 or len(eta) != 4:
        return None
    P = np.array([[float(x) * float(a), float(y) * float(b)] for x, y in zip(xi, eta, strict=True)])
    return P if np.isfinite(P).all() and np.linalg.matrix_rank(P - P.mean(axis=0)) == 2 else None


def moves(bars: list[dict], arr) -> np.ndarray | None:
    """[n × 4 × 2]: each bar's growth E and the start values' step from bar to bar (X four · Y four in the files)."""
    if len(bars) < 3:
        return None
    E, D = arr(bars, "E"), arr(bars, "D")
    m = np.concatenate([E, np.diff(D, axis=0)], axis=0)
    M = np.stack([m[:, :4], m[:, 4:8]], axis=2)
    keep = np.isfinite(M).all(axis=(1, 2))
    return M[keep] if keep.sum() >= 5 else None


def flow(bars: list[dict]) -> np.ndarray | None:
    """검토 S7-140 §2: the slow flow — each bar's trace (40 bins · the FP chart's line) joined, each signal less its roll mean
    → [k × 4 × 2]. None when the files have no trace."""
    rows = []
    for b in bars:
        t = (b.get("f") or {}).get("trace")
        if t is None or len(t) < 8:
            continue
        a = np.array([[np.nan if v is None else v for v in s] for s in t[:8]], float)  # [8 × bins]
        rows.append(a.T)
    if not rows:
        return None
    F = np.concatenate(rows, axis=0)
    F = F - np.nanmean(F, axis=0)
    F = np.stack([F[:, :4], F[:, 4:8]], axis=2)
    keep = np.isfinite(F).all(axis=(1, 2))
    return F[keep] if keep.sum() >= 10 else None


TRIPLE = 0.5  # (검토 S7-144: the three without one camera clearly agree — their misfit under half of any other three's)


def _clear(m: np.ndarray, r: np.ndarray) -> bool:
    """Clearly another installation — another hypothesis ≥ 0.5 and ≥ 'ok' + 0.2 (not merely a camera the fit explains poorly)."""
    sc = scores(m, r)
    alt = max((v for h, v in sc.items() if h != "ok" and np.isfinite(v)), default=float("nan"))
    return bool(np.isfinite(alt) and alt >= 0.5 and alt >= (sc["ok"] if np.isfinite(sc["ok"]) else -1) + 0.2)


def _fit_two(M: np.ndarray, P: np.ndarray, c: int, s: int) -> np.ndarray:
    """Camera c's reference from the two cameras that are neither c nor s (two points fix shift · turn · even stretch)."""
    two = [i for i in range(4) if i not in (c, s)]
    rows = lambda p: np.array([[1, 0, p[0], -p[1]], [0, 1, p[1], p[0]]], float)  # noqa: E731
    A = np.vstack([rows(P[i]) for i in two])
    theta = M[:, two, :].reshape(len(M), 4) @ np.linalg.inv(A).T
    return theta @ rows(P[c]).T


def reference(M: np.ndarray, P: np.ndarray | None, bad: set | None = None, min_rms: float = 0.0, can=None) -> np.ndarray:
    """r [n × 4 × 2]: the sheet fitted on the other three, read at each camera's place — else the others' median.
    `can(c, R)` — camera c can be judged against reference R (the roll state's own gates: readable · not moving together);
    only such cameras count as 'clearly another installation' for the two-camera rule."""
    if P is not None:
        loo = decompose.leave_one_out(M, 1.0, 1.0, P)
        R = loo["pred"]
        # (밤 12/8: only cameras whose moves can be read — in the noise 'ok' is low for all)
        rd = [float(np.sqrt((R[:, c] ** 2).mean(axis=0)).max()) >= min_rms for c in range(4)]
        judged = can or (lambda c, Rx: rd[c])
        # (검토 S7-144: one off camera bends the fit of every other camera. The one set apart is the camera whose other three
        #  agree best with each other — when clearly so (under half of any other three) and readable; each other camera's
        #  reference then comes from the two that are neither it nor that one, so no camera's own values enter its reference.
        #  The old rule (replace the lowest 'ok') could pick the neighbour of a 90° camera — 'ok' of a 90° camera is 0 and a
        #  neighbour bent by it can fall below — and mix the turned camera's values into its own reference.)
        inner = np.sqrt((loo["inner"] ** 2).mean(axis=0))
        s = int(np.argmin(inner))
        rest = min(float(inner[i]) for i in range(4) if i != s)
        if rd[s] and inner[s] <= TRIPLE * rest:
            R2 = R.copy()
            for c in range(4):
                if c != s:
                    R2[:, c] = _fit_two(M, P, c, s)
            # (검토 S7-139: a second camera clearly another installation — two are off: both 'unsure', the right two plain)
            more = [c for c in range(4) if c != s and rd[c] and judged(c, R2) and _clear(M[:, c], R2[:, c])]
            if more and bad is not None:
                bad.update({s, *more})
            return R2
        # (no three agree: two or more cameras clearly another installation — no reference stands for them)
        # (field 12/8: a camera the roll state would call 'unread' or 'together' is no installation either way — not counted)
        cl = [c for c in range(4) if rd[c] and judged(c, R) and _clear(M[:, c], R[:, c])]
        if len(cl) >= 2 and bad is not None:
            bad.update(cl)
        return R
    r = np.empty_like(M)
    for c in range(4):
        r[:, c] = np.median(np.delete(M, c, axis=1), axis=1)
    return r


def _cross(m: np.ndarray, r: np.ndarray) -> tuple[float, float, float, float, float]:
    sxx, syy = float((m[:, 0] * r[:, 0]).sum()), float((m[:, 1] * r[:, 1]).sum())
    sxy, syx = float((m[:, 0] * r[:, 1]).sum()), float((m[:, 1] * r[:, 0]).sum())
    n = float(np.sqrt((m ** 2).sum() * (r ** 2).sum()))
    return sxx, syy, sxy, syx, n


def scores(m: np.ndarray, r: np.ndarray) -> dict[str, float]:
    """The eight hypotheses' scores (−1 … 1) — a camera's moves m [k × 2] against its reference r [k × 2]."""
    sxx, syy, sxy, syx, n = _cross(m, r)
    if n <= 0:
        return {h: float("nan") for h in HYP}
    ok, t90, mx, sw = (sxx + syy) / n, (sxy - syx) / n, (-sxx + syy) / n, (sxy + syx) / n
    return {"ok": ok, "r180": -ok, "r90": t90, "r270": -t90, "mirror_x": mx, "mirror_y": -mx, "swap": sw, "swap_neg": -sw}


def group_scores(m: np.ndarray, r: np.ndarray, ax: int) -> dict[str, float]:
    """One axis readable (ax): the four groups' scores from that axis of the reference only."""
    ra = r[:, ax]
    own, cross = m[:, ax], m[:, 1 - ax]
    n_own, n_cross = float(np.sqrt((own ** 2).sum() * (ra ** 2).sum())), float(np.sqrt((cross ** 2).sum() * (ra ** 2).sum()))
    g_ok = float((own * ra).sum()) / n_own if n_own > 0 else float("nan")
    g_c = float((cross * ra).sum()) / n_cross if n_cross > 0 else float("nan")
    # (90°: (x, y) = (ry, −rx) — X readable: m_y = −r_x · Y readable: m_x = r_y; 270° the other sign)
    g90 = -g_c if ax == 0 else g_c
    opp = "x_opp" if ax == 0 else "y_opp"
    return {"ok": g_ok, opp: -g_ok, "g90": g90, "g270": -g90}


def _se(m: np.ndarray, r: np.ndarray, pick: str, fn) -> float:
    rng = np.random.default_rng(SEED)
    k = len(m)
    v = [fn(m[i], r[i])[pick] for i in (rng.integers(0, k, k) for _ in range(BOOT))]
    v = np.asarray(v, float)
    v = v[np.isfinite(v)]
    return float(v.std()) if len(v) > 2 else float("inf")


def roll_state(M: np.ndarray, R: np.ndarray, jit: np.ndarray, c: int, s: dict, cam: dict) -> dict:
    """One roll · one camera → {state, best, second, score, se, axes} — state: one of HYP · 'unsure' · 'together' ·
    'unread' · 'axis:<group>' (one axis readable)."""
    m, r = M[:, c], R[:, c]
    rms = np.sqrt((r ** 2).mean(axis=0))
    read_k = cam.get("read_k", 1.0) / SIGMA_R
    j = [float(jit[ax * 4 + c]) if jit is not None and np.isfinite(jit[ax * 4 + c]) else np.inf for ax in range(2)]
    ok_ax = [bool(rms[ax] >= 0.5 * s["min_effect_um"] and rms[ax] >= read_k * j[ax]) for ax in range(2)]
    c_min, gap, k_se = cam.get("turn_min", 0.5), cam.get("turn_gap", 0.2), cam.get("flip_se", 2.0)
    if not any(ok_ax):
        return {"state": "unread", "axes": ok_ax}
    if all(ok_ax):
        with np.errstate(invalid="ignore", divide="ignore"):
            rho = float(np.corrcoef(r[:, 0], r[:, 1])[0, 1])
        if np.isfinite(rho) and abs(rho) >= cam.get("turn_together", 0.8):
            return {"state": "together", "axes": ok_ax, "rho": round(rho, 2)}
        sc = scores(m, r)
        fn = scores
    else:
        ax = 0 if ok_ax[0] else 1
        sc = group_scores(m, r, ax)
        fn = lambda a, b: group_scores(a, b, ax)  # noqa: E731
    order = sorted(((v, h) for h, v in sc.items() if np.isfinite(v)), reverse=True)
    if not order:
        return {"state": "unread", "axes": ok_ax}
    (best, h1), (second, h2) = order[0], order[1] if len(order) > 1 else (float("-inf"), "")
    se = _se(m, r, h1, fn)
    sure = best - k_se * se >= c_min and best - second >= gap
    out = {"best": h1, "score": round(best, 3), "second": h2, "score2": round(second, 3), "se": round(se, 3), "axes": ok_ax,
           "scores": {h: round(v, 3) for h, v in sc.items() if np.isfinite(v)}}
    if h1 == "ok":
        return {**out, "state": "ok"}
    if not sure:
        return {**out, "state": "unsure"}
    return {**out, "state": h1 if all(ok_ax) else f"axis:{h1}"}


def with_flow(st: dict, F: np.ndarray | None, RF: np.ndarray | None, c: int, s: dict) -> dict:
    """검토 S7-140 §2 'the flow says the same': a turn or mirror read from the moves stands only if the slow flow's best is the
    same with ≥ 0.5 · the flow clearly 'ok' (≥ 0.5) → unsure ('the moves and the flow differ') · the flow unreadable → kept,
    said, and its stretch needs 3 rolls."""
    h = st.get("state", "")
    if F is None or RF is None:
        return {**st, "flow_unread": True} if h in TURN or h in MIRROR else st
    rms = np.sqrt((RF[:, c] ** 2).mean(axis=0))
    readable = bool((rms >= 0.5 * s["min_effect_um"]).any())
    fs = scores(F[:, c], RF[:, c])
    fbest = max((v, k) for k, v in fs.items() if np.isfinite(v))[1] if any(np.isfinite(list(fs.values()))) else None
    out = {**st, "flow": {"best": fbest, "score": round(fs.get(fbest, float("nan")), 3) if fbest else None, "ok": round(fs["ok"], 3) if np.isfinite(fs["ok"]) else None}}
    if h not in TURN and h not in MIRROR:
        return out
    if not readable:
        return {**out, "flow_unread": True}
    if fbest == h and fs[h] >= 0.5:
        return out
    return {**out, "state": "unsure", "why": "flow_ok" if fs["ok"] >= 0.5 else "flow_other", "moves": h}


READ = set(HYP) | {f"axis:{g}" for g in ("x_opp", "y_opp", "g90", "g270")}  # (states that make or break a stretch)


def stretches(states: list[str]) -> tuple[list[dict], list[int]]:
    """Rolls in time order → the stretches [{state, rolls [indices]}] and the stray readings (indices). Unread · unsure ·
    together rolls neither make nor break a stretch."""
    idx = [i for i, st in enumerate(states) if st in READ]
    runs: list[list[int]] = []
    for i in idx:
        if runs and states[runs[-1][-1]] == states[i]:
            runs[-1].append(i)
        else:
            runs.append([i])
    stray: list[int] = []
    if len(idx) > 1:  # (one roll alone between two equal runs — a stray reading; a run of one elsewhere is a stray too)
        merged: list[list[int]] = []
        for k, run in enumerate(runs):
            if len(run) == 1:
                stray += run
                continue
            if merged and states[merged[-1][0]] == states[run[0]]:
                merged[-1] += run
            else:
                merged.append(run)
        runs = merged
    return [{"state": states[r[0]], "rolls": r} for r in runs], stray


def med_flow(dd: list[dict]) -> dict | None:
    v = [x["flow"] for x in dd if x.get("flow") and x["flow"].get("score") is not None]
    if not v:
        return None
    return {"best": max({x["best"] for x in v}, key=[x["best"] for x in v].count), "score": round(float(np.median([x["score"] for x in v])), 3),
            "ok": round(float(np.median([x["ok"] for x in v if x["ok"] is not None])), 3) if any(x["ok"] is not None for x in v) else None}


def judge(rolls: list[dict], s: dict, cam: dict, bars_of, arr) -> dict:
    """The equipment's rolls (time order) → per camera: its stretches and what they say —
    {turn [{camera, c, turn, since, until, rolls, one_roll}], mirror [...], only_axis [...], wobble [...], unsure [...],
     per_roll [{roll, cams {name: state}}], names, ref ('fit' | 'median')}."""
    names = (rolls[0]["feat"].get("channels") if rolls else None) or ["FP1", "FP2", "FP3", "FP4"]
    per: list[tuple[str, list[dict]]] = []
    ref_kind = "fit"
    for r in rolls:
        bars = bars_of(r["feat"])
        M = moves(bars, arr)
        if M is None:
            continue
        P = design_places(r["feat"])
        if P is None:
            ref_kind = "median"
        jit = np.nanmedian(arr(bars, "sigma"), axis=0) if bars else None
        bad: set = set()
        can = lambda c, Rx: roll_state(M, Rx, jit, c, s, cam)["state"] not in ("unread", "together")  # noqa: E731
        R = reference(M, P, bad, 0.5 * s["min_effect_um"], can)
        F = flow(bars)
        RF = reference(F, P, set(), 0.5 * s["min_effect_um"]) if F is not None else None
        sts = [{"state": "unsure", "two": True} if c in bad else roll_state(M, R, jit, c, s, cam) for c in range(4)]
        per.append((str(r["roll"]), [with_flow(st, F, RF, c, s) for c, st in enumerate(sts)]))
    out: dict = {"turn": [], "mirror": [], "only_axis": [], "wobble": [], "names": names, "ref": ref_kind,
                 "per_roll": [{"roll": roll, "cams": {names[c]: st[c]["state"] for c in range(4)}} for roll, st in per],
                 "detail": [{"roll": roll, "cams": {names[c]: st[c] for c in range(4)}} for roll, st in per]}
    for c in range(4):
        states = [st[c]["state"] for _, st in per]
        runs, stray = stretches(states)
        if not runs:
            continue
        K = len(runs) - 1
        roll = lambda i: per[i][0]  # noqa: E731
        base = {"camera": names[c], "c": c, "stray": [roll(i) for i in stray], "changes": K}
        if K >= 3:
            out["wobble"].append({**base, "states": [x["state"] for x in runs]})
            continue
        for k, run in enumerate(runs):
            st = run["state"]
            if (st in TURN or st in MIRROR) and len(run["rolls"]) < 3 and any(per[i][1][c].get("flow_unread") for i in run["rolls"]) and len(per) > 1:
                continue  # (§2-4: the flow unreadable — a stretch needs 3 rolls)
            dd = [per[i][1][c] for i in run["rolls"]]
            med = lambda key: round(float(np.median([x[key] for x in dd if key in x])), 3) if any(key in x for x in dd) else None  # noqa: E731
            seconds = [x.get("second") for x in dd if x.get("second")]
            seg = {**base, "state": st, "rolls": [roll(i) for i in run["rolls"]], "since": roll(run["rolls"][0]),
                   "until": roll(runs[k + 1]["rolls"][0]) if k + 1 < len(runs) else None, "one_roll": len(per) == 1,
                   "score": med("score"), "second": max(set(seconds), key=seconds.count) if seconds else None, "score2": med("score2"),  # (the card's value line)
                   "both": all(all(x.get("axes", [False, False])) for x in dd), "of": len(per),
                   "flow": med_flow(dd), "flow_unread": any(x.get("flow_unread") for x in dd)}
            if st in TURN:
                out["turn"].append({**seg, "turn": TURN[st]})
            elif st in MIRROR:
                out["mirror"].append(seg)
            elif st.startswith("axis:") and st != "axis:ok":
                out["only_axis"].append({**seg, "group": st[5:]})
    return out
