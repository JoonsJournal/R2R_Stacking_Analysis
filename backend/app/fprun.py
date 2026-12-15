"""R 롤 FP 연속 차트 (PLAN roll 2장): the FP of every camera × axis of a roll's bars, the bars joined end to end in
stacking order (one column per layer) — the way the site has read a roll. Only the bars of the asked rolls are read
(their equipment's part, PLAN P2); a long run is thinned to `max_points` columns (min / max per column, the moving
average's mean), a zoomed window `x0-x1` asked again at full detail.

  bars      in time order: uid, label, [i0, i1) of the joined axis, NG, restarted, the pause before it (min), layers
            shown, "no such layers" when the stitch range is not in the bar
  series    per camera × axis: the values (actual · raw · rel), the moving average per bar and parity (never across a
            bar), the Datum of each bar (odd, even, ± SD of its layers 1…20), the slope inside each bar (µm/100층) and
            its spread (SD)
  layer_of  per column: the bar (index) and its layer number; `corrected` where the 보정값 differs from the 측정값
            (any camera — RC5 3: the [보정값] button says "측정값과 같음" or "보정 n층", per bar `n_corrected`)
"""

from __future__ import annotations

import json
import re
import warnings

import numpy as np
import pandas as pd

from . import layer_name
from .store import bar_cams, bar_layers, bar_margin, store

PAUSE_MIN = 30.0  # a stop longer than this is marked between bars (⏸ n분)


def _ma(v: np.ndarray, odd: np.ndarray, n: int, by: str = "layers") -> np.ndarray:
    """Centred moving average of one bar, odd and even layers apart; the window shrinks at the bar's ends (≥ 5).
    by = "layers": n counts layers (전체: n layers = about n/2 of each parity); "parity": n counts that parity's own
    layers (RC6 4.3 · 5: 홀수층 view, window 10 = ten odd layers)."""
    out = np.full(len(v), np.nan)
    h = max(2, n // 2)
    for par in (True, False):
        idx = np.flatnonzero((odd == par) & np.isfinite(v))
        x = v[idx]
        if not len(x):
            continue
        c = np.concatenate([[0.0], np.cumsum(x)])
        hh = max(1, h // 2) if by == "layers" else max(1, n // 2)  # same-parity neighbours are two layers apart
        n_x = len(x)
        k = np.arange(n_x)
        a, b = np.maximum(0, k - hh), np.minimum(n_x, k + hh + 1)
        if n_x >= 3:  # at least 3 points near the ends (the window moved inwards)
            short = b - a < 3
            a = np.where(short, np.maximum(0, np.minimum(a, n_x - 3)), a)
            b = np.where(short, np.maximum(b, min(n_x, 3)), b)
        out[idx] = (c[b] - c[a]) / (b - a)
    return out


def _layers_filter(spec: str | None, z: np.ndarray) -> np.ndarray:
    """R8 이어 보기: layers k1-k2, or p1-p2% of the bar's height, or eN = the last N layers of each bar; all when empty."""
    if not spec:
        return np.ones(len(z), bool)
    e = re.fullmatch(r"\s*e(\d+)\s*", spec)
    if e:
        top = float(np.nanmax(z)) if len(z) else 0.0
        return z > top - int(e[1])
    m = re.fullmatch(r"\s*([\d.]+)\s*-\s*([\d.]+)\s*(%?)\s*", spec)
    if not m:
        raise ValueError("layers must be k1-k2, p1-p2% or eN")
    a, b, pct = float(m[1]), float(m[2]), m[3] == "%"
    if pct:
        top = float(np.nanmax(z)) if len(z) else 0.0
        a, b = top * a / 100.0, top * b / 100.0
    return (z >= a) & (z <= b)


def fp_run(eq: str, product: str, rolls: list[str], value: str, ng: bool, layers: str | None, ma: int,
           max_points: int, x0: int | None, x1: int | None, key: str, limits: bool = False, ma_by: str = "layers",
           rows: str = "cams", part: str = "all", dummy: str | None = None) -> dict:
    """The run thinned to max_points columns over the window x0-x1. The joined columns are made once per choice
    (dataset cache) — a zoom or another screen width only cuts them again. RC6 4-2: rows = cams | modes (the eight
    mode rows of the roll-trend analyzer), part = all | repeat | flow (design 9.1)."""
    a = store.memo(("fp-run", eq, product, tuple(rolls), value, ng, layers, ma, ma_by, dummy),
                   lambda: _assemble(eq, product, rolls, value, ng, layers, ma, key, ma_by, dummy))
    if rows != "cams" or part != "all":
        base = a
        a = store.memo(("fp-run-derived", eq, product, tuple(rolls), value, ng, layers, ma, ma_by, rows, part, dummy),
                       lambda: {**base, "series": _derive(base, rows, part, ma, ma_by)})
    lim = store.memo(("fp-run-limits", eq, product, tuple(b["uid"] for b in a["bars"])),
                     lambda: _limits([b["uid"] for b in a["bars"]], key)) if limits else None
    total = a["x"]
    lo, hi = (x0 or 0), (x1 if x1 is not None else total)
    lo, hi = max(0, min(lo, total)), max(0, min(hi, total))
    span = max(1, hi - lo)
    step = int(np.ceil(span / max(1, max_points)))
    odd_w = np.asarray(a["cols_odd"][lo:hi], bool)
    # RC7 묶음 7 B18: where a thinned column's smallest and largest value lie — bar × 100000 + layer, so a click on that dot
    # chooses that layer (not the column's first)
    at_w = np.asarray(a["cols_bar"][lo:hi], np.int64) * 100000 + np.asarray(a["cols_layer"][lo:hi], np.int64)

    def where(vals: np.ndarray, fn) -> list:  # (per block: the at_w of its nanargmin / nanargmax; an empty block: None)
        ok = np.isfinite(vals).any(1)
        idx = fn(np.where(np.isfinite(vals), vals, np.inf if fn is np.argmin else -np.inf), 1)
        aa = np.concatenate([at_w, np.zeros(vals.size - len(at_w), np.int64)]).reshape(vals.shape)
        return [int(aa[i, j]) if o else None for i, (j, o) in enumerate(zip(idx, ok, strict=True))]

    def cut(s0: dict, head: dict) -> dict:
        v, m = s0["v"][lo:hi], s0["m"][lo:hi]
        s = dict(head)
        if step > 1:  # thinned: min / max per column, the moving average's mean — also per parity (RC6 4.2, 4.8)
            nb = int(np.ceil(len(v) / step))
            pad = nb * step - len(v)
            vv = np.concatenate([v, np.full(pad, np.nan)]).reshape(nb, step)
            mm = np.concatenate([m, np.full(pad, np.nan)]).reshape(nb, step)
            oo = np.concatenate([odd_w, np.zeros(pad, bool)]).reshape(nb, step)
            with np.errstate(all="ignore"), warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)  # all-empty columns (a camera missing there)
                s.update(lo=_l(np.nanmin(vv, 1)), hi=_l(np.nanmax(vv, 1)), ma=_l(np.nanmean(mm, 1)), lo_at=where(vv, np.argmin), hi_at=where(vv, np.argmax))
                for name, k in (("odd", oo), ("even", ~oo)):
                    pv, pm = np.where(k, vv, np.nan), np.where(k, mm, np.nan)
                    s[f"lo_{name}"], s[f"hi_{name}"] = _l(np.nanmin(pv, 1)), _l(np.nanmax(pv, 1))
                    s[f"lo_at_{name}"], s[f"hi_at_{name}"] = where(pv, np.argmin), where(pv, np.argmax)
                    s[f"ma_{name}"] = _l(np.nanmean(pm, 1))
        else:
            s.update(v=_l(v), ma=_l(m))
        if "dv" in s0:  # U-136: the dummy layers' values (their own columns — drawn apart, nothing computed from them)
            dv = s0["dv"][lo:hi]
            if step > 1:
                nb = int(np.ceil(len(dv) / step))
                dd = np.concatenate([dv, np.full(nb * step - len(dv), np.nan)]).reshape(nb, step)
                with np.errstate(all="ignore"), warnings.catch_warnings():
                    warnings.simplefilter("ignore", RuntimeWarning)
                    s.update(dlo=_l(np.nanmin(dd, 1)), dhi=_l(np.nanmax(dd, 1)))
            else:
                s["dv"] = _l(dv)
        return s
    out_series = [cut(s0, {"cam": s0["cam"], "axis": s0["axis"], "datum": s0["datum"], "slope": s0["slope"]}) for s0 in a["series"]]
    comps = [cut(s0, {"key": s0["key"], "name": s0["name"], "unit": "µm"}) for s0 in a["components"]]
    cb, cl, co = a["cols_bar"][lo:hi], a["cols_layer"][lo:hi], a["cols_odd"][lo:hi]
    cc = list(a.get("cols_corr", [False] * len(a["cols_bar"]))[lo:hi])
    g = np.asarray(a["cols_grade"][lo:hi], float)
    if step > 1:
        cb, cl, co = cb[::step], cl[::step], co[::step]
        cc = [any(cc[i:i + step]) for i in range(0, len(cc), step)]  # a thinned column: corrected when any of its layers is
        nb = int(np.ceil(len(g) / step))  # a thinned column shows its worst layer grade
        gg = np.concatenate([g, np.full(nb * step - len(g), np.nan)]).reshape(nb, step)
        with np.errstate(all="ignore"), warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            g = np.nanmax(gg, 1)
    bars = [{**b, "limits": lim.get(b["uid"])} for b in a["bars"]] if lim is not None else a["bars"]
    extra = {}
    if dummy:  # U-136 (asked only — an answer without it is as before, to the letter)
        cd = list(a.get("cols_dummy", [False] * total)[lo:hi])
        extra = {"dummy": dummy, "dummy_have": a.get("dummy_have", {"rec": 0, "est": 0}),
                 "dummy_cols": [any(cd[i:i + step]) for i in range(0, len(cd), step)] if step > 1 else cd}
    return {**extra, "equip_id": eq, "product": product, "rolls": rolls, "value": value, "ng": ng, "layers": layers, "ma": ma, "rows": rows, "part": part,
            "x": total, "window": [lo, hi], "step": step, "bars": bars, "hidden_ng": a["hidden_ng"], "no_cams": a.get("no_cams", 0), "missing_range": a["missing"],
            "series": out_series, "components": comps,
            "layer_of": {"bar": cb, "layer": cl, "odd": co, "grade": [None if not np.isfinite(x) else int(x) for x in g], "corrected": cc}}


# RC6 4-2 the mode rows (as the roll-trend tab, rolltrend/modes.py): per row the weights of the four corner cameras' DX
# (u) and DY (v) — Tx = mean u, Sx = mean ξ·u, Ax = mean η·u, Kx = mean ξη·u …; rot = By − Ax, shear = Ax + By
MODE_ROWS = ("Tx", "Ty", "Sx", "Sy", "rot", "shear", "Kx", "Ky")


def _mode_weights(xi: np.ndarray, eta: np.ndarray) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    z = np.zeros(4)
    ax, by = (eta / 4, z), (z, xi / 4)
    return {"Tx": (np.full(4, 0.25), z), "Ty": (z, np.full(4, 0.25)), "Sx": (xi / 4, z), "Sy": (z, eta / 4),
            "rot": (-ax[0], by[1]), "shear": (ax[0], by[1]), "Kx": (xi * eta / 4, z), "Ky": (z, xi * eta / 4)}


def _derive(a: dict, rows: str, part: str, ma: int, ma_by: str) -> list[dict]:
    """The run's rows as modes and / or only their repeat part R(k) (the median over the bars of the Datum-relative value
    at each layer number — the same in every bar) or their flow (the value minus R(k): the sawtooth taken out).
    Full columns, before any thinning; the moving average made again per bar and parity."""
    series = a["series"]
    cb, cl, co = (np.asarray(a[k]) for k in ("cols_bar", "cols_layer", "cols_odd"))
    co = co.astype(bool)
    nbar = len(a["bars"])
    if rows == "modes":
        sign = a.get("corner_sign", {})
        by_ch = {(s0["cam"], s0["axis"]): s0 for s0 in series}
        chans = [ch for ch in sign if (ch, "x") in by_ch and (ch, "y") in by_ch][:4]
        if len(chans) < 4:
            return []  # (no four corner cameras: no mode rows — the screen says so)
        xi, eta = np.array([sign[ch][0] for ch in chans]), np.array([sign[ch][1] for ch in chans])
        U, V = [by_ch[(ch, "x")] for ch in chans], [by_ch[(ch, "y")] for ch in chans]

        def comb(get, wu, wv):
            return sum(wu[i] * get(U[i]) + wv[i] * get(V[i]) for i in range(4))

        def per_bar(key: str, field: str, wu, wv) -> list:
            out = []
            for b in range(nbar):
                vals = [(w, next((e[field] for e in s0[key] if e["bar"] == b), None)) for w, s0 in zip(list(wu) + list(wv), U + V, strict=True) if w]
                out.append(None if any(x is None for _, x in vals) else float(sum(w * x for w, x in vals)))
            return out
        new = []
        for m, (wu, wv) in _mode_weights(xi, eta).items():
            do, de, sl = per_bar("datum", "odd", wu, wv), per_bar("datum", "even", wu, wv), per_bar("slope", "slope_um_per_100", wu, wv)
            new.append({"cam": m, "axis": "m", "v": comb(lambda s0: s0["v"], wu, wv), "m": comb(lambda s0: s0["m"], wu, wv),
                        "datum": [{"bar": b, "odd": do[b], "even": de[b], "sd": None} for b in range(nbar)],
                        "slope": [{"bar": b, "slope_um_per_100": sl[b], "sd": None} for b in range(nbar)]})
        series = new
    if part == "all":
        return series
    out = []
    for s0 in series:
        v = np.asarray(s0["v"], float)
        dcol = np.full(len(v), np.nan)
        for e in s0["datum"]:
            idx = cb == e["bar"]
            dcol[idx] = np.where(co[idx], np.nan if e["odd"] is None else e["odd"], np.nan if e["even"] is None else e["even"])
        rel = v - dcol
        fin = np.isfinite(rel)
        R = pd.Series(rel[fin]).groupby(cl[fin]).median()  # R(k): the same layer number in every bar
        rk = R.reindex(cl).to_numpy(float)
        nv = rk if part == "repeat" else v - rk
        nm = np.full(len(v), np.nan)
        for b in range(nbar):
            idx = np.flatnonzero(cb == b)
            if len(idx):
                nm[idx] = _ma(nv[idx], co[idx], ma, ma_by)
        dat = [{"bar": e["bar"], "odd": 0.0, "even": 0.0, "sd": None} for e in s0["datum"]] if part == "repeat" else s0["datum"]
        out.append({**s0, "v": nv, "m": nm, "datum": dat, "slope": [{"bar": e["bar"], "slope_um_per_100": None, "sd": None} for e in s0["slope"]]})
    return out


def _grades(lay: dict, n: int) -> np.ndarray:
    """The layer grades 1 … 5 of a bar (the DB's GRADE, else ours — quality.layer_grades), NaN where none."""
    def num(k):
        v = lay.get(k)
        if v is None or len(v) != n:
            return np.full(n, np.nan)
        x = pd.to_numeric(pd.Series(v), errors="coerce").to_numpy(float)
        return np.where((x >= 1) & (x <= 5), x, np.nan)
    db = num("grade")
    return np.where(np.isfinite(db), db, num("grade_calc"))


COMPONENTS = (("tx", "이동 MD (Translation MD)"), ("ty", "이동 CD (Translation CD)"), ("scale", "간격 (Scale)"), ("rot", "회전 (Rotation)"))


def _limits(uids: list[str], key: str) -> dict[str, dict | None]:
    """R14 등급 허용 띠: per bar the allowed displacement from its Datum per grade and axis (fpseries' limits)."""
    from .fpseries import _med  # noqa: PLC0415
    out = {}
    for u in uids:
        mg = bar_margin(u, key)
        if mg is None:
            out[u] = None
            continue
        cams = bar_cams(u, None, key)
        variant = (cams or {}).get("variant") or "Y"
        L, W = _med(mg["L_um"]), _med(mg["W_um"])
        g = {k: _med(mg[k]) for k in ("A", "B", "C")}
        ax = {"x": W, "y": L} if variant == "Y" else {"x": L, "y": W}
        out[u] = {a: ({k: round(m * (1 - p / 100.0), 3) for k, p in g.items() if p is not None} if m else None) for a, m in ax.items()}
    return out


def _dummy_kind(src) -> str | None:
    """U-136: a bar's dummy layers as the source has them — 'rec' (written by the site) · 'est' (estimated — U-135) · None."""
    n = layer_name.dummy_of(src)
    if n < 1:
        return None
    try:
        d = (json.loads(src) if isinstance(src, str) and src else {}).get("dummy") or {}
    except ValueError:
        d = {}
    return "est" if d.get("estimated") else "rec"


def _assemble(eq: str, product: str, rolls: list[str], value: str, ng: bool, layers: str | None, ma: int, key: str,
              ma_by: str = "layers", dummy: str | None = None) -> dict:
    """Every camera × axis of the rolls' bars joined end to end at full detail (numpy), the bars, Datum and slopes."""
    bf = store.frame(eq, product)
    bf = bf[bf["roll_id"].astype(str).isin(rolls) & bf["status"].isin(["valid", "ng"])]
    # one row per bar: its last segment (a restarted bar keeps only the segment that went on)
    bf = bf.sort_values(["start_time", "seg_no"]).groupby(["roll_id", "bar_id"], sort=False).tail(1)  # bar numbers repeat in every roll (fix 8)
    first = bf.groupby(bf["roll_id"].astype(str))["start_time"].min()  # the rolls joined in the order they ran
    roll_order = {r: i for i, r in enumerate(sorted(rolls, key=lambda r: (str(first.get(r, "")), r)))}
    bf = bf.assign(_ro=bf["roll_id"].astype(str).map(roll_order)).sort_values(["_ro", "start_time"])
    bars, cols_bar, cols_layer, cols_odd, cols_grade, cols_corr = [], [], [], [], [], []
    comp: dict[str, list] = {k: [] for k, _ in COMPONENTS}
    comp_ma: dict[str, list] = {k: [] for k, _ in COMPONENTS}
    vals: dict[tuple[str, str], list] = {}  # chunks of columns (numpy), joined at the end
    ma_v: dict[tuple[str, str], list] = {}
    datum: dict[tuple[str, str], list] = {}
    slope: dict[tuple[str, str], list] = {}
    spread: dict[tuple[str, str], list] = {}
    hidden_ng, prev_end, pos, missing = 0, None, 0, 0
    no_cams = 0  # (검토 S8-13b §2-2: bars with no computed layer table — e.g. too short: counted, said by the screen)
    cams_seen: list[str] = []
    corner_sign: dict[str, list[float]] = {}  # RC6 4-2: the corner cameras' (ξ, η) for the mode rows
    # U-136 (S5_U136_걸음0 §3): asked, a bar's dummy layers take columns in front of its product layers — the product's
    # columns, values, averages, Datum and slopes are as without them (they are NaN there); their values go apart (dv)
    want = {"rec": {"rec"}, "est": {"est"}, "both": {"rec", "est"}}.get(dummy or "", set())
    cols_dummy: list[bool] = []
    dummies: list[tuple[int, dict]] = []
    dhave = {"rec": 0, "est": 0}
    for r in bf.itertuples():
        st, en = pd.to_datetime(r.start_time), pd.to_datetime(r.end_time)
        gap = (st - prev_end).total_seconds() / 60 if prev_end is not None and pd.notna(st) and pd.notna(prev_end) else None
        prev_end = en if pd.notna(en) else prev_end
        is_ng = r.status == "ng"
        if is_ng and not ng:
            hidden_ng += 1
            continue
        c = bar_cams(r.uid, None, key, False)  # (no margin rates: the run chart does not draw them)
        if c is None:
            no_cams += 1
            continue
        z = np.asarray(c["layer_idx"])
        odd = np.asarray(c["odd"], dtype=bool)
        for i, ch in enumerate(c["channels"]):
            if ch not in corner_sign and c.get("corner") and c["corner"][i] in ("TL", "BL", "TR", "BR") and c.get("design_xy"):
                xy = c["design_xy"][i]
                corner_sign[ch] = [float(np.sign(xy[0])), float(np.sign(xy[1]))]
        keep = _layers_filter(layers, z)
        if not keep.any():
            missing += 1
            continue
        raw, d = np.asarray(c["actual"], float), np.asarray(c["d"], float)
        dat = np.where(odd[:, None, None], np.asarray(c["datum_odd"], float)[None], np.asarray(c["datum_even"], float)[None])
        series = {"raw": raw, "actual": dat + d, "rel": d}[value]
        with np.errstate(invalid="ignore"):
            corr = np.any(np.abs(raw - (dat + d)) > 1e-6, axis=(1, 2))  # (the same test as fp-series' flag 1)
        n = int(keep.sum())
        dk = _dummy_kind(getattr(r, "src", None))
        if dk:
            dhave[dk] += 1
        dn, dinfo = 0, None
        if dk in want and bool(keep[int(np.argmin(z))]):  # (a range that starts at the product's first layer only)
            from . import dummy_rows  # noqa: PLC0415
            dinfo = dummy_rows.bar_dummies(r.uid, value)
            dn = len(dinfo["layers"]) if dinfo else 0
        if dn:
            for kk in vals:
                vals[kk].append(np.full(dn, np.nan))
                ma_v[kk].append(np.full(dn, np.nan))
            for kk in comp:
                comp[kk].append(np.full(dn, np.nan))
                comp_ma[kk].append(np.full(dn, np.nan))
            dl = [int(x) for x in dinfo["layers"]]
            cols_bar += [len(bars)] * dn
            cols_layer += [-x for x in dl]  # (negative: a dummy — its machine number; a click never takes it for a product layer)
            cols_odd += [((x - dinfo["n"]) % 2) == 1 for x in dl]  # (the parity continues into the product's)
            cols_corr += [False] * dn
            cols_grade.append(np.full(dn, np.nan))
            cols_dummy += [True] * dn
            dummies.append((pos, dinfo))
            pos += dn
        cols_dummy += [False] * n
        bars.append({"uid": r.uid, "label": str(r.label), "roll_id": str(r.roll_id), "dummy": layer_name.dummy_of(getattr(r, "src", None)), "i0": pos, "i1": pos + n, "ng": bool(is_ng),
                     "restart": bool(int(getattr(r, "n_segments", 1) or 1) > 1), "n_layers": int(len(z)),
                     "gap_before_min": round(gap, 1) if gap is not None and gap >= PAUSE_MIN else None,
                     "t0": st.isoformat() if pd.notna(st) else None, "t1": en.isoformat() if pd.notna(en) else None,
                     "l0": int(z[keep][0]), "l1": int(z[keep][-1]), "n_corrected": int(corr[keep].sum()),
                     **({"d0": pos - dn, "dn": dn, "dest": dk == "est"} if dn else {})})
        bi = len(bars) - 1
        cols_bar += [bi] * n
        cols_layer += [int(k) for k in z[keep]]
        cols_odd += [bool(o) for o in odd[keep]]
        cols_corr += [bool(x) for x in corr[keep]]
        lay = store.layers.get(r.uid) or {}
        gr = _grades(lay, len(z))
        cols_grade.append(gr[keep])
        p = bar_layers(r.uid, "datum", None, key)["params"]  # R14 the layer components (the analysis core's, official N)
        for k, _ in COMPONENTS:
            x = (np.asarray(p["dx"], float) + np.asarray(p["dy"], float)) / 2 if k == "scale" else np.asarray(p[k], float)
            x = x if len(x) == len(z) else np.full(len(z), np.nan)
            comp[k].append(x[keep])
            comp_ma[k].append(_ma(x, odd, ma, ma_by)[keep])
        pos += n
        first = z <= 20
        D_odd, D_even = np.asarray(c["datum_odd"], float), np.asarray(c["datum_even"], float)
        for j, ch in enumerate(c["channels"]):
            if ch not in cams_seen:
                cams_seen.append(ch)
            for a, ax in enumerate("xy"):
                k = (ch, ax)
                v = series[:, j, a]
                m = _ma(v, odd, ma, ma_by)  # over the whole bar, then cut (R8: the range does not change the average)
                if k not in vals:  # a camera first seen here: the columns before it empty
                    vals[k], ma_v[k] = [np.full(pos - n, np.nan)], [np.full(pos - n, np.nan)]
                vals[k].append(v[keep])
                ma_v[k].append(m[keep])
                fin = np.isfinite(v)
                b = sdv = None
                if fin.sum() >= 3:
                    coef = np.polyfit(z[fin], v[fin], 1)  # (one fit: the slope and the spread around it)
                    b, sdv = float(coef[0] * 100), float(np.nanstd(v - np.polyval(coef, z)))
                do = D_odd[j, a] if value != "rel" else 0.0
                de = D_even[j, a] if value != "rel" else 0.0
                x = d[first, j, a]
                sdd = float(np.nanstd(x)) if np.isfinite(x).any() else None  # around its own parity's Datum (RC8 A1: a camera off — no empty spread, no warning)
                datum.setdefault(k, []).append({"bar": bi, "odd": _f(do), "even": _f(de), "sd": _f(sdd)})
                slope.setdefault(k, []).append({"bar": bi, "slope_um_per_100": _f(b), "sd": _f(sdv)})
        for k in vals:  # cameras missing in this bar: empty columns
            have = sum(len(x) for x in vals[k])
            if have < pos:
                vals[k].append(np.full(pos - have, np.nan))
                ma_v[k].append(np.full(pos - have, np.nan))
    num = lambda ch: (int(m.group()) if (m := re.search(r"\d+", ch)) else 10**6, ch)  # noqa: E731 — FP1 … FP6 in number order (fix 9)
    series = [{"cam": ch, "axis": ax, "v": np.concatenate(vals[(ch, ax)]).astype(float), "m": np.concatenate(ma_v[(ch, ax)]).astype(float),
               "datum": datum.get((ch, ax), []), "slope": slope.get((ch, ax), [])} for (ch, ax) in sorted(vals, key=lambda k: (num(k[0]), k[1]))]
    if want:
        for s0 in series:
            dv = np.full(pos, np.nan)
            for st, info in dummies:
                xs = (info["cams"].get(s0["cam"]) or {}).get(s0["axis"])
                if xs:
                    dv[st:st + len(xs)] = np.asarray([np.nan if x is None else x for x in xs], float)
            s0["dv"] = dv
    return {"x": pos, "bars": bars, "hidden_ng": hidden_ng, "no_cams": no_cams, "missing": missing, "series": series,
            "cols_bar": cols_bar, "cols_layer": cols_layer, "cols_odd": cols_odd, "cols_corr": cols_corr, "cols_dummy": cols_dummy, "dummy_have": dhave,
            "cols_grade": np.concatenate(cols_grade) if cols_grade else np.zeros(0), "corner_sign": corner_sign,
            "components": [{"key": k, "name": nm, "v": np.concatenate(comp[k]) if comp[k] else np.zeros(0),
                            "m": np.concatenate(comp_ma[k]) if comp_ma[k] else np.zeros(0)} for k, nm in COMPONENTS]}


def _f(x):
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, 4) if np.isfinite(x) else None


def _l(a) -> list:
    a = np.round(np.asarray(a, float), 4)
    return np.where(np.isfinite(a), a, None).tolist()


def fp_layers(eq: str, product: str, rolls: list[str], key: str) -> dict:
    """RC6 5-1 · D31 (RC6_ANIMATION 7.3): every layer of the rolls' bars at once for the animation — no thinning. Per bar:
    its layers, odd flags, the values of the three kinds (측정값 raw · 보정값 actual · Datum 상대값 rel) as
    [layer][camera][x, y] rounded to 0.001 µm, its odd / even Datum; per camera its design position and corner. The
    animation picks the kind · parity · NG from these without asking again (7.3)."""
    def make() -> dict:
        bf = store.frame(eq, product)
        bf = bf[bf["roll_id"].astype(str).isin(rolls) & bf["status"].isin(["valid", "ng"])]
        bf = bf.sort_values(["start_time", "seg_no"]).groupby(["roll_id", "bar_id"], sort=False).tail(1)
        first = bf.groupby(bf["roll_id"].astype(str))["start_time"].min()
        order = {r: i for i, r in enumerate(sorted(rolls, key=lambda r: (str(first.get(r, "")), r)))}
        bf = bf.assign(_ro=bf["roll_id"].astype(str).map(order)).sort_values(["_ro", "start_time"])
        bars, cams = [], None
        for r in bf.itertuples():
            c = bar_cams(r.uid, None, key, False)
            if c is None:
                continue
            if cams is None:
                cams = [{"name": ch, "corner": (c.get("corner") or [None] * len(c["channels"]))[i],
                         "xy": [float(v) for v in (c.get("design_xy") or [[0, 0]] * len(c["channels"]))[i]]} for i, ch in enumerate(c["channels"])]
            raw, d = np.asarray(c["actual"], float), np.asarray(c["d"], float)
            odd = np.asarray(c["odd"], dtype=bool)
            dat = np.where(odd[:, None, None], np.asarray(c["datum_odd"], float)[None], np.asarray(c["datum_even"], float)[None])
            off = np.asarray(c.get("off") or [False] * raw.shape[1], dtype=bool)  # a camera OFF in this bar: no value (its numbers mean nothing)
            raw, d, dat = (np.where(off[None, :, None], np.nan, a) for a in (raw, d, dat))
            r3 = lambda a: np.round(np.where(np.isfinite(a), a, np.nan), 3)  # noqa: E731
            bars.append({"uid": r.uid, "label": str(r.label), "roll": str(r.roll_id), "dummy": layer_name.dummy_of(getattr(r, "src", None)), "ng": r.status == "ng",
                         "t0": pd.to_datetime(r.start_time).isoformat() if pd.notna(r.start_time) else None,
                         "t1": pd.to_datetime(r.end_time).isoformat() if pd.notna(r.end_time) else None,
                         "layer": [int(k) for k in c["layer_idx"]], "odd": [bool(o) for o in odd],
                         "raw": r3(raw).tolist(), "actual": r3(dat + d).tolist(), "rel": r3(d).tolist(),
                         "channels": list(c["channels"]),  # (review S7-85b: this bar's own cameras — `cams` is the first bar's)
                         "datum_odd": r3(np.where(off[:, None], np.nan, np.asarray(c["datum_odd"], float))).tolist(),
                         "datum_even": r3(np.where(off[:, None], np.nan, np.asarray(c["datum_even"], float))).tolist(), "off": [bool(x) for x in off]})
        return {"equip_id": eq, "product": product, "rolls": rolls, "cams": cams or [], "bars": bars}
    return store.memo(("fp-layers", eq, product, tuple(rolls), key), make)


def four_by_name(lay: dict, channels: list[str] | None, ex: frozenset | set = frozenset()) -> tuple[list[dict], int]:
    """The layer values for the cause step (_cause · _l1_labels): per bar the four cameras of `channels` found by NAME in that
    bar's own cameras (review S7-85b — a bar may lack one or have another order; `cams` is the first bar's). A bar without
    all four is left out (as the roll trend leaves a camera-OFF bar out) and counted. When the four are not all among the
    first bar's cameras (an older answer) — every camera as before. → (layers [{layer, odd, v}], left-out count)."""
    names0 = [c["name"] for c in lay.get("cams") or []]
    four = list(channels or [])
    by_name = len(four) == 4 and all(ch in names0 for ch in four)
    out, left = [], 0
    for b in lay["bars"]:
        if b["uid"] in ex:
            continue
        v = np.asarray(b["actual"], dtype=float)
        if by_name:
            names = b.get("channels") or names0
            if not all(ch in names for ch in four) or v.ndim != 3 or v.shape[1] != len(names):
                left += 1
                continue
            v = v[:, [names.index(ch) for ch in four], :]
        out.append({"layer": b["layer"], "odd": b["odd"], "v": v, "uid": b["uid"]})  # (uid: 걸음 0 S7 사행 §B-1 — the card's cumulative layer)
    return out, left

