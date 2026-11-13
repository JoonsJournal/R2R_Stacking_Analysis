"""PLAN roll 3 (D-1 · D-2 · D-3): ③ Datum 추세 — the chosen rolls' bars in the run chart's order (fprun), per bar
the Datum of every camera (the same numbers as the run chart's dashed lines and ④), its components against the
epoch's median and their change points (barshape.datumtrend), the Datum quality (spread σ_D of the first 20
layers about it, its initial slope g_D and the bias β — the later trend extrapolated back), the relation to the
shape (Spearman with tilt, scale profile and the final MARGIN, also lag 1), a camera map between two bars, and the
conclusion in three parts (movement · stability · effect)."""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from barshape import datumtrend as dt
from barshape import segments_trend

from .store import bar_cams, bar_geometry, bar_layers, store

DATUM = 20
PAUSE_MIN = 30.0  # the same pause as the run chart (⏸)
INDEX_COLS = {"tilt_um_per_layer": "경사 (Tilt)", "scale_profile_um": "간격 프로파일", "final_margin": "최종 MARGIN"}
COMP_KO = {"translation_md": "이동 MD", "translation_cd": "이동 CD", "scale_x": "간격 Δx", "scale_y": "간격 Δy",
           "rotation": "회전", "shear": "전단", "residual": "국부", "parity_x": "홀짝 차 x", "parity_y": "홀짝 차 y"}
PATTERN_KO = {"translation": "층 전체 이동", "scale": "간격 변화", "rotation": "회전", "shear": "전단",
              "single_cam": "한 카메라", "mixed": "섞임", "local": "국부"}


def _bars(eq: str, product: str, rolls: list[str]) -> pd.DataFrame:
    bf = store.frame(eq, product)
    bf = bf[bf["roll_id"].astype(str).isin(rolls) & bf["status"].isin(["valid", "ng"])]
    bf = bf.sort_values(["start_time", "seg_no"]).groupby("bar_id", sort=False).tail(1)
    order = {r: i for i, r in enumerate(rolls)}
    return bf.assign(_ro=bf["roll_id"].astype(str).map(order)).sort_values(["_ro", "start_time"])


def datum_trend(eq: str, product: str, rolls: list[str], key: str) -> dict:
    bf = _bars(eq, product, rolls)
    names: list[str] | None = None
    P = None
    rows, Dodd, Deven, qual = [], [], [], []
    prev_end = None
    for r in bf.itertuples():
        st, en = pd.to_datetime(r.start_time), pd.to_datetime(r.end_time)
        gap = (st - prev_end).total_seconds() / 60 if prev_end is not None and pd.notna(st) else None
        prev_end = en if pd.notna(en) else prev_end
        fl = json.loads(r.flags) if isinstance(getattr(r, "flags", None), str) else {}
        c = bar_cams(r.uid, None, key)
        if c is None:
            continue
        if names is None:
            names = list(c["channels"])
            g = bar_geometry(r.uid)
            P = np.array([g["P"][g["chans"].index(n)] if n in g["chans"] else [np.nan, np.nan] for n in names], float)
        idx = [list(c["channels"]).index(n) if n in c["channels"] else None for n in names]
        pick = lambda a: np.array([a[j] if j is not None else [np.nan, np.nan] for j in idx], float)  # noqa: E731
        Dodd.append(pick(np.asarray(c["datum_odd"], float)))
        Deven.append(pick(np.asarray(c["datum_even"], float)))
        qual.append(_quality(r.uid, c, key))
        rows.append({"uid": r.uid, "label": str(r.label), "roll_id": str(r.roll_id), "ng": r.status == "ng",
                     "epoch": str(getattr(r, "epoch_id", "") or ""), "start": str(r.start_time),
                     # C2: the bar events a change point is compared with
                     "restart": bool(fl.get("restarts", 0)) or int(getattr(r, "n_segments", 1) or 1) > 1,
                     "pause_before_min": round(gap, 1) if gap is not None and gap >= PAUSE_MIN else None,
                     "cam_off": bool(fl.get("cam_off") or fl.get("cam_off_layers"))})
    if not rows:
        return {"equip_id": eq, "product": product, "rolls": rolls, "bars": [], "cams": [], "components": {}, "quality": {},
                "relation": [], "conclusion": {"text": "이 롤에 bar 가 없습니다", "move": {"text": "", "bar": None, "component": None},
                                       "stability": {"text": "", "bars": []}, "effect": {"text": "", "rho": None}}}
    Do, De = np.stack(Dodd), np.stack(Deven)
    D = (Do + De) / 2
    epoch = np.array([b["epoch"] for b in rows])
    dD = dt.relative(D, epoch)
    keep = np.isfinite(P).all(axis=1)
    comp = dt.components(dD[:, keep], P[keep]) if keep.sum() >= 3 else {k: np.full(len(rows), np.nan) for k in dt.COMPONENTS}
    par = np.nanmean(De - Do, axis=1)  # (B, 2) odd / even difference
    par = dt.relative(par[:, None, :], epoch)[:, 0, :]
    comp["parity_x"], comp["parity_y"] = par[:, 0], par[:, 1]
    cps = {k: dt.change_points(v) for k, v in comp.items()}
    for c in cps.values():  # C2: a change point on a bar that restarted, followed a pause or had a camera OFF
        c["events"] = [_event_of(rows[s]) for s in c["starts"]]
    # the shape: the bar table and the summary's final MARGIN
    feats = bf.set_index("uid")
    summ = getattr(store.view, "summary", None) or {}
    fm = summ.get("bar")["final_margin"] if summ.get("bar") is not None and "final_margin" in summ["bar"] else None
    idx_vals = {}
    for col in INDEX_COLS:
        if col == "final_margin":
            idx_vals[col] = np.array([float(fm.get(b["uid"], np.nan)) if fm is not None else np.nan for b in rows])
        else:
            idx_vals[col] = np.array([float(feats.at[b["uid"], col]) if col in feats and pd.notna(feats.at[b["uid"], col]) else np.nan for b in rows])
    relation = []
    for k in ("translation_md", "translation_cd", "scale_x", "scale_y", "rotation", "parity_x", "parity_y"):
        for col, name in INDEX_COLS.items():
            rho, n = dt.spearman(comp[k], idx_vals[col])
            lag, _ = dt.spearman(comp[k][:-1], idx_vals[col][1:]) if len(rows) > 4 else (None, 0)
            relation.append({"component": k, "index": col, "rho": rho, "rho_lag1": lag, "n": n})
    q = {k: [x[k] for x in qual] for k in ("sigma_um", "slope_um_per_layer", "bias_x_um", "bias_y_um")}
    out = {"equip_id": eq, "product": product, "rolls": rolls, "bars": rows, "cams": names,
           "datum": {"odd": _l3(Do), "even": _l3(De)},
           "components": {k: _l(v) for k, v in comp.items()}, "change_points": cps, "quality": q,
           "indices": {k: _l(v) for k, v in idx_vals.items()}, "relation": relation}
    out["conclusion"] = _conclusion(rows, comp, cps, q, idx_vals, dD, P, names)
    return out


def camera_map(eq: str, product: str, rolls: list[str], a: int, b: int, key: str) -> dict:
    """D-2: each camera's Datum move between bar a and bar b (indices in the trend's order) and its pattern."""
    r = store.memo(("datum-trend", eq, product, tuple(rolls), key), lambda: datum_trend(eq, product, rolls, key))
    if not (0 <= a < len(r["bars"]) and 0 <= b < len(r["bars"])):
        raise ValueError("a, b must be bar positions of the trend")
    Do, De = np.asarray(r["datum"]["odd"], float), np.asarray(r["datum"]["even"], float)
    D = (Do + De) / 2
    vec = D[b] - D[a]
    g = bar_geometry(r["bars"][a]["uid"])
    P = np.array([g["P"][g["chans"].index(n)] if n in g["chans"] else [np.nan, np.nan] for n in r["cams"]], float)
    ax, by = np.nanmax(np.abs(P[:, 0])) or 1.0, np.nanmax(np.abs(P[:, 1])) or 1.0
    pat = segments_trend.pattern(vec, P / [ax, by], r["cams"])
    return {"a": r["bars"][a], "b": r["bars"][b], "cams": [{"cam": n, "dx_um": _f(v[0]), "dy_um": _f(v[1])} for n, v in zip(r["cams"], vec)],
            "pattern": pat["pattern"], "pattern_cam": pat.get("pattern_cam"), "shares": pat.get("shares") or {}}


def _event_of(b: dict) -> str | None:
    ev = [t for t, on in (("재시작", b["restart"]), (f"정지 {b['pause_before_min']:.0f}분" if b["pause_before_min"] else "", bool(b["pause_before_min"])),
                          ("카메라 OFF", b["cam_off"])) if on]
    return " · ".join(ev) or None


def _quality(uid: str, c: dict, key: str) -> dict:
    """σ_D: the first 20 layers' spread about their Datum (mean over cameras and axes); g_D: the slope of |t| over
    them; β: the line of t after layer 20 extrapolated to the Datum centre, minus 0 (the Datum's own t)."""
    z = np.asarray(c["layer_idx"], float)
    d = np.asarray(c["d"], float)
    first = z <= DATUM
    with np.errstate(all="ignore"):
        sig = float(np.nanmean(np.nanstd(d[first], axis=0))) if first.sum() >= 4 else np.nan
    base = bar_layers(uid, "datum", None, key)
    tx, ty = np.asarray(base["params"]["tx"], float), np.asarray(base["params"]["ty"], float)
    slope = np.nan
    if first.sum() >= 4:
        t = np.hypot(tx, ty)
        ok = first & np.isfinite(t)
        if ok.sum() >= 4:
            slope = float(np.polyfit(z[ok], t[ok], 1)[0])
    bias = []
    zc = z[first].mean() if first.any() else np.nan
    for v in (tx, ty):
        ok = (z > DATUM) & np.isfinite(v)
        bias.append(-float(np.polyval(np.polyfit(z[ok], v[ok], 1), zc)) if ok.sum() >= 10 and np.isfinite(zc) else np.nan)
    return {"sigma_um": _f(sig), "slope_um_per_layer": _f(slope), "bias_x_um": _f(bias[0]), "bias_y_um": _f(bias[1])}


def _conclusion(rows, comp, cps, q, idx_vals, dD, P, names) -> dict:
    parts = {}
    # movement: the largest confirmed step among translation · scale · rotation
    best = None
    for k in ("translation_md", "translation_cd", "scale_x", "scale_y", "rotation", "shear"):
        c = cps[k]
        for j, s in enumerate(c["starts"]):
            size = c["means"][j + 1] - c["means"][j]
            if best is None or abs(size) > abs(best[2]):
                best = (k, s, size)
    if best:
        k, s, size = best
        before = np.nanmean(dD[:s], axis=0)
        after = np.nanmean(dD[s:], axis=0)
        ok = np.isfinite(P).all(axis=1)
        pat = segments_trend.pattern((after - before)[ok], (P[ok] / np.nanmax(np.abs(P[ok]), axis=0)), [n for n, o in zip(names, ok) if o])
        ev = _event_of(rows[s])
        parts["move"] = {"text": f"Datum 이 {rows[s]['label']} 이후 {COMP_KO[k]} {size:+.2f} µm ({PATTERN_KO.get(pat['pattern'], pat['pattern'])})"
                         + (f" — 그 bar 에 {ev}" if ev else ""), "bar": s, "component": k}
    else:
        parts["move"] = {"text": "Datum 의 계단 변화 없음 (롤 안에서 일정)", "bar": None, "component": None}
    sig = np.asarray([v if v is not None else np.nan for v in q["sigma_um"]], float)
    if np.isfinite(sig).any():
        med = float(np.nanmedian(sig))
        hi = [i for i, v in enumerate(sig) if np.isfinite(v) and v >= 2 * med]
        txt = f"초기 20층의 흔들림 중앙값 {med:.2f} µm" + (f", {', '.join(rows[i]['label'] for i in hi[:3])} 은 2배 이상" if hi else " — 일정")
        parts["stability"] = {"text": txt, "bars": hi[:3]}
    else:
        parts["stability"] = {"text": "초기 20층 흔들림을 계산할 수 없음", "bars": []}
    fm = idx_vals["final_margin"]
    rho, n = dt.spearman(comp["translation_md"] if best is None else comp[best[0]], fm)
    if rho is not None and np.isfinite(fm).any():
        strength = "뚜렷" if abs(rho) >= 0.6 else "약함" if abs(rho) >= 0.3 else "거의 없음"
        parts["effect"] = {"text": f"Datum {COMP_KO[best[0] if best else 'translation_md']} 과 최종 MARGIN 의 순위 상관 {rho:+.2f} ({strength}, bar {n}개)"
                           + ("" if abs(rho) >= 0.6 else " — 가능성 수준"), "rho": rho}
    else:
        parts["effect"] = {"text": "마진 값이 없어 영향은 계산하지 않음 (파일 데이터셋)", "rho": None}
    parts["text"] = " · ".join(p["text"] for p in (parts["move"], parts["stability"], parts["effect"]))
    return parts


def _f(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return round(v, 6) if np.isfinite(v) else None


def _l(a) -> list:
    return [_f(v) for v in np.asarray(a, float)]


def _l3(a) -> list:
    return [[[_f(x) for x in cam] for cam in bar] for bar in np.asarray(a, float)]
