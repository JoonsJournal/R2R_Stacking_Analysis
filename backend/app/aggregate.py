"""Ribbon / pooled aggregates per (equipment, product), cached in store.agg.

NG segments are shown (diagnostic) but never enter trends, roll statistics or pooling;
layer-count-mismatch bars are excluded from pooling only (D1 §4, §6).
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from barshape import indices, pooling
from barshape.dbsource import timing

from . import quality
from .store import store

# Ribbon metrics: name -> (bar_features column, scale, unit)
METRICS = {
    "Tilt": ("tilt_um_per_layer", 100.0, "µm/100층"),
    "Tilt_MD": ("tilt_x_um_per_layer", 100.0, "µm/100층"),  # H15: signed components, roll value = mean of the bars'
    "Tilt_CD": ("tilt_y_um_per_layer", 100.0, "µm/100층"),
    "Bow": ("bow_um", 1.0, "µm"),
    "Zigzag": ("zigzag_um_per_100", 1.0, "µm/100층"),
    "Scale": ("scale_profile_um", 1.0, "µm"),
    "Twist": ("twist_um_per_100", 1.0, "µm/100층"),
    "Periodicity": ("period_amp_um", 1.0, "µm"),
    "Overlap": ("overlap_loss_um", 1.0, "µm"),
    "Envelope": ("envelope_rms_um", 1.0, "µm"),
    "BSI": ("bsi", 1.0, ""),
    "Placement": ("b_rel_norm_um", 1.0, "µm"),
}
# ② quality colour indices (PLAN H3, 5.9): name -> (roll distribution key, scale, unit). "final_grade" colours each
# bar by its final grade (stripes); zoomed out a roll takes the colour of its share of C-or-worse bars.
QUALITY_METRICS = {
    "final_grade": ("p_le_c", 100.0, "%"),
    "le_c": ("p_le_c", 100.0, "%"),
    "le_b": ("p_le_b", 100.0, "%"),  # H14: the same index with the [B | C] choice on B
    "d_bars": ("p_d", 100.0, "%"),
    "a_bars": ("p_a", 100.0, "%"),
    "score": ("score", 1.0, "점"),
    "final_margin": ("margin_mean", 1.0, "%"),  # 평균 최종 MARGIN (the DB's, else ours)
    "first_drop": ("first_drop_mean", 1.0, "층"),  # C1: 평균 첫 등급 하락 층
    "main_factor": (None, 1.0, ""),  # C1: the roll's main factor group (the most frequent among its B-or-worse bars)
}
# Ribbon metrics backed by a t statistic → label kinds (two-tier significance)
METRIC_KINDS = {"Tilt": {"tilt"}, "Bow": {"bow"}, "Scale": {"waist", "barrel"}, "Twist": {"twist"},
                "Zigzag": {"zigzag"}}
PREFETCH_POOLED = [("scale_profile", 10), ("tilt", 10)]


def _f(v) -> float | None:
    return float(v) if v is not None and np.isfinite(v) else None


def kinds(v) -> list[str]:
    return [k for k in (v or "").split(",") if k]


def default_product(eq: str) -> str | None:
    ps = store.products(eq)
    return ps[0] if ps else None


def ordered(eq: str, product: str) -> pd.DataFrame:
    g = store.frame(eq, product)
    return g.sort_values(["pos", "seg_no"]).reset_index(drop=True)


def rolls(g: pd.DataFrame) -> list[dict]:
    out = []
    for rid, h in g.groupby("roll_id", sort=False):
        valid = h[h["in_stats"]]
        out.append({"roll_id": str(rid), "bar_from": int(h.bar_id.iloc[0]), "bar_to": int(h.bar_id.iloc[-1]),
                    "index_from": int(h.index.min()), "index_to": int(h.index.max()),
                    "estimated": bool(h.roll_estimated.iloc[0]), "n_bars": int(len(valid)),
                    "n_ng": int(h["ng"].sum()), "n_layer_mismatch": int(h["layer_mismatch"].sum()),
                    "ref_layers": _f(h.ref_layers.dropna().iloc[0]) if h.ref_layers.notna().any() else None})
    return sorted(out, key=lambda r: r["index_from"])


def epochs(eq: str, g: pd.DataFrame) -> list[dict]:
    """Boundaries of this equipment as seen by one product (g = its ordered rows).

    index = first row of the new epoch in this product; evidence = detected | self | propagated |
    maintenance (D1 §7); interval = [last old bar end, first new bar start] of the detection.
    """
    et = store.data.epoch_table
    if et is None or et.empty:
        return []
    out = []
    product = g["product"].iloc[0] if len(g) else None
    ep_idx = g["epoch_id"].map(lambda e: int(str(e).rsplit("-E", 1)[-1])).to_numpy() if len(g) else np.array([])
    for k, r in enumerate(et[et.equip_id == eq].itertuples(), 1):
        hit = np.nonzero(ep_idx >= k)[0]
        idx = int(hit[0]) if len(hit) else len(g)
        bar_after = int(g.bar_id.iloc[idx]) if idx < len(g) else int(r.bar_after)
        detected = json.loads(r.detected_in) if isinstance(r.detected_in, str) else []
        ev = json.loads(r.evidence).get(product, "propagated") if isinstance(getattr(r, "evidence", None), str) else (
            "detected" if product in detected else r.source)
        out.append({"epoch_id": r.epoch_id, "bar_after": bar_after, "index": idx, "source": r.source,
                    "confirmed_by_detection": bool(r.confirmed_by_detection), "jump_um": json.loads(r.jump_um),
                    "detected_in": detected, "boundary_time": r.boundary_time if isinstance(r.boundary_time, str) else None,
                    "interval": [r.interval_lo, r.interval_hi] if isinstance(getattr(r, "interval_lo", None), str) else None,
                    "evidence": ev, "propagated": ev == "propagated",
                    "n_uncertain": int((g["epoch_uncertain"] & (ep_idx >= k - 1) & (ep_idx <= k)).sum())
                    if "epoch_uncertain" in g else 0})
    return out


def significance(metric: str, row) -> str | None:
    ks = METRIC_KINDS.get(metric)
    if not ks:
        return None
    if ks & set(kinds(row.shape_kinds)):
        return "confirmed"
    if ks & set(kinds(row.weak_kinds)):
        return "weak"
    return "none"


def _flags(r) -> dict:
    return json.loads(r.flags) if isinstance(r.flags, str) else {}


def ribbon(eq: str, product: str, metric: str) -> dict:
    return store.memo(("ribbon", eq, product, metric, store.key), lambda: _ribbon(eq, product, metric))


def _ribbon(eq: str, product: str, metric: str) -> dict:
    col, scale, unit = METRICS[metric]
    g = ordered(eq, product)
    vals = (g[col].to_numpy(dtype=float) if col in g else np.full(len(g), np.nan)) * scale
    stats = g["in_stats"].to_numpy(bool)
    trend = np.full(len(g), np.nan)
    rl = rolls(g)
    summaries = []
    for r in rl:
        sl = slice(r["index_from"], r["index_to"] + 1)
        idx = np.arange(len(g))[sl]
        mask = stats[sl] & np.isfinite(vals[sl])
        v, x = vals[sl][mask], idx[mask]
        slope = None
        if len(v) >= 2:
            c = np.polyfit(x, v, 1)
            trend[x] = np.polyval(c, x)
            slope = float(c[0])
        sub = g.iloc[sl][stats[sl]]
        summaries.append({
            "roll_id": r["roll_id"], "n_bars": int(mask.sum()), "n_ng": r["n_ng"], "n_layer_mismatch": r["n_layer_mismatch"],
            "mean": _f(v.mean()) if len(v) else None, "median": _f(np.median(v)) if len(v) else None,
            "p90": _f(np.percentile(v, 90)) if len(v) else None, "slope_per_bar": slope,
            "label_counts": {k: int(c) for k, c in sub.shape_label.value_counts().items()}})
    bars = []
    for i, (r, v) in enumerate(zip(g.itertuples(), vals)):
        fl = _flags(r)
        bars.append({
            "uid": r.uid, "label": r.label, "status": r.status, "index": i, "bar_id": int(r.bar_id),
            "roll_id": str(r.roll_id), "epoch_id": str(r.epoch_id), "value": _f(v),
            "shape_label": r.shape_label if isinstance(r.shape_label, str) else "unusable",
            "measurement_suspect": bool(r.measurement_suspect), "significance": significance(metric, r),
            "n_layers": int(r.n_layers), "ref_layers": _f(r.ref_layers), "layer_mismatch": bool(r.layer_mismatch),
            "restarts": int(fl.get("restarts", 0)), "bar_reset": bool(r.bar_reset), "usable": bool(r.usable),
            "epoch_uncertain": bool(getattr(r, "epoch_uncertain", False)),
            "start_time": pd.Timestamp(r.start_time).isoformat() if pd.notna(r.start_time) else None})
    out = {"equip_id": eq, "product": product, "metric": metric, "column": col, "unit": unit, "bars": bars,
           "trend": [_f(t) for t in trend], "rolls": rl, "roll_summary": summaries, "epochs": epochs(eq, g)}
    return out


def pooled(eq: str, product: str, metric: str, k: int) -> list[dict]:
    return store.memo(("pooled", eq, product, metric, k, store.key), lambda: _pooled(eq, product, metric, k))


def _pooled(eq: str, product: str, metric: str, k: int) -> list[dict]:
    g = ordered(eq, product)
    nom = store.nominal_for(product)
    bars = []
    for i, r in enumerate(g.itertuples()):
        if not r.in_pooling or r.uid not in store.layers:
            continue
        lay = store.layers[r.uid]
        bars.append(pooling.BarSeries(i, (product, r.epoch_id, r.roll_id), lay["layer_idx"],
                                      {n: lay[n] for n in pooling.SERIES},
                                      None if lay.get("odd") is None or pd.isna(pd.Series(lay["odd"])).any() else np.asarray(lay["odd"], dtype=bool)))
    wins = pooling.pooled_windows(bars, metric, k, nom.layer_pitch_mm)
    bar_no = g.bar_id.to_numpy()
    for w in wins:
        w["index_from"], w["index_to"] = int(w["bar_from"]), int(w["bar_to"])
        w["bar_from"], w["bar_to"] = int(bar_no[w["index_from"]]), int(bar_no[w["index_to"]])
        w["epoch_id"], w["roll_id"] = str(w["epoch_id"]), str(w["roll_id"])
        w["roll_id"] = w["roll_id"]
    return wins


def precompute(equips: list[str] | None = None, progress=None, pause=None) -> int:
    """Pre-aggregate ribbons (all metrics), default pooled trends and the roll matrix (stage 7).
    pause(): while it is true (a load runs), wait before the next (equipment, model) pair."""
    import time as _time
    bf = store.bf
    if bf.empty:
        return 0
    pairs = [(e, p) for (e, p), _ in bf.groupby(["equip_id", "product"]) if equips is None or e in equips]
    n = 0
    for i, (eq, product) in enumerate(pairs):
        while pause is not None and pause():
            _time.sleep(0.5)
        for metric in METRICS:
            ribbon(eq, product, metric)
        for metric, k in PREFETCH_POOLED:
            pooled(eq, product, metric, k)
        from . import matrix  # noqa: PLC0415  (matrix imports this module)
        matrix.precompute(eq, product)
        n += 1
        if progress:
            progress(i + 1, len(pairs), f"{eq} · {product}")
    return n


def unobservable_notes() -> dict:
    return {k: indices.UNOBSERVABLE_NOTE for k in indices.UNOBSERVABLE}


BAR_MARKS = ("bars", "gaps", "grades", "grade_ng", "bands")


def timeline(metric: str = "Tilt", detail: str = "bar", eqs: list[str] | None = None) -> dict:
    """Rolls of every equipment on the time axis (② 적층 설비 보기): one bar per roll with start / end
    time, model, bar counts, layers, the roll mean of `metric` (valid, usable bars), shape counts, camera
    layout / off and head-cut / still-stacking marks. Cached per dataset."""
    res = store.memo(("timeline", metric, store.key), lambda: _timeline(metric))
    # "still stacking" moves with the clock: judged on every call (site wall clock), never cached
    tz = (store.data.info.get("tz") if store.data is not None else None) or "Asia/Seoul"
    now = timing.site_now(tz)
    keep = set(eqs) if eqs is not None else None

    def roll(r: dict) -> dict:
        out = {**r, "in_progress": timing.in_progress(r["end"], tz, now)}
        if detail == "roll":  # the marks of its bars come with a later request (rows in view first)
            out = {k: x for k, x in out.items() if k not in BAR_MARKS}
            out.update(bars=[], gaps=[], partial=True)
        return out
    return {**res, "now": now.isoformat(timespec="seconds"), "detail": detail, "equipments": [
        {**e, "rolls": [roll(r) for r in e["rolls"]]}
        for e in res["equipments"] if keep is None or e["equip_id"] in keep]}


GAP_MARK_S = 15 * 60  # a pause between two bars longer than this is drawn as a pale stretch (② 롤 막대)


def bar_marks(bf: pd.DataFrame, grade_of: dict | None = None, bands: dict | None = None) -> dict:
    """The bars inside every roll bar, in one pass: (equip_id, product, roll_id) → {bars, gaps} in whole
    seconds from the roll's first bar start (kept small: 290 rolls · 4,705 bars a day at 부산).
    bars = [[start, end], …] in time order, a third item [restart, …] when the bar was restarted (its later
    segments' starts); gaps = [[from, to], …] pauses between bars longer than GAP_MARK_S. With grade_of
    (content_hash → final grade letter), grades = [letter | None, …] aligned with bars (② 등급 줄무늬); with bands
    (content_hash → quality.layer_bands of its last segment), bands = [[[f, letter], …] | None, …] (② 층 등급 띠)."""
    keys = ["equip_id", "product", "roll_id"]
    if bf.empty or "content_hash" not in bf:
        return {}
    d = bf[keys + ["content_hash"]].copy()
    d["s"] = pd.to_datetime(bf["start_time"], errors="coerce")
    d["e"] = pd.to_datetime(bf["end_time"], errors="coerce")
    d["later"] = pd.to_numeric(bf["seg_no"], errors="coerce").fillna(1) > 1 if "seg_no" in bf else False
    d = d.dropna(subset=["s", "e"])
    per = d.groupby(keys + ["content_hash"], sort=False).agg(s=("s", "min"), e=("e", "max")).reset_index()
    rs = d[d["later"]].groupby(keys + ["content_hash"], sort=False)["s"].apply(sorted).to_dict()
    out: dict = {}
    for k, g in per.groupby(keys, sort=False):
        g = g.sort_values(["s", "e"])
        t0 = g["s"].iloc[0]
        s0 = ((g["s"] - t0).dt.total_seconds().round()).astype(int).tolist()
        e0 = ((g["e"] - t0).dt.total_seconds().round()).astype(int).tolist()
        bars = []
        for h, a, b in zip(g["content_hash"], s0, e0):
            r = rs.get((*k, h))
            bars.append([a, b, sorted({int(round((x - t0).total_seconds())) for x in r})] if r else [a, b])
        gaps, end = [], None
        for x in bars:
            if end is not None and x[0] - end > GAP_MARK_S:
                gaps.append([end, x[0]])
            end = x[1] if end is None else max(end, x[1])
        out[tuple(str(v) for v in k)] = {"bars": bars, "gaps": gaps}
        if grade_of is not None:  # (letter, NG) per bar: an NG (미완) bar keeps its grade so far, faded on ②
            out[tuple(str(v) for v in k)]["grades"] = [grade_of.get(h, (None, False))[0] for h in g["content_hash"]]
            out[tuple(str(v) for v in k)]["grade_ng"] = [bool(grade_of.get(h, (None, False))[1]) for h in g["content_hash"]]
        if bands is not None:
            out[tuple(str(v) for v in k)]["bands"] = [bands.get(h) for h in g["content_hash"]]
    return out


def _grade_of_hash(bf: pd.DataFrame) -> dict:
    """content_hash → (final grade letter, NG) of the bar's last segment (② stripes)."""
    if bf.empty or "content_hash" not in bf:
        return {}
    q = quality.bar_quality()
    order = ["content_hash", "seg_no"] if "seg_no" in bf else ["content_hash"]
    last = bf.sort_values(order).groupby("content_hash", sort=False)[["uid", "status"]].last()
    fin = q["final"] if len(q) else pd.Series(dtype=float)
    return {h: (quality.grade_letter(fin.get(r.uid)), r.status == "ng") for h, r in last.iterrows()}


def _bands_of_hash(bf: pd.DataFrame) -> dict:
    """content_hash → the layer-grade bands of the bar's last segment (H13)."""
    if bf.empty or "content_hash" not in bf:
        return {}
    bands = quality.bar_bands()
    order = ["content_hash", "seg_no"] if "seg_no" in bf else ["content_hash"]
    last = bf.sort_values(order).groupby("content_hash", sort=False)["uid"].last()
    return {h: bands.get(str(u)) for h, u in last.items()}


def _main_group(h: pd.DataFrame) -> str | None:
    """C1: the most frequent main factor group of the roll's bars whose final grade is below A (None = none)."""
    if "margin_main_group" not in h:
        return None
    q = quality.bar_quality()
    worse = [u for u in h["uid"] if u in q.index and q.at[u, "final"] > 1]
    g = h.loc[h["uid"].isin(worse), "margin_main_group"]
    g = g[g.apply(lambda x: isinstance(x, str) and bool(x))]
    return str(g.value_counts().index[0]) if len(g) else None


def _timeline(metric: str) -> dict:
    """② rows for one colour index: the metric-independent rows (summary table when the dataset has one) finished
    for `metric`."""
    from . import summary  # noqa: PLC0415 (summary imports this module)
    base = summary.timeline_base()
    return finish_timeline(base if base is not None else timeline_base(), metric)


def timeline_base() -> dict:
    """The metric-independent ② rows (PLAN P1 roll / equipment summary): every roll with its time span, counts,
    marks of its bars, grade distribution, main factor group, the roll mean of every index (`means`) and the mean
    layer-grade shares of its graded bars (`r_mean`, the material of the quality score)."""
    bf = store.bf
    marks = bar_marks(bf, _grade_of_hash(bf), _bands_of_hash(bf))
    q = quality.bar_quality()
    out = []
    for eq, ge in bf.groupby("equip_id", sort=True):
        rolls_ = []
        for (product, rid), h in ge.groupby(["product", "roll_id"], sort=False):
            st = pd.to_datetime(h["start_time"]).dropna()
            en = pd.to_datetime(h["end_time"]).dropna()
            valid = h[(h["status"] == "valid") & h["usable"].astype(bool)]
            dist = quality.distribution(h["uid"], h["status"])
            means = {}
            for m, (col, scale, _) in METRICS.items():
                vals = pd.to_numeric(valid[col], errors="coerce").dropna() * scale if col in valid else pd.Series(dtype=float)
                means[m] = [_f(float(vals.mean())) if len(vals) else None, int(len(vals))]
            src = [json.loads(x) for x in h["src"] if isinstance(x, str) and x] if "src" in h else []
            kinds: dict[str, int] = {}
            for k in valid["shape_label"].astype(str):
                kinds[k] = kinds.get(k, 0) + 1
            rolls_.append({
                "roll_id": str(rid), "product": str(product),
                "start": st.min().isoformat() if len(st) else None, "end": en.max().isoformat() if len(en) else None,
                "n_bars": int((h["status"] == "valid").sum()), "n_ng": int((h["status"] == "ng").sum()),
                "bar_from": int(h["bar_id"].min()), "bar_to": int(h["bar_id"].max()),
                "layers": _f(h["ref_layers"].dropna().iloc[0]) if h["ref_layers"].notna().any() else None,
                "means": means, "r_mean": _r_mean(q, h),
                "shape_counts": kinds,
                "layouts": sorted({s.get("layout") for s in src if s.get("layout")}),
                "cam_off": int(sum(bool(s.get("cam_off") or s.get("cam_off_layers")) for s in src)),
                "head_cut": int(h["bar_id"].min()) > 1 if "roll_db" in h and h["roll_db"].notna().all() else False,  # roll start not held
                "in_progress": False,  # set per call in timeline()
                "grade_dist": dist, "main_group": _main_group(h),
                **marks.get((str(eq), str(product), str(rid)), {"bars": [], "gaps": []}),
            })
        rolls_.sort(key=lambda r: r["start"] or "")
        models = ge["product"].astype(str).value_counts()
        edist = quality.distribution(ge["uid"], ge["status"])
        out.append({"equip_id": str(eq), "rolls": rolls_, "model": str(models.index[0]) if len(models) else None,
                    "models": sorted(models.index.tolist()), "n_rolls": len(rolls_), "r_mean": _r_mean(q, ge),
                    "grade_dist": edist, "le_c": edist["p_le_c"], "le_b": edist["p_le_b"]})
    st_all = pd.to_datetime(bf["start_time"]).dropna() if len(bf) else pd.Series(dtype="datetime64[ns]")
    en_all = pd.to_datetime(bf["end_time"]).dropna() if len(bf) else pd.Series(dtype="datetime64[ns]")
    return {"equipments": out,
            "period": [st_all.min().isoformat(), en_all.max().isoformat()] if len(st_all) and len(en_all) else None,
            "site": store.data.info.get("site") if store.data is not None else None}


def _r_mean(q: pd.DataFrame, h: pd.DataFrame) -> dict | None:
    """Mean layer-grade shares r_A…r_E of the graded, not-NG bars of h (quality.distribution's set): the quality
    score of the rows is Σ weight · r_mean, finished per answer (the weights are a setting)."""
    keep = [u for u, s in zip(h["uid"], h["status"]) if s != "ng" and u in q.index]
    if not keep:
        return None
    return {g: float(q.loc[keep, f"r_{g}"].mean()) for g in quality.GRADES}


def _score(r_mean: dict | None, w: dict) -> float | None:
    return round(float(sum(w[g] * r_mean[g] for g in quality.GRADES)), 2) if r_mean else None


def finish_timeline(base: dict, metric: str) -> dict:
    """The ② answer for one colour index from the metric-independent rows: each roll's `mean` / `n_values`, each
    equipment's `worst`, and the quality score from the current weights."""
    qm = QUALITY_METRICS.get(metric)
    _, scale, unit = (None, qm[1], qm[2]) if qm else METRICS[metric]
    w = quality.weights()
    out = []
    for e in base["equipments"]:
        rolls_ = []
        for r in e["rolls"]:
            dist = {**r["grade_dist"], "score": _score(r.get("r_mean"), w)} if r["grade_dist"].get("n") else r["grade_dist"]
            if qm and qm[0] is None:
                mean, nv = None, 0
            elif qm:
                v = dist.get(qm[0])
                mean, nv = (_f(v * scale), 1) if v is not None else (None, 0)
            else:
                mean, nv = r["means"][metric]
            rec = {k: x for k, x in r.items() if k not in ("means", "r_mean")}
            rolls_.append({**rec, "grade_dist": dist, "mean": mean, "n_values": nv})
        means = [abs(r["mean"]) for r in rolls_ if r["mean"] is not None]
        edist = {**e["grade_dist"], "score": _score(e.get("r_mean"), w)} if e["grade_dist"].get("n") else e["grade_dist"]
        out.append({**{k: x for k, x in e.items() if k != "r_mean"}, "rolls": rolls_, "grade_dist": edist,
                    "worst": _f(max(means)) if means else None})
    return {"metric": metric, "unit": unit, "equipments": out, "period": base["period"], "site": base["site"]}
