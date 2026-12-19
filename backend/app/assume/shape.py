"""rc7 만약 보기 M1 ⑦ (걸음 0 M1 §2-3): one bar now and under M1 — the shape indices, the eight modes of the roll files' signals,
the grade · margin · first drop and the deciding camera. 180° leaves the grade and margin as they are (the rates see the size of a
move only) — what changes is the shape: this is where it is seen.

Only the public steps, in the load's own order (no barshape line copied):
  shape   pipeline.datum_view(layers, d_all′, …) — d_all = the stored cleaned Datum displacements; the camera's column turned back
          about its Datum (its Datum is 0 there — the turn's centre does not move, as m1_apply's)
  modes   rolltrend.features.bar_features → rolltrend.modes.modes (the four corners — the roll files' own path)
  grade   assume.judge.judge(x, m1_apply(x, …)) — the 만약 보기 rows' own judge
"""

from __future__ import annotations

import numpy as np

from .judge import judge
from .transforms import LeftOut, col, m1_apply, turn_back

# (the shape indices shown — the cards' names; the rest stay in the answer's 'all')
SHOW = ("tilt_x_um_per_layer", "tilt_y_um_per_layer", "bow_um", "twist_um_per_100", "zigzag_um_per_100", "scale_profile_um", "envelope_rms_um")
CORNERS = ("TL", "BL", "TR", "BR")  # FP1 (−,+) · FP2 (−,−) · FP3 (+,+) · FP4 (+,−) — heavy's order


def _num(v) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if np.isfinite(f) else None


def _modes(c: dict, name: str | None, turn: int | None) -> dict | None:
    """The eight modes of D · g · E of the four corners (heavy's path) — `name` turned back by `turn` when given."""
    from ..rolltrend.features import bar_features
    from ..rolltrend.modes import MODES, modes
    on = [i for i, off in enumerate(c["off"]) if not off]
    use = [next((i for i in on if c["corner"][i] == k), None) for k in CORNERS]
    if any(i is None for i in use):
        return None
    d = np.asarray(c["d"], float)[:, use].copy()
    if name is not None and turn and name in [c["channels"][i] for i in use]:
        j = [c["channels"][i] for i in use].index(name)
        d[:, j] = turn_back(d[:, j], turn)  # (Datum-relative: the turn's centre is 0 · the Datum itself stays)
    xy = np.asarray([c["design_xy"][i] for i in use], float)
    xi, eta = np.sign(xy[:, 0]), np.sign(xy[:, 1])
    f = bar_features(c["layer_idx"], c["odd"], d, np.asarray(c["datum_odd"])[use], np.asarray(c["datum_even"])[use])
    out = {}
    for sig in ("D", "g", "E"):
        x = np.asarray(f[sig], float)
        m = modes(x[:4], x[4:], xi, eta)
        out[sig] = {k: _num(m[k]) for k in MODES}
    return out


def _deciding(j: dict, points: list[str]) -> str | None:
    """The camera whose rate is the worst at the last layer with a margin (the bar's grade is decided there)."""
    lp, wp = np.asarray(j["lp"], float), np.asarray(j["wp"], float)
    with np.errstate(all="ignore"):
        r = np.fmin(lp, wp)
    rows = np.where(np.isfinite(r).any(axis=1))[0]
    if not len(rows):
        return None
    last = r[rows[-1]]
    return points[int(np.nanargmin(last))] if np.isfinite(last).any() else None


def _deciding_rates(j: dict, points: list[str]) -> dict[str, float] | None:
    """The cameras' rates (min of L · W, %) at that same last layer — the numbers `_deciding` chose from (a tie is two equal ones:
    the mirror scene X34 · rc10 S8-27d ①)."""
    lp, wp = np.asarray(j["lp"], float), np.asarray(j["wp"], float)
    with np.errstate(all="ignore"):
        r = np.fmin(lp, wp)
    rows = np.where(np.isfinite(r).any(axis=1))[0]
    if not len(rows):
        return None
    last = r[rows[-1]]
    return {points[i]: round(float(v), 4) for i, v in enumerate(last) if i < len(points) and np.isfinite(v)}


def _cause(x: dict, r: dict, params: dict) -> dict | None:
    """The factor waterfall at the deciding layer (barshape.cause.analyze — the cause windows' own) on these displacements and rates:
    the deciding layer · camera · axis and the factors by their part (µm toward the limit), largest first."""
    from barshape import cause
    try:
        a = cause.analyze(x["z"], x["odd"], np.asarray(r["d"], float), np.asarray(r["lp"], float), np.asarray(r["wp"], float), x["L"], x["W"], x["A"], x["B"], x["C"],
                          x["variant"], params, x["xi"], db_grade=None, points=x["points"])
    except Exception:  # noqa: BLE001 — the waterfall is a support: the rest of ⑦ stands without it
        return None
    if a.get("status") != "ok":
        return {"status": a.get("status")}
    fs = sorted(({"key": f["key"], "group": f.get("group"), "um": _num(f.get("contrib_um"))} for f in a.get("factors", [])), key=lambda f: -(f["um"] or 0.0))
    dec = a["decisive"]
    ln = x.get("L") if dec.get("lw") == "L" else x.get("W") if dec.get("lw") == "W" else None
    ln = float(np.nanmax(np.asarray(ln, float))) if ln is not None and np.size(ln) and np.isfinite(np.asarray(ln, float)).any() else None
    return {"status": "ok", "layer": a.get("layer"), "camera": dec.get("point"), "axis": dec.get("axis"), "lw": dec.get("lw"),
            "main": a.get("main_factor"), "factors": fs,  # (S8-20 G8-1: every factor — the ones that give margin back too: the bars' sum = 100 − margin)
            "len_um": None if ln is None or ln <= 0 else round(ln, 3)}  # (걸음 0 판 8 §4: the deciding line's design length — %p = 100 × µm ÷ L)


def bar_m1(uid: str, cam: int, turn: int, key: str) -> dict | None:
    """{uid, cam, turn, now, after, changed} · {left: why} (a camera off · no Datum) · None: no such bar's rows."""
    from barshape import pipeline

    from .. import store as S
    x = S.cause_inputs(uid, key)
    if x is None:
        return None
    if not 0 <= int(cam) <= 3:
        raise ValueError("카메라는 FP1 ~ FP4(0 ~ 3)")
    name = f"FP{int(cam) + 1}"
    try:
        a1 = m1_apply(x, np.asarray(x["actual"], float), col(x, cam), int(turn))
    except LeftOut as e:
        return {"uid": uid, "cam": name, "turn": int(turn), "left": str(e)}
    jd = judge(x, a1)
    base = S.bar_layers(uid, "datum", None, key)
    g = S.bar_geometry(uid)
    d_all = base.get("d_all")
    sides = {}
    for side, turned in (("now", None), ("after", int(turn))):
        shape = None
        if d_all is not None and name in g["chans"]:
            d = np.array(d_all, dtype=float, copy=True)
            if turned:
                j = g["chans"].index(name)
                d[:, j] = turn_back(d[:, j], turned)
            _, _, params, feats = pipeline.datum_view(np.asarray(S.store.layers[uid]["layer_idx"]), d, base["odd"], g["nom"], g["P"], g["corner_cols"], pipeline.DATUM_N)
            shape = {k: _num(feats.get(k)) for k in SHOW}
        else:
            params = x["params"]
        cams = S.bar_cams(uid, None, key, False)
        r = jd["_now"] if side == "now" else jd["_after"]
        sides[side] = {"shape": shape, "modes": _modes(cams, name, turned) if cams else None, "cause": _cause(x, r, params),
                       "grade": jd["grade0" if side == "now" else "grade1"], "margin": _num(jd["margin0" if side == "now" else "margin1"]),
                       "drop": jd["drop0" if side == "now" else "drop1"], "deciding": _deciding(r, x["points"]), "deciding_rates": _deciding_rates(r, x["points"])}
    # (S7-190b ① 판 8 'bar 의 형상 — 지금 → 가정': each value's place among the data set's clean bars — app/barnorm's own population
    #  and percentile, nothing counted anew; the screen draws the biggest one's glyph on each side)
    try:
        from .. import barnorm
        bf = S.store.bf
        cx = barnorm.Ctx(bf, barnorm.cached_table(S.store.registry.path(S.store.data.info["id"]), bf))
        row = bf[bf["uid"] == uid].iloc[-1] if (bf["uid"] == uid).any() else None
        for side in ("now", "after"):
            pct = {}
            for k, v in (sides[side]["shape"] or {}).items():
                if side == "now" and row is not None and k in row.index and row[k] is not None and np.isfinite(float(row[k])):
                    v = float(row[k])  # (now = the stored value — exactly barnorm's; the recomputed one differs in the 6th digit and moves ties)
                arr = cx.cols.get(k)  # (not `col` — the transforms' own name in this function)
                if v is None or arr is None or not arr.size:
                    continue
                pct[k] = round(float((np.searchsorted(arr, v, "left") + np.searchsorted(arr, v, "right")) / 2 / arr.size * 100), 1)
            sides[side]["pct"] = pct
    except Exception:  # noqa: BLE001 — no glyphs then (the numbers stay)
        pass
    ch = [k for k in SHOW if (sides["now"]["shape"] or {}).get(k) is not None and (sides["after"]["shape"] or {}).get(k) is not None
          and abs(sides["now"]["shape"][k] - sides["after"]["shape"][k]) > 1e-9]
    r2 = lambda m: [None if not np.isfinite(v) else round(float(v), 2) for v in np.asarray(m, float)]  # noqa: E731
    def lim1(v) -> float | None:  # (the bar's limits are per-layer columns (grade_a …) — one value: their middle)
        a_ = np.asarray(v, float) if v is not None else np.array([])
        return round(float(np.nanmedian(a_)), 2) if a_.size and np.isfinite(a_).any() else None
    lim = {k: lim1(x.get(k)) for k in ("A", "B", "C")}
    return {"uid": uid, "cam": name, "turn": int(turn), "now": sides["now"], "after": sides["after"], "changed": ch,
            "grade_changed": bool(jd["changed"]),
            # (걸음 0 판 8 §2: the margin line — per layer now · assumed (judge.rejudge's own) · the bar's A · B · C limits)
            "margin_line": {"z": [int(v) for v in np.asarray(x["z"])], "now": r2(jd["_now"]["margin"]), "after": r2(jd["_after"]["margin"]), "limits": lim}}


def bar_m1_d(uid: str, cam: int, turn: int, key: str) -> dict | None:
    """3D [지금 | 가정] (NOTE_1205 §4-2 · S7-173a): the bar's corner displacements (the 3D's plan — LayerSeries.d) with camera `cam`
    turned back by `turn` — the same steps as `bar_m1`'s shape (pipeline.datum_view on the turned channel). {uid, cam, turn, after:
    {column: [per layer]}} · {left: why} (the camera has no displacements · not in this bar) · None: no rows."""
    from barshape import pipeline

    from .. import store as S
    if not 0 <= int(cam) <= 3:
        raise ValueError("카메라는 FP1 ~ FP4(0 ~ 3)")
    if uid not in S.store.layers:
        return None
    name = f"FP{int(cam) + 1}"
    base = S.bar_layers(uid, "datum", None, key)
    g = S.bar_geometry(uid)
    d_all = base.get("d_all")
    if d_all is None or name not in g["chans"]:
        return {"uid": uid, "cam": name, "turn": int(turn), "left": "이 bar 에는 그 카메라의 층 값이 없음"}
    d = np.array(d_all, dtype=float, copy=True)
    j = g["chans"].index(name)
    d[:, j] = turn_back(d[:, j], int(turn))
    _, d2, _, _ = pipeline.datum_view(np.asarray(S.store.layers[uid]["layer_idx"]), d, base["odd"], g["nom"], g["P"], g["corner_cols"], pipeline.DATUM_N)
    flat = np.asarray(d2, float).reshape(-1, 8)
    return {"uid": uid, "cam": name, "turn": int(turn),
            "after": {c: [None if not np.isfinite(v) else round(float(v), 4) for v in flat[:, i]] for i, c in enumerate(pipeline.L_COLUMNS)}}


TT = ("twist_um_per_100", "tilt_x_um_per_layer", "tilt_y_um_per_layer")


def m1_twist(uid: str, steps: list[dict], roll: str | None, key: str) -> dict:
    """걸음 0 판 8 §3 — the twist · tilt indices of a bar now (the stored values) and under the scenario's M1 steps (each M1 in
    its span turns its camera back in the Datum view — the same as bar_m1's 'after' shape; 15.7 ms / bar on the big copy).
    → {twist0, twist1, tilt0, tilt1} (tilt = the larger of |X| · |Y| per layer) · {} when the bar's Datum view is not there."""
    from barshape import pipeline

    from .. import store as S
    try:
        base = S.bar_layers(uid, "datum", None, key)
        g = S.bar_geometry(uid)
        d_all = base.get("d_all")
        bf = S.store.bf
        row = bf[bf["uid"] == uid]
        if d_all is None or row.empty:
            return {}
        row = row.iloc[-1]
        d = np.array(d_all, dtype=float, copy=True)
        for a in steps:
            if a.get("rolls") and str(roll) not in {str(r) for r in a["rolls"]}:
                continue
            name = f"FP{int(a['cam']) + 1}"
            if name in g["chans"]:
                j = g["chans"].index(name)
                d[:, j] = turn_back(d[:, j], int(a["turn"]))
        _, _, _, feats = pipeline.datum_view(np.asarray(S.store.layers[uid]["layer_idx"]), d, base["odd"], g["nom"], g["P"], g["corner_cols"], pipeline.DATUM_N)
        now = {k: _num(row.get(k)) for k in TT}
        aft = {k: _num(feats.get(k)) for k in TT}
        tilt = lambda v: None if v["tilt_x_um_per_layer"] is None or v["tilt_y_um_per_layer"] is None else round(max(abs(v["tilt_x_um_per_layer"]), abs(v["tilt_y_um_per_layer"])), 4)  # noqa: E731
        r4 = lambda v: None if v is None else round(v, 4)  # noqa: E731
        return {"twist0": r4(now["twist_um_per_100"]), "twist1": r4(aft["twist_um_per_100"]), "tilt0": tilt(now), "tilt1": tilt(aft)}
    except Exception:  # noqa: BLE001 — a bar whose view cannot be made: no indices (the grades stay)
        return {}
