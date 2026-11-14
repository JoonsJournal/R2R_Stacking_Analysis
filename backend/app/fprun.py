"""R 롤 FP 연속 차트 (PLAN roll 2장): the FP of every camera × axis of a roll's bars, the bars joined end to end in
stacking order (one column per layer) — the way the company has read a roll. Only the bars of the asked rolls are read
(their equipment's part, PLAN P2); a long run is thinned to `max_points` columns (min / max per column, the moving
average's mean), a zoomed window `x0-x1` asked again at full detail.

  bars      in time order: uid, label, [i0, i1) of the joined axis, NG, restarted, the pause before it (min), layers
            shown, "no such layers" when the stitch range is not in the bar
  series    per camera × axis: the values (actual · raw · rel), the moving average per bar and parity (never across a
            bar), the Datum of each bar (odd, even, ± SD of its layers 1…20), the slope inside each bar (µm/100층) and
            its spread (SD)
  layer_of  per column: the bar (index) and its layer number
"""

from __future__ import annotations

import re

import numpy as np
import pandas as pd

from .store import bar_cams, store

PAUSE_MIN = 30.0  # a stop longer than this is marked between bars (⏸ n분)


def _ma(v: np.ndarray, odd: np.ndarray, n: int) -> np.ndarray:
    """Centred moving average of one bar, odd and even layers apart; the window shrinks at the bar's ends (≥ 5)."""
    out = np.full(len(v), np.nan)
    h = max(2, n // 2)
    for par in (True, False):
        idx = np.flatnonzero((odd == par) & np.isfinite(v))
        x = v[idx]
        if not len(x):
            continue
        c = np.concatenate([[0.0], np.cumsum(x)])
        hh = max(1, h // 2)  # same-parity neighbours are two layers apart
        for k in range(len(x)):
            a, b = max(0, k - hh), min(len(x), k + hh + 1)
            if b - a < 3 and len(x) >= 3:
                a, b = max(0, min(a, len(x) - 3)), max(b, min(len(x), 3))
            out[idx[k]] = (c[b] - c[a]) / (b - a)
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
           max_points: int, x0: int | None, x1: int | None, key: str) -> dict:
    bf = store.frame(eq, product)
    bf = bf[bf["roll_id"].astype(str).isin(rolls) & bf["status"].isin(["valid", "ng"])]
    # one row per bar: its last segment (a restarted bar keeps only the segment that went on)
    bf = bf.sort_values(["start_time", "seg_no"]).groupby(["roll_id", "bar_id"], sort=False).tail(1)  # bar numbers repeat in every roll (fix 8)
    first = bf.groupby(bf["roll_id"].astype(str))["start_time"].min()  # the rolls joined in the order they ran
    roll_order = {r: i for i, r in enumerate(sorted(rolls, key=lambda r: (str(first.get(r, "")), r)))}
    bf = bf.assign(_ro=bf["roll_id"].astype(str).map(roll_order)).sort_values(["_ro", "start_time"])
    bars, cols_bar, cols_layer, cols_odd = [], [], [], []
    vals: dict[tuple[str, str], list] = {}  # chunks of columns (numpy), joined at the end
    ma_v: dict[tuple[str, str], list] = {}
    datum: dict[tuple[str, str], list] = {}
    slope: dict[tuple[str, str], list] = {}
    spread: dict[tuple[str, str], list] = {}
    hidden_ng, prev_end, pos, missing = 0, None, 0, 0
    cams_seen: list[str] = []
    for r in bf.itertuples():
        st, en = pd.to_datetime(r.start_time), pd.to_datetime(r.end_time)
        gap = (st - prev_end).total_seconds() / 60 if prev_end is not None and pd.notna(st) and pd.notna(prev_end) else None
        prev_end = en if pd.notna(en) else prev_end
        is_ng = r.status == "ng"
        if is_ng and not ng:
            hidden_ng += 1
            continue
        c = bar_cams(r.uid, None, key)
        if c is None:
            continue
        z = np.asarray(c["layer_idx"])
        odd = np.asarray(c["odd"], dtype=bool)
        keep = _layers_filter(layers, z)
        if not keep.any():
            missing += 1
            continue
        raw, d = np.asarray(c["actual"], float), np.asarray(c["d"], float)
        dat = np.where(odd[:, None, None], np.asarray(c["datum_odd"], float)[None], np.asarray(c["datum_even"], float)[None])
        series = {"raw": raw, "actual": dat + d, "rel": d}[value]
        n = int(keep.sum())
        bars.append({"uid": r.uid, "label": str(r.label), "roll_id": str(r.roll_id), "i0": pos, "i1": pos + n, "ng": bool(is_ng),
                     "restart": bool(int(getattr(r, "n_segments", 1) or 1) > 1), "n_layers": int(len(z)),
                     "gap_before_min": round(gap, 1) if gap is not None and gap >= PAUSE_MIN else None})
        bi = len(bars) - 1
        cols_bar += [bi] * n
        cols_layer += [int(k) for k in z[keep]]
        cols_odd += [bool(o) for o in odd[keep]]
        pos += n
        first = z <= 20
        D_odd, D_even = np.asarray(c["datum_odd"], float), np.asarray(c["datum_even"], float)
        for j, ch in enumerate(c["channels"]):
            if ch not in cams_seen:
                cams_seen.append(ch)
            for a, ax in enumerate("xy"):
                k = (ch, ax)
                v = series[:, j, a]
                m = _ma(v, odd, ma)  # over the whole bar, then cut (R8: the range does not change the average)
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
                sdd = float(np.nanstd(d[first, j, a])) if first.any() else None  # around its own parity's Datum
                datum.setdefault(k, []).append({"bar": bi, "odd": _f(do), "even": _f(de), "sd": _f(sdd)})
                slope.setdefault(k, []).append({"bar": bi, "slope_um_per_100": _f(b), "sd": _f(sdv)})
        for k in vals:  # cameras missing in this bar: empty columns
            have = sum(len(x) for x in vals[k])
            if have < pos:
                vals[k].append(np.full(pos - have, np.nan))
                ma_v[k].append(np.full(pos - have, np.nan))
    total = pos
    lo, hi = (x0 or 0), (x1 if x1 is not None else total)
    lo, hi = max(0, min(lo, total)), max(0, min(hi, total))
    span = max(1, hi - lo)
    step = int(np.ceil(span / max(1, max_points)))
    out_series = []
    num = lambda ch: (int(m.group()) if (m := re.search(r"\d+", ch)) else 10**6, ch)  # noqa: E731 — FP1 … FP6 in number order (fix 9)
    for (ch, ax) in sorted(vals, key=lambda k: (num(k[0]), k[1])):
        v = np.concatenate(vals[(ch, ax)])[lo:hi].astype(float)
        m = np.concatenate(ma_v[(ch, ax)])[lo:hi].astype(float)
        s = {"cam": ch, "axis": ax, "datum": datum.get((ch, ax), []), "slope": slope.get((ch, ax), [])}
        if step > 1:  # thinned: min / max per column, the moving average's mean
            nb = int(np.ceil(len(v) / step))
            pad = nb * step - len(v)
            vv = np.concatenate([v, np.full(pad, np.nan)]).reshape(nb, step)
            mm = np.concatenate([m, np.full(pad, np.nan)]).reshape(nb, step)
            with np.errstate(all="ignore"):
                s.update(lo=_l(np.nanmin(vv, 1)), hi=_l(np.nanmax(vv, 1)), ma=_l(np.nanmean(mm, 1)))
        else:
            s.update(v=_l(v), ma=_l(m))
        out_series.append(s)
    cb, cl, co = cols_bar[lo:hi], cols_layer[lo:hi], cols_odd[lo:hi]
    if step > 1:
        cb, cl, co = cb[::step], cl[::step], co[::step]
    return {"equip_id": eq, "product": product, "rolls": rolls, "value": value, "ng": ng, "layers": layers, "ma": ma,
            "x": total, "window": [lo, hi], "step": step, "bars": bars, "hidden_ng": hidden_ng, "missing_range": missing,
            "series": out_series, "layer_of": {"bar": cb, "layer": cl, "odd": co}}


def _f(x):
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, 4) if np.isfinite(x) else None


def _l(a) -> list:
    return [None if not np.isfinite(v) else round(float(v), 4) for v in np.asarray(a, float)]
