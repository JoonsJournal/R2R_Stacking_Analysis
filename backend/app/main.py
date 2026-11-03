import asyncio
import json
import os
import re
import time
from contextlib import asynccontextmanager
from pathlib import PurePosixPath

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, StreamingResponse

from barshape import pipeline, pooling

from . import aggregate as agg
from . import jobs as jobmod
from . import logs, paths
from . import matrix as mx
from . import models as m
from .store import bar_detail, diff_dict, feature_dict, store


@asynccontextmanager
async def lifespan(_: FastAPI):
    logs.setup()
    logs.LOG.info("API start %s", paths.info())
    store.startup()
    if store.data is not None:
        agg.precompute()
    yield


app = FastAPI(title="R2R Stacking Bar Analysis API", version="0.4.0", lifespan=lifespan)
logs.install(app)
# CORS only when the API port is opened to other PCs (serve --api-host 0.0.0.0 sets the web origins);
# otherwise every browser request comes same-origin through the web port (proxy / mount / vite)
CORS_ORIGINS = [o.strip() for o in os.environ.get("R2R_CORS_ORIGINS", "").split(",") if o.strip()]
if CORS_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])


def _product(eq: str, product: str | None) -> str:
    ps = store.products(eq)
    if not ps:
        raise HTTPException(404, f"unknown equipment {eq}")
    if product is None:
        return ps[0]
    if product not in ps:
        raise HTTPException(404, f"unknown product {product} for {eq}")
    return product


def _iso(t) -> str | None:
    return t.isoformat() if hasattr(t, "isoformat") and t == t else None


def _summary(row) -> m.BarSummary:
    fl = json.loads(row["flags"]) if isinstance(row["flags"], str) else {}
    return m.BarSummary(
        uid=row.uid, label=row.label, status=row.status, product=row["product"], equip_id=row.equip_id,
        bar_id=int(row.bar_id), roll_id=str(row.roll_id), epoch_id=str(row.epoch_id), start_time=_iso(row.start_time),
        n_layers=int(row.n_layers), ref_layers=agg._f(row.ref_layers), layer_mismatch=bool(row.layer_mismatch),
        restarts=int(fl.get("restarts", 0)), usable=bool(row.usable),
        epoch_uncertain=bool(row.get("epoch_uncertain", False)),
        shape_label=row.shape_label if isinstance(row.shape_label, str) else "unusable",
        shape_kinds=agg.kinds(row.shape_kinds), weak_kinds=agg.kinds(row.weak_kinds),
        bsi=agg._f(row.bsi), measurement_suspect=bool(row.measurement_suspect), features=feature_dict(row),
        feature_notes=agg.unobservable_notes())


def _product_summaries(eq: str) -> list[m.ProductSummary]:
    out = []
    for p in store.products(eq):
        g = store.frame(eq, p)
        v = g[g.status == "valid"]
        st = v.start_time.dropna()
        nom = store.nominal_for(p)
        out.append(m.ProductSummary(product=p, n_bars=len(v), n_ng=int((g.status == "ng").sum()),
                                    n_layer_mismatch=int(g.layer_mismatch.sum()),
                                    period=[st.min().isoformat(), st.max().isoformat()] if len(st) else None,
                                    nominal=nom.name, nominal_default=bool(nom.is_default)))
    return out


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/server-info")
def server_info() -> dict[str, str]:
    """Version and absolute folders of this server (two runs from different folders show here)."""
    return paths.info()


@app.get("/equipments", response_model=list[m.EquipmentSummary])
def equipments():
    out = []
    if store.data is None or store.bf.empty:
        return out
    for eq in sorted(store.bf.equip_id.unique()):
        p = agg.default_product(eq)
        g = agg.ordered(eq, p)
        v = g[g.status == "valid"]
        out.append(m.EquipmentSummary(
            equip_id=eq, n_bars=len(v), bar_from=int(v.bar_id.min()) if len(v) else 0,
            bar_to=int(v.bar_id.max()) if len(v) else 0, rolls=agg.rolls(g), epochs=agg.epochs(eq, g),
            label_counts={k: int(c) for k, c in v.shape_label.value_counts().items()},
            products=_product_summaries(eq)))
    return out


@app.get("/equipments/{eq}/products", response_model=list[m.ProductSummary])
def products(eq: str):
    _product(eq, None)
    return _product_summaries(eq)


@app.get("/equipments/{eq}/bars", response_model=m.BarList)
def bars(eq: str, product: str | None = None):
    p = _product(eq, product)
    g = agg.ordered(eq, p)
    return m.BarList(equip_id=eq, product=p, bars=[_summary(r) for _, r in g.iterrows()])


def _detail(row, ref: str, n: int, mode: str) -> m.BarDetail:
    uid = row.uid
    if uid not in store.layers:
        raise HTTPException(409, f"{row.label}: 지수를 계산할 수 없는 세그먼트 ({row['flags']})")
    det = bar_detail(uid, ref, n, store.key)
    p, d = det["params"], det["d"]
    ref_info = m.ReferenceInfo(kind=ref, n_layers=n if ref == "early" else None,
                               label=f"기준 = 초반 {n}층 중앙값" if ref == "early" else "기준 = bar 중앙값")
    sel = np.ones(len(det["layer_idx"]), bool)
    if mode in ("odd", "even"):
        sel = det["layer_idx"] % 2 == (1 if mode == "odd" else 0)
    grade = det.get("grade")
    layers = m.LayerSeries(
        layer_idx=det["layer_idx"][sel].astype(int).tolist(),
        d={c: np.round(d.reshape(-1, 8)[sel, i], 4).tolist() for i, c in enumerate(pipeline.L_COLUMNS)},
        **{k: np.round(np.asarray(p[k], dtype=float)[sel], 4).tolist()
           for k in ("tx", "ty", "theta", "gamma", "sx", "sy", "residual")},
        outlier_corner=det["outlier_corner"][sel].astype(int).tolist(),
        grade=[str(x) for x in np.asarray(grade)[sel]] if grade is not None else None)
    nom = store.nominal_for(row["product"])
    pre = "" if mode == "all" else f"{mode}__"
    return m.BarDetail(
        uid=uid, label=row.label, status=row.status, product=row["product"], equip_id=row.equip_id,
        bar_id=int(row.bar_id), roll_id=str(row.roll_id), epoch_id=str(row.epoch_id), mode=mode, reference=ref_info,
        nominal={"name": nom.name, "is_default": bool(nom.is_default), "a_um": nom.a, "b_um": nom.b,
                 "layer_pitch_mm": nom.layer_pitch_mm, "layer_thickness_um": nom.layer_thickness_um,
                 "corners": nom.corners(),
                 "parity_offset_um": {"even": nom.parity_even.tolist(), "odd": nom.parity_odd.tolist()}},
        shape_label=str(row[f"{pre}shape_label"]), shape_kinds=agg.kinds(row[f"{pre}shape_kinds"]),
        weak_kinds=agg.kinds(row[f"{pre}weak_kinds"]), bsi=agg._f(row[f"{pre}bsi"]),
        features=feature_dict(row, mode), diff=diff_dict(row), feature_notes=agg.unobservable_notes(),
        quality=json.loads(row.quality) if isinstance(row.quality, str) else {},
        measurement_suspect=bool(row.measurement_suspect), layers=layers)


MODE = Query("all", pattern="^(all|odd|even)$")
REF = Query("median", pattern="^(median|early)$")


@app.get("/bar", response_model=m.BarDetail)
def bar_by_uid(uid: str, ref: str = REF, n: int = Query(20, ge=1, le=200), mode: str = MODE):
    rows = store.bf[store.bf.uid == uid]
    if rows.empty:
        raise HTTPException(404, f"unknown bar {uid}")
    return _detail(rows.iloc[0], ref, n, mode)


@app.get("/bars/{eq}/{bar}", response_model=m.BarDetail)
def bar(eq: str, bar: int, product: str | None = None, ref: str = REF, n: int = Query(20, ge=1, le=200),
        mode: str = MODE):
    """By bar number: the first valid segment with that number in the product (legacy URL)."""
    p = _product(eq, product)
    g = agg.ordered(eq, p)
    rows = g[(g.bar_id == bar) & (g.status == "valid")]
    if rows.empty:
        raise HTTPException(404, f"unknown bar {eq}/{bar}")
    return _detail(rows.iloc[0], ref, n, mode)


@app.get("/equipments/{eq}/ribbon", response_model=m.Ribbon)
def ribbon(eq: str, metric: str = "Tilt", product: str | None = None):
    if metric not in agg.METRICS:
        raise HTTPException(422, f"metric must be one of {list(agg.METRICS)}")
    return agg.ribbon(eq, _product(eq, product), metric)


@app.get("/equipments/{eq}/heatmap", response_model=m.Heatmap)
def heatmap(eq: str, param: str = "t", bin_layers: int = Query(20, ge=1, le=200), product: str | None = None):
    if param not in agg.HEATMAP_PARAMS:
        raise HTTPException(422, f"param must be one of {list(agg.HEATMAP_PARAMS)}")
    return agg.heatmap(eq, _product(eq, product), param, bin_layers)


@app.get("/equipments/{eq}/pooled", response_model=m.Pooled)
def pooled(eq: str, metric: str = "scale_profile", k: int = Query(10, ge=2, le=60), product: str | None = None):
    if metric not in pooling.POOLED_METRICS:
        raise HTTPException(422, f"metric must be one of {list(pooling.POOLED_METRICS)}")
    p = _product(eq, product)
    wins = agg.pooled(eq, p, metric, k)
    return m.Pooled(equip_id=eq, product=p, metric=metric, unit=pooling.POOLED_METRICS[metric][2], k=k,
                    note="연속 k개 bar 의 층 프로파일 평균(같은 모델·epoch·롤, NG·층수 불일치 제외), HAC SE · 확정 |t|>3",
                    windows=[m.PooledWindow(**w) for w in wins])


def _ts(v: str | None, name: str):
    if not v:
        return None
    try:
        return pd.Timestamp(v).tz_localize(None) if pd.Timestamp(v).tzinfo else pd.Timestamp(v)
    except ValueError:
        raise HTTPException(422, f"{name}: not a datetime ({v})") from None


@app.get("/equipments/{eq}/matrix")
def roll_matrix(eq: str, product: str | None = None, metric: str = "Tilt",
                col_mode: str = Query("bar", pattern="^(bar|norm|cum)$"),
                from_: str | None = Query(None, alias="from"), to: str | None = None):
    """② roll matrix: cells (one per segment), roll rows, column-mean profile, colour ranges,
    period histogram and roll-override status in one response (columnar cells)."""
    if metric not in mx.MATRIX_METRICS:
        raise HTTPException(422, f"metric must be one of {list(mx.MATRIX_METRICS)}")
    return mx.matrix(eq, _product(eq, product), metric, col_mode, _ts(from_, "from"), _ts(to, "to"))


def _boundary_uid(uid: str, key: str) -> str:
    """Segment where a roll boundary actually sits: a split goes before the first attempt of the clicked
    bar's file (aborted segments stay with their completion); a merge removes the boundary at the
    first segment of the clicked roll."""
    bf = store.bf
    hit = bf[bf.uid == uid]
    if hit.empty:
        raise HTTPException(404, f"unknown segment {uid}")
    r = hit.iloc[0]
    g = bf[(bf.equip_id == r.equip_id) & (bf["product"] == r["product"])]
    same = g[g.identity == r.identity] if key == "split_before" else g[g.roll_id == r.roll_id]
    return str(same.sort_values(["pos", "seg_no"]).uid.iloc[0])


@app.get("/equipments/{eq}/roll_layers")
def roll_layers(eq: str, roll: str, product: str | None = None, param: str = "tx", mode: str = MODE):
    """Layer × bar values of one roll for the ② layer heatmap (bar positions as in the matrix)."""
    if param not in mx.LAYER_PARAMS:
        raise HTTPException(422, f"param must be one of {list(mx.LAYER_PARAMS)}")
    try:
        return mx.roll_layers(eq, _product(eq, product), roll, param, mode)
    except KeyError:
        raise HTTPException(404, f"unknown roll {roll}") from None


@app.post("/datasets/{ds_id}/rolls")
def set_rolls(ds_id: str, body: m.RollsUpdate):
    """Roll re-estimation / manual correction of the active dataset (saved to rolls_override.json).
    Only the grouping is recomputed (roll ids → layer-count reference → pooling flags → aggregates)."""
    from barshape import dataset
    if store.data is None or store.data.info["id"] != ds_id:
        raise HTTPException(409, "롤 보정은 활성 데이터셋에만 할 수 있습니다")
    t0 = time.perf_counter()
    timings = {}
    with store.lock:
        ov = {k: list(v) if isinstance(v, list) else v for k, v in store.data.rolls_override.items()}
        if body.reset:
            ov = {}
        if body.gap_minutes is not None:
            ov["gap_minutes"] = None if body.gap_minutes == dataset.loader_settings()["roll_gap_minutes"] else float(body.gap_minutes)
        for key, uid in (("split_before", body.split_before), ("merge_before", body.merge_before)):
            if uid:
                uid = _boundary_uid(uid, key)
                other = "merge_before" if key == "split_before" else "split_before"
                ov[other] = [u for u in ov.get(other, []) if u != uid]
                ov[key] = [*[u for u in ov.get(key, []) if u != uid], uid]
        if body.undo:
            for key in ("split_before", "merge_before"):
                ov[key] = [u for u in ov.get(key, []) if u != body.undo]
        new = dataset.regroup(store.data, store.meta or store.load_meta(), ov)
        timings["rolls_s"] = round(time.perf_counter() - t0, 3)
        dataset.save(new, store.registry.root)
        timings["save_s"] = round(time.perf_counter() - t0 - timings["rolls_s"], 3)
        store.data = new
        store.agg = {}
        t1 = time.perf_counter()
        agg.precompute()
        timings["aggregate_s"] = round(time.perf_counter() - t1, 3)
    bf = store.bf
    return {"rolls_override": new.rolls_override, "n_rolls": int(bf.groupby(["equip_id", "product"])["roll_id"].nunique().sum()),
            "status": mx.rolls.override_status(bf, new.rolls_override),
            "elapsed_s": round(time.perf_counter() - t0, 3), "timings": timings}


# ---------------------------------------------------------------- datasets

def _ds_info(d: dict, active: str | None) -> m.DatasetInfo:
    return m.DatasetInfo(id=d["id"], name=d["name"], format=d["format"], n_bars=d.get("n_bars", 0),
                         period=d.get("period"), created=d.get("created"), updated=d.get("updated"),
                         active=d["id"] == active, n_files=len(d.get("files", [])))


@app.get("/datasets", response_model=list[m.DatasetInfo])
def datasets():
    reg = store.registry
    active = store.data.info["id"] if store.data is not None else reg.active
    return [_ds_info(d, active) for d in reg.list()]


def _activate(ds_id: str):
    from barshape import dataset
    reg = store.registry
    with store.lock:
        data = dataset.refresh(dataset.load(reg.path(ds_id)), store.load_meta(), n_workers=store.settings.n_workers)
        dataset.save(data, reg.root)
        reg.activate(ds_id)
        store.activate(data)
        agg.precompute()
    return data


@app.post("/datasets/{ds_id}/activate", response_model=m.DatasetInfo)
def activate(ds_id: str):
    if not (store.registry.path(ds_id) / "dataset.json").exists():
        raise HTTPException(404, f"unknown dataset {ds_id}")
    return _ds_info(_activate(ds_id).info, ds_id)


@app.patch("/datasets/{ds_id}", response_model=m.DatasetInfo)
def rename(ds_id: str, name: str):
    from barshape import dataset
    reg = store.registry
    if not (reg.path(ds_id) / "dataset.json").exists():
        raise HTTPException(404, f"unknown dataset {ds_id}")
    with store.lock:
        data = store.data if store.data is not None and store.data.info["id"] == ds_id else dataset.load(reg.path(ds_id))
        data.info["name"] = name.strip() or data.info["name"]
        dataset.save(data, reg.root)
    return _ds_info(data.info, reg.active)


@app.delete("/datasets/{ds_id}")
def delete_dataset(ds_id: str):
    reg = store.registry
    with store.lock:
        try:
            reg.delete(ds_id)
        except KeyError:
            raise HTTPException(404, f"unknown dataset {ds_id}") from None
        if store.data is not None and store.data.info["id"] == ds_id:
            store.data = None
            store.layers, store.agg = {}, {}
            if reg.active:
                _activate(reg.active)
    return {"deleted": ds_id, "active": reg.active}


@app.post("/datasets/scan", response_model=m.ScanResult)
def scan(force: bool = False):
    t0 = time.perf_counter()
    data = store.scan_raw(force=force)
    agg.precompute()
    return m.ScanResult(n_bars=len(data.bar_features), key=store.key, elapsed_s=round(time.perf_counter() - t0, 3))


# ---------------------------------------------------------------- load jobs

def _safe_rel(name: str) -> str:
    parts = [p for p in PurePosixPath(name.replace("\\", "/")).parts if p not in ("", ".", "..", "/")]
    return "/".join(re.sub(r"[\x00-\x1f]", "_", p) for p in parts) or "upload"


@app.post("/load")
async def load(request: Request):
    """multipart: files (several .zip/.csv; folder drops send relative paths as file names), optional
    fields dataset (target id), new_dataset_name, new_dataset (true = never accumulate), overrides (json)."""
    form = await request.form(max_files=20000, max_fields=1000)
    files: list[UploadFile] = [f for f in form.getlist("files") if hasattr(f, "filename")]
    if not files:
        raise HTTPException(422, "no files")
    job = jobmod.jobs.create(
        [], dataset_id=(form.get("dataset") or None), new_dataset_name=(form.get("new_dataset_name") or None),
        force_new=str(form.get("new_dataset") or "").lower() in ("1", "true", "yes"),
        overrides=json.loads(form.get("overrides") or "{}"))
    root = store.settings.incoming_dir / job.id
    root.mkdir(parents=True, exist_ok=True)
    for i, f in enumerate(files):
        rel = _safe_rel(f.filename or f"file{i}")
        dest = root / f"{i:05d}"
        size = 0
        with dest.open("wb") as out:
            while chunk := await f.read(1 << 20):
                out.write(chunk)
                size += len(chunk)
        job.uploads.append({"name": rel, "path": str(dest), "size": size})
    jobmod.jobs.start(job)
    return {"job_id": job.id, "n_files": len(job.uploads)}


def _job(job_id: str) -> jobmod.Job:
    job = jobmod.jobs.jobs.get(job_id)
    if job is None:
        raise HTTPException(404, f"unknown job {job_id}")
    return job


@app.get("/load/{job_id}")
def load_status(job_id: str):
    return _job(job_id).snapshot()


@app.get("/load/{job_id}/events")
async def load_events(job_id: str, request: Request):
    job = _job(job_id)

    async def gen():
        sent = 0
        while True:
            snap = job.snapshot(since=sent)
            sent = snap["log_count"]
            yield f"data: {json.dumps(snap, ensure_ascii=False, default=str)}\n\n"
            if job.status in ("done", "failed", "cancelled") or await request.is_disconnected():
                break
            await asyncio.sleep(0.25)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/load/{job_id}/cancel")
def load_cancel(job_id: str):
    job = _job(job_id)
    job.cancel = True
    return {"job_id": job_id, "status": job.status}


@app.post("/load/{job_id}/resolve")
async def load_resolve(job_id: str, request: Request):
    job = _job(job_id)
    if job.status != "done":
        raise HTTPException(409, "job not finished")
    body = await request.json()
    return await asyncio.to_thread(jobmod.resolve, job, body.get("choices", body))


@app.get("/load/{job_id}/report")
def load_report(job_id: str, fmt: str = Query("json", pattern="^(json|csv)$")):
    job = _job(job_id)
    if fmt == "csv":
        return PlainTextResponse(jobmod.report_csv(job), media_type="text/csv; charset=utf-8",
                                 headers={"Content-Disposition": f'attachment; filename="load_{job_id}.csv"'})
    return PlainTextResponse(jobmod.report_json(job), media_type="application/json",
                             headers={"Content-Disposition": f'attachment; filename="load_{job_id}.json"'})
