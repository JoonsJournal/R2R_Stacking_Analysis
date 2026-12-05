"""② Roll matrix: rows = rolls of one equipment × product, columns = position inside the roll (D1 §11).

One cell per segment. Column modes:
- bar:  valid segments at positions 0, 1, … from the roll start (NG segments take no slot; they are
        attached to the valid segment of the same file, else the next / previous valid one)
- norm: the same positions scaled to the roll length, [p/n, (p+1)/n]
- cum:  cumulative layers from the roll start in time order (valid + NG when NG sheets count as
        consumed web), cell width = segment layer count; a bar's dummy layers (U-133 · review S5-14 §3 —
        the user 11/25: the roll's layer count takes them, grades and the other sums do not) take the
        axis in front of its cell — the cell starts n further on
Positions are computed on the whole roll, so the period filter never shifts the alignment. The
per-(product, metric, mode) cell table is cached; a request only masks it by period and recomputes
roll means, the column-mean profile and the colour ranges.
"""

from __future__ import annotations

import json
import warnings
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats as sstats

from barshape import dataset, indices, rolls

from . import aggregate as agg
from . import quality
from .store import store

SETTINGS_PATH = Path(__file__).with_name("roll_matrix.json")

# name -> column, scale, unit, kind (categorical | sequential | diverging), Korean label, t column,
# practical-floor key in thresholds.json labels, magnitude (|value|)
# group: 품질 (PLAN H5, app/quality.py — stored layer grades, independent of the engine key) / 형상 (the rest)
MATRIX_METRICS: dict[str, dict] = {
    "final_grade": dict(col="final", kind="grade", label="최종 등급", unit="", quality=True),
    "quality_score": dict(col="score", kind="sequential", label="품질 점수", unit="점", quality=True, lower=True),
    "r_A": dict(col="r_A", scale=100.0, kind="sequential", label="A 층 비율", unit="%", quality=True, lower=True),
    "r_le_b": dict(col="r_le_b", scale=100.0, kind="sequential", label="B 이하 층 비율", unit="%", quality=True),
    "r_le_c": dict(col="r_le_c", scale=100.0, kind="sequential", label="C 이하 층 비율", unit="%", quality=True),
    "r_D": dict(col="r_D", scale=100.0, kind="sequential", label="D 층 비율", unit="%", quality=True),
    "first_drop": dict(col="first_drop", kind="sequential", label="첫 등급 하락 층", unit="층", quality=True, lower=True),
    "final_margin": dict(col="final_margin", kind="sequential", label="최종 MARGIN", unit="%", quality=True, lower=True),
    "Tilt": dict(col="tilt_um_per_layer", scale=100.0, unit="µm/100층", kind="sequential", label="Tilt 크기 |g|",
                 floor="tilt_um_per_100"),
    "Shape": dict(col="shape_label", kind="categorical", label="형상 유형", unit=""),
    # C1 원인: the bar's main factor group (its cause layer) as a category — the cell's `shape` carries the group key
    "main_factor": dict(col="margin_main_group", kind="categorical", label="주 요인 (Main factor)", unit="", cause=True),
    "Tilt_MD": dict(col="tilt_x_um_per_layer", scale=100.0, unit="µm/100층", kind="diverging", label="경사 MD 성분 (Tilt MD) ±",
                    t="tilt_x_um_per_layer_t", floor="tilt_um_per_100"),
    "Tilt_CD": dict(col="tilt_y_um_per_layer", scale=100.0, unit="µm/100층", kind="diverging", label="경사 CD 성분 (Tilt CD) ±",
                    t="tilt_y_um_per_layer_t", floor="tilt_um_per_100"),
    "Bow": dict(col="bow_um", unit="µm", kind="sequential", label="Bow", floor="bow_um"),
    "Scale": dict(col="scale_profile_um", unit="µm", kind="diverging", label="Scale-profile (호리병−/배럴+)",
                  floor="scale_profile_um"),
    "Twist": dict(col="twist_um_per_100", unit="µm/100층", kind="sequential", label="Twist 크기", abs=True,
                  floor="twist_um_per_100"),
    "Zigzag": dict(col="zigzag_um_per_100", unit="µm/100층", kind="sequential", label="Zigzag 드리프트",
                   floor="zigzag_um_per_100"),
    "Overlap": dict(col="overlap_loss_um", unit="µm", kind="sequential", label="겹침 손실"),
    "BSI": dict(col="bsi", unit="", kind="sequential", label="BSI"),
    "Periodicity": dict(col="period_amp_um", unit="µm", kind="sequential", label="Periodicity", floor="periodic_amp_um"),
    "Envelope": dict(col="envelope_rms_um", unit="µm", kind="sequential", label="Envelope"),
    "Placement": dict(col="b_rel_norm_um", unit="µm", kind="sequential", label="배치 B (R1 기준)"),
}
COL_MODES = ("bar", "norm", "cum")
TIME_MODE = "time"  # S5-21b 경과 시간 (5단계 차례 7 걸음 3): minutes from the roll's start — not precomputed (asked when chosen)
# flag bits of a cell
NG, MISMATCH, UNCERTAIN, RESTARTS, SUSPECT, UNUSABLE, CAM_OFF = 1, 2, 4, 8, 16, 32, 64  # CAM_OFF: C2 (a camera OFF)


@lru_cache(maxsize=1)
def settings() -> dict:
    return {k: v for k, v in json.loads(SETTINGS_PATH.read_text(encoding="utf-8")).items() if not k.startswith("_")}


def _iso(t) -> str | None:
    return pd.Timestamp(t).isoformat() if pd.notna(t) else None


def _sig(spec: dict, metric: str, r, th: dict) -> int:
    """2 confirmed, 1 weak signal, 0 not significant, −1 no significance concept."""
    if spec.get("t"):
        t = getattr(r, spec["t"], np.nan)
        if not np.isfinite(t):
            return -1
        return 2 if abs(t) > th["t_min"] else 1 if abs(t) > th["t_weak"] else 0
    s = agg.significance(metric, r)
    return {"confirmed": 2, "weak": 1, "none": 0}.get(s, -1)


def _value_ci(spec: dict, r) -> tuple[float, float, float]:
    col, scale = spec["col"], spec.get("scale", 1.0)
    v = getattr(r, col, np.nan)
    lo = getattr(r, f"{col}_ci95_lo", np.nan)
    hi = getattr(r, f"{col}_ci95_hi", np.nan)
    v, lo, hi = (float(x) * scale if x is not None and np.isfinite(x) else np.nan for x in (v, lo, hi))
    if spec.get("abs") and np.isfinite(v):
        if np.isfinite(lo) and np.isfinite(hi):
            lo, hi = (0.0, max(abs(lo), abs(hi))) if lo <= 0 <= hi else tuple(sorted((abs(lo), abs(hi))))
        v = abs(v)
    return v, lo, hi


def _attach_ng(h: pd.DataFrame) -> dict[int, int]:
    """NG row index → host valid row index within one roll (same file, else next, else previous)."""
    valid = h.index[h["status"] == "valid"].tolist()
    out = {}
    if not valid:
        return out
    by_ident = {}
    for i in valid:
        by_ident.setdefault(h.at[i, "identity"], i)
    for i in h.index[h["status"] == "ng"]:
        host = by_ident.get(h.at[i, "identity"])
        if host is None:
            later = [j for j in valid if h.at[j, "pos"] >= h.at[i, "pos"]]
            host = later[0] if later else valid[-1]
        out[i] = host
    return out


def cell_table(eq: str, product: str, metric: str, col_mode: str) -> dict:
    """Whole-roll cell table (cached per dataset key): positions, values, flags, attached NG lists."""
    cfg = settings()
    pitch = store.nominal_for(product).pattern_pitch_mm
    key = ("matrix-cells", eq, product, metric, col_mode, bool(cfg["count_ng_layers_as_consumed"]), pitch, store.key)
    return store.memo(key, lambda: _cell_table(eq, product, metric, col_mode, cfg, pitch))


def _dummies() -> dict[str, int]:
    """uid → the bar's dummy-layer count (U-133 — from its `src`; only the bars that have some)."""
    from .layer_name import dummy_of
    bf = getattr(store, "bf", None)
    if bf is None or "src" not in getattr(bf, "columns", ()):
        return {}
    out = {}
    for uid, src in zip(bf["uid"], bf["src"]):
        n = dummy_of(src)
        if n:
            out[str(uid)] = n
    return out


def roll_cum(h: pd.DataFrame, cfg: dict, dmy: dict[str, int] | None = None) -> tuple[dict[str, int], int]:
    """'누적 적층 수' of one roll (U-133 — 검토 S7-114 §2): each bar's first layer from the roll's start (its dummies stacked
    first) and the roll's total — NG bars count only when NG sheets count as consumed (else they are left out, as the matrix
    leaves them). The matrix's cum axis and the roll-position card read it."""
    dmy = _dummies() if dmy is None else dmy
    own = bool(cfg["count_ng_layers_as_consumed"])
    out: dict[str, int] = {}
    cum = 0
    for r in h.itertuples():
        if r.status == "ng" and not own:
            continue
        cum += dmy.get(r.uid, 0)
        out[str(r.uid)] = cum
        cum += int(r.n_layers)
    return out, cum


def _cell_table(eq: str, product: str, metric: str, col_mode: str, cfg: dict, pitch: float) -> dict:
    spec = MATRIX_METRICS[metric]
    th = indices.thresholds()["labels"]
    qt = quality.bar_quality() if spec.get("quality") else None
    g = agg.ordered(eq, product)
    ng_own_cell = (col_mode == "cum" and bool(cfg["count_ng_layers_as_consumed"])) or col_mode == TIME_MODE  # (경과 시간: an NG bar at its own time)
    rows, cells, aborted = [], [], []
    dmy = _dummies()
    for rid, h in g.groupby("roll_id", sort=False):
        ri = len(rows)
        hosts = {} if ng_own_cell else _attach_ng(h)
        abort_lists: dict[int, list] = {}
        for i, host in hosts.items():
            abort_lists.setdefault(host, []).append({"label": str(h.at[i, "label"]), "n_layers": int(h.at[i, "n_layers"]),
                                                     "end_time": _iso(h.at[i, "end_time"])})
        n_valid = int((h["status"] == "valid").sum())
        pos = cum = 0
        xs = roll_cum(h, cfg, dmy)[0] if col_mode == "cum" else {}  # (the one count — S7-114 §2)
        if col_mode == TIME_MODE:  # the roll's start: its first bar's — its dummies' first row when it has them (src.dummy.t_from)
            starts = [pd.Timestamp(x) for x in h["start_time"].dropna()] + [t for t in (_dummy_from(getattr(r, "src", None)) for r in h.itertuples()) if t is not None]
            t_roll = min(starts) if starts else None
            t_end = 0.0
            no_time = 0  # (S5-27 §3: a bar without a start time has no place on this axis — not drawn, counted)
        for i, r in zip(h.index, h.itertuples()):
            is_ng = r.status == "ng"
            if is_ng and not ng_own_cell:
                continue
            n_lay = int(r.n_layers)
            nd = dmy.get(r.uid, 0)
            if col_mode == "cum":
                cum += nd  # (the dummies stacked first — the axis only: the cell's value · colour · grade · means stay)
            d0 = None
            if col_mode == TIME_MODE:
                a, e = pd.Timestamp(r.start_time), pd.Timestamp(r.end_time)
                if t_roll is None or pd.isna(a):
                    no_time += 1
                    continue
                x0 = (a - t_roll).total_seconds() / 60 if t_roll is not None and pd.notna(a) else 0.0
                x1 = (e - t_roll).total_seconds() / 60 if t_roll is not None and pd.notna(e) else x0
                df_ = _dummy_from(getattr(r, "src", None))
                d0 = (df_ - t_roll).total_seconds() / 60 if df_ is not None and t_roll is not None else None
                t_end = max(t_end, x1)
            elif col_mode == "bar":
                x0, x1 = pos, pos + 1
            elif col_mode == "norm":
                x0, x1 = pos / n_valid, (pos + 1) / n_valid
            else:
                x0 = xs.get(str(r.uid), cum); x1 = x0 + n_lay
            if not is_ng:
                pos += 1
            cum += n_lay
            fl = agg._flags(r)
            flags = ((NG if is_ng else 0) | (MISMATCH if r.layer_mismatch else 0)
                     | (UNCERTAIN if r.epoch_uncertain else 0) | (RESTARTS if fl.get("restarts", 0) else 0)
                     | (SUSPECT if r.measurement_suspect else 0) | (UNUSABLE if not r.usable else 0)
                     | (CAM_OFF if fl.get("cam_off") or fl.get("cam_off_layers") else 0))
            if spec["kind"] == "categorical" or is_ng:
                v = lo = hi = np.nan
                sig = -1
            elif spec.get("quality"):
                x = qt.at[r.uid, spec["col"]] if r.uid in qt.index else np.nan
                v = float(x) * spec.get("scale", 1.0) if x is not None and pd.notna(x) else np.nan
                lo = hi = np.nan
                sig = -1
            else:
                v, lo, hi = _value_ci(spec, r)
                sig = _sig(spec, metric, r, th) if np.isfinite(v) else -1
            ab = -1
            if i in abort_lists:
                ab = len(aborted)
                aborted.append(abort_lists[i])
            # aggregates: valid usable bars; Placement (R1-relative) also excludes epoch-uncertain bars
            use = bool(r.in_stats) and not (metric == "Placement" and r.epoch_uncertain)
            cat = getattr(r, spec["col"], None) if spec.get("cause") else r.shape_label
            cells.append((ri, x0, x1, r.uid, r.label, _iso(r.start_time), v, lo, hi, sig,
                          cat if isinstance(cat, str) and cat else ("none" if spec.get("cause") else "unusable"), flags, n_lay,
                          agg._f(r.ref_layers), ab, use, r.epoch_id, nd, d0))
        valid = h[h["status"] == "valid"]
        rows.append({"roll_id": str(rid), "start": _iso(h["start_time"].min()), "end": _iso(h["end_time"].max()),
                     "epoch_id": str(valid["epoch_id"].iloc[0] if len(valid) else h["epoch_id"].iloc[0]),
                     "epoch_ids": sorted({str(e) for e in h["epoch_id"]}), "n_valid": n_valid,
                     "n_ng": int((h["status"] == "ng").sum()), "x_max": float(t_end if col_mode == TIME_MODE else cum if col_mode == "cum" else
                                                                                  (1.0 if col_mode == "norm" else n_valid)),
                     "manual": [str(u) for u in h.loc[h["roll_manual"] != "", "uid"]] if "roll_manual" in h else [],
                     **({"no_time": no_time} if col_mode == TIME_MODE and no_time else {})})
    cols = ["row", "x0", "x1", "uid", "label", "time", "value", "lo", "hi", "sig", "shape", "flags", "n_layers",
            "ref_layers", "aborted", "use", "epoch_id", "dummy", "d0"]
    df = pd.DataFrame(cells, columns=cols)
    df["t"] = pd.to_datetime(df["time"], format="ISO8601")
    return {"rows": rows, "cells": df, "aborted": aborted, "pitch_mm": pitch, "g": g}


def _dummy_from(src) -> pd.Timestamp | None:
    """src.dummy.t_from — when the bar's dummy layers began (the receiver writes it since U-133)."""
    try:
        d = (json.loads(src) if isinstance(src, str) and src else {}).get("dummy") or {}
        return pd.Timestamp(d["t_from"]) if d.get("t_from") else None
    except (ValueError, TypeError, KeyError):
        return None


def _drops(uid: str) -> list[dict]:
    """C4: the layers where the bar's grade dropped (bar table margin_drops: [{layer, from, to}])."""
    bf = store.bf
    row = bf.loc[bf["uid"] == uid, "margin_drops"] if "margin_drops" in bf else pd.Series(dtype=object)
    try:
        return json.loads(row.iloc[0]) if len(row) and isinstance(row.iloc[0], str) and row.iloc[0] else []
    except ValueError:
        return []


def _cell_causes(uids: pd.Series) -> dict:
    """Per cell (PLAN H8): the bar's main factor and its group at the cause layer (bar table), None = no split."""
    bf = store.bf.set_index("uid") if "margin_main_group" in store.bf else None
    get = (lambda u, c: (None if bf is None or u not in bf.index or not isinstance(bf.at[u, c], str) or not bf.at[u, c] else bf.at[u, c]))
    return {"main_group": [get(u, "margin_main_group") for u in uids], "main_factor": [get(u, "margin_main_factor") for u in uids]}


def _cell_grades(uids: pd.Series) -> dict:
    """Per cell (PLAN H5·H6): the bar's final grade letter and its layer-grade shares [A, B, C, D, E] (null = none)."""
    q = quality.bar_quality()
    fin, ratio = [], []
    for u in uids:
        if u in q.index:
            r = q.loc[u]
            fin.append(quality.grade_letter(r["final"]))
            ratio.append([round(float(r[f"r_{g}"]), 4) for g in quality.GRADES])
        else:
            fin.append(None)
            ratio.append(None)
    return {"final_grade": fin, "grade_ratio": ratio}


def _mean_ci(v: np.ndarray) -> tuple[float | None, float | None, float | None]:
    v = v[np.isfinite(v)]
    if not len(v):
        return None, None, None
    m = float(v.mean())
    if len(v) < 2:
        return m, None, None
    h = float(sstats.t.ppf(0.975, len(v) - 1) * v.std(ddof=1) / np.sqrt(len(v)))
    return m, m - h, m + h


def _pct(v: np.ndarray) -> list[float] | None:
    v = v[np.isfinite(v)]
    return [float(np.percentile(v, 2)), float(np.percentile(v, 98))] if len(v) else None


def _bins(col_mode: str, x_max: float, cfg: dict) -> np.ndarray:
    if col_mode == "bar":
        return np.arange(0, int(np.ceil(x_max)) + 1, dtype=float)
    if col_mode == "norm":
        return np.linspace(0.0, 1.0, int(cfg["norm_bins"]) + 1)
    step = float(cfg["cum_layer_bin"])
    return np.arange(0.0, max(step, np.ceil(x_max / step) * step) + step / 2, step)


def _hist(t: pd.Series, cfg: dict) -> dict:
    t = t.dropna()
    if not len(t):
        return {"start": None, "bin_minutes": cfg["hist_bin_minutes"], "counts": []}
    bm = int(cfg["hist_bin_minutes"])
    t0 = t.min().floor("h")
    span = (t.max() - t0).total_seconds() / 60.0
    while span / bm > cfg["hist_max_bins"]:
        bm *= 2
    idx = ((t - t0).dt.total_seconds() // (bm * 60)).astype(int)
    counts = np.bincount(idx, minlength=int(idx.max()) + 1)
    return {"start": t0.isoformat(), "bin_minutes": bm, "counts": counts.astype(int).tolist()}


def _roll_bin_values(du: pd.DataFrame, col_mode: str, edges: np.ndarray) -> dict[int, np.ndarray]:
    """Per roll (row): its value in each bin (NaN = no contribution), one value per roll and bin.

    bar:  mean of the cells whose centre lies in the column
    norm: cell values linearly interpolated at the bin centres (ends: nearest cell), so every roll
          contributes to every bin whatever its bar count
    cum:  overlap-weighted mean of the cells overlapping the bin (weight = overlap length)
    """
    nb = len(edges) - 1
    out = {}
    for row, h in du.groupby("row"):
        x0, x1, v = h["x0"].to_numpy(float), h["x1"].to_numpy(float), h["value"].to_numpy(float)
        c = (x0 + x1) / 2
        vals = np.full(nb, np.nan)
        if col_mode == "norm":
            o = np.argsort(c)
            vals = np.interp((edges[:-1] + edges[1:]) / 2, c[o], v[o])
        elif col_mode == "cum":
            ov = np.clip(np.minimum(x1[:, None], edges[None, 1:]) - np.maximum(x0[:, None], edges[None, :-1]), 0, None)
            w = ov.sum(axis=0)
            with np.errstate(invalid="ignore"):
                vals = np.where(w > 0, (ov * v[:, None]).sum(axis=0) / w, np.nan)
        else:
            b = np.clip(np.searchsorted(edges, c, side="right") - 1, 0, nb - 1)
            for k in np.unique(b):
                vals[k] = v[b == k].mean()
        out[int(row)] = vals
    return out


def column_profile(du: pd.DataFrame, col_mode: str, edges: np.ndarray, min_n: int) -> list[dict]:
    """Column-mean ± 95% CI per bin over rolls (n = contributing rolls; bins with n < min_n omitted)."""
    per = _roll_bin_values(du, col_mode, edges)
    if not per:
        return []
    m = np.vstack(list(per.values()))
    out = []
    for k in range(len(edges) - 1):
        v = m[:, k][np.isfinite(m[:, k])]
        if len(v) < min_n:
            continue
        mval, lo, hi = _mean_ci(v)
        out.append({"x0": float(edges[k]), "x1": float(edges[k + 1]), "mean": mval, "lo": lo, "hi": hi, "n": int(len(v))})
    return out


def roll_source(g: pd.DataFrame) -> str:
    if not len(g):
        return "none"
    if "roll_db" in g and g["roll_db"].notna().all():
        return "db"
    if g["roll_estimated"].all():
        return "estimated"
    return "none" if set(g["roll_id"].astype(str)) == {"ROLL_ALL"} else "roll_map"


def matrix(eq: str, product: str, metric: str, col_mode: str, t_from: pd.Timestamp | None = None,
           t_to: pd.Timestamp | None = None, only_rolls: set[str] | None = None) -> dict:
    """The whole answer is kept per dataset (P9: a repeated ③ request costs nothing while a load runs); the
    settings and the roll overrides are part of the key."""
    cfg = settings()
    ov = store.data.rolls_override if store.data is not None else {}
    key = ("matrix", eq, product, metric, col_mode, t_from, t_to, tuple(sorted(only_rolls or ())),
           json.dumps(cfg, sort_keys=True, default=str), json.dumps(ov, sort_keys=True, default=str),
           json.dumps(dataset.loader_settings(), sort_keys=True, default=str), store.nominal_for(product).pattern_pitch_mm,
           json.dumps(indices.thresholds(), sort_keys=True, default=str), store.key)
    return store.memo(key, lambda: _matrix(eq, product, metric, col_mode, t_from, t_to, only_rolls))


def _matrix(eq: str, product: str, metric: str, col_mode: str, t_from: pd.Timestamp | None,
            t_to: pd.Timestamp | None, only_rolls: set[str] | None) -> dict:
    cfg = settings()
    spec = MATRIX_METRICS[metric]
    tab = cell_table(eq, product, metric, col_mode)
    df, rows_all, g = tab["cells"], tab["rows"], tab["g"]
    mask = np.ones(len(df), bool)
    if t_from is not None:
        mask &= (df["t"] >= t_from).to_numpy()
    if t_to is not None:
        mask &= (df["t"] <= t_to).to_numpy()
    if only_rolls:  # rolls picked in ② (same equipment · model)
        keep_rows = {i for i, r in enumerate(rows_all) if r["roll_id"] in only_rolls}
        mask &= df["row"].isin(keep_rows).to_numpy()
    d = df[mask]
    shown = sorted(set(d["row"].tolist()))
    remap = {r: k for k, r in enumerate(shown)}
    num = spec["kind"] != "categorical"
    rows = []
    for r in shown:
        info = dict(rows_all[r])
        c = d[d["row"] == r]
        cu = c[c["use"]]
        info["n_cells"] = int(len(c))
        info["n"] = int(np.isfinite(cu["value"]).sum()) if num else int(len(cu))
        info["mean"], info["ci_lo"], info["ci_hi"] = _mean_ci(cu["value"].to_numpy(float)) if num else (None, None, None)
        info["label_counts"] = {k: int(v) for k, v in cu["shape"].value_counts().items()}
        info["grade_dist"] = quality.distribution(c["uid"], ["ng" if f & NG else "valid" for f in c["flags"]])  # H7
        rows.append(info)
    # column-mean profile across displayed rolls: one value per roll and bin, then mean ± t CI over rolls
    profile = []
    if num and len(d) and col_mode != TIME_MODE:  # (경과 시간: no column means — a column is not the same place in every roll)
        du = d[d["use"] & np.isfinite(d["value"])]
        x_max = max((r["x_max"] for r in rows_all), default=1.0)
        profile = column_profile(du, col_mode, _bins(col_mode, x_max, cfg), int(cfg["min_profile_n"]))
    use_all = df["use"].to_numpy(bool)
    th = indices.thresholds()["labels"]
    floor = th.get(spec["floor"]) if spec.get("floor") else None
    ov = store.data.rolls_override if store.data is not None else {}
    src = roll_source(g)
    status = [s for s in rolls.override_status(store.bf, ov) if s["equip_id"] in (None, eq) and s["product"] in (None, product)]
    if src != "estimated":
        for s in status:
            s["applied"], s["reason"] = False, {"roll_map": "roll_map 사용 중", "db": "DB Roll 필드 사용 중"}.get(src, "시각 없음")
    cfg_l = dataset.loader_settings()
    rule = rolls.rule_settings(cfg_l, ov)
    overridden = ov.get("gap_minutes") is not None or ov.get("gap_enabled") is not None
    st = g["start_time"].dropna()
    return {
        "equip_id": eq, "product": product, "metric": metric, "label": spec["label"], "unit": spec["unit"],
        "kind": spec["kind"], "lower_is_worse": bool(spec.get("lower")), "col_mode": col_mode,
        "axis": {"unit": {"bar": "bar", "norm": "frac", "cum": "m" if tab["pitch_mm"] else "layers", TIME_MODE: "min"}[col_mode],
                 **({"profile_off": "시각이 롤마다 달라 열이 같은 위치가 아님"} if col_mode == TIME_MODE else {}),
                 "max": max((r["x_max"] for r in rows_all), default=0.0), "pitch_mm": tab["pitch_mm"],
                 "bin": cfg["cum_layer_bin"] if col_mode == "cum" else None,
                 "ng_consumed": bool(cfg["count_ng_layers_as_consumed"])},
        "roll_source": src, "roll_rule": rule["rule"], "gap_enabled": rule["gap_enabled"], "gap_minutes": rule["gap_minutes"],
        "gap_default": float(cfg_l["roll_gap_minutes"]), "gap_overridden": overridden,
        "gap_db": float(cfg_l.get("roll_gap_minutes_db", 180)),  # DB rolls: a pause longer than this starts a new roll
        "overrides": status, "n_overrides": len(status),
        "rolls_version": ov.get("version"), "rolls_by": ov.get("by"),
        "rows": rows,
        "cells": {
            "row": [remap[r] for r in d["row"]], "x0": d["x0"].astype(float).tolist(), "x1": d["x1"].astype(float).tolist(),
            "uid": d["uid"].tolist(), "label": d["label"].tolist(), "time": d["time"].tolist(),
            "value": [agg._f(v) for v in d["value"]], "lo": [agg._f(v) for v in d["lo"]],
            "hi": [agg._f(v) for v in d["hi"]], "sig": d["sig"].astype(int).tolist(), "shape": d["shape"].tolist(),
            "flags": d["flags"].astype(int).tolist(), "n_layers": d["n_layers"].astype(int).tolist(),
            "ref_layers": [agg._f(v) for v in d["ref_layers"]], "aborted": d["aborted"].astype(int).tolist(),
            "use": d["use"].astype(bool).tolist(), "epoch_id": d["epoch_id"].astype(str).tolist(),
            **_cell_grades(d["uid"]), **_cell_causes(d["uid"]),
            # (U-133: each bar's dummy layers — sent only when some bar has them, so a table without them reads as before)
            **({"dummy": d["dummy"].astype(int).tolist()} if bool((d["dummy"] > 0).any()) else {}),
            # (경과 시간: where a dummy bar's dummy band starts — minutes, the dummies' first row; a data set loaded before
            #  U-133 has none: its cells have no band)
            **({"d0": [None if v is None or not np.isfinite(v) else round(float(v), 2) for v in d["d0"]]} if col_mode == TIME_MODE else {})},
        "aborted": tab["aborted"],
        "profile": profile,
        "ranges": {"auto": _pct(d.loc[d["use"], "value"].to_numpy(float)) if num else None,
                   "all": _pct(df.loc[use_all, "value"].to_numpy(float)) if num else None},
        "floor": floor, "epochs": agg.epochs(eq, g),
        "hist": _hist(df["t"], cfg),
        "period": [st.min().isoformat(), st.max().isoformat()] if len(st) else None,
        "n_rolls": len(rows), "n_bars": int(sum(1 for f in d["flags"] if not f & NG)),
        "n_rolls_total": len(rows_all),
    }


def precompute(eq: str, product: str) -> None:
    for mode in COL_MODES:
        cell_table(eq, product, "Tilt", mode)


# ---------------------------------------------------------------- layer heatmap of one roll

LAYER_PARAMS = {"tx": "µm", "ty": "µm", "t": "µm", "s": "µm", "rot": "µm", "residual": "µm", "grade": "",
                "margin_min": "%"}
QUALITY_PARAMS = ("grade", "margin_min")  # DB bars only (D2 2.4): the DB's value, else ours, else none


def _odd_of(lay: dict) -> np.ndarray:
    o = lay.get("odd")
    if o is None or pd.isna(pd.Series(o)).any():
        return np.asarray(lay["layer_idx"]) % 2 == 1
    return np.asarray(o, dtype=bool)


def layer_quality(uid: str, param: str, z: np.ndarray) -> tuple[np.ndarray, list | None]:
    """grade = the DB GRADE (1–5 = A–E, 5 = 경사 불량), else ours (A–D, the analysis core — D3); margin_min =
    the smallest DB L / W_Margin_i of the layer, else ours (official N = 20). Per layer number z; NaN = none
    (file bars). Also the bar's [A, B, C] (medians) for the colours. The same values as ④ (store.bar_margin)."""
    from .store import bar_margin
    mg = bar_margin(uid, store.key)
    out = np.full(len(z), np.nan)
    if mg is None:
        return out, None
    at = {int(x): i for i, x in enumerate(mg["layer_idx"])}
    idx = np.array([at.get(int(x), -1) for x in z])
    ok = idx >= 0
    lim = [float(np.nanmedian(mg[k])) if np.isfinite(mg[k]).any() else None for k in ("A", "B", "C")]
    with np.errstate(all="ignore"), warnings.catch_warnings():  # (RC8 A1: a layer with every camera off — NaN, no warning)
        warnings.simplefilter("ignore", RuntimeWarning)
        if param == "margin_min":
            db = np.nanmin(np.concatenate([mg["l_db"], mg["w_db"]], axis=1), axis=1) if mg["l_db"].size else np.full(len(idx), np.nan)
            calc = np.nanmin(np.concatenate([mg["l_calc"], mg["w_calc"]], axis=1), axis=1) if mg["l_calc"].size else np.full(len(idx), np.nan)
            v = np.where(np.isfinite(db), db, calc)
        else:
            lay = store.layers[uid]
            dbg = pd.to_numeric(pd.Series(lay.get("grade", np.full(len(mg["layer_idx"]), np.nan))), errors="coerce").to_numpy(float)
            dbg = np.where((dbg >= 1) & (dbg <= 5), dbg, np.nan)
            v = np.where(np.isfinite(dbg), dbg, mg["grade_calc"])
    out[ok] = v[idx[ok]]
    return out, lim


def roll_layers(eq: str, product: str, roll_id: str, param: str, mode: str = "all", ref: str = "datum",
                n: int | None = None) -> dict:
    """Per-layer values of the valid segments of one roll at their matrix positions (bar mode).

    Values are the per-layer decomposition after removing the design odd/even offset, relative to
    the standard Datum of layers 1…N (the same N as ④): t_x, t_y, |t|, s̄ = (s_x+s_y)/2, θ, residual; and
    for DB bars grade / margin_min (layer_quality, not the Datum's N). values[k][j] = value of bar k at
    layer number j+1 (None where the bar has no layer) for every layer; bars[k]["odd"][j] = that layer's
    parity (the odd column, None where no layer) — the screen dims the other parity of the parity view
    (#10, one meaning on ③ and ④); `mode` is kept in the answer for that view only.
    """
    key = ("roll-layers", eq, product, roll_id, param, mode, ref, n, store.key)
    return store.memo(key, lambda: _roll_layers(eq, product, roll_id, param, mode, ref, n))


def _layer_minutes(uid: str, z: np.ndarray) -> list | None:
    """C5: per layer number (1 … max) the minutes since the bar's first layer (None where unknown or no time)."""
    v = store.view
    rows = v.rows(uid, "layers") if v is not None else None
    if rows is None or not len(rows) or "time" not in rows:
        return None
    t = pd.to_datetime(rows.set_index("layer_idx")["time"], errors="coerce", format="ISO8601")
    t = t[~t.index.duplicated()].reindex(z)
    if t.notna().sum() < 2:
        return None
    m = (t - t.min()).dt.total_seconds() / 60.0
    out = np.full(int(z.max()) if len(z) else 0, np.nan)
    out[z - 1] = m.to_numpy(float)
    return [None if not np.isfinite(x) else round(float(x), 2) for x in out]


def _roll_layers(eq: str, product: str, roll_id: str, param: str, mode: str, ref: str, n: int | None) -> dict:
    from .store import bar_params
    tab = cell_table(eq, product, "Tilt", "bar")
    rows = tab["rows"]
    ri = next((i for i, r in enumerate(rows) if r["roll_id"] == roll_id), None)
    if ri is None:
        raise KeyError(roll_id)
    df = tab["cells"]
    c = df[(df["row"] == ri) & ((df["flags"] & NG) == 0)].sort_values("x0")
    bars, values = [], []
    for r in c.itertuples():
        lay = store.layers.get(r.uid)
        bars.append({"uid": r.uid, "label": r.label, "pos": int(r.x0), "time": r.time, "n_layers": int(r.n_layers),
                     "ref_layers": agg._f(r.ref_layers), "layer_mismatch": bool(r.flags & MISMATCH),
                     "restarts": bool(r.aborted >= 0), "aborted": tab["aborted"][r.aborted] if r.aborted >= 0 else [],
                     "usable": lay is not None, "drops": _drops(r.uid)})
        if lay is None:
            values.append([])
            continue
        z = lay["layer_idx"].astype(int)
        par = np.full(int(z.max()) if len(z) else 0, None, dtype=object)
        par[z - 1] = _odd_of(lay).tolist()
        bars[-1]["odd"] = par.tolist()
        bars[-1]["t_min"] = _layer_minutes(r.uid, z)  # C5: the heatmap's 경과 시간 axis
        if param in QUALITY_PARAMS:
            v, bars[-1]["limits"] = layer_quality(r.uid, param, z)
            col = np.full(int(z.max()) if len(z) else 0, np.nan)
            col[z - 1] = v
            values.append([None if not np.isfinite(x) else round(float(x), 3) for x in col])
            continue
        pr = bar_params(r.uid, n, store.key)
        if param == "t":
            v = np.hypot(pr["tx"], pr["ty"])
        elif param == "s":
            v = (pr["dx"] + pr["dy"]) / 2
        else:
            v = np.asarray(pr[param], dtype=float)
        col = np.full(int(z.max()) if len(z) else 0, np.nan)
        col[z - 1] = v
        values.append([None if not np.isfinite(x) else round(float(x), 3) for x in col])
    out = {"equip_id": eq, "product": product, "roll_id": roll_id, "start": rows[ri]["start"], "param": param,
           "unit": LAYER_PARAMS[param], "mode": mode, "n_cols": int(max((r["n_valid"] for r in rows), default=0)),
           "max_layer": int(max((len(v) for v in values), default=0)), "bars": bars, "values": values}
    return out
