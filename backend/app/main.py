import json
import time
from contextlib import asynccontextmanager
from functools import lru_cache

import numpy as np
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from barshape import indices, pipeline, pooling

from . import models as m
from .store import bar_detail, feature_dict, store

# Ribbon metrics: name -> (bar_features column, scale, unit)
METRICS = {
    "Tilt": ("tilt_um_per_layer", 100.0, "µm/100층"),
    "Bow": ("bow_um", 1.0, "µm"),
    "Zigzag": ("zigzag_um_per_100", 1.0, "µm/100층"),
    "Parity": ("parity_offset_error_um", 1.0, "µm"),
    "Scale": ("scale_profile_ppm", 1.0, "ppm"),
    "Twist": ("twist_urad_per_layer", 1.0, "µrad/층"),
    "Periodicity": ("period_amp_um", 1.0, "µm"),
    "Overlap": ("overlap_ratio", 100.0, "%"),
    "Envelope": ("envelope_rms_um", 1.0, "µm"),
    "BSI": ("bsi", 1.0, ""),
    "Placement": ("b_rel_norm_um", 1.0, "µm"),
}
# Ribbon metrics backed by a t statistic → label kinds (two-tier significance)
METRIC_KINDS = {"Tilt": {"tilt"}, "Bow": {"bow"}, "Scale": {"waist", "barrel"}, "Twist": {"twist"},
                "Zigzag": {"zigzag"}, "Parity": {"parity"}}
FEATURE_NOTES = {k: indices.UNOBSERVABLE_NOTE for k in indices.UNOBSERVABLE}
HEATMAP_PARAMS = {"t": "µm", "tx": "µm", "ty": "µm", "s": "ppm", "theta": "µrad", "residual": "µm"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    store.load()
    yield


app = FastAPI(title="R2R Stacking Bar Analysis API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def _f(v) -> float | None:
    return float(v) if v is not None and np.isfinite(v) else None


def _eq_frame(eq: str):
    bf = store.bf
    g = bf[bf.equip_id == eq]
    if g.empty:
        raise HTTPException(404, f"unknown equipment {eq}")
    return g.sort_values("bar_id")


def _rolls(eq: str, g) -> list[m.RollInfo]:
    rm = store.meta.roll_map
    rm = rm[rm.equip_id == eq]
    if len(rm):
        return [m.RollInfo(roll_id=str(r.roll_id), bar_from=int(r.bar_from), bar_to=int(r.bar_to))
                for r in rm.itertuples()]
    return [m.RollInfo(roll_id="ROLL_ALL", bar_from=int(g.bar_id.min()), bar_to=int(g.bar_id.max()))]


def _epochs(eq: str) -> list[m.EpochInfo]:
    et = store.ds.epoch_table
    return [m.EpochInfo(epoch_id=r.epoch_id, bar_after=int(r.bar_after), source=r.source,
                        confirmed_by_detection=bool(r.confirmed_by_detection), jump_um=json.loads(r.jump_um))
            for r in et[et.equip_id == eq].itertuples()]


def _kinds(v) -> list[str]:
    return [k for k in (v or "").split(",") if k]


def _significance(metric: str, row) -> str | None:
    kinds = METRIC_KINDS.get(metric)
    if not kinds:
        return None
    if kinds & set(_kinds(row.shape_kinds)):
        return "confirmed"
    if kinds & set(_kinds(row.weak_kinds)):
        return "weak"
    return "none"


def _summary(row) -> m.BarSummary:
    return m.BarSummary(
        equip_id=row.equip_id, bar_id=int(row.bar_id), roll_id=row.roll_id, epoch_id=row.epoch_id,
        shape_label=row.shape_label, shape_kinds=_kinds(row.shape_kinds), weak_kinds=_kinds(row.weak_kinds),
        bsi=float(row.bsi), measurement_suspect=bool(row.measurement_suspect), features=feature_dict(row),
        feature_notes=FEATURE_NOTES)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/equipments", response_model=list[m.EquipmentSummary])
def equipments():
    out = []
    for eq, g in store.bf.groupby("equip_id"):
        out.append(m.EquipmentSummary(
            equip_id=eq, n_bars=len(g), bar_from=int(g.bar_id.min()), bar_to=int(g.bar_id.max()),
            rolls=_rolls(eq, g), epochs=_epochs(eq),
            label_counts={k: int(v) for k, v in g.shape_label.value_counts().items()}))
    return out


@app.get("/equipments/{eq}/bars", response_model=m.BarList)
def bars(eq: str):
    g = _eq_frame(eq)
    return m.BarList(equip_id=eq, bars=[_summary(r) for _, r in g.iterrows()])


@app.get("/bars/{eq}/{bar}", response_model=m.BarDetail)
def bar(eq: str, bar: int, ref: str = Query("median", pattern="^(median|early)$"), n: int = Query(20, ge=1, le=200)):
    g = _eq_frame(eq)
    rows = g[g.bar_id == bar]
    if rows.empty or (eq, bar) not in store.layers:
        raise HTTPException(404, f"unknown bar {eq}/{bar}")
    row = rows.iloc[0]
    det = bar_detail(eq, bar, ref, n, store.ds.key)
    p, d = det["params"], det["d"]
    ref_info = m.ReferenceInfo(kind=ref, n_layers=n if ref == "early" else None,
                               label=f"기준 = 초반 {n}층 중앙값" if ref == "early" else "기준 = bar 중앙값")
    layers = m.LayerSeries(
        layer_idx=det["layer_idx"].astype(int).tolist(),
        d={c: np.round(d.reshape(-1, 8)[:, i], 4).tolist() for i, c in enumerate(pipeline.L_COLUMNS)},
        **{k: np.round(np.asarray(p[k], dtype=float), 4).tolist()
           for k in ("tx", "ty", "theta", "gamma", "sx", "sy", "residual")},
        outlier_corner=det["outlier_corner"].astype(int).tolist())
    s = _summary(row)
    return m.BarDetail(
        equip_id=eq, bar_id=bar, roll_id=row.roll_id, epoch_id=row.epoch_id, reference=ref_info,
        nominal={"a_um": store.meta.a, "b_um": store.meta.b, "layer_pitch_mm": store.meta.layer_pitch_mm},
        shape_label=s.shape_label, shape_kinds=s.shape_kinds, weak_kinds=s.weak_kinds, bsi=s.bsi, features=s.features,
        feature_notes=s.feature_notes,
        quality=json.loads(row.quality), measurement_suspect=s.measurement_suspect, layers=layers)


@app.get("/equipments/{eq}/ribbon", response_model=m.Ribbon)
def ribbon(eq: str, metric: str = "Tilt"):
    if metric not in METRICS:
        raise HTTPException(422, f"metric must be one of {list(METRICS)}")
    col, scale, unit = METRICS[metric]
    g = _eq_frame(eq)
    vals = g[col].to_numpy(dtype=float) * scale
    bar_ids = g.bar_id.to_numpy()
    rolls = _rolls(eq, g)
    trend = np.full(len(g), np.nan)
    summaries = []
    for r in rolls:
        mask = (bar_ids >= r.bar_from) & (bar_ids <= r.bar_to) & np.isfinite(vals)
        v, x = vals[mask], bar_ids[mask]
        slope = None
        if len(v) >= 2:
            c = np.polyfit(x, v, 1)
            trend[mask] = np.polyval(c, x)
            slope = float(c[0])
        sub = g[(g.bar_id >= r.bar_from) & (g.bar_id <= r.bar_to)]
        summaries.append(m.RollSummary(
            roll_id=r.roll_id, n_bars=int(mask.sum()),
            mean=_f(v.mean()) if len(v) else None, median=_f(np.median(v)) if len(v) else None,
            p90=_f(np.percentile(v, 90)) if len(v) else None, slope_per_bar=slope,
            label_counts={k: int(c) for k, c in sub.shape_label.value_counts().items()}))
    return m.Ribbon(
        equip_id=eq, metric=metric, column=col, unit=unit,
        bars=[m.RibbonBar(bar_id=int(r.bar_id), roll_id=r.roll_id, epoch_id=r.epoch_id, value=_f(v),
                          shape_label=r.shape_label, measurement_suspect=bool(r.measurement_suspect),
                          significance=_significance(metric, r))
              for r, v in zip(g.itertuples(), vals)],
        trend=[_f(t) for t in trend], rolls=rolls, roll_summary=summaries, epochs=_epochs(eq))


@app.get("/equipments/{eq}/heatmap", response_model=m.Heatmap)
def heatmap(eq: str, param: str = "t", bin_layers: int = Query(20, ge=1, le=200)):
    if param not in HEATMAP_PARAMS:
        raise HTTPException(422, f"param must be one of {list(HEATMAP_PARAMS)}")
    g = _eq_frame(eq)
    bar_ids = g.bar_id.astype(int).tolist()
    max_layer = max(int(store.layers[(eq, b)]["layer_idx"].max()) for b in bar_ids)
    edges = np.arange(1, max_layer + bin_layers, bin_layers)
    values = np.full((len(edges) - 1, len(bar_ids)), np.nan)
    for j, b in enumerate(bar_ids):
        lay = store.layers[(eq, b)]
        if param == "t":
            v = np.hypot(lay["tx"], lay["ty"])
        elif param == "s":
            v = (lay["sx"] + lay["sy"]) / 2
        else:
            v = lay[param]
        idx = np.digitize(lay["layer_idx"], edges) - 1
        sums = np.bincount(idx, weights=v, minlength=len(edges))[: len(edges) - 1]
        cnt = np.bincount(idx, minlength=len(edges))[: len(edges) - 1]
        with np.errstate(invalid="ignore"):
            values[:, j] = sums / cnt
    return m.Heatmap(equip_id=eq, param=param, unit=HEATMAP_PARAMS[param], bar_ids=bar_ids,
                     layer_bins=edges[:-1].astype(int).tolist(),
                     values=[[_f(round(x, 3)) if np.isfinite(x) else None for x in row] for row in values])


@lru_cache(maxsize=64)
def _pooled(eq: str, metric: str, k: int, key: str) -> list[dict]:
    g = _eq_frame(eq)
    bars = [pooling.BarSeries(int(r.bar_id), (r.epoch_id, r.roll_id), store.layers[(eq, int(r.bar_id))]["layer_idx"],
                              {n: store.layers[(eq, int(r.bar_id))][n] for n in pooling.SERIES})
            for r in g.itertuples()]
    return pooling.pooled_windows(bars, metric, k, store.meta.layer_pitch_mm)


@app.get("/equipments/{eq}/pooled", response_model=m.Pooled)
def pooled(eq: str, metric: str = "scale_profile", k: int = Query(10, ge=2, le=60)):
    if metric not in pooling.POOLED_METRICS:
        raise HTTPException(422, f"metric must be one of {list(pooling.POOLED_METRICS)}")
    wins = _pooled(eq, metric, k, store.ds.key)
    return m.Pooled(equip_id=eq, metric=metric, unit=pooling.POOLED_METRICS[metric][2], k=k,
                    note="연속 k개 bar 의 층 프로파일 평균(같은 epoch·롤 안), HAC SE · 확정 |t|>3",
                    windows=[m.PooledWindow(**w) for w in wins])


@app.post("/datasets/scan", response_model=m.ScanResult)
def scan(force: bool = False):
    t0 = time.perf_counter()
    ds = store.load(force=force)
    _pooled.cache_clear()
    return m.ScanResult(n_bars=len(ds.bar_features), key=ds.key, elapsed_s=round(time.perf_counter() - t0, 3))
