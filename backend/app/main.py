import logging
import asyncio
import json
import os
import re
import time
from contextlib import asynccontextmanager
from pathlib import Path, PurePosixPath

import numpy as np
import pandas as pd
from fastapi import APIRouter, Body, Depends, FastAPI, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse, Response, StreamingResponse

from barshape import pipeline, pooling

from . import causefile
from . import aggregate as agg
from . import jobs as jobmod
from . import db as dbapi
from . import equipment_sizes, layer_name, logs, paths, qapi, quality
from . import matrix as mx
from . import models as m
from .store import View, bar_detail, diff_dict, feature_dict, save_keeping, store
from .store import bar_margin as store_bar_margin, cause_inputs as store_cause_inputs  # (만약 보기 걸음 1)


@asynccontextmanager
async def lifespan(_: FastAPI):
    from . import quiet
    quiet.install()  # RC5 6.6: a reset connection's clean-up is not printed on the terminal (counted in the log)
    logs.LOG.info("API start %s", paths.info())
    from .store import recover_leftovers
    recover_leftovers(Path(store.settings.datasets_dir))  # a save cut by a stopped server (11/14 install check)
    store.startup()  # metadata only: a dataset is read on its first request (PLAN P0)
    from .accumulate import accumulator
    from .collector import collector
    collector.start()  # rounds only for sites with auto_collect.enabled (off by default)
    accumulator.start()  # O6: a round only when config/accumulate.json says enabled (off by default)
    yield
    collector.stop()
    accumulator.stop()
    from .summary import _reset_pool
    _reset_pool()  # RC6 N2-2: the worker pool ends with the server (macOS keeps the named semaphores of a pool that is killed)
    from .rolltrend import pool as roll_pool
    roll_pool.shutdown()  # (검토 S7-165 ⑥ ③: the roll-file workers end with the server — none left behind)


app = FastAPI(title="R2R Stacking Bar Analysis API", version="0.4.0", lifespan=lifespan)
logs.install(app)
# compressed answers (PLAN P4: the ② timeline of a site-scale day is 487 KB as JSON, 87 KB gzipped); the
# load progress stream (text/event-stream) is left as it is. RC6 검토 R1-3: level 4, not the default 9 — a zoomed FP run of
# a day (2.3 MB) took 619 ms to compress at 9 and 30 ms at 4 (383 → 440 KB); the zoom's answer is the screen's wait
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=4)


@app.middleware("http")
async def _request_time(request, call_next):
    """분석 통계: every answered request's time per route template (no values of the path)."""
    t = time.perf_counter()
    resp = await call_next(request)
    route = request.scope.get("route")
    if getattr(route, "path", None):
        from . import ops  # noqa: PLC0415
        ops.record_request(route.path, time.perf_counter() - t)
    return resp
# CORS only when the API port is opened to other PCs (serve --api-host 0.0.0.0 sets the web origins);
# otherwise every browser request comes same-origin through the web port (proxy / mount / vite)
CORS_ORIGINS = [o.strip() for o in os.environ.get("R2R_CORS_ORIGINS", "").split(",") if o.strip()]
if CORS_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])


async def use_dataset(dataset: str = Query(..., description="dataset id — every viewer chooses their own")) -> View:
    """Select the request's dataset (shared on the server, chosen per browser; no server-wide active one)."""
    try:
        v = await asyncio.to_thread(store.get, dataset)  # first query of a dataset not in memory: load it
    except KeyError:
        raise HTTPException(404, f"데이터셋 {dataset} 이 없습니다 — 삭제되었을 수 있습니다. ① 에서 다른 데이터셋을 고르세요") from None
    store.select(v)  # this request only (context variable; sync endpoints run in a copy of this context)
    return v


# every query of dataset content: ?dataset=<id> is required
data = APIRouter(dependencies=[Depends(use_dataset)])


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


DISPLAY_PATH = Path(__file__).with_name("display.json")


@app.get("/settings")
def app_settings():
    """The analysis settings every screen uses (#17), from one place each: the DB roll split and the
    still-stacking lag (barshape/loader.json), the significance levels t 값 3 / 2 and practical floors
    (barshape/thresholds.json labels), the Datum N, and the display table (app/display.json: caution /
    warning limits and fixed colour ranges per bar index, per-layer value ranges, the chart controls RC5 2.7) and
    the display names (barshape/labels.json with app/labels_ui.json on top, PLAN A12 · RC5 5.4)."""
    from barshape import dataset, indices

    from . import ui_names as names
    lo, lab = dataset.loader_settings(), indices.thresholds()["labels"]
    from .display_settings import display  # noqa: PLC0415 — O8: app/display.json with the screen's overrides
    disp = display()
    return {"roll_gap_minutes_db": float(lo["roll_gap_minutes_db"]), "roll_in_progress_minutes": float(lo["roll_in_progress_minutes"]),
            "datum_n": pipeline.DATUM_N, "t_min": float(lab["t_min"]), "t_weak": float(lab["t_weak"]),
            "labels": {k: v for k, v in lab.items() if not k.startswith("_")},
            "metrics": disp["metrics"], "layers": disp["layers"], "names": names.table(),
            "app_name": disp.get("app_name", "Sherlock BARo ANDA"), "app_tagline": disp.get("app_tagline", ""),
            "interaction": {k: v for k, v in disp.get("interaction", {}).items() if not k.startswith("_")}}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/server-info")
def server_info() -> dict[str, str | None]:
    """Version and absolute folders of this server (two runs from different folders show here)."""
    return paths.info()


@data.get("/equipments", response_model=list[m.EquipmentSummary])
def equipments():
    """Every equipment of the dataset with its rolls and models — kept per dataset (PLAN P0: 1.2 s for 154
    equipments on every call before)."""
    if store.data is None or store.bf.empty:
        return []
    s = store.view.summary if store.view is not None else None
    if s and s["base"].get("equipments") is not None:  # PLAN P1: made with the summary tables
        return JSONResponse(s["base"]["equipments"])
    return store.memo(("equipments", store.key), _equipments)


def _equipments() -> list[m.EquipmentSummary]:
    out = []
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


@data.get("/explorer")
def explorer_tree():
    """v0.7.0 G3: the explorer's tree (equipment → product model → roll), kept per dataset."""
    from . import explorer
    return store.memo(("explorer", store.key), explorer.tree)


@data.get("/explorer/bars")
def explorer_bars(eq: str, product: str, roll: str):
    """v0.7.0 G3: one roll's bars, read when the roll is opened in the explorer."""
    from . import explorer
    return store.memo(("explorer-bars", store.key, eq, product, roll), lambda: explorer.bars(eq, product, roll))


@data.get("/equipments/{eq}/products", response_model=list[m.ProductSummary])
def products(eq: str):
    _product(eq, None)
    return _product_summaries(eq)


@data.get("/equipments/{eq}/bars", response_model=m.BarList)
def bars(eq: str, product: str | None = None):
    p = _product(eq, product)
    g = agg.ordered(eq, p)
    return m.BarList(equip_id=eq, product=p, bars=[_summary(r) for _, r in g.iterrows()])


def reference_label(ref: str = "datum", n: int | None = None, n_layers: int | None = None) -> str:
    from barshape import reference
    return f"Datum: 처음 {reference.datum_n(n)}층 홀짝 각각 평균"


def _ref(ref: str, n: int | None) -> tuple[str, int]:
    """The one calculation reference (standard Datum); rc3 values (median / mean / raw / early) read as it."""
    from barshape import reference
    return reference.normalize_ref(ref), reference.datum_n(n)


def _no_layers(row) -> HTTPException:
    why = "층이 너무 적어" if "too_short" in str(row["flags"]) else "이 세그먼트는"  # (RC7 묶음 7 T-5: the reason in words, the flags after)
    return HTTPException(409, f"{row.label}: {why} 형상 지수를 계산할 수 없음 ({int(row.n_layers)}층 · {row['flags']}) — 다른 bar 를 고르세요")


def _bar_with_layers(uid: str) -> None:
    """404 for an unknown bar; 409 (as the bar itself, B21) for one without layers — its conclusion · decisive · overlap ·
    results were a server error (KeyError, RC7 검토 R5-1 의 끝점 훑기)."""
    rows = store.bf[store.bf.uid == uid]
    if rows.empty:
        raise HTTPException(404, f"unknown bar {uid}")
    if uid not in store.layers:
        raise _no_layers(rows.iloc[0])


def _detail(row, ref: str, n: int | None, mode: str) -> m.BarDetail:
    uid = row.uid
    if uid not in store.layers:
        raise _no_layers(row)
    det = bar_detail(uid, ref, n, store.key)
    p, d = det["params"], det["d"]
    nl = len(det["layer_idx"])
    ref_info = m.ReferenceInfo(kind=ref, n_layers=det["n"], label=reference_label(ref, det["n"], nl))
    # indices of the Datum displacements (official N = the stored row, the same numbers as ②③) — except the
    # parity offset error: the Datum absorbs the odd / even difference it measures, so it is the common
    # reference's value stored beside them (common__*, 공통 기준)
    feats = det["features"]
    feats = feats.to_dict() if hasattr(feats, "to_dict") else dict(feats)
    pre_c = pipeline.COMMON_PREFIX
    src = {**feats, **{k[len(pre_c):]: row[k] for k in row.index if str(k).startswith(pre_c)}}
    # parity view (#10): the indices are the odd__ / even__ ones (that parity's layers only); every layer is
    # still sent — the screen dims the other parity
    odd = np.asarray(det["odd"], dtype=bool)
    sel = np.ones(len(det["layer_idx"]), bool)
    grade = det.get("grade")
    layers = m.LayerSeries(
        layer_idx=det["layer_idx"][sel].astype(int).tolist(),
        d={c: np.round(d.reshape(-1, 8)[sel, i], 4).tolist() for i, c in enumerate(pipeline.L_COLUMNS)},
        **{k: np.round(np.asarray(p[k], dtype=float)[sel], 4).tolist()
           for k in ("tx", "ty", "rot", "shear", "dx", "dy", "residual")},
        outlier_corner=det["outlier_corner"][sel].astype(int).tolist(),
        grade=["" if x is None or (isinstance(x, float) and not np.isfinite(x)) else str(x) for x in np.asarray(grade, dtype=object)[sel]] if grade is not None else None,  # (U-133: a dummy bar's — "" as a NULL GRADE: ours shown)
        odd=odd[sel].tolist())
    nom = store.nominal_for(row["product"])
    seg_src = json.loads(row["src"]) if isinstance(row.get("src"), str) and row.get("src") else {}
    stagger = {"even": nom.parity_even.tolist(), "odd": nom.parity_odd.tolist()}
    cameras = None
    if seg_src.get("source") == "db":  # this bar's camera layout; the drawn stagger is its AB stacking
        lay_nom = nom.for_source(seg_src.get("layout"), design_offset=False)
        aby = float((seg_src.get("ab_stack") or [0, 0])[1])
        stagger = {"even": [0.0, 0.0], "odd": [0.0, -aby]} if seg_src.get("stacking") == "Y" else {"even": [0.0, 0.0], "odd": [0.0, 0.0]}
        off = set(seg_src.get("cam_off") or [])
        cameras = {"layout": seg_src.get("layout"), "stacking": seg_src.get("stacking"), "ab_stack": seg_src.get("ab_stack"),
                   "off_layers": seg_src.get("cam_off_layers") or {},
                   "points": [{"channel": ch, "pos": pos or "mid", "xy_um": lay_nom.channel_xy(ch).tolist(), "off": ch in off}
                              for ch, pos in (lay_nom.channels | {k: None for k in lay_nom.extra_xy}).items()
                              if lay_nom.channel_xy(ch) is not None]}
        nom = lay_nom
    pre = "" if mode == "all" else f"{mode}__"
    return m.BarDetail(
        uid=uid, label=row.label, status=row.status, product=row["product"], equip_id=row.equip_id,
        bar_id=int(row.bar_id), roll_id=str(row.roll_id), epoch_id=str(row.epoch_id), mode=mode, reference=ref_info,
        dummy=layer_name.dummy_of(seg_src),
        nominal={"name": nom.name, "is_default": bool(nom.is_default), "a_um": nom.a, "b_um": nom.b,
                 "layer_pitch_mm": nom.layer_pitch_mm, "layer_thickness_um": nom.layer_thickness_um,
                 "corners": nom.corners(),
                 "parity_offset_um": stagger, "cameras": cameras},
        shape_label=str(src.get(f"{pre}shape_label", "unusable")), shape_kinds=agg.kinds(src.get(f"{pre}shape_kinds")),
        weak_kinds=agg.kinds(src.get(f"{pre}weak_kinds")), bsi=agg._f(src.get(f"{pre}bsi")),
        features=feature_dict(src, mode), diff=diff_dict(src), feature_notes=agg.unobservable_notes(),
        quality=json.loads(row.quality) if isinstance(row.quality, str) else {},
        measurement_suspect=bool(row.measurement_suspect), layers=layers, datum=det.get("datum"),
        margin=_margin_series(uid, det["layer_idx"][sel], row), cams=_cam_series(uid, n, det["layer_idx"][sel]),
        size_mm=equipment_sizes.size_mm(str(row.equip_id)), grade_quality=quality.bar_row(uid))


def _cam_series(uid: str, n: int | None, layer_idx: np.ndarray) -> dict | None:
    """store.bar_cams on the layers on screen, column-oriented per camera (None = no value)."""
    from .store import bar_cams
    c = bar_cams(uid, n, store.key)
    if c is None:
        return None
    at = {int(x): i for i, x in enumerate(c["layer_idx"])}
    idx = np.array([at.get(int(x), -1) for x in layer_idx])

    def col(a: np.ndarray | None, j: int, ax: int | None = None, nd: int = 3):
        if a is None:
            return None
        v = a[np.maximum(idx, 0), j] if ax is None else a[np.maximum(idx, 0), j, ax]
        v = np.where(idx >= 0, v, np.nan)
        return np.where(np.isfinite(v), np.round(v, nd), None).tolist()
    r = lambda v: None if not np.isfinite(v) else round(float(v), 3)  # noqa: E731
    return {"n": c["n"], "variant": c["variant"], "fp_raw": c["fp_raw"],
            "points": [{"channel": ch, "corner": c["corner"][j], "design_xy": c["design_xy"][j], "off": bool(c["off"][j]),
                        "x": col(c["actual"], j, 0), "y": col(c["actual"], j, 1), "dx": col(c["d"], j, 0), "dy": col(c["d"], j, 1),
                        "datum_odd": [r(c["datum_odd"][j, 0]), r(c["datum_odd"][j, 1])],
                        "datum_even": [r(c["datum_even"][j, 0]), r(c["datum_even"][j, 1])],
                        "l_pct": col(c["l_pct"], j), "w_pct": col(c["w_pct"], j)}
                       for j, ch in enumerate(c["channels"])]}


def _margin_series(uid: str, layer_idx: np.ndarray, row) -> dict | None:
    """The layers on screen of store.bar_margin, as lists (None = no value)."""
    from .store import bar_margin
    mg = bar_margin(uid, store.key)
    if mg is None:
        return None
    at = {int(x): i for i, x in enumerate(mg["layer_idx"])}
    idx = np.array([at.get(int(x), -1) for x in layer_idx])

    def pick(a: np.ndarray, nd: int = 2):
        v = np.where(idx[:, None] >= 0, a[np.maximum(idx, 0)], np.nan) if a.ndim == 2 else np.where(idx >= 0, a[np.maximum(idx, 0)], np.nan)
        return np.where(np.isfinite(v), np.round(v, nd), None).tolist()
    out = {"points": mg["points"], "variant": row.get("margin_variant") if isinstance(row.get("margin_variant"), str) else None,
           "auto": bool(row.get("margin_auto")) if pd.notna(row.get("margin_auto")) else False}
    for k in ("l_db", "w_db", "l_calc", "w_calc", "margin_db", "margin_calc"):
        out[k] = pick(mg[k], 3)
    out["outside"] = [None if v is None else bool(v) for v in pick(mg["outside"], 0)]
    out["no_datum"] = bool(mg.get("no_datum"))
    for k in ("grade_calc", "L_um", "W_um", "A", "B", "C"):
        out[k] = pick(mg[k], 1)
    return out


MODE = Query("all", pattern="^(all|odd|even)$")
# calculation reference (D2 §2.1): the standard Datum only; the rc3 values median / mean / raw / early are
# accepted (saved URLs) and read as datum. N: layers 1…N, even, 4…100 (default 20; others are brought in)
REF = Query("datum", pattern="^(median|mean|raw|early|datum)$")
REF_N = Query(None, ge=1, le=100000, description="Datum: layers 1…N, odd and even averaged apart (default 20, even 4…100)")


@data.get("/bar", response_model=m.BarDetail)
def bar_by_uid(uid: str, ref: str = REF, n: int | None = REF_N, mode: str = MODE):
    rows = store.bf[store.bf.uid == uid]
    if rows.empty:
        raise HTTPException(404, f"unknown bar {uid}")
    return _detail(rows.iloc[0], *_ref(ref, n), mode)


def _plain(x):
    """JSON-safe: numpy scalars to Python, NaN / ±inf to null (recursive)."""
    if isinstance(x, dict):
        return {k: _plain(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_plain(v) for v in x]
    if isinstance(x, np.ndarray):
        return _plain(x.tolist())
    if isinstance(x, (np.floating, float)):
        return float(x) if np.isfinite(x) else None
    if isinstance(x, np.integer):
        return int(x)
    if isinstance(x, np.bool_):
        return bool(x)
    return x


@data.get("/equipments/{eq}/margin-grade")
def margin_grade(eq: str, metric: str = "Tilt", product: str | None = None, rolls: str = ""):
    """③ 마진·Grade 탭 (PLAN C3 · H11): for the rolls chosen in ③ (rolls = comma separated roll ids; none = every roll
    of the equipment · model) — the grade-drop cause ranking, a shape index against the final MARGIN with the
    conversion line and its grade-limit crossings, the index per final grade with Kruskal–Wallis and ε²."""
    from . import margin_grade as mgmod
    product = product or agg.default_product(eq)
    if product is None:
        raise HTTPException(404, f"unknown equipment {eq}")
    t = time.perf_counter()
    try:
        r = mgmod.margin_grade(eq, product, metric, [x for x in rolls.split(",") if x])
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    return {**r, "elapsed_ms": round((time.perf_counter() - t) * 1000, 1)}


@data.get("/equipments/{eq}/quality-chain")
def quality_chain(eq: str, roll: str, product: str | None = None, metric: str | None = None):
    """③ 품질 사슬 (PLAN H9): one roll's bars in the matrix order — final grade, the margin each group / factor used
    (bar table margin_groups / margin_factors = the ④ panel) with the B and C limits, a shape index (default: the
    roll's main factor's), and the rule-based conclusion."""
    from . import chain
    product = product or agg.default_product(eq)
    if product is None:
        raise HTTPException(404, f"unknown equipment {eq}")
    try:
        return chain.chain(eq, product, roll, metric)
    except KeyError:
        raise HTTPException(404, f"unknown roll {roll}") from None


@data.get("/bars/u/{uid}/segments")
def bar_segments(uid: str, cams: bool = False):
    """PLAN T1 · B1 · X4 · X5: the bar's trend segments (6 metrics: slope, change, t, CI, class, margin used, index
    share, camera vectors, pattern) and events (layer, kind, signal, component and camera change, pattern), stored
    at load; cams=true adds the per-camera segments (computed on demand)."""
    from .store import bar_segments as run
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    t = time.perf_counter()
    r = run(uid, store.key, cams)
    return {**_plain(r), "elapsed_ms": round((time.perf_counter() - t) * 1000, 1)}


@data.get("/bars/u/{uid}/factor-levels")
def bar_factor_levels(uid: str):
    """7-나 걸음 3 (R2): the bar's margin factors at their level — equipment × model · roll · bar (factorlevels — read only)."""
    from . import factorlevels
    if store.bf is None:
        raise HTTPException(404, "no data set")
    out = factorlevels.levels(store.bf, uid)
    if out is None:
        raise HTTPException(404, f"bar {uid}")
    return out


@data.get("/bars/u/{uid}/decisive")
def bar_decisive(uid: str):
    """PLAN B5: the bar's decisive layers — the edges of the all-layer intersection (overlap), the drops of the running
    MARGIN minimum (margin), the largest influence on the tilt slope / curvature (tilt, bow)."""
    from . import story
    _bar_with_layers(uid)
    return {"layers": _plain(story.bar_decisive(uid, store.key))}


@data.get("/bars/u/{uid}/overlap")
def bar_overlap(uid: str):
    """PLAN B7: the top view of the all-layer intersection — its polygon (µm, design frame), the design rectangle,
    the share of area kept and each edge's layer (a click on ④ goes to it)."""
    from . import story
    _bar_with_layers(uid)
    return _plain(store.memo(("overlap", uid, store.key), lambda: story.bar_overlap(uid, store.key)))


@data.get("/bars/u/{uid}/results")
def bar_results(uid: str, cams: bool = False):
    """PLAN K1: the bar's result bundle — layers, Datum, events, segments, grade, cause, decisive layers, indices,
    flags, context keys — from what the dataset holds (this bar's equipment part only)."""
    from . import results
    _bar_with_layers(uid)
    t = time.perf_counter()
    r = results.bar_results(uid, store.key, cams)
    return {**_plain(r), "elapsed_ms": round((time.perf_counter() - t) * 1000, 1)}


@data.get("/bars/u/{uid}/fp-series")
def bar_fp_series(uid: str, value: str = "rel"):
    """PLAN W (bar 3.10): the bar's FP values per camera for the FP chart window — rel (Datum displacement), actual
    (cleaned coordinate), raw (as stored, with flags) or both — with each parity's Datum and the grade limits."""
    from . import fpseries
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    if value not in ("rel", "actual", "raw", "both"):
        raise HTTPException(422, "value must be rel, actual, raw or both")
    r = fpseries.fp_series(uid, value, store.key)
    if r is None:
        raise HTTPException(409, f"bar {uid} has no camera rows")  # (a state of a bar that is there — as too short; 404 is an unknown bar)
    return r


@data.get("/reports/quality.xlsx")
def quality_report(eqs: str | None = None):
    """PLAN O5: the equipment · roll · bar grade distributions, B / C-or-worse shares and main factors as one xlsx."""
    from . import report
    keep = [e for e in (eqs or "").split(",") if e] or None
    from datetime import datetime  # noqa: PLC0415

    from fastapi.responses import Response  # noqa: PLC0415
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    return Response(report.workbook(keep), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="quality_report_{stamp}.xlsx"'})


@data.get("/bars/u/{uid}/fp-series.xlsx")
def bar_fp_xlsx(uid: str):
    """PLAN W9: the bar's FP values as xlsx — layer, time, parity, grade, camera, DB value · actual · relative (x, y),
    flag; names as text, times as date-times."""
    from datetime import datetime

    from . import fpseries, xlsx
    from fastapi.responses import Response
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    raw = fpseries.fp_series(uid, "raw", store.key)
    rel = fpseries.fp_series(uid, "rel", store.key)
    dn = layer_name.bar_dummy(uid)  # (the 층 column: the machine's numbers — U-133)
    if raw is None:
        raise HTTPException(409, f"bar {uid} has no camera rows")  # (a state of a bar that is there — as too short; 404 is an unknown bar)
    head = ["층", "시각", "홀짝", "등급", "카메라", "측정값 X", "측정값 Y", "보정값 X", "보정값 Y", "Datum 상대값 X", "Datum 상대값 Y", "표시"]  # RC5 3 names
    rows = []
    for j, c in enumerate(raw["cams"]):
        r2 = rel["cams"][j]
        for i, k in enumerate(raw["layers"]):
            t = (raw["time"] or [None] * len(raw["layers"]))[i]
            try:
                tt = datetime.fromisoformat(t) if t else None
            except ValueError:
                tt = t
            g = (raw["grade"] or [None] * len(raw["layers"]))[i]
            gl = None if g in (None, "") else ("ABCDE"[int(float(g)) - 1] if str(g).replace(".", "", 1).isdigit() else str(g))
            rows.append([layer_name.shown(k, dn), tt, "홀" if raw["parity"][i] else "짝", gl, c["cam"],
                         c["raw_dx"][i], c["raw_dy"][i], c["ax"][i], c["ay"][i], r2["dx"][i], r2["dy"][i],
                         ["", "측정 의심(정리됨)", "값 없음(OFF 추정)"][c["flag"][i]]])
    name = f"FP_{uid.replace('|', '_')}.xlsx"
    return Response(xlsx.write(head, rows, "FP"), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@data.get("/bars/u/{uid}/chain")
def bar_chain(uid: str, of: str, layer: int | None = None, metric: str | None = None, k0: int | None = None,
              k1: int | None = None, index: str | None = None):
    """PLAN X1 설명 사슬: a grade change (of=grade, layer), an event (of=event, layer), a trend segment (of=segment,
    metric, k0, k1) or an index card (of=index, index) in five steps — FP · layer · shape · margin · grade."""
    from . import explain
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    try:
        return explain.explain(uid, of, store.key, layer=layer, metric=metric, k0=k0, k1=k1, index=index)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


@data.get("/bars/u/{uid}/context")
def bar_context(uid: str):
    """PLAN K3 · K4: the roll's and equipment's knowledge handed to this bar (baseline, recurring layers, pause,
    change points, Datum flow, equipment character) and its reliability flags — computed when opened, not stored."""
    from . import context
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    return store.memo(("context", uid, store.key), lambda: context.context(uid, store.key))


@data.get("/bars/u/{uid}/conclusion")
def bar_conclusion(uid: str):
    """PLAN K5: the bar's one-line conclusion from the rule table (app/conclude.py) — fragments with their links."""
    from . import conclude, context, results
    _bar_with_layers(uid)
    ctx = store.memo(("context", uid, store.key), lambda: context.context(uid, store.key))
    return conclude.conclude(results.bar_results(uid, store.key, False), ctx)


@data.get("/bars/u/{uid}/story")
def bar_story(uid: str, index: str):
    """PLAN B9: an index card's one-line conclusion with its trend segments, events and decisive layers."""
    from . import story
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    if index not in story.STORY:
        raise HTTPException(422, f"index must be one of {list(story.STORY)}")
    return _plain(story.index_story(uid, index, store.key))


@data.get("/bars/u/{uid}/whatif-cause")
def bar_whatif_cause(uid: str, drop: str = ""):
    """7-나 걸음 5 (§4-2): the factor waterfall after the listed factors / groups are taken out (the same scale is the window's)."""
    from . import store as st
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    try:
        r = st.bar_whatif_cause(uid, [k for k in drop.split(",") if k], store.key)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    return {"status": "no_db_margin"} if r is None else _plain(r)


@data.get("/bars/u/{uid}/whatif")
def bar_whatif(uid: str, drop: str = ""):
    """A8 만약 분석 (What-if): the bar's margin, final grade and grade-drop layers with the listed factors / groups
    (comma separated keys: f_tilt, group_trend …) taken out of every layer and camera. Nothing = the original,
    everything = 100 %."""
    from .store import bar_whatif as run
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    t = time.perf_counter()
    try:
        r = run(uid, [k for k in drop.split(",") if k], store.key)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    if r is None:
        return {"status": "no_db_margin", "elapsed_ms": round((time.perf_counter() - t) * 1000, 1)}
    return {**_plain(r), "status": "ok", "elapsed_ms": round((time.perf_counter() - t) * 1000, 1)}


@data.get("/bars/u/{uid}/margin-cause")
def margin_cause(uid: str, layer: int | None = None):
    """④ 원인 패널 (PLAN A3–A6, A9, A10, F1, F3): the grade-drop layers, the decisive point and its displacement
    split into factors (µm, %p). layer = a layer number; none = the last grade drop, else the layer that used the
    most margin. status: ok | no_margin (layers 1…20 not in the dataset) | no_db_margin (a file bar)."""
    from .store import bar_margin_cause
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    t = time.perf_counter()
    try:
        r = bar_margin_cause(uid, layer, store.key)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    out = _plain(r) if r is not None else {"status": "no_db_margin", "drops": []}
    out["elapsed_ms"] = round((time.perf_counter() - t) * 1000, 1)
    return out


@data.get("/bar/prefix")
def bar_prefix_route(uid: str, ref: str = REF, n: int | None = REF_N):
    """④ playback: indices of the first k layers, the same estimator as the cards (k = prefix length)."""
    from .store import bar_prefix
    if store.bf[store.bf.uid == uid].empty or uid not in store.layers:
        raise HTTPException(404, f"unknown bar {uid}")
    _, nn = _ref(ref, n)
    return bar_prefix(uid, nn, store.key)


@data.get("/bar/neighbors")
def bar_neighbors(uid: str):
    """④ [◀ 이전 bar] [다음 bar ▶]: the bars of this bar's roll in bar order (NG and incomplete ones too, with
    their status); past either end, the neighbouring roll's last / first bar of the same equipment · model
    (crosses_roll). Bars that cannot be drawn (no layers) are left out."""
    rows = store.bf[store.bf.uid == uid]
    if rows.empty:
        raise HTTPException(404, f"unknown bar {uid}")
    row = rows.iloc[0]
    g = agg.ordered(row.equip_id, row["product"])
    g = g[g.uid.map(lambda u: u in store.layers) | (g.uid == uid)]  # this equipment's layers only (PLAN P2)
    rid = str(row.roll_id)
    rolls_in_order = list(dict.fromkeys(g.roll_id.astype(str)))
    same = g[g.roll_id.astype(str) == rid]
    uids = same.uid.tolist()
    i = uids.index(uid)

    def item(r, crosses: bool) -> dict:
        return {"uid": r.uid, "label": r.label, "status": r.status, "bar_id": int(r.bar_id), "roll_id": str(r.roll_id),
                "crosses_roll": crosses}

    def other(step: int) -> dict | None:
        k = rolls_in_order.index(rid) + step
        if not 0 <= k < len(rolls_in_order):
            return None
        h = g[g.roll_id.astype(str) == rolls_in_order[k]]
        return item(h.iloc[-1 if step < 0 else 0], True) if len(h) else None
    return {"uid": uid, "roll_id": rid, "index": i + 1, "n": len(uids),
            "prev": item(same.iloc[i - 1], False) if i > 0 else other(-1),
            "next": item(same.iloc[i + 1], False) if i < len(uids) - 1 else other(1)}


@data.get("/bars/{eq}/{bar}", response_model=m.BarDetail)
def bar(eq: str, bar: int, product: str | None = None, ref: str = REF, n: int | None = REF_N,
        mode: str = MODE):
    """By bar number: the first valid segment with that number in the product (legacy URL)."""
    p = _product(eq, product)
    g = agg.ordered(eq, p)
    rows = g[(g.bar_id == bar) & (g.status == "valid")]
    if rows.empty:
        raise HTTPException(404, f"unknown bar {eq}/{bar}")
    return _detail(rows.iloc[0], *_ref(ref, n), mode)


@data.get("/equipments/{eq}/ribbon", response_model=m.Ribbon)
def ribbon(eq: str, metric: str = "Tilt", product: str | None = None):
    if metric not in agg.METRICS:
        raise HTTPException(422, f"metric must be one of {list(agg.METRICS)}")
    return agg.ribbon(eq, _product(eq, product), metric)




@data.get("/equipments/{eq}/pooled", response_model=m.Pooled)
def pooled(eq: str, metric: str = "scale_profile", k: int = Query(10, ge=2, le=60), product: str | None = None):
    if metric not in pooling.POOLED_METRICS:
        raise HTTPException(422, f"metric must be one of {list(pooling.POOLED_METRICS)}")
    p = _product(eq, product)
    wins = agg.pooled(eq, p, metric, k)
    return m.Pooled(equip_id=eq, product=p, metric=metric, unit=pooling.POOLED_METRICS[metric][2], k=k,
                    note="연속 k개 bar 의 층 프로파일 평균(같은 제품 모델·epoch·롤, NG·층수 불일치 제외), HAC SE · 확정 |t|>3",
                    windows=[m.PooledWindow(**w) for w in wins])


def _ts(v: str | None, name: str):
    if not v:
        return None
    try:
        return pd.Timestamp(v).tz_localize(None) if pd.Timestamp(v).tzinfo else pd.Timestamp(v)
    except ValueError:
        raise HTTPException(422, f"{name}: not a datetime ({v})") from None


@data.get("/equipments/{eq}/matrix")
def roll_matrix(eq: str, product: str | None = None, metric: str = "Tilt",
                col_mode: str = Query("bar", pattern="^(bar|norm|cum|time)$"),
                from_: str | None = Query(None, alias="from"), to: str | None = None,
                only: str | None = Query(None, description="comma-separated roll ids: show only these rows (② → ③)")):
    """② roll matrix: cells (one per segment), roll rows, column-mean profile, colour ranges,
    period histogram and roll-override status in one response (columnar cells)."""
    if metric not in mx.MATRIX_METRICS:
        raise HTTPException(422, f"metric must be one of {list(mx.MATRIX_METRICS)}")
    keep = {r for r in (only or "").split(",") if r} or None
    return mx.matrix(eq, _product(eq, product), metric, col_mode, _ts(from_, "from"), _ts(to, "to"), keep)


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


@data.get("/compare")
def compare_equipments(cut: str = "C"):
    """PLAN G1 · G2 · G4 · D2: ② 설비 비교 — equipment effects on the final MARGIN after the model mix (± CI, FDR
    classes), the funnel of the B/C-or-worse ratio, the model × equipment grid, variance shares and factor ranking."""
    from . import compare
    if cut not in compare.CUTS:
        raise HTTPException(422, "cut must be B or C")
    return compare.compare(cut)


@data.get("/compare/equip/{eq}")
def compare_equipment(eq: str, cut: str = "C"):
    """PLAN G7: one equipment's diagnosis — factor profile against all, variance within it, decisive cameras."""
    from . import compare
    if cut not in compare.CUTS:
        raise HTTPException(422, "cut must be B or C")
    return compare.diagnose(eq, cut)


@data.get("/timeline")
def timeline(metric: str = "Tilt", detail: str = "bar", eqs: str | None = None):
    """② stacking-equipment view: every equipment's rolls on the time axis with a summary each.
    PLAN P3: detail=roll leaves out the per-bar marks (bars · gaps · grades · bands — the screen's rows and roll
    colours first); eqs=a,b,… only those equipments (the rows in view, then the rest)."""
    if metric not in agg.METRICS and metric not in agg.QUALITY_METRICS:
        raise HTTPException(422, f"metric must be one of {[*agg.QUALITY_METRICS, *agg.METRICS]}")
    if detail not in ("bar", "roll"):
        raise HTTPException(422, "detail must be bar or roll")
    return agg.timeline(metric, detail=detail, eqs=[e for e in eqs.split(",") if e] if eqs else None)


def _json_default(o):
    """numpy scalars and arrays in an answer written with json.dumps (non-finite → null)."""
    import numpy as np
    if isinstance(o, np.ndarray):
        return o.tolist()
    if isinstance(o, np.generic):
        v = o.item()
        return None if isinstance(v, float) and not np.isfinite(v) else v
    raise TypeError(f"not JSON: {type(o).__name__}")


def _json_response(out, head: dict | None = None) -> Response:
    """A hand-written JSON answer (RC6: faster than the model path). 검토 R5-1: never NaN · ±inf in the body — a browser
    cannot read them ("Unexpected token 'N'"); written with allow_nan=False, and only an answer holding one goes through
    _plain (non-finite → null) — the usual answer keeps its speed. A text replace("NaN") also hit names and values."""
    try:
        body = json.dumps(out, separators=(",", ":"), default=_json_default, allow_nan=False)
    except ValueError:
        body = json.dumps(_plain(out), separators=(",", ":"), default=_json_default, allow_nan=False)
    return Response(body, media_type="application/json", headers=head)


# RC6 5-1: every content mark (ETag) carries the server's start — after a server change a browser never takes an old
# body back for "not changed" (the marks are for a second window within one run)
_BOOT = f"{os.getpid()}-{time.time():.0f}"


def _roll_list(rolls: str) -> list[str]:
    """The rolls= list, each once in its order (RC7 묶음 7: "R1,R1,R2" counted R1 twice — ⑤ raised its evidence level)."""
    return list(dict.fromkeys(r for r in rolls.split(",") if r))


@data.get("/equipments/{eq}/fp-run-dummies")
def fp_run_dummies(eq: str, rolls: str, product: str | None = None, value: str = "actual"):
    """U-136: the chosen rolls' dummy layers as the site wrote them (db_rows) — for the run chart's "더미 층 보임" only;
    the run chart's own answer (fp-run) is not touched."""
    from . import dummy_rows
    if value not in ("actual", "raw", "rel"):
        raise HTTPException(422, "value must be actual, raw or rel")
    return dummy_rows.run_dummies(eq, product, [r for r in rolls.split(",") if r], value)


@data.get("/equipments/{eq}/stacktime")
def stacktime_rolls(eq: str, rolls: str, product: str | None = None):
    """U-130 적층 시간 (5단계 차례 7 걸음 1): the chosen rolls' bars — cycle (s/layer) · pauses · longest pause · late
    layers — and per roll its median cycle and pauses. A data set without layer times (files) answers no bars."""
    from . import layer_name, stacktime
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required")
    prod = _product(eq, product)
    v = store.view
    if v is None:
        raise HTTPException(404, "no data set")

    def make() -> dict:
        bf = store.frame(eq, prod)
        bf = bf[bf["roll_id"].astype(str).isin(rl) & bf["status"].isin(["valid", "ng"])]
        bf = bf.sort_values(["start_time", "seg_no"]).groupby(["roll_id", "bar_id"], sort=False).tail(1)
        rows = stacktime.cached_rows(store.registry.path(v.id), bf["uid"].astype(str).tolist(), {eq}).set_index("uid")  # (S5-26 Q3: kept in the folder)
        rows = rows if len(rows) else None
        bars, per_roll = [], {}
        for r in bf.itertuples():
            x = rows.loc[r.uid] if rows is not None and r.uid in rows.index else None
            cyc = None if x is None or not np.isfinite(x["cycle_s"]) else round(float(x["cycle_s"]), 2)
            b = {"uid": r.uid, "label": str(r.label), "roll_id": str(r.roll_id), "dummy": layer_name.dummy_of(getattr(r, "src", None)),
                 "cycle_s": cyc, "pauses": 0 if x is None else int(x["pauses"]), "late": 0 if x is None else int(x["late"]),
                 "longest_pause_s": None if x is None or not np.isfinite(x["longest_pause_s"]) else round(float(x["longest_pause_s"]), 1),
                 "late_at": [] if x is None or not x["late_at"] else [[int(a), float(b_), float(c_), bool(int(p_))] for a, b_, c_, p_ in (z.split(":") for z in str(x["late_at"]).split())]}
            bars.append(b)
            pr = per_roll.setdefault(str(r.roll_id), {"cycles": [], "pauses": 0})
            if cyc is not None:
                pr["cycles"].append(cyc)
            pr["pauses"] += b["pauses"]
        rolls_out = {k: {"cycle_s": round(float(np.median(x["cycles"])), 2) if x["cycles"] else None, "pauses": x["pauses"]} for k, x in per_roll.items()}
        return {"equip_id": eq, "product": prod, "rolls": rl, "bars": bars, "per_roll": rolls_out, "has_times": rows is not None,
                "rules": {"pause_k": stacktime.PAUSE_K, "pause_min_s": stacktime.PAUSE_MIN_S, "late_k": stacktime.AFTER_K}}
    return store.memo(("stacktime", eq, prod, tuple(rl)), make)


@data.get("/bars/u/{uid}/norm")
def bar_norm_api(uid: str):
    """U-140 (6단계 걸음 2): the bar's shape indices against its equipment x model's usual (median · MAD of the clean bars ·
    widened under 20) and their percentile in the data set — app/barnorm (barshape 0 lines)."""
    from . import barnorm
    v = store.view
    if v is None:
        raise HTTPException(404, "no data set")
    bf = store.bf
    tab = barnorm.cached_table(store.registry.path(v.id), bf)
    out = barnorm.bar_norm(bf, tab, uid, mixed=jobmod.dummy_reload(getattr(getattr(v, 'data', None), 'info', None) or {}))  # (review S6-9 §4)
    if not out["found"]:
        raise HTTPException(404, f"no bar {uid}")
    return out


from pydantic import BaseModel as _BaseModel, Field as _Field  # noqa: E402 — (the batch's body · this module had none)


class BarsNormIn(_BaseModel):
    uids: list[str] = _Field(default_factory=list, max_length=500)


@data.get("/bars/norm")
def bars_norm_get(uids: str):
    """The same as POST /bars/norm for the frame's questions (GET only): `uids` comma-separated — at most 500."""
    us = [u for u in uids.split(",") if u][:500]
    return bars_norm_api(BarsNormIn(uids=us))


@data.post("/bars/norm")
def bars_norm_api(body: BarsNormIn):
    """U-140 (6단계 형상 지수 — several bars in one table): /bars/u/{uid}/norm for each — counted once (app/barnorm.Ctx)."""
    from . import barnorm
    v = store.view
    if v is None:
        raise HTTPException(404, "no data set")
    bf = store.bf
    return barnorm.bars_norm(bf, barnorm.cached_table(store.registry.path(v.id), bf), body.uids, mixed=jobmod.dummy_reload(getattr(getattr(v, 'data', None), 'info', None) or {}))


@data.get("/bars/u/{uid}/stacktime")
def stacktime_bar(uid: str):
    """U-130: one bar's layers — interval from the layer before · its ratio to the bar's median · pause · late."""
    from . import stacktime
    v = store.view
    if v is None:
        raise HTTPException(404, "no data set")
    eq = uid.split("|")[0] if "|" in uid else None
    d = stacktime.layer_times(store.registry.path(v.id), [uid], {eq} if eq else None)
    return {"uid": uid, **stacktime.bar_layers(d)}


@data.get("/equipments/{eq}/fp-run")
def fp_run_api(request: Request, eq: str, rolls: str, product: str | None = None, value: str = "actual", ng: bool = True,
               layers: str | None = None, ma: int = 31, max_points: int = 4000, x0: int | None = None, x1: int | None = None,
               limits: bool = False, ma_by: str = "layers", rows: str = "cams", part: str = "all", dummy: str | None = None):
    """The FP run chart (fp_run below) answered as JSON at once — RC6 검토 R1-3: FastAPI's encoder walking these long
    lists took 127 of a zoom's ms. MULTIWINDOW 4.3: a content mark (the dataset's state + the question) so a second window
    asking the same gets "not changed" (304) without the server making it again; the browser keeps the body."""
    import hashlib
    tag = '"' + hashlib.sha1(f"{_BOOT}|{store.key}|{request.url.query}".encode()).hexdigest()[:20] + '"'
    head = {"ETag": tag, "Cache-Control": "no-cache"}
    if request.headers.get("if-none-match") == tag:
        return Response(status_code=304, headers=head)
    out = fp_run(eq, rolls, product, value, ng, layers, ma, max_points, x0, x1, limits, ma_by, rows, part, dummy)
    return _json_response(out, head)


def fp_run(eq: str, rolls: str, product: str | None = None, value: str = "actual", ng: bool = True, layers: str | None = None,
           ma: int = 31, max_points: int = 4000, x0: int | None = None, x1: int | None = None, limits: bool = False,
           ma_by: str = "layers", rows: str = "cams", part: str = "all", dummy: str | None = None):
    """PLAN R (roll 2장): the roll FP run chart — every camera × axis of the chosen rolls' bars joined end to end, the
    moving average per bar and parity, each bar's Datum (± SD) and slope; thinned to max_points columns, a window
    x0-x1 at full detail. Only these rolls' bars are read."""
    from . import fprun
    if value not in ("actual", "raw", "rel"):
        raise HTTPException(422, "value must be actual, raw or rel")
    if not 5 <= ma <= 201:
        raise HTTPException(422, "ma must be 5…201")
    if ma_by not in ("layers", "parity"):
        raise HTTPException(422, "ma_by must be layers or parity")
    if rows not in ("cams", "modes") or part not in ("all", "repeat", "flow"):
        raise HTTPException(422, "rows must be cams or modes, part all, repeat or flow")
    if dummy not in (None, "", "rec", "est", "both"):
        raise HTTPException(422, "dummy must be rec, est or both (U-136)")
    if part == "flow" and value == "rel":
        raise HTTPException(422, "part=flow needs the start values (value actual or raw) — the Datum-relative value has none")
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls chosen on ③)")
    try:
        return fprun.fp_run(eq, _product(eq, product), rl, value, ng, layers, ma | 1, max(200, max_points), x0, x1, store.key, limits, ma_by, rows, part, dummy or None)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


@data.get("/equipments/{eq}/fp-layers")
def fp_layers_api(request: Request, eq: str, rolls: str, product: str | None = None):
    """RC6 5-1 · D31 애니메이션: every layer of the chosen rolls (three value kinds, parity, NG, Datum, the cameras' design
    positions) — one answer, the animation never asks again for another kind or parity. ETag 304."""
    import hashlib

    from . import fprun
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls chosen on ③)")
    tag = '"' + hashlib.sha1(f"{_BOOT}|{store.key}|layers|{request.url.query}".encode()).hexdigest()[:20] + '"'
    head = {"ETag": tag, "Cache-Control": "no-cache"}
    if request.headers.get("if-none-match") == tag:
        return Response(status_code=304, headers=head)
    out = fprun.fp_layers(eq, _product(eq, product), rl, store.key)
    return _json_response(out, head)


@data.get("/equipments/{eq}/fp-run.xlsx")
def fp_run_xlsx(eq: str, rolls: str, product: str | None = None, value: str = "actual", ng: bool = True,
                layers: str | None = None, ma: int = 31, parity: str = "all", x0: int | None = None, x1: int | None = None,
                turn: str | None = None):
    """PLAN R13: the run chart's values as xlsx — roll, bar, layer, parity, camera, X, Y and their moving averages,
    one row per bar × layer × camera (full detail, names as text). RC6 5: parity = odd / even exports only those layers
    (their moving average counted in that parity's layers, as on the screen). RC6 3: x0-x1 = a span's columns only
    ("xlsx 로 내보내기 (이 구간)")."""
    from fastapi.responses import Response
    if parity not in ("all", "odd", "even"):
        raise HTTPException(422, "parity must be all, odd or even")
    tn = _turn_arg(turn)
    return Response(_fp_run_xlsx(eq, rolls, product, value, ng, layers, ma, parity, x0, x1, turn=tn), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="FP_run_{eq}.xlsx"'})


def _turn_arg(turn: str | None) -> dict[str, int] | None:
    """U-202 · U-212 (검토 S8-19a §2-6): each camera's angle — 'FP1:180,FP2:270,FP3:90' (each camera its own) or the old
    'FP1,FP3@90' (one angle for those cameras) → {cam: angle} (0° not kept) · None: none / off · 422: not that form."""
    if not turn:
        return None
    bad = "turn must be CAM:DEG,… (e.g. FP1:180,FP3:90) or CAMS@DEG (e.g. FP1,FP3@90)"
    out: dict[str, int] = {}
    try:
        if "@" in turn:
            cams, deg = turn.split("@")
            pairs = [(c, int(deg)) for c in cams.split(",") if c] or [("", int(deg))]
        else:
            pairs = []
            for part in turn.split(","):
                if not part:
                    continue
                c, sep, deg = part.partition(":")
                if not sep or not c:
                    raise ValueError(part)
                pairs.append((c, int(deg)))
    except ValueError:
        raise HTTPException(422, bad) from None
    seen: set[str] = set()
    for c, d in pairs:
        if d not in (0, 90, 180, 270):
            raise HTTPException(422, "turn's angle must be 0, 90, 180 or 270")
        if c in seen and "@" not in turn:  # (the new form names each camera once — the old one may repeat a name, as before)
            raise HTTPException(422, f"{bad} — {c} named twice")
        seen.add(c)
        if c and d:
            out[c] = d
    return out or None


def _turned_xy(sx: dict, sy: dict, i: int, deg: int, key: str) -> tuple[float | None, float | None]:
    """U-202 · 검토 S8-8 R-2 (field 12/15): one camera's X · Y at column i turned back about the origin of its image frame (the
    screen's table — app.assume.transforms.TURN_BACK · tests/fixtures/turn_rule.json) — the same for every value kind."""
    import numpy as np  # noqa: PLC0415

    from .assume.transforms import turn_back  # noqa: PLC0415
    vx, vy = sx[key][i], sy[key][i]
    if vx is None or vy is None:
        return None, None
    t = turn_back(np.array([[vx, vy]], dtype=float), deg)[0]
    return float(t[0]), float(t[1])


def _fp_run_xlsx(eq: str, rolls: str, product: str | None, value: str, ng: bool, layers: str | None, ma: int, parity: str,
                 x0: int | None, x1: int | None, job=None, turn: dict[str, int] | None = None) -> bytes:
    """The run chart's xlsx body (RC8 묶음 C: also as a server job — read, rows, write)."""
    from . import xlsx
    if job is not None:
        job.enter("read", 1)
    r = fp_run(eq, rolls, product, value, ng, layers, ma, 10**9, ma_by="layers" if parity == "all" else "parity")
    if job is not None:
        job.step(1)
        job.enter("rows", 1)
    cams = sorted({s["cam"] for s in r["series"]}, key=[s["cam"] for s in r["series"]].index)
    by = {(s["cam"], s["axis"]): s for s in r["series"]}
    lo = r["layer_of"]
    kind = {"raw": "측정값", "actual": "보정값", "rel": "Datum 상대값"}[value]  # RC5 3: the value kind named in the columns
    head = ["롤", "bar", "층", "홀짝", "NG", "카메라", f"X {kind}", f"Y {kind}", f"X {kind} 이동평균", f"Y {kind} 이동평균"]
    if turn:  # (U-202: '돌려 보기' — the turned cameras' rows say so · their values as the screen shows them)
        head.append("돌려 보기")
    rows = []
    a0, a1 = (x0 or 0), (x1 if x1 is not None else len(lo["bar"]))
    for i in range(len(lo["bar"])):
        if not a0 <= i < a1:
            continue
        if parity != "all" and bool(lo["odd"][i]) != (parity == "odd"):
            continue
        b = r["bars"][lo["bar"][i]]
        for cam in cams:
            sx, sy = by.get((cam, "x")), by.get((cam, "y"))
            row = [b["roll_id"], b["label"], layer_name.shown(lo["layer"][i], b.get("dummy", 0)), "홀" if lo["odd"][i] else "짝", "NG" if b["ng"] else "", cam,
                   sx["v"][i] if sx else None, sy["v"][i] if sy else None, sx["ma"][i] if sx else None, sy["ma"][i] if sy else None]
            if turn:  # (U-212: each camera its own angle)
                deg = turn.get(cam, 0)
                on = bool(deg) and sx is not None and sy is not None
                if on:
                    row[6], row[7] = _turned_xy(sx, sy, i, deg, "v")
                    row[8], row[9] = _turned_xy(sx, sy, i, deg, "ma")
                row.append(f"⟳ {deg}°" if on else "")
            rows.append(row)
    if job is not None:
        job.step(1)
        job.enter("write", 1)
    body = xlsx.write(head, rows, "FP")
    if job is not None:
        job.step(1)
    return body


@data.get("/equipments/{eq}/datum-trend")
def datum_trend(eq: str, rolls: str, product: str | None = None):
    """PLAN roll 3 (D-1 · D-3 · C2): ③ Datum 추세 — the chosen rolls' bars in the run chart's order: the Datum's
    components against the epoch's median and their change points, its quality, the relation to the shape and the
    conclusion. Only these rolls' bars are read."""
    from . import datumtrend
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls chosen on ③)")
    p = _product(eq, product)
    return store.memo(("datum-trend", eq, p, tuple(rl), store.key), lambda: datumtrend.datum_trend(eq, p, rl, store.key))


@data.get("/equipments/{eq}/datum-map")
def datum_map(eq: str, rolls: str, a: int, b: int, product: str | None = None):
    """PLAN roll 3.2 (D-2): each camera's Datum move between two bars of the trend (positions a, b) and its pattern."""
    from . import datumtrend
    rl = _roll_list(rolls)
    try:
        return datumtrend.camera_map(eq, _product(eq, product), rl, a, b, store.key)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


@data.get("/equipments/{eq}/recurring")
def roll_recurring(eq: str, rolls: str, product: str | None = None):
    """PLAN K3 반복 층 (③ layer heatmap): per roll the event layers recurring in its bars (the bar context's rule)."""
    from . import context
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required")
    p = _product(eq, product)
    return store.memo(("recurring", eq, p, tuple(rl), store.key), lambda: context.roll_recurring(eq, p, rl))


@data.get("/equipments/{eq}/roll-conclusion")
def roll_conclusion(eq: str, rolls: str, product: str | None = None):
    """G9 ③ 롤 요약의 한 줄 결론 (docs/D3_conclusion_rules.md 4장 L rules): the chosen rolls' C-or-worse share against
    the equipment, the B-or-worse bars' main factor group, the recurring layers, the Datum movement, the NG count."""
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required")
    p = _product(eq, product)
    return store.memo(("roll-conclusion", eq, p, tuple(rl), store.key), lambda: _roll_conclusion(eq, p, rl))


def _roll_conclusion(eq: str, p: str, rl: list[str]) -> dict:
    from . import aggregate, conclude, quality, summary
    s = getattr(store.view, "summary", None)
    if s:  # the summary tables: only this equipment's rows
        rt, et = s["roll"], s["equip"]
        rows = [json.loads(x) for x in rt.loc[rt["equip_id"].astype(str) == eq, "rec"]]
        erec = et.loc[et["equip_id"].astype(str) == eq, "rec"]
        e = json.loads(erec.iloc[0]) if len(erec) else None
    else:
        base = summary.timeline_base() or aggregate.timeline_base()
        e = next((x for x in base["equipments"] if x["equip_id"] == eq), None)
        rows = e["rolls"] if e else []
    rows = [r for r in rows if r["roll_id"] in rl and r["product"] == p]
    bf = store.bf
    h = bf[(bf["equip_id"].astype(str) == eq) & (bf["product"].astype(str) == p) & bf["roll_id"].astype(str).isin(rl) & (bf["status"] == "valid")]
    worse: dict[str, int] = {}
    if "margin_main_group" in h and len(h):
        q = quality.bar_quality()
        for u, g in zip(h["uid"], h["margin_main_group"], strict=True):
            if u in q.index and q.at[u, "final"] > 1 and isinstance(g, str) and g:
                worse[g] = worse.get(g, 0) + 1
    rec = roll_recurring(eq, ",".join(rl), p)
    try:
        dat = datum_trend(eq, ",".join(rl), p)["conclusion"]
    except Exception:  # noqa: BLE001 — the Datum part is optional (a file dataset without Datum layers)
        dat = None
    return conclude.conclude_roll(rows, e, worse, rec, dat)


@data.get("/equipments/{eq}/whatif-rolls")
def roll_whatif(eq: str, rolls: str, product: str | None = None, cut: str = "C"):
    """PLAN K7: per chosen roll, the B / C-or-worse share now and with each factor group taken out (DB bars)."""
    from . import rollwhatif
    if cut not in rollwhatif.CUT:
        raise HTTPException(422, "cut must be B or C")
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required")
    p = _product(eq, product)
    return store.memo(("whatif-rolls", eq, p, tuple(rl), cut, store.key), lambda: rollwhatif.roll_whatif(eq, p, rl, cut))


@data.get("/equipments/{eq}/whatif-equip")
def equip_whatif(eq: str, product: str | None = None, cut: str = "C"):
    """rc4 D-1 (K7): ② 진단's what-if — the equipment's latest bars without each group and each top factor."""
    from . import rollwhatif
    if cut not in rollwhatif.CUT:
        raise HTTPException(422, "cut must be B or C")
    return store.memo(("whatif-equip", eq, product, cut, store.key), lambda: rollwhatif.equip_whatif(eq, product, cut))


@data.get("/equipments/{eq}/cam-lead")
def cam_lead(eq: str, product: str | None = None):
    """rc4 (FLOW_TRACE 연결 1): ② 진단's "먼저 움직이는 카메라" — over the equipment's latest bars, how often each
    camera's own segment starts first and its share of the events (표본 적음 below the judging level)."""
    from . import camlead
    if not store.products(eq):
        raise HTTPException(404, f"unknown equipment {eq}")
    return store.memo(("cam-lead", eq, product, store.key), lambda: camlead.equip_lead(eq, product))


@data.get("/equipments/{eq}/fp-run-cams")
def fp_run_cams(eq: str, rolls: str, product: str | None = None, ng: bool = True):
    """rc4: ③ FP 연속 차트's per-camera overlay — each bar's cameras' moving segments and events (layer numbers;
    the chart places them with its bars' columns)."""
    from . import camlead
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls chosen on ③)")
    prod = _product(eq, product)
    bf = store.frame(eq, prod)
    uids = bf[bf["roll_id"].astype(str).isin(rl) & bf["status"].isin(["valid", "ng"] if ng else ["valid"])]["uid"].tolist()
    return store.memo(("fp-run-cams", eq, prod, tuple(rl), ng, store.key), lambda: {"bars": camlead.roll_cams(uids, store.key)})


@data.get("/equipments/{eq}/bar-results")
def bar_results(eq: str, rolls: str, product: str | None = None, ng: bool = True):
    """RC6 MULTIWINDOW 2.3 위치 정보 줄: the chosen rolls' bars' results in one small table (bar count × a few numbers),
    taken once per window — the line under every chart reads the pointed bar from it, never the server on a mouse move.
    Columns: label · roll · final grade · final MARGIN (%) · shape · BSI · events · moving segments (all cameras)."""
    from . import camlead, quality
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls chosen on ③)")
    prod = _product(eq, product)

    def make():
        bf = store.frame(eq, prod)
        h = bf[bf["roll_id"].astype(str).isin(rl) & bf["status"].isin(["valid", "ng"] if ng else ["valid"])]
        q = quality.bar_quality()
        cams = camlead.roll_cams(h["uid"].tolist(), store.key)
        rows = {}
        for r in h.itertuples():
            fin = quality.grade_letter(q.at[r.uid, "final"]) if r.uid in q.index else None
            fm = q.at[r.uid, "final_margin"] if r.uid in q.index and "final_margin" in q else None
            c = cams.get(r.uid, {})
            rows[r.uid] = [r.label, str(r.roll_id), fin, None if fm is None or pd.isna(fm) else round(float(fm), 2),
                           None if pd.isna(r.shape_label) else str(r.shape_label), None if pd.isna(r.bsi) else round(float(r.bsi), 3),
                           len(c.get("events", [])), len(c.get("segments", []))]
        return {"cols": ["label", "roll", "grade", "margin", "shape", "bsi", "events", "moving"], "bars": rows}
    return store.memo(("bar-results", eq, prod, tuple(rl), ng, store.key), make)


@data.get("/equipments/{eq}/roll-trend")
def roll_trend(request: Request, eq: str, rolls: str, product: str | None = None, exclude: str = "", part: str | None = None):
    """RC6 롤 경향 분석기 (docs/RC6_DESIGN_ROLL_TREND.md 10, D16): per chosen roll the analysis — the heavy step (bar features)
    from <dataset>/rolltrend/ (made once a roll), the light step (wording, ρ, along the roll, outlier bars, cases, the
    discrimination tests) for these conditions only: exclude = bar uids left out, part = "from-to" bar positions alone.
    Kept per condition; a second window asking the same gets 304."""
    import hashlib

    from .rolltrend.settings import digest
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls chosen on ③)")
    prod = _product(eq, product)
    ex = frozenset(x for x in exclude.split(",") if x)
    rng = None
    if part:
        try:
            a, b = (int(x) for x in part.split("-", 1))
            rng = (min(a, b), max(a, b))
        except ValueError:
            raise HTTPException(422, "part must be from-to (bar positions)") from None
    tag = '"' + hashlib.sha1(f"{_BOOT}|{store.key}|{digest()}|{request.url.query}".encode()).hexdigest()[:20] + '"'
    head = {"ETag": tag, "Cache-Control": "no-cache"}
    if request.headers.get("if-none-match") == tag:
        return Response(status_code=304, headers=head)

    out = {"equip_id": eq, "product": prod, "rolls": [_rt_one(eq, prod, r, ex, rng) for r in rl], "settings": digest()}
    return _json_response(out, head)


def _rt_one(eq: str, prod: str, roll: str, ex: frozenset, rng: tuple[int, int] | None) -> dict:
    """One roll's analysis under a condition (kept per condition) with the tab's series — roll-trend and roll-diagnosis."""
    from .rolltrend import cases, heavy, series
    from .rolltrend.settings import digest, settings
    f = heavy.features(eq, prod, roll)

    def make() -> dict:
        a = cases.analyse(f, settings(), set(ex), rng)
        return {**a, "series": series.series(f, settings(), a, set(ex), rng)}  # (4-1: what the roll-trend tab draws)
    r = store.memo(("roll-trend", eq, prod, roll, ex, rng, store.key, digest()), make)
    return {"roll": roll, "bars": [{"uid": b["uid"], "label": b["label"], "skip": b.get("skip")} for b in f["bars"]], "channels": f["channels"],
            "heavy_ms": f.get("ms"), **r}


@data.get("/equipments/{eq}/roll-diagnosis")
def roll_diagnosis(request: Request, eq: str, rolls: str, product: str | None = None, exclude: str = ""):
    """RC6 4-4 · 4-5 진단 (design 8.1): the chosen rolls' analyses (the same as roll-trend, under the same condition) →
    the evidence (P8), the hypotheses' scores and estimated probabilities (P9, RC6_CAUSE_ANALYSIS 5), the factor table,
    the data that would split the close candidates, how far to trust it. ETag 304 for a second window."""
    import hashlib

    from .rolltrend import diagnose, heavy
    from .rolltrend.settings import digest, settings
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls chosen on ③)")
    prod = _product(eq, product)
    ex = frozenset(x for x in exclude.split(",") if x)
    from .causeanalysis import records as rec
    tag = '"' + hashlib.sha1(f"{_BOOT}|{store.key}|{digest()}|diag|{rec.digest()}|{request.url.query}".encode()).hexdigest()[:20] + '"'
    head = {"ETag": tag, "Cache-Control": "no-cache"}
    if request.headers.get("if-none-match") == tag:
        return Response(status_code=304, headers=head)

    out = _diag(eq, prod, rl, ex)
    got = {"D7": any(rec.history(eq, rl).values()), "D8": bool(rec.records(eq)), "D14": rec.roll_dims(eq, rl) is not None}  # (검토 R6-2: "받음 — 결과에 반영")
    out = {**out, "requests": [{**r, "received": bool(got.get(r["id"]))} for r in out.get("requests", [])]}
    return _json_response({"equip_id": eq, "product": prod, "rolls": rl, **out}, head)


def _diag(eq: str, prod: str, rl: list[str], ex: frozenset) -> dict:
    """The diagnosis of these rolls (kept per condition) — the endpoint and the server job (RC8 묶음 C)."""
    from .causeanalysis import records as rec
    from .rolltrend import diagnose, heavy
    from .rolltrend.settings import digest, settings

    def make() -> dict:
        an = [_rt_one(eq, prod, r, ex, None) for r in rl]
        d = diagnose.diagnose(eq, prod, an, [heavy.features(eq, prod, r) for r in rl], settings())
        return diagnose.with_cause(d, _cause(eq, rl, ex), [a for a in an if a.get("enough")])
    return store.memo(("roll-diagnosis", eq, prod, tuple(rl), ex, store.key, digest(), rec.digest()), make)


def _radius_cum(eq: str, rolls: list[dict]) -> list[list[int]]:
    """Per roll: the cumulative layer (matrix.roll_cum) of each bar the card reads, and the roll's total last ([] if none)."""
    from . import matrix
    from .causeanalysis.analyze import _bars
    cfg = matrix.settings()  # (the matrix's own — the same count)
    out = []
    for r in rolls:
        g = agg.ordered(eq, r["model"])
        h = g[g["roll_id"].astype(str) == str(r["roll"])] if g is not None and len(g) else None
        if h is None or not len(h):
            out.append([]); continue
        xs, total = matrix.roll_cum(h, cfg)
        bars = _bars(r["feat"])
        out.append([xs.get(str(b.get("uid")), -1) for b in bars] + [total] if len(bars) >= 8 else [])
    return out


def _sway_cum(eq: str, rolls: list[dict], fam: dict) -> None:
    """걸음 0 S7 사행 §B-1: the card's places (the roll's layers joined, from 0) → the matrix's '누적 적층 수' (matrix.roll_cum
    — each bar's first cumulative layer + the place inside it); `x_kind` says which the answer carries. And per roll the
    NG (our final Grade B or worse) · bars — `ng_roll`."""
    from . import matrix
    cfg = matrix.settings()
    fin = quality.bar_quality()
    fin = fin["final"] if len(fin) else pd.Series(dtype=float)
    ok, ng, conv = True, [], {}
    for i, r in enumerate(rolls):
        uids = [b.get("uid") for b in r.get("layers") or []]
        gs = [fin.get(u) for u in uids]
        gs = [g for g in gs if g is not None and np.isfinite(g)]
        ng.append({"ng": int(sum(g >= 2 for g in gs)), "bars": len(gs)} if gs else None)
        st = fam["starts"][i] if i < len(fam.get("starts") or []) else []
        if not st:
            continue  # (a roll left out — nothing to place)
        g = agg.ordered(eq, r["model"])
        h = g[g["roll_id"].astype(str) == str(r["roll"])] if g is not None and len(g) else None
        xs = matrix.roll_cum(h, cfg)[0] if h is not None and len(h) else {}
        c0 = [xs.get(str(u)) for u in uids]
        if len(st) != len(uids) or any(c is None or c < 0 for c in c0):
            ok = False
            continue
        conv[i] = (np.asarray(st), c0)
    if ok:  # (all or none — one roll in places would not sit on the others' line)
        for i, (st_a, c0) in conv.items():
            def to(x, st_a=st_a, c0=c0):
                j = max(0, int(np.searchsorted(st_a, x, side="right")) - 1)
                return int(c0[j] + x - st_a[j])
            fam["flow"][i] = [{**p, "x": to(p["x"])} for p in fam["flow"][i]]
            fam["ridge_x"][i] = [to(x) for x in fam["ridge_x"][i]]
    fam["x_kind"] = "cum" if ok else "place"
    fam["ng_roll"] = ng
    fam.pop("starts", None)


def _radius_ng_third(rolls: list[dict], fam: dict) -> dict | None:
    """The rolls where the change was found: NG (our final Grade B or worse) in each roll's outside · middle · core third (by bar order)."""
    from .causeanalysis.analyze import _bars
    at = [i for i, w in enumerate(fam.get("way") or []) if w and w != "none" and i < len(rolls)]
    if not at:
        return None
    fin = quality.bar_quality()
    fin = fin["final"] if len(fin) else pd.Series(dtype=float)
    c = [[0, 0], [0, 0], [0, 0]]  # (NG · bars) outside · middle · core
    for i in at:
        bars = _bars(rolls[i]["feat"])
        for j, b in enumerate(bars):
            g = fin.get(b.get("uid"))
            if g is None or not np.isfinite(g):
                continue
            k = min(2, 3 * j // max(1, len(bars)))
            c[k][0] += int(g >= 2)
            c[k][1] += 1
    return {name: {"ng": x[0], "bars": x[1], "rate": round(x[0] / x[1], 4) if x[1] else None} for name, x in zip(("outside", "middle", "core"), c)}


def _settle_ng_split(rolls: list[dict], fam: dict) -> dict | None:
    """The rolls where settling was found: NG (our final Grade B or worse) among each roll's first n bars against the rest —
    n = the median of their settled bars. Counts only (no verdict)."""
    from .causeanalysis.analyze import _bars
    at = [(i, k) for i, k in enumerate(fam.get("settled_at") or []) if k and (fam["per_roll"][i] or 0) != 0 and i < len(rolls)]
    if not at:
        return None
    n = int(round(float(np.median([k for _, k in at]))))
    fin = quality.bar_quality()
    fin = fin["final"] if len(fin) else pd.Series(dtype=float)
    c = {"first": [0, 0], "rest": [0, 0]}  # (NG · bars)
    for i, _ in at:
        for j, b in enumerate(_bars(rolls[i]["feat"])):
            g = fin.get(b.get("uid"))
            if g is None or not np.isfinite(g):
                continue
            side = c["first" if j < n else "rest"]
            side[0] += int(g >= 2)
            side[1] += 1
    rate = lambda x: round(x[0] / x[1], 4) if x[1] else None  # noqa: E731
    return {"n": n, "first": {"ng": c["first"][0], "bars": c["first"][1], "rate": rate(c["first"])}, "rest": {"ng": c["rest"][0], "bars": c["rest"][1], "rate": rate(c["rest"])}}


def _cause_cfg(eq: str, rl: list[str]) -> tuple[dict, dict | None]:
    from .causeanalysis import analyze as cause
    from .causeanalysis import records as rec
    cfg = cause.settings()
    dims = rec.roll_dims(eq, rl)
    if dims:  # (D14 written in the roll history table: T17 can be judged)
        cfg = {**cfg, "roll_dims": {"core_mm": dims["core_mm"], "outer_mm": dims["outer_mm"]}}
    return cfg, dims


_CAUSE_MADE = {"n": 0}


def _cause(eq: str, rl: list[str], ex: frozenset) -> dict:
    """⑤'s analysis of these rolls under this condition (kept per condition) — the cause page and the diagnosis panel's
    conclusion read this one result (RC7 N1 ~ N4: two calculations gave two answers for the same rolls)."""
    from . import fprun
    from .causeanalysis import analyze as cause
    from .causeanalysis import records as rec
    from .rolltrend import heavy
    from .rolltrend.settings import digest, settings
    cfg, dims = _cause_cfg(eq, rl)

    def make() -> dict:
        bf = store.frame(eq, None)
        prod_of = {str(r): str(p) for r, p in bf[["roll_id", "product"]].drop_duplicates().itertuples(index=False)} if bf is not None and len(bf) else {}
        first = bf.groupby(bf["roll_id"].astype(str))["start_time"].min() if bf is not None and len(bf) else {}
        order = sorted(rl, key=lambda r: (str(first.get(r, "")) if len(first) else "", r))
        heavy.ensure_many([(eq, prod_of.get(r) or _product(eq, None), r) for r in order])  # (U-201 ⑥ ⑤: the missing roll files by workers first)
        out, left, unread = [], 0, []
        for r in order:
            # (review S7-85b §2-4: one roll that cannot be read is left out and said — the others are analysed, not a 500)
            try:
                prod = prod_of.get(r) or _product(eq, None)
                f = heavy.features(eq, prod, r)
                if ex:  # (the analysis condition: the bars left out are left out of every measurement — not only the roll trend's)
                    f = {**f, "bars": [b for b in f["bars"] if b.get("uid") not in ex]}
                a = _rt_one(eq, prod, r, ex, None)
                lay = fprun.fp_layers(eq, prod, [r], store.key)
                layers, n_left = fprun.four_by_name(lay, f.get("channels"), ex)  # (S7-85b: by the bar's own camera names)
            except Exception as e:  # noqa: BLE001
                unread.append(r)
                logging.getLogger("r2r.cause").warning("원인 분석: 롤 %s 를 읽지 못해 빼고 봄 — %s", r, f"{type(e).__name__}: {e}"[:200])
                continue
            left += n_left
            out.append({"roll": r, "model": prod, "feat": f, "analysis": a, "layers": layers})
        if not out and unread:
            raise HTTPException(500, f"원인 분석: 고른 롤 {len(unread)}개를 모두 읽지 못함")
        hist = rec.history(eq, rl)
        res = {**cause.analyze(out, settings(), cfg, records=rec.records(eq), n_history=sum(1 for v in hist.values() if v)), "records": rec.records(eq), "roll_dims": dims}
        for fam in res.get("families", []):  # (걸음 0 S7 자리 잡기 §1 · settleCard: the first n bars against the rest — our Grade B or worse)
            if fam.get("key") == "settle" and fam.get("settled_at") is not None:
                fam["ng_split"] = _settle_ng_split(out, fam)
            if fam.get("key") == "radius" and fam.get("way") is not None:  # (걸음 0 S7 변하는 모양 §A-1: the outside · middle · core thirds)
                fam["ng_third"] = _radius_ng_third(out, fam)
                fam["cum"] = _radius_cum(eq, out)  # (검토 S7-114 §2: the matrix's '누적 적층 수' — the machine's layers)
            if fam.get("key") == "sway" and fam.get("flow") is not None:  # (걸음 0 S7 사행 §B-1)
                _sway_cum(eq, out, fam)
        notes = ([f"카메라가 빠진 bar {left}개는 층 자료에서 뺌"] if left else []) + ([f"읽지 못한 롤 {len(unread)}개는 빼고 봄"] if unread else [])
        if notes:
            res["notes"], res["unread"] = notes, unread
            for fam in res.get("families", []):
                if fam.get("key") == "sway" and left:  # (the meander reads the layers — its note says the bars left out)
                    fam["note"] = " · ".join(x for x in (fam.get("note"), notes[0]) if x)
        return res

    key = _cause_key(eq, rl, ex, cfg)
    had = store.view is not None and key in store.view.agg
    if not had:  # (rc9 B: an answer kept in the data set's folder — read, not reckoned · the context stamp not moved: the same answer)
        fk, ds = _cause_fkey(eq, rl, ex, cfg), _ds_now()
        got = causefile.read(ds, fk)
        if got is not None:
            return store.memo(key, lambda: got)
    out = store.memo(key, make)
    if not had:
        _CAUSE_MADE["n"] += 1  # (검토 S7-125 ③: a new cause answer moves the windows' context stamp — even when the ledger is not written again)
        causefile.write(_ds_now(), _cause_fkey(eq, rl, ex, cfg), out, {"eq": eq, "rolls": list(rl), "ex": sorted(str(x) for x in ex)})
    return out


def _ds_now():
    """The data set's folder in use (None: none) — the registry's path of the view in use (as the bar norms read it)."""
    v = store.view
    if v is None:
        return None
    try:
        return store.registry.path(v.id)
    except Exception:  # noqa: BLE001 — (a view not in the registry: nothing kept)
        return None


def _cause_fkey(eq: str, rl: list[str], ex: frozenset, cfg: dict | None = None) -> str:
    """rc9 B: the kept answer's file key — the rolls' content stamps (not the data set's state), the settings, the cases."""
    from .causeanalysis import records as rec
    from .rolltrend import heavy
    from .rolltrend.settings import digest
    if cfg is None:
        cfg, _ = _cause_cfg(eq, rl)
    bf = store.frame(eq, None)
    prod_of = {str(r): str(p) for r, p in bf[["roll_id", "product"]].drop_duplicates().itertuples(index=False)} if bf is not None and len(bf) else {}
    # (each roll's file key — its content · the heavy step's settings · the engine: the very key the roll files use, stable over
    #  a grown data set; heavy.content alone was not — the bar table's state moved it)
    stamps = [heavy.key(eq, prod_of.get(str(r)) or _product(eq, None), r) for r in rl]
    return causefile.file_key(eq, rl, ex, "", digest(), json.dumps(cfg, sort_keys=True), rec.digest(), stamps)


_CAUSE_FILES_UP: set = set()


def _cause_files_up(eq: str) -> None:
    """rc9 B: the answers kept for this equipment put in memory (read only — nothing reckoned), once a data set state: the windows
    that only peek (영향 보기 · 맥락 띠 · 결론) see them after the server was started again. A file whose key no longer matches
    (a roll changed · a setting changed) is not taken."""
    v = store.view
    if v is None or (store.key, eq) in _CAUSE_FILES_UP:
        return
    _CAUSE_FILES_UP.add((store.key, eq))
    ds = _ds_now()
    for k, of in causefile.index(ds).items():
        if not isinstance(of, dict) or of.get("eq") != eq:
            continue
        rl, ex = [str(r) for r in of.get("rolls") or []], frozenset(of.get("ex") or [])
        try:
            if not rl or _cause_fkey(eq, rl, ex) != k:
                continue
        except Exception:  # noqa: BLE001 — (a roll no longer in the data set: not taken)
            continue
        mk = _cause_key(eq, rl, ex)
        if mk in v.agg:
            continue
        got = causefile.read(ds, k)
        if got is not None:
            store.memo(mk, lambda got=got: got)


def _cause_key(eq: str, rl: list[str], ex: frozenset, cfg: dict | None = None) -> tuple:
    """The memo key of _cause (7-나 걸음 1: ctx.span peeks it — the cause analysis is never started from there)."""
    from .causeanalysis import records as rec
    from .rolltrend.settings import digest
    if cfg is None:
        cfg, _ = _cause_cfg(eq, rl)
    return ("cause", eq, tuple(rl), ex, store.key, digest(), json.dumps(cfg, sort_keys=True), rec.digest())


# ── 만약 보기 걸음 1 (S7_rc6_걸음0_만약보기 §3): the assumption's run · its result · its curve — switch app/assume.ON (off first) ──


def _assume_on() -> None:
    from . import assume
    if not assume.ON:
        raise HTTPException(409, "만약 보기 꺼짐(스위치 ASSUME)")


class AssumeIn(_BaseModel):
    scope: dict = _Field(default_factory=dict)  # {eq, product, rolls?}
    scenario: dict = _Field(default_factory=dict)  # {steps: [{kind, …}]}


def _assume_engine(scope: dict) -> str:
    """U-201 ⑤ (검토 S7-163c §3-2): the result's key part for the data — the engine key and the scope's bars' content stamp
    (app.rollstamp), not store.key (its 'updated' renamed every result whenever the data set grew)."""
    from . import rollstamp
    eq, prod = str(scope.get("eq") or ""), scope.get("product")
    g = store.frame(eq, str(prod) if prod else None) if eq else pd.DataFrame()
    rl = [str(r) for r in scope.get("rolls") or []]
    if rl and len(g):
        g = g[g["roll_id"].astype(str).isin(rl)]
    return f"{(store.data.info.get('cache_key') or '') if store.data is not None else ''}|{rollstamp.stamp(g) if len(g) else '-'}"


def _assume_bars(scope: dict) -> list[dict]:
    eq, prod = str(scope.get("eq") or ""), scope.get("product")
    if not eq:
        raise HTTPException(422, "scope.eq is required")
    g = store.frame(eq, str(prod) if prod else None)
    rl = [str(r) for r in scope.get("rolls") or []]
    if rl:
        g = g[g["roll_id"].astype(str).isin(rl)]
    return [{"uid": str(u), "roll": str(r), "eq": eq, "product": str(p)} for u, r, p in g[["uid", "roll_id", "product"]].itertuples(index=False)]


def _assume_ours(uid: str) -> str | None:
    mg = store_bar_margin(uid, store.key)
    if mg is None:
        return None
    g = np.asarray(mg["grade_calc"], float)
    ok = np.isfinite(g)
    return "ABCD"[int(g[ok][-1]) - 1] if ok.any() and 1 <= int(g[ok][-1]) <= 4 else None


def _p1_getter(bars: list[dict], getx, models: dict | None = None):
    """만약 보기 P1: each bar's inputs with its roll's wave (assume.sway) — the roll's layers read once (the sway card's way).
    `models` (판 7 ⑤): a dict shared with the caller — the waves read once for both the first candidates and the run."""
    from .assume import sway
    from . import fprun
    from .causeanalysis.analyze import settings as csettings
    from .rolltrend import heavy
    roll_of = {str(b["uid"]): (str(b["eq"]), str(b["product"]), str(b["roll"])) for b in bars}
    models = {} if models is None else models
    win = int(csettings()["sway"]["window_bars"])

    def model(key):
        if key not in models:
            try:
                eq, prod, r = key
                f = heavy.features(eq, prod, r)
                L, _ = fprun.four_by_name(fprun.fp_layers(eq, prod, [r], store.key), f.get("channels"), set())
                models[key] = sway.roll_wave(L, win)
            except Exception as e:  # noqa: BLE001 — that roll as it is
                logging.getLogger("r2r.assume").warning("P1: 롤 %s 의 물결을 읽지 못함 — %s", key[2], f"{type(e).__name__}: {e}"[:200])
                models[key] = None
        return models[key]

    def get(u):
        x = getx(u)
        key = roll_of.get(str(u))
        return x if x is None or key is None else {**x, "sway": {"model": model(key), "uid": str(u)}}
    get.model = model  # type: ignore[attr-defined]  # (판 7 ⑤: a roll's wave — the P1 candidate's 'now')
    get.rolls = sorted(set(roll_of.values()))  # type: ignore[attr-defined]
    return get


@data.post("/assume/run")
def assume_run(body: AssumeIn, waiter: str | None = None):
    """POST {scope, scenario} → {job, key}: the bars of the scope judged under the assumption, in the background (progress ·
    stop) · the result kept as a file (<data set>/whatif/<key>) — asked again with the same key: the file (no new run)."""
    _assume_on()
    from . import assume
    from .assume import scenario as sc, store as ast
    from .eqview import job as l1job
    try:
        defn = sc.canonical(body.scenario)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    p, st = l1job.ds_path(), l1job.stamp()
    if p is None:
        raise HTTPException(404, "no data set")
    k = sc.key(defn, _assume_engine(body.scope), st, body.scope)
    if ast.read(p, k, st) is not None:
        return {"job": None, "key": k, "status": "done", "label": assume.LABEL}
    bars = _assume_bars(body.scope)
    for stp in defn["steps"]:  # (M2 without the equipment's σ: its median over the scope's bars — §2-1 · and its floor σ_c, said by the window)
        if stp["kind"] == "M2" and not stp.get("eq_sigma"):
            es = sc.eq_sigma(bars, lambda u: store_cause_inputs(u, store.key), int(stp["cam"]), int(stp["axis"]))
            stp["eq_sigma"], stp["sigma_c"] = es["sigma"], es.get("sigma_c")

    from .assume import jobs as aj
    getx = lambda u: store_cause_inputs(u, store.key)  # noqa: E731
    if any(stp["kind"] == "P1" for stp in defn["steps"]):  # (P1: the roll's wave — made once per roll, in the job's thread)
        getx = _p1_getter(bars, getx)
    p4 = next((stp for stp in defn["steps"] if stp["kind"] == "P4"), None)
    sc_ = body.scope or {}
    extra = (lambda: {"between": _p4_between(str(sc_.get("eq")), str(sc_.get("product")), [str(r) for r in sc_.get("rolls") or []], float(p4["keep"]))}) if p4 else None
    job = aj.start(k, bars, defn, getx, _assume_ours, lambda rows, sums: ast.write(p, k, st, defn, rows, sums),
                   _job_ctx(), root=(store.data.info.get("id") if store.data else None), place=waiter[:80] if waiter else None, extra=extra)
    return {"job": job.id, "key": k, "status": job.status, "label": assume.LABEL}


@data.get("/assume/job")
def assume_job(id: str, stop: bool = False):
    """The assumption's job — the compjobs snapshot (the same form as every long job) · stop=1 stops it for everyone."""
    _assume_on()
    from . import compjobs
    j = compjobs.stop(id) if stop else compjobs.get(id)
    if j is None or j.kind != "assume":
        raise HTTPException(404, "no such job")
    return j.snapshot()


def _assume_q(scope: str, scenario: str) -> tuple[dict, dict]:
    try:
        return json.loads(scope or "{}"), json.loads(scenario or "{}")
    except ValueError as e:
        raise HTTPException(422, f"scope · scenario: {e}") from None


@data.post("/assume/prepare")
def assume_prepare(scope: str = "", scenario: str = "", waiter: str | None = None):
    """만약 보기 창(걸음 3): the 2판 window's long question — the run started (or its kept file found) · the old job form the
    frame waits on ({job_id, status, ready})."""
    sc_, sn = _assume_q(scope, scenario)
    r = assume_run(AssumeIn(scope=sc_, scenario=sn), waiter)
    return {"job_id": r["job"], "status": r["status"], "ready": r["status"] == "done", "key": r["key"]}


@data.get("/assume/answer")
def assume_answer(scope: str = "", scenario: str = ""):
    """만약 보기 창: the answer of a scope × scenario (its key reckoned here) — the sums and the bar table."""
    _assume_on()
    from .assume import scenario as sc
    from .eqview import job as l1job
    sc_, sn = _assume_q(scope, scenario)
    try:
        defn = sc.canonical(sn)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    return assume_result(sc.key(defn, _assume_engine(sc_), l1job.stamp(), sc_), "bars")  # (the run keys the definition before M2's σ is filled in — the same key)


@data.get("/assume/result")
def assume_result(key: str, level: str = "sum"):
    """The sums (4 × 4 flow · B / C-or-worse shares now / assumed · per roll · left out) and, level=bars, the bar table."""
    _assume_on()
    from . import assume
    from .assume import store as ast
    from .eqview import job as l1job
    p, st = l1job.ds_path(), l1job.stamp()
    got = ast.read(p, key, st) if p is not None else None
    if got is None:
        raise HTTPException(404, "no result for this key (made under another data set · not yet)")
    meta, df = got
    out = {"key": key, "label": assume.LABEL, "defn": meta["defn"], "at": meta["at"], **meta["sums"]}
    if level == "bars":
        out["bars"] = json.loads(df.to_json(orient="records"))
    return out


@data.get("/assume/bar-m1")
def assume_bar_m1(uid: str, cam: int, turn: int):
    """만약 보기 M1 ⑦ (걸음 0 M1 §2-3): one bar now and with camera `cam` turned back by `turn` — the shape indices, the eight
    modes, the grade · margin · first drop · deciding camera (assume/shape — the load's own steps). 404: no such bar · 422: a turn
    other than 90 · 180 · 270 or a camera the bar has not · {left}: the camera is off or has no Datum."""
    _assume_on()
    from .assume import shape
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    if turn not in (90, 180, 270):
        raise HTTPException(422, "M1 의 각도는 90 · 180 · 270")
    try:
        r = shape.bar_m1(uid, cam, turn, store.key)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    if r is None:
        raise HTTPException(409, f"bar {uid} has no camera rows")
    return r


@data.get("/assume/bar-m1/d")
def assume_bar_m1_d(uid: str, cam: int, turn: int):
    """3D [지금 | 가정]: the bar's corner displacements with camera `cam` turned back by `turn` — the 3D draws them solid over the
    bar's own (faint). 404 · 422 · {left} as /assume/bar-m1."""
    _assume_on()
    from .assume import shape
    if store.bf[store.bf.uid == uid].empty:
        raise HTTPException(404, f"unknown bar {uid}")
    if turn not in (90, 180, 270):
        raise HTTPException(422, "M1 의 각도는 90 · 180 · 270")
    try:
        r = shape.bar_m1_d(uid, cam, turn, store.key)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    if r is None:
        raise HTTPException(409, f"bar {uid} has no layer rows")
    return r


@data.get("/assume/bars")
def assume_bars(key: str):
    """만약 보기 ⑤ (걸음 0 §3 ⑤): each judged bar's grade now and assumed — the roll matrix's [지금 | 가정 | 바뀐 것만] colours its
    own cells with them (no new drawing). {bars: {uid: [now, assumed]}, label}."""
    _assume_on()
    from . import assume
    from .assume import store as ast
    from .eqview import job as l1job
    p, st = l1job.ds_path(), l1job.stamp()
    got = ast.read(p, key, st) if p is not None else None
    if got is None:
        raise HTTPException(404, "no result for this key")
    _, df = got
    bars = {str(u): [None if g0 != g0 else g0, None if g1 != g1 else g1] for u, g0, g1 in zip(df["uid"], df["grade0"], df["grade1"])}
    out = {"bars": bars, "label": assume.LABEL}
    if "twist0" in df.columns:  # (걸음 0 판 8 §3: an M1 result — per bar [twist now, assumed, tilt now, assumed] for the matrix's twist colour)
        f = lambda v: None if v is None or v != v else float(v)  # noqa: E731
        out["twist"] = {str(u): [f(a), f(b), f(c), f(e)] for u, a, b, c, e in zip(df["uid"], df["twist0"], df["twist1"], df["tilt0"], df["tilt1"])}
        try:  # (the twist's place among the data set's clean bars — barnorm's own population: the matrix colours by the glyph gauge's fifths)
            from . import barnorm
            from .store import store as _st
            arr = barnorm.Ctx(_st.bf, barnorm.cached_table(_st.registry.path(_st.data.info["id"]), _st.bf)).cols.get("twist_um_per_100")
            if arr is not None and arr.size:
                pc = lambda v: None if v is None else round(float((np.searchsorted(arr, v, "left") + np.searchsorted(arr, v, "right")) / 2 / arr.size * 100), 1)  # noqa: E731
                out["twist_pct"] = {u: [pc(v[0]), pc(v[1])] for u, v in out["twist"].items()}
        except Exception:  # noqa: BLE001 — no place then (the screen colours by the values' own spread)
            pass
    return out


@data.get("/assume/result.xlsx")
def assume_result_xlsx(key: str):
    """만약 보기 §4: the result as a file — sheets 합 · 등급 흐름 · 롤마다 · bar 표, every sheet headed by the label
    '가정 — 실제 판정이 아님' · the assumption · the time · the bars left out (small: at once)."""
    _assume_on()
    from . import assume, xlsx
    from .assume import store as ast
    from .eqview import job as l1job
    p, st = l1job.ds_path(), l1job.stamp()
    got = ast.read(p, key, st) if p is not None else None
    if got is None:
        raise HTTPException(404, "no result for this key")
    meta, df = got
    sums, defn = meta["sums"], meta["defn"]
    line = " · ".join(f"{s.get('kind')} " + " ".join(f"{k}={v}" for k, v in s.items() if k != "kind") for s in defn.get("steps", [])) or "가정 없음"
    left = sum((sums.get("left") or {}).values())
    head = [assume.LABEL, line, str(meta.get("at", "")), f"빠진 bar {left}"]
    pct = lambda v: None if v is None else round(100.0 * v, 2)  # noqa: E731
    s1 = [["bar", sums.get("n")], ["B 이하 지금 %", pct(sums["le_b"][0])], ["B 이하 가정 %", pct(sums["le_b"][1])], ["C 이하 지금 %", pct(sums["le_c"][0])],
          ["C 이하 가정 %", pct(sums["le_c"][1])], ["오른 bar", sums.get("up")], ["내린 bar", sums.get("down")], ["그대로", sums.get("same")]] + \
         [[f"빠짐 — {k}", v] for k, v in (sums.get("left") or {}).items()]
    flow = sums.get("flow") or {}
    s2 = [["지금 \\ 가정", "A", "B", "C", "D"]] + [[a] + [flow.get(a, {}).get(b, 0) for b in "ABCD"] for a in "ABCD"]
    s3 = [["롤", "bar", "오름", "내림"]] + [[r, v.get("n"), v.get("up"), v.get("down")] for r, v in (sums.get("per_roll") or {}).items()]
    cols = list(df.columns)
    s4 = [cols] + [[None if (isinstance(x, float) and x != x) else x for x in row] for row in df.itertuples(index=False)]
    book = xlsx.write_book([("합", head, [["항목", "값"]] + s1), ("등급 흐름", head, s2), ("롤마다", head, s3), ("bar 표", head, s4)])
    return Response(book, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="whatif_{key}.xlsx"'})


class AssumeCurveIn(_BaseModel):
    scope: dict = _Field(default_factory=dict)  # {eq, product, rolls?}
    cam: int = 0
    axis: int = 0  # 0 X · 1 Y


@data.post("/assume/curve")
def assume_curve_run(body: AssumeCurveIn, waiter: str | None = None):
    """만약 보기 ④ (M2): the equipment's σ now and σ_c (the floor) for the camera · axis, then seven targets from now down to the
    floor — the B- and C-or-worse shares per target (a compjob · kept as <key>.curve.json)."""
    _assume_on()
    import json as _json
    from . import assume, compjobs
    from .assume import scenario as sc, store as ast
    from .eqview import job as l1job
    p, st = l1job.ds_path(), l1job.stamp()
    if p is None:
        raise HTTPException(404, "no data set")
    k = sc.key({}, _assume_engine(body.scope), st, body.scope, {"curve": "M2", "cam": body.cam, "axis": body.axis})
    f = p / ast.DIR / f"{k}.curve.json"
    if f.exists():
        return {"job": None, "key": k, "status": "done", "label": assume.LABEL}
    bars = _assume_bars(body.scope)
    inputs = lambda u: store_cause_inputs(u, store.key)  # noqa: E731

    def work(job):
        job.enter("judge", len(bars))
        es = sc.eq_sigma(bars, inputs, body.cam, body.axis)
        if not es["sigma"]:
            raise ValueError("이 카메라 · 축의 σ 를 잴 bar 가 없음")
        lo = min(es["sigma"], es["sigma_c"] or es["sigma"])
        targets = [round(float(t), 4) for t in np.linspace(es["sigma"], lo, 7)]
        cv = sc.curve(bars, body.cam, body.axis, targets, es["sigma"], inputs, _assume_ours, stop=lambda: job.cancel_ev.is_set(), progress=lambda i, n: job.step(i))
        job.check()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(_json.dumps({"key": k, "stamp": st, "scope": body.scope, "cam": body.cam, "axis": body.axis, "eq": es, **cv}, ensure_ascii=False), encoding="utf-8")
        job.result = {"key": k, "n": cv["n"]}

    job = compjobs.start("assume", f"assume|{k}", [("judge", "목표 일곱 점")], work, _job_ctx(), [1.0],
                         root=(store.data.info.get("id") if store.data else None), place=waiter[:80] if waiter else None)
    return {"job": job.id, "key": k, "status": job.status, "label": assume.LABEL}


@data.get("/assume/curve")
def assume_curve(key: str):
    """The seven points (made by POST /assume/curve)."""
    _assume_on()
    from .assume import store as ast
    from .eqview import job as l1job
    p, st = l1job.ds_path(), l1job.stamp()
    f = (p / ast.DIR / f"{key}.curve.json") if p is not None else None
    if f is None or not f.exists():
        raise HTTPException(404, "no curve for this key")
    d = json.loads(f.read_text(encoding="utf-8"))
    if d.get("stamp") != st:
        raise HTTPException(404, "made under another data set")
    return d


# ── 판 7 ⑤ '무엇부터 고칠까' (검토 S8-6a §2): what ONE fix lowers C-or-worse most — the chips each alone + the server's first
#    values (M2 the camera that shakes most against its other three · P1 half the rolls' wave · M4) · one pass · a job · a file ──

FIRST_V = 2  # (2: 걸음 0 사행 셈 — P1's 'now' = the roll's window amplitude · the candidates' rule — in the key: a changed rule makes new files)
FIRST_M2_RATIO = 1.5  # (S8-6a §2-1: the most shaking camera must be ≥ 1.5 × its other three — else no M2 line · 검토자의 처음 값)
FIRST_P1_SHARE = 0.5  # (P1's target = half the rolls' median wave ± · 검토자의 처음 값)


def _first_key(scope: dict, chips: dict) -> str:
    from .assume import scenario as sc
    from .eqview import job as l1job
    return sc.key({}, _assume_engine(scope), l1job.stamp(), scope, {"first": sc.canonical(chips), "v": FIRST_V})


def _first_cands(scope: dict, chips: dict, bars: list[dict], inputs, waves) -> tuple[list[dict], list[str]]:
    """The candidates: [{defn (as a chip — M2 without eq_sigma), run (eq_sigma filled), src, group, say}] · notes (why a first value
    is not there)."""
    from .assume import scenario as sc
    steps = sc.canonical(chips)["steps"]
    kinds = {x["kind"] for x in steps}
    out, notes = [], []

    def add(step: dict, src: str, say: dict | None = None):
        run = dict(step)
        if run["kind"] == "M2":
            es = sc.eq_sigma(bars, inputs, int(run["cam"]), int(run["axis"]))
            if not es["sigma"]:
                notes.append("m2_nobars")
                return
            run["eq_sigma"] = es["sigma"]
            say = {**(say or {}), "now": round(es["sigma"], 2)}
        out.append({"defn": {"steps": [step]}, "run": {"steps": [run]}, "src": src, "group": "measure" if step["kind"].startswith("M") else "process", "say": say or {}})

    for x in steps:
        add(dict(x), "chip")
    eq = str(scope.get("eq") or "")
    if "M2" not in kinds:
        try:
            cs = eqview_camsigma(frm=None, to=None, eq=eq)  # (called directly: the Query defaults are not values)
        except Exception:  # noqa: BLE001 — no table: no line, said
            cs = {"off": True}
        row = (cs.get("eqs") or {}).get(eq) if not cs.get("off") else None
        if row is None or not row.get("cams"):
            notes.append("m2_notable")
        elif row.get("stale"):
            notes.append("m2_stale")
        else:
            best = max((c for c in row["cams"] if c.get("sigma") and c.get("others")), key=lambda c: c["sigma"] / c["others"], default=None)
            if best is None or best["sigma"] / best["others"] < FIRST_M2_RATIO:
                notes.append("m2_none")
            else:
                cam, axis = int(str(best["camera"])[2:]) - 1, "XY".index(best["axis"])
                es = sc.eq_sigma(bars, inputs, cam, axis)
                if es["sigma"]:
                    add({"kind": "M2", "cam": cam, "axis": axis, "target": round(es["sigma"] * best["others"] / best["sigma"], 1)}, "auto",
                        {"ratio": round(best["sigma"] / best["others"], 2)})
                else:
                    notes.append("m2_nobars")
    if "P1" not in kinds:
        nows = [m["now"] for m in (waves.model(k) for k in waves.rolls) if m and m.get("now") and m["now"] > 0]
        if nows:
            now = float(np.median(nows))
            add({"kind": "P1", "target": round(now * FIRST_P1_SHARE, 1)}, "auto", {"now": round(now, 1)})
        else:
            notes.append("p1_none")
    if "M4" not in kinds:
        add({"kind": "M4", "base": "mid"}, "auto")
    return out, notes


@data.post("/assume/first")
def assume_first_run(body: AssumeIn, waiter: str | None = None):
    """판 7 ⑤ — POST {scope, scenario (the chips)} → {job, key}: the candidates each alone over the scope's bars (one pass · a
    compjob 'assume' · kept as <key>.first.json). Never started by the window by itself (U-166 ④ — its button)."""
    _assume_on()
    import json as _json
    from . import assume, compjobs
    from .assume import scenario as sc, store as ast
    from .eqview import job as l1job
    try:
        sc.canonical(body.scenario)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    p, st = l1job.ds_path(), l1job.stamp()
    if p is None:
        raise HTTPException(404, "no data set")
    k = _first_key(body.scope, body.scenario)
    f = p / ast.DIR / f"{k}.first.json"
    if f.exists():
        return {"job": None, "key": k, "status": "done", "label": assume.LABEL}
    bars = _assume_bars(body.scope)
    inputs = lambda u: store_cause_inputs(u, store.key)  # noqa: E731

    def work(job):
        job.enter("prep", 1)
        waves = _p1_getter(bars, inputs, {})
        cands, notes = _first_cands(body.scope, body.scenario, bars, inputs, waves)
        job.check()
        job.enter("judge", len(bars))
        getx = waves if any(c["run"]["steps"][0]["kind"] == "P1" for c in cands) else inputs
        res = sc.first(bars, [c["run"] for c in cands], getx, _assume_ours, stop=lambda: job.cancel_ev.is_set(), progress=lambda i, n: job.step(i))
        job.check()
        rows = [{**{x: c[x] for x in ("defn", "src", "group", "say")}, **{x: r[x] for x in ("n", "left", "le_b", "le_c", "up", "down", "changed")}} for c, r in zip(cands, res)]
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(_json.dumps({"key": k, "stamp": st, "scope": body.scope, "chips": sc.canonical(body.scenario), "n_bars": len(bars), "rows": rows, "notes": notes}, ensure_ascii=False), encoding="utf-8")
        job.result = {"key": k, "rows": len(rows)}

    job = compjobs.start("assume", f"assume|{k}", [("prep", "후보 고르기"), ("judge", "하나씩 혼자")], work, _job_ctx(), [0.15, 0.85],
                         root=(store.data.info.get("id") if store.data else None), place=waiter[:80] if waiter else None)
    return {"job": job.id, "key": k, "status": job.status, "label": assume.LABEL}


@data.get("/assume/first")
def assume_first(scope: str = "", scenario: str = ""):
    """판 7 ⑤ — the kept answer of a scope × chips ({state: ready, …}) or {state: none, key, n_bars} (the button · its 'bar n')."""
    _assume_on()
    from .assume import store as ast
    from .eqview import job as l1job
    sc_, sn = _assume_q(scope, scenario)
    p, st = l1job.ds_path(), l1job.stamp()
    if p is None:
        raise HTTPException(404, "no data set")
    try:
        k = _first_key(sc_, sn)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    f = p / ast.DIR / f"{k}.first.json"
    if f.exists():
        d = json.loads(f.read_text(encoding="utf-8"))
        if d.get("stamp") == st:
            return {"state": "ready", **d}
    return {"state": "none", "key": k, "n_bars": len(_assume_bars(sc_))}


@data.get("/eqview/impact")
def eqview_impact(eq: str, product: str, rolls: str):
    """영향 보기 (S7_rc6_걸음0_영향보기 §5) — see _impact."""
    return _impact(eq, product, rolls)


def _impact_summary(eq: str, product: str, rt: pd.DataFrame) -> dict | None:
    """걸음 0 영향보기 ② ④ §1-3: a group's kept impact summary — ① its latest CAP rolls' (the map's) · ② else the one of that
    equipment × model with the most rolls (the newest when equal) · None: not made (셈 전)."""
    from . import impactfile
    from .eqview.phenom import CAP
    from .rolltrend.settings import digest
    ds = _ds_now()
    g = rt[(rt["eq"] == str(eq)) & (rt["product"] == str(product))].sort_values("t0")
    rl = g["roll"].astype(str).tolist()[-CAP:]
    if rl:
        try:
            got = impactfile.read(ds, impactfile.key(_cause_fkey(str(eq), rl, frozenset()), digest()))
        except Exception:  # noqa: BLE001
            got = None
        if got is not None:
            return got
    best = None
    for k, of in impactfile.index(ds).items():
        if isinstance(of, dict) and of.get("eq") == str(eq) and of.get("product") == str(product):
            n = len(of.get("rolls") or [])
            if best is None or n >= best[0]:
                best = (n, k)
    return impactfile.read(ds, best[1]) if best else None


@data.get("/eqview/cardcmp")
def eqview_cardcmp(ph: str, eq: str, product: str):
    """카드의 견줌 줄 (걸음 0 견줌줄 §0 ~ §2): the group in view beside the same model's other equipments · the same equipment's
    other models — the phenomenon map's rows only (nothing reckoned)."""
    from .eqview import cardcmp as cc
    from .eqview import job as l1job
    from .eqview import phenom as ph_
    from .rolltrend.settings import settings
    if ph not in ("sway", "radius"):
        raise HTTPException(422, "ph: sway · radius")
    ds = l1job.ds_path()
    rows = ph_.read(ds, l1job.stamp()) if ds is not None else pd.DataFrame()
    return {**cc.cardcmp(rows, ph, str(eq), str(product), float(settings()["min_effect_um"])), "stamp": l1job.stamp()}


@data.get("/eqview/impact/plane")
def eqview_impact_plane(ph: str = "settle", y: str = "margin", scope: str = "product", product: str = ""):
    """영향 보기 ② 우선순위 평면 (걸음 0 영향보기 ② ④ §1-5): the points of the equipment × model groups (impact/plane) — scope
    'product' = that model's groups (the same design margin) · 'all' = every group. Read only — nothing reckoned (the summaries
    kept · the map's rows)."""
    from .eqview import job as l1job
    from .eqview import phenom as ph_
    from .impact import plane as pl
    from .rolltrend.settings import settings
    if ph not in pl.PHS:
        raise HTTPException(422, f"ph: {pl.PHS} 가운데 하나")
    rt = ph_.roll_table(store.bf)
    groups = rt[["eq", "product"]].drop_duplicates()
    if scope == "product" and product:
        groups = groups[groups["product"] == str(product)]
    ds = l1job.ds_path()
    rows = ph_.read(ds, l1job.stamp()) if ds is not None else pd.DataFrame()
    marks = {"margin": 2.0, "bad": 5.0, "Sx": settings()["min_effect_um"], "Sy": settings()["min_effect_um"]}
    out = pl.plane(groups, rows, lambda e, p: _impact_summary(e, p, rt), ph, y, marks)
    from . import eta
    return {**out, "scope": scope, "product": product or None, "stamp": l1job.stamp(), "make": {"n": len(out["waiting"]), "eta": eta.eta("plane", len(out["waiting"]))}}  # (§1-4: '묶음 n · 약 m 분' before the press)


@data.get("/eqview/impact/plane.xlsx")
def eqview_impact_plane_xlsx(ph: str = "settle", y: str = "margin", scope: str = "product", product: str = ""):
    """영향 보기 ② 의 표 (걸음 0 영향보기 ② ④ §1-5): 점 · 판단 불가 · 셈 전 — 시트마다 머리 '시험 — 본 것 · 판정 아님'."""
    from . import xlsx
    a = eqview_impact_plane(ph, y, scope, product)
    m = a["marks"]
    head = ["시험 — 본 것(같은 롤 안의 견줌) · 판정 아님", f"{ph} × {y} · 범위 {'이 모델 ' + product if scope == 'product' and product else '모든 모델'}",
            f"가로 금(가운데) {m['x_mid']} · 세로 금 {m['y_mark']} ({'|ρ|' if m['y_kind'] == 'rho' else '효과 · 나빠짐이 위'})"]
    s1 = [["설비", "모델", "롤", "선 롤", "크기 µm", "영향(나빠짐 +)", "구간 아래", "구간 위", "상태"]] + [
        [p["eq"], p["product"], p["n_rolls"], p["n_hit"], p["x"], p["y"], p["lo"], p["hi"], p["state"]] for p in a["points"]]
    s2 = [["설비", "모델", "롤", "선 롤", "크기 µm"]] + [[p["eq"], p["product"], p["n_rolls"], p["n_hit"], p["x"]] for p in a["cannot"]]
    s3 = [["설비", "모델", "롤", "선 롤", "크기 µm"]] + [[p["eq"], p["product"], p["n_rolls"], p["n_hit"], p["x"]] for p in a["waiting"]]
    book = xlsx.write_book([("평면", head, s1), ("판단 불가", head, s2), ("셈 전", head, s3)])
    return Response(book, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="impact_plane_{ph}_{y}.xlsx"'})


class PlaneMakeIn(_BaseModel):
    scope: str = "product"
    product: str = ""


@data.post("/eqview/impact/plane/make")
def eqview_impact_plane_make(body: PlaneMakeIn, waiter: str | None = None):
    """영향 보기 ② [셈 전 n 묶음 셈하기 ▸] (걸음 0 영향보기 ② ④ §1-4 — only when the user presses · U-166 ④): for each group with no
    kept summary — its latest CAP rolls' roll files · the cause answer (kept as a file — rc9 B) · ① (the summary kept). One job ·
    a step a group · stop between groups · the points come as they are made (the plane reads the files)."""
    from . import compjobs
    from .eqview import phenom as ph_
    from .eqview.phenom import CAP
    from .rolltrend import heavy
    rt = ph_.roll_table(store.bf)
    groups = rt[["eq", "product"]].drop_duplicates()
    if body.scope == "product" and body.product:
        groups = groups[groups["product"] == str(body.product)]
    todo = [(str(e), str(p)) for e, p in groups.itertuples(index=False) if _impact_summary(str(e), str(p), rt) is None]
    if not todo:
        return {"job_id": None, "status": "done", "n": 0}

    rls = {g: rt[(rt["eq"] == g[0]) & (rt["product"] == g[1])].sort_values("t0")["roll"].astype(str).tolist()[-CAP:] for g in todo}

    def work(job) -> None:
        # (§1-4 · U-201 ⑥: the roll files first by the worker processes (the cores less two) — the groups then read them)
        allr = [(e, p, r) for (e, p), rl in rls.items() for r in rl]
        job.enter("heavy", len(allr))
        heavy.ensure_many(allr, stop=job.cancel_ev.is_set, step=lambda i, n, r: job.step(i, r[2]))
        job.enter("group", len(todo))
        for i, (eq, prod) in enumerate(todo):
            job.check()
            job.note = f"{eq} · {prod}"
            rl = rls[(eq, prod)]
            try:
                for r in rl:
                    heavy.features(eq, prod, r)
                _cause(eq, rl, frozenset())
                _impact(eq, prod, ",".join(rl))
            except Exception as e:  # noqa: BLE001 — that group stays '셈 전' · the rest go on
                logging.getLogger("r2r.impact").warning("평면 셈: %s · %s 못 함 — %s", eq, prod, f"{type(e).__name__}: {e}"[:200])
            job.step(i + 1, f"{eq} · {prod}")
        from . import eta
        eta.record("plane", len(todo), time.time() - job.started)
    key = f"plane|{store.key}|{body.scope}|{body.product}"
    job = compjobs.start("plane", key, [("heavy", "롤 파일(일꾼)"), ("group", "묶음마다 원인 · 영향")], work, _job_ctx(), [0.6, 0.4],
                         root=(store.data.info.get("id") if store.data else None), place=waiter[:80] if waiter else None)
    return {**job.snapshot(), "n": len(todo)}


@data.get("/eqview/impact.xlsx")
def eqview_impact_xlsx(eq: str, product: str, rolls: str):
    """영향 보기 §8-4 (검토 S7-152a §1-4): the answer as a file — 한눈표 · 짝(롤마다) · 클수록, every sheet headed '시험 — 본 것 · 판정 아님'."""
    from . import xlsx
    a = _impact(eq, product, rolls)
    if a.get("state") != "ready":
        raise HTTPException(409, "원인 분석 전 — 그 롤들의 원인 분석이 있어야 함")
    head = ["시험 — 본 것(같은 롤 안의 견줌) · 판정 아님", f"{eq} · {product}", f"롤 {a['n_rolls']} · bar {a['n_bars']}"]
    s1 = [["현상", "결과", "효과", "구간 아래", "구간 위", "상태", "롤", "ρ", "ρ 아래", "ρ 위", "1 µm 마다"]] + [
        [c["ph"], c["y"], c["effect"], c["lo"], c["hi"], c["state"], c["n_rolls"], *([c["dose"]["rho"], c["dose"]["lo"], c["dose"]["hi"], c["dose"]["per_um"]] if c.get("dose") else [None] * 4)] for c in a["cells"]]
    s2 = [["현상", "결과", "롤", "적게", "많이", "bar 적게", "bar 많이"]] + [[ph, y, r["roll"], r["few"], r["many"], r["n_few"], r["n_many"]] for ph, ys in a["pairs"].items() for y, rs in ys.items() for r in rs]
    s3 = [["현상", "결과", "노출 아래", "노출 위", "n", "5 %", "25 %", "50 %", "75 %", "95 %"]] + [
        [c["ph"], c["y"], b["lo"], b["hi"], b["sum"]["n"], b["sum"]["q05"], b["sum"]["q25"], b["sum"]["q50"], b["sum"]["q75"], b["sum"]["q95"]] for c in a["cells"] for b in (c.get("bins") or [])]
    book = xlsx.write_book([("한눈표", head, s1), ("짝", head, s2), ("클수록", head, s3)])
    return Response(book, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="impact_{eq}_{product}.xlsx"'})


def _made_cause(eq: str, rl: list[str]) -> dict | None:
    """The cause answer already made for these rolls (never started here — U-166 ④): its own key, or a made answer over more rolls
    that holds them (검토 S7-152a §1-4 — its fits per roll, the others left out). None: not made."""
    v = store.view
    _cause_files_up(eq)  # (rc9 B: the kept answers too — read only)
    res = v.agg.get(_cause_key(eq, rl, frozenset())) if v is not None else None
    if not isinstance(res, dict) and v is not None:
        want = {str(r) for r in rl}
        for k, a in reversed([(k, a) for k, a in v.agg.items() if isinstance(k, tuple) and len(k) > 3 and k[0] == "cause" and k[1] == eq and isinstance(a, dict)]):
            if want <= {str(x) for x in k[2]} and not k[3] and k[4] == store.key:
                return a
    return res if isinstance(res, dict) else None


def _p4_between(eq: str, product: str, rl: list[str], keep: float) -> dict:
    """만약 보기 P4 (걸음 0 M1 · P3 · P4 §3-3): the between-bar result — the bar size's spread X · Y now and with the roll position's
    flow kept at `keep` (flow.spread — 영향 보기 ⑤'s own) · the linking rate c per mode. Needs the made cause answer (else said)."""
    from .assume import flow
    from .display_settings import display  # noqa: PLC0415
    from .rolltrend import heavy
    from .rolltrend.settings import settings
    res = _made_cause(eq, rl)
    if res is None:
        return {"state": "missing", "why": "원인 분석 전"}
    order = [str(x.get("roll") if isinstance(x, dict) else x) for x in (res.get("rolls") or [])] or sorted(rl)
    frs = [{"i": i, "roll": r, "feat": heavy.features(eq, product, r)} for i, r in enumerate(order) if r in {str(x) for x in rl} and heavy.stored(eq, product, r)]
    per = flow.flows(frs, res.get("families") or [], _cause_cfg(eq, rl)[0])
    if not any(p["F"].get("radius") for p in per):
        return {"state": "none", "why": "이 롤들에서 롤 위치의 흐름이 나오지 않음"}
    me = settings()["min_effect_um"]
    out = {"state": "ready", "keep": keep}
    for m, ax in (("Sx", "x"), ("Sy", "y")):
        a, b = flow.spread(per, m), flow.spread(per, m, {"radius": keep})
        out[f"{ax}0"], out[f"{ax}1"] = (a or {}).get("sigma"), (b or {}).get("sigma")
        lk = flow.linking_why(per, "radius", m, me, float((display().get("calc") or {}).get("link_iqr_max", flow.LINK_IQR_MAX)))
        out[f"c_{ax}"], out[f"c_{ax}_why"] = lk["c"], lk["why"]  # (검토 S8-13a §3: 'scatter' · 'few')
    return out


def _impact(eq: str, product: str, rolls: str) -> dict:
    """영향 보기 걸음 1 (S7_rc6_걸음0_영향보기 §1 ~ §3 · §5): per phenomenon × result, inside each roll the bars that went through
    much against little. Needs the cause answer of these rolls already made (its fits) — else missing + [원인 분석 ▸]
    (never started here · U-166 ④). The roll files only as kept (no layer read)."""
    from .causeanalysis.analyze import _bars
    from .impact import compare as cp
    from .impact import exposure as ex
    from .assume import flow
    from .rolltrend import heavy
    from .rolltrend.light import bar_modes
    from .rolltrend.settings import digest, settings
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required")
    v = store.view
    res = _made_cause(eq, rl)
    if not isinstance(res, dict):
        return {"state": "missing", "act": "cause", "why": "원인 분석 전", "n_rolls": len(rl)}
    s = settings()
    fam = {f.get("key"): f for f in res.get("families") or []}
    order = [str(x.get("roll") if isinstance(x, dict) else x) for x in (res.get("rolls") or [])] or sorted(rl)  # (the answer's rolls in its order — the families' per-roll lists follow it)
    summ = (getattr(v, "summary", None) or {}).get("bar")
    fm = summ["final_margin"] if summ is not None and "final_margin" in summ else pd.Series(dtype=float)
    fin = quality.bar_quality()
    fin = fin["final"] if len(fin) else pd.Series(dtype=float)
    bf = store.bf.set_index("uid") if store.bf is not None and "uid" in store.bf.columns else None
    IDX = {"Tilt": ("tilt_um_per_layer", 100.0), "Bow": ("bow_um", 1.0), "Twist": ("twist_um_per_100", 1.0)}
    per, missing, frs = [], [], []
    for i, r in enumerate(order):
        if r not in {str(x) for x in rl}:  # (an answer over more rolls: only the ones asked)
            continue
        if not heavy.stored(eq, product, r):
            missing.append({"roll": r, "why": "롤 파일 없음"})
            continue
        f = heavy.features(eq, product, r)
        bars = _bars(f)
        uids = [b["uid"] for b in bars]
        D = bar_modes(f, bars)["D"]
        num = lambda ser, u: float(ser.get(u)) if u in ser.index and ser.get(u) is not None and np.isfinite(ser.get(u)) else None  # noqa: E731
        Y = {"margin": [num(fm, u) for u in uids], "bad": [None if num(fin, u) is None else 100.0 * (num(fin, u) >= 2) for u in uids],
             "Sx": [None if not np.isfinite(x) else float(x) for x in np.asarray(D["Sx"], float)], "Sy": [None if not np.isfinite(x) else float(x) for x in np.asarray(D["Sy"], float)]}
        for k, (col, sc) in IDX.items():
            Y[k] = [None if bf is None or col not in bf.columns or u not in bf.index or not np.isfinite(pd.to_numeric(bf.at[u, col], errors="coerce")) else float(bf.at[u, col]) * sc for u in uids]
        st = fam.get("settle")
        E: dict = {}
        if st and i < len(st.get("fit") or []) and (st.get("per_roll") or [0])[i]:
            E["settle"] = (ex.settle(st["fit"][i], len(bars), (st.get("stop_at") or [[]] * (i + 1))[i]), (st.get("settled_at") or [None] * (i + 1))[i])
        rd = fam.get("radius")
        if rd and i < len(rd.get("sx") or []) and rd["sx"][i]:
            E["radius"] = (ex.radius(rd["sx"][i], rd["sy"][i]), None)
        E["sway"] = ([ex.wave(b["f"].get("trace")) for b in bars], None)
        E["restart"] = ([None if k is None else float(5 - k) for k in ex.restart([b.get("gap_before_min") for b in bars], _cause_cfg(eq, rl)[0]["stop"]["min_minutes"])], None)
        js = lambda u, c: (json.loads(bf.at[u, c]) if isinstance(bf.at[u, c], str) and bf.at[u, c] else {}) if bf is not None and c in bf.columns and u in bf.index else {}  # noqa: E731
        per.append({"roll": r, "E": E, "Y": Y, "G": [js(u, "margin_groups") for u in uids], "F": [js(u, "margin_factors") for u in uids]})  # (④ the waterfall's parts)
        frs.append({"i": i, "roll": r, "feat": f})  # (영향 보기 ⑤: the flow of this roll — its place in the answer's order)
    order_ph = ["settle", "radius", "sway", "restart"]
    ys = ["margin", "bad", "Tilt", "Bow", "Twist", "Sx", "Sy"]
    marks = {"margin": 2.0, "bad": 5.0, "Tilt": None, "Bow": None, "Twist": None, "Sx": s["min_effect_um"], "Sy": s["min_effect_um"]}
    stamp = f"{store.key}|{digest()}|{eq}|{product}|{','.join(sorted(rl))}"
    rows, pairs = [], {}
    for ph in order_ph:
        for y in ys:
            if ph == "radius" and y in ("Sx", "Sy"):  # (the exposure is made of them — not a result of it)
                continue
            rr = [{"roll": p["roll"], "e": p["E"][ph][0], "y": p["Y"][y], "settled_at": p["E"][ph][1]} for p in per if ph in p["E"] and p["E"][ph][0] is not None]
            r = cp.effect(rr, f"{stamp}|{ph}|{y}", share=y == "bad")  # (B 이하: each side's share)
            pairs.setdefault(ph, {})[y] = r.pop("pairs")
            rows.append({"ph": ph, "y": y, **r})
    from .impact import fall as fl
    falls: dict = {}
    for ph in order_ph:  # (④ 차이 폭포 — 걸음 0 영향보기 ② ④ §2-1: the margin · B 이하 splits, the same as ①)
        for y in ("margin", "bad"):
            rr = [{"roll": p["roll"], "e": p["E"][ph][0], "y": p["Y"][y], "settled_at": p["E"][ph][1], "groups": p["G"], "factors": p["F"], "margin": p["Y"]["margin"]}
                  for p in per if ph in p["E"] and p["E"][ph][0] is not None]
            falls.setdefault(ph, {})[y] = fl.fall(rr, f"{stamp}|{ph}|{y}|fall")
    out = {"state": "ready", "level": "EP", "n_rolls": len(per), "n_bars": sum(len(p["Y"]["margin"]) for p in per), "order": order_ph, "ys": ys, "marks": marks,
           "cells": cp.cells(rows, marks), "fall": falls}
    try:  # (② 의 재료 — the summary kept beside the cause answer it came from; a failure never fails the window)
        from . import impactfile
        impactfile.write(_ds_now(), impactfile.key(_cause_fkey(eq, rl, frozenset()), digest()), out, {"eq": eq, "product": product, "rolls": list(rl)})
    except Exception:  # noqa: BLE001
        pass
    return {**out, "pairs": pairs, "missing": missing, "stamp": stamp,
            # (⑤ the bar size's spread — the same function as 만약 보기 P4 at k = 0: actual · the roll position taken out · both)
            "size": flow.size_answer(flow.flows(frs, res.get("families") or [], _cause_cfg(eq, rl)[0]))}


@data.get("/eqview/ctx")
def eqview_ctx(eq: str = "", product: str = "", rolls: str = "", bar: str = ""):
    """7-나 걸음 1 (S7_rc6_걸음0_7나 §1): a roll · Bar window's context — seven names read from what is made (app/ctx · read
    only: the cause answer only if already made, never started)."""
    from . import barnorm, causeledger, ctx
    from .eqview import api, job, phenom
    rl = _roll_list(rolls) if rolls else []
    if bar and not rl and store.bf is not None and "roll_id" in store.bf.columns:  # (a Bar window: its bar's roll — the strip's roll chip)
        m = store.bf.loc[store.bf.uid == bar, "roll_id"]
        rl = [str(m.iloc[0])] if len(m) else []
    st, p = job.stamp(), job.ds_path()

    def states(e: str, r: list[str]) -> dict | None:
        rows = phenom.read(p, st) if p is not None else None
        return api.roll_states(job.rolls(), rows, e, r)["rolls"] if rows is not None else None

    def norm(u: str) -> dict | None:
        v = store.view
        if v is None:
            return None
        out = barnorm.bar_norm(store.bf, barnorm.cached_table(store.registry.path(v.id), store.bf), u, mixed=jobmod.dummy_reload(getattr(getattr(v, "data", None), "info", None) or {}))
        return out if out.get("found") else None

    v = store.view
    if eq:
        _cause_files_up(eq)  # (rc9 B: the kept answers too — read only)
    made = [(k, a) for k, a in (list(v.agg.items()) if v is not None else []) if isinstance(k, tuple) and k and k[0] == "cause" and len(k) > 3 and k[1] == eq and isinstance(a, dict)]
    g = store.frame(eq) if eq and made else None

    def answer_for(e: str, r: str):
        """(검토 S7-125 ②) the newest cause answer already made that holds roll r with none of its bars left out — (answer, r's place, its rolls)."""
        uids = set(g.loc[g["roll_id"].astype(str) == str(r), "uid"].astype(str)) if g is not None and len(g) else set()
        for k, a in reversed(made):  # (the memo keeps the order made — the newest last)
            rs = [str(x) for x in k[2]]
            if str(r) in rs and not (set(k[3]) & uids):
                return a, rs.index(str(r)), rs
        return None

    def band(e: str, prod: str, own: list[str]):
        """R3 (검토 S7-148 §2-2): the other rolls of e × prod — the roll trend's series of those whose roll file is kept for this
        features version and these settings (never made here · no layer read) · and how many other rolls there are."""
        from .rolltrend import cases, heavy, series
        from .rolltrend.settings import digest, settings
        bf = store.bf
        if bf is None or not {"equip_id", "product", "roll_id"} <= set(bf.columns):
            return None
        m = bf.loc[(bf.equip_id.astype(str) == e) & (bf["product"].astype(str) == prod), "roll_id"].astype(str)
        others = sorted(set(m) - {str(r) for r in own})
        out = []
        for r in others:
            if not heavy.stored(e, prod, r):
                continue
            f = heavy.features(e, prod, r)

            def make(f=f) -> dict:
                a = cases.analyse(f, settings(), set(), None)
                return {**a, "series": series.series(f, settings(), a, set(), None)}
            out.append(store.memo(("roll-trend", e, prod, r, frozenset(), None, store.key, digest()), make)["series"])  # (the chart's own memo)
        return out, len(others)

    def action(e: str, own: list[str]):
        """R7: the equipment's records and the window's rolls' times (first · last bar's start)."""
        from .causeanalysis import records as rec
        bf = store.bf
        if bf is None or not {"equip_id", "roll_id", "start_time"} <= set(bf.columns):
            return None
        g = bf.loc[(bf.equip_id.astype(str) == e) & bf.roll_id.astype(str).isin([str(r) for r in own])]
        tt = g.groupby(g.roll_id.astype(str))["start_time"].agg(["min", "max"]).dropna()
        return rec.records(e), {r: (_iso(x["min"]), _iso(x["max"])) for r, x in tt.iterrows()}

    return ctx.gather(eq or None, product or None, rl, bar or None, ledger=lambda: causeledger.read(p, st), models=lambda: causeledger.read_models(p, st), states=states, norm=norm, answer_for=answer_for, band=band, action=action)


@data.get("/equipments/{eq}/cause")
def cause_api(request: Request, eq: str, rolls: str, exclude: str = ""):
    """RC6 원인 분석 (docs/RC6_CAUSE_ANALYSIS.md 5 · 6 · 8, D25 · D26): the chosen rolls of one equipment (each with its
    own model) → per phenomenon the measurement in every roll, the discrimination tests, the candidates with the
    estimated probabilities and ranges, the verdict, the size's shares; the tabs' drawing data. The rolls' analyses are
    the roll-trend's (the same condition, the same memo); the layer values (meander) from fp-layers. ETag 304."""
    import hashlib

    from .causeanalysis import records as rec
    from .rolltrend.settings import digest
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required (the rolls to compare)")
    ex = frozenset(x for x in exclude.split(",") if x)
    cfg, _dims = _cause_cfg(eq, rl)
    tag = '"' + hashlib.sha1(f"{_BOOT}|{store.key}|{digest()}|cause|{json.dumps(cfg, sort_keys=True)}|{rec.digest()}|{request.url.query}".encode()).hexdigest()[:20] + '"'
    head = {"ETag": tag, "Cache-Control": "no-cache"}
    if request.headers.get("if-none-match") == tag:
        return Response(status_code=304, headers=head)
    res = _cause(eq, rl, ex)
    try:  # (U-175 · 검토 S7-85c §4: the cause ledger's entry — the maps' chip; a failure here never fails the answer)
        from . import causeledger
        from .eqview import job as l1job
        prods = [r.get("model") for r in res.get("rolls") or [] if r.get("model")]
        used = [r for r in rl if r not in set(res.get("unread") or [])]
        causeledger.write(l1job.ds_path(), l1job.stamp(), eq, causeledger.summary(res, str(prods[0]) if prods else "", used, bool(ex)))
    except Exception as e:  # noqa: BLE001
        logging.getLogger("r2r.cause").warning("원인 장부에 쓰지 못함(%s) — %s", eq, f"{type(e).__name__}: {e}"[:200])
    return _json_response({"equip_id": eq, **res}, head)


@data.get("/equipments/{eq}/roll-history")
def roll_history_get(eq: str, rolls: str = ""):
    """RC6 7-5' D7 · D14 the roll history table (by hand, per dataset)."""
    from .causeanalysis import records
    rl = _roll_list(rolls)
    return {"equip_id": eq, "history": records.history(eq, rl or None)}


@data.put("/equipments/{eq}/roll-history/{roll}")
def roll_history_put(eq: str, roll: str, row: dict):
    """RC6 7-5' one roll's history: made · stored_days · print_lot · wound (outer_first | outer_last) · core_mm · outer_mm · memo."""
    from .causeanalysis import records
    try:
        return {"roll": roll, "row": records.set_history(eq, roll, row)}
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


@data.get("/equipments/{eq}/equip-records")
def equip_records_get(eq: str):
    """RC6 7-5' D8 the equipment record table: stop reasons, maintenance, camera adjustments (by hand)."""
    from .causeanalysis import records
    return {"equip_id": eq, "records": records.records(eq)}


@data.post("/equipments/{eq}/equip-records")
def equip_records_add(eq: str, item: dict):
    from .causeanalysis import records
    try:
        return records.add_record(eq, item)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


@data.delete("/equipments/{eq}/equip-records/{rid}")
def equip_records_delete(eq: str, rid: str):
    from .causeanalysis import records
    if not records.delete_record(eq, rid):
        raise HTTPException(404, "no such record")
    return {"deleted": rid}


@data.get("/equipments/{eq}/cause/cases")
def cause_cases(eq: str):
    """RC6 6.11 확정 사례 of this equipment (newest last)."""
    from .causeanalysis import cases
    return {"equip_id": eq, "cases": cases.load(eq), "others": [c for c in cases.load() if c.get("eq") != eq]}  # (6.10 비슷한 사례: the other equipments')


@data.post("/equipments/{eq}/cause/cases")
def cause_case_add(eq: str, item: dict):
    """RC6 6.11 a checked candidate: {family, candidate, answer 맞음|아님|모름, memo, rolls}."""
    from .causeanalysis import cases
    try:
        return cases.add(eq, item)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


@data.delete("/equipments/{eq}/cause/cases/{cid}")
def cause_case_delete(eq: str, cid: str):
    """RC7 N10: take a checked candidate back."""
    from .causeanalysis import cases
    if not cases.delete(eq, cid):
        raise HTTPException(404, "no such case")
    return {"deleted": cid}


@data.get("/ops/rolltrend-summary")
def rolltrend_summary():
    """RC6 [롤 경향 조정 요약] (design 12.1): aggregates only — no name, no measured value — over the rolls made so far."""
    from .rolltrend import summary
    return summary.summary()


# ---- RC8 묶음 C (RC8_REVIEW 1.5 · E1 ~ E4): the long calculations as server jobs -----------------------------------------
_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_PREP = {"rolltrend": "롤 경향", "diagnosis": "진단", "cause": "원인 분석"}


def _job_ctx():
    """The request's dataset for the job's thread."""
    view = store.view
    return lambda: store.select(view) if view is not None else None


@data.post("/jobs/prepare")
def job_prepare(what: str, eq: str, rolls: str, product: str | None = None, exclude: str = "", waiter: str | None = None):
    """The heavy step of the chosen rolls (roll by roll — the slow part of the roll trend, the diagnosis and ⑤) and then the
    answer itself, kept in the memos the GET endpoints read: the screen asks this, watches the stages, and reads the
    answer at once afterwards. The same question again finds this job (a screen left and come back to — 현장 A2)."""
    from . import compjobs
    from .rolltrend import heavy
    from .rolltrend.settings import digest
    if what not in _PREP:
        raise HTTPException(422, f"what must be one of {list(_PREP)}")
    rl = _roll_list(rolls)
    if not rl:
        raise HTTPException(422, "rolls= is required")
    ex = frozenset(x for x in exclude.split(",") if x)
    prod = _product(eq, product)
    key = f"prepare|{what}|{store.key}|{digest()}|{eq}|{prod}|{','.join(rl)}|{','.join(sorted(ex))}"
    bf = store.frame(eq, None)
    prod_of = {str(r): str(p) for r, p in bf[["roll_id", "product"]].drop_duplicates().itertuples(index=False)} if bf is not None and len(bf) else {}
    if all(heavy.stored(eq, (prod_of.get(r) or prod) if what == "cause" else prod, r) for r in rl):  # (made before: no job — the answer is
        return {"job_id": None, "kind": "prepare", "status": "done", "ready": True}  # a light step, read at once: a tab switch stays at once)

    def work(job) -> None:
        job.enter("heavy", len(rl))
        for i, r in enumerate(rl):
            job.check()
            job.note = r
            heavy.features(eq, (prod_of.get(r) or prod) if what == "cause" else prod, r)
            job.step(i + 1, r)
        job.enter("final", 1)
        job.check()
        if what == "rolltrend":
            for r in rl:
                _rt_one(eq, prod, r, ex, None)
        elif what == "diagnosis":
            _diag(eq, prod, rl, ex)
        else:
            _cause(eq, rl, ex)
        job.step(1)
    job = compjobs.start("prepare", key, [("heavy", "롤마다 큰 계산"), ("final", f"{_PREP[what]} 계산")], work, _job_ctx(), [0.9, 0.1],
                         root=(store.data.info.get("id") if store.data else None), place=waiter[:80] if waiter else None)
    if waiter:  # (a 2판 place asks the running job again: it waits for it too — ARCH_04 6.6)
        compjobs.attach(job, waiter[:80])
    return job.snapshot()


def _after_load(ds: str) -> None:
    """U-201 ② (검토 S7-163a): a load ended — the new · changed rolls' labels (and the older roll files) in the background,
    when the setting allows (calc.precompute_phenom — on at first) and that data set is the current one."""
    from .display_settings import display  # noqa: PLC0415
    if (display().get("calc") or {}).get("precompute_phenom", True) is False:
        return
    if store.data is None or store.data.info.get("id") != ds:
        return
    from .eqview import job as l1  # noqa: PLC0415
    l1.after_load(_l1_labels, _l1_eq_pass, _job_ctx())
    lab = l1._job()
    if lab is not None and getattr(lab, "root", ds) == ds:  # (S7-188 §3-10: a set loaded by this version — 'prepared' once its labels are made)
        import threading  # noqa: PLC0415
        threading.Thread(target=_prepared_when_done, args=(ds, lab), daemon=True, name=f"prepared-{ds}").start()


def _prepared_when_done(ds: str, lab) -> None:
    """After a load's labels: the check (rows read once · kept by its stamp) and 'prepared' when they ended — the list then has no
    band for a set this version made; a failed or stopped precompute leaves it to the align."""
    from . import align  # noqa: PLC0415
    while lab.status in ("running", "queued"):
        time.sleep(1)
    if lab.status != "done":
        return
    try:
        p = store.registry.path(ds)
        h = align.check(p, key=_align_key(ds))
        h["prepared"] = True
        (p / align.FILE).write_text(json.dumps(h, ensure_ascii=False), encoding="utf-8")
    except Exception as e:  # noqa: BLE001 — the list then shows the band; the align does it
        logging.getLogger("r2r.align").warning("prepared not written for %s: %s", ds, f"{type(e).__name__}: {e}"[:200])


def _l1_bars(eq: str, roll: str):
    b = store.bf
    return b[(b["equip_id"].astype(str) == eq) & (b["roll_id"].astype(str) == roll)]


def _l1_labels(eq: str, prod: str, roll: str, only: frozenset | None = None) -> dict:
    """7단계 차례 1 (L1): one roll's labels — the bars that are not clean left out (barnorm's filter — §7b-6), its heavy
    step · light step · layers as ⑤'s _cause builds them, measured alone (eqview.measure)."""
    from . import barnorm, fprun
    from .eqview.measure import measure
    from .rolltrend import heavy
    from .rolltrend.settings import settings
    rb = _l1_bars(eq, roll)
    ex = frozenset(set(rb["uid"].astype(str)) - set(barnorm.clean(rb)["uid"].astype(str)))
    cfg, _ = _cause_cfg(eq, [roll])
    f = heavy.features(eq, prod, roll)
    f = {**f, "bars": [b for b in f["bars"] if b.get("uid") not in ex]}
    a = _rt_one(eq, prod, roll, ex, None)
    from .eqview.phenom import LAYER_FAMILIES
    if only is not None and not (set(only) & LAYER_FAMILIES):  # (U-201 ③: no family asked reads the layers — not read)
        layers = []
    else:
        lay = fprun.fp_layers(eq, prod, [roll], store.key)
        layers, _left = fprun.four_by_name(lay, f.get("channels"), ex)  # (review S7-85b: by the bar's own camera names)
    return measure({"roll": roll, "model": prod, "feat": f, "analysis": a, "layers": layers}, settings(), cfg, only)


def _l1_eq_pass(eq: str, rolls: list[str]) -> dict:
    """7단계 차례 1 (L1): the equipment's measured rolls (time order) → cam_flip · cam_step per roll (eqview.eqpass)."""
    from . import barnorm
    from .causeanalysis.analyze import settings as csettings
    from .eqview.eqpass import eqpass
    from .rolltrend import heavy
    from .rolltrend.settings import settings
    out = []
    for r in rolls:
        rb = _l1_bars(eq, r)
        if rb.empty:
            continue
        ex = set(rb["uid"].astype(str)) - set(barnorm.clean(rb)["uid"].astype(str))
        f = heavy.features(eq, str(rb["product"].iloc[0]), r)
        out.append({"roll": r, "model": str(rb["product"].iloc[0]), "feat": {**f, "bars": [b for b in f["bars"] if b.get("uid") not in ex]}})
    return eqpass(out, settings(), csettings())


@data.post("/eqview/phenom/ensure")
def l1_ensure(waiter: str | None = None, front: str = ""):
    """7단계 차례 1 (U-126 · S7_차례1_걸음0 §1-3): a map window's question — the data set's L1 job started when rows are
    missing (not when the user stopped it) · answered at once; `front` = the window's equipment first (the order only)."""
    from .eqview import job
    return job.ensure(_l1_labels, _l1_eq_pass, _job_ctx(), [x for x in front.split(",") if x], waiter)


@data.post("/eqview/phenom/start")
def l1_start(waiter: str | None = None, all: bool = False):  # noqa: A002 — the query word
    """[이어 하기] (the hold let go) · [모두] (past each cell's latest 30)."""
    from .eqview import job
    return job.start(_l1_labels, _l1_eq_pass, _job_ctx(), waiter, all)


@data.get("/eqview/map")
def eqview_map(kind: str = "A", ph: str | None = None, eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None,
               piece: str = Query("grid", pattern="^(grid|split)$")):
    """7단계 차례 1 (S7_차례1_걸음0 §4): map A (equipment × phenomenon) · B (equipment × model, one phenomenon) of the target
    — its name (analysis · target key · stamp) and the L1 progress inside the target. Kept per question and L1 stamp."""
    from .eqview import api, job, phenom
    from .rolltrend.settings import digest
    sp = lambda x: [v for v in x.split(",") if v]  # noqa: E731
    st, p = job.stamp(), job.ds_path()

    from . import causeledger

    def make():
        rows = phenom.read(p, st) if p is not None else pd.DataFrame()
        s = job.status()
        out = api.answer(job.rolls(), rows, kind, ph, sp(eqs), sp(models), frm, to, st, digest(), s["state"], piece)
        if isinstance(out, dict) and isinstance(out.get("map"), dict):  # (U-175: the cause ledger's verdicts of the rows' equipment)
            led = causeledger.read(p, st)
            ids = {str(r.get("id")) for r in out["map"].get("rows") or []}
            out["cause"] = {eq_: e for eq_, e in led.items() if eq_ in ids}
        return out
    try:
        return store.memo(("eqview.map", kind, ph, eqs, models, frm, to, piece, st, job.moved(), causeledger.version(), store.key), make)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


def _base_material(eq: str, model: str) -> tuple[list[dict], list[str], list[str], int]:
    """rc6 성분 바탕: one equipment × model's kept roll files — read only (never made here · no layer read: 시험 ④).
    → (kept rolls in time order, their heavy keys, the rolls without a kept file, all its rolls)."""
    from .eqview import job
    from .rolltrend import heavy
    rt = job.rolls()
    mine = rt[(rt["eq"].astype(str) == eq) & (rt["product"].astype(str) == model)] if len(rt) else rt
    hs, keys, missing = [], [], []
    for r in mine.itertuples():
        h = heavy._read(heavy._path(eq, model, str(r.roll)))
        if h is None:
            missing.append(str(r.roll))
            continue
        hs.append(h)
        keys.append(heavy.key(eq, model, str(r.roll)))
    return hs, keys, missing, len(mine)


def _base_make(eq: str, model: str) -> bool:
    """The base of one equipment × model from its kept roll files — made again only when their stamp moved. True: written."""
    from . import partsbase
    if not partsbase.ON:  # (repOn off — S7-87b §3-2)
        return False
    from .eqview import base as bs
    from .eqview import job
    from .rolltrend.settings import settings as rt_settings
    hs, keys, _missing, total = _base_material(eq, model)
    if not hs:
        return False
    st = partsbase.stamp_of(keys, bs.BASE_VERSION)
    p = job.ds_path()
    old = partsbase.read(p, eq, model)
    if old and old.get("stamp") == st:
        return False
    b = bs.build([bs.reduce(h) for h in hs], float(rt_settings().get("gap_minutes", 30)))
    ms = [float(h["ms"]) for h in hs if isinstance(h.get("ms"), (int, float))]
    b["ms_med"] = float(np.median(ms)) if ms else None  # (a roll file's making time — the 'missing' answer's '약 m초')
    return partsbase.write(p, eq, model, st, b, len(hs), total)


def _base_refresh() -> None:
    """At the L1 job's end (걸음 0 §3 ①): the bases whose kept files moved — read only · its time said in one log line."""
    from .eqview import job
    t0 = time.time()
    n = 0
    rt = job.rolls()
    for (eq, model), _g in (rt.groupby(["eq", "product"], sort=False) if len(rt) else []):
        try:
            n += bool(_base_make(str(eq), str(model)))
        except Exception as e:  # noqa: BLE001 — one group failing never stops the rest
            logging.getLogger("r2r.eqview").warning("성분 바탕: %s · %s 를 셈하지 못함 — %s", eq, model, f"{type(e).__name__}: {e}"[:200])
    logging.getLogger("r2r.eqview").info("성분 바탕: 묶음 %d 개를 새로 셈 · %.1f 초", n, time.time() - t0)


_base_seen: set[tuple[str, str]] = set()


def _base_on_done() -> None:
    """rc6 걸음 3b (검토 S7-94 §2): the labels were done before this server saw the data set (an rc4 one · L1 ended earlier) —
    once per data set × stamp, a job (the job list's line) makes the bases whose kept files moved: read only · a group whose
    stamp is the same is passed (_base_make says so). Never waits: the job runs by itself."""
    from . import compjobs
    from .eqview import job
    k = (str(job.ds_id() or ""), job.stamp())
    if not k[0] or k in _base_seen:
        return
    _base_seen.add(k)

    def work(jb) -> None:
        rt = job.rolls()
        groups = [(str(e), str(m)) for (e, m), _g in (rt.groupby(["eq", "product"], sort=False) if len(rt) else [])]
        jb.enter("base", max(1, len(groups)))
        n = 0
        for i, (eq, model) in enumerate(groups):
            jb.check()
            try:
                n += bool(_base_make(eq, model))
            except Exception as e:  # noqa: BLE001 — one group failing never stops the rest
                logging.getLogger("r2r.eqview").warning("성분 바탕: %s · %s 를 셈하지 못함 — %s", eq, model, f"{type(e).__name__}: {e}"[:200])
            jb.step(i + 1, f"{eq} · {model}")
        logging.getLogger("r2r.eqview").info("성분 바탕(이미 끝난 L1): 묶음 %d 개를 새로 셈", n)
    compjobs.start("basefill", f"basefill|{k[0]}|{k[1]}", [("base", "성분 바탕")], work, _job_ctx(), [1.0], root=k[0])


def _hook_base() -> None:
    from . import partsbase
    from .eqview import job as l1job
    l1job.ON_END = _base_refresh if partsbase.ON else None  # (repOn off: the bases are never made at the L1 end — S7-87b §3-2)
    l1job.ON_DONE = _base_on_done if partsbase.ON else None  # (the same when L1 ended before — once a data set × stamp)
    from .rolltrend import heavy as _heavy
    l1job.REMAKE = (_heavy.stale, _heavy.remake)
    jobmod.ON_LOADED = _after_load  # (U-201 ②: a load ended → the phenomena labels in the background)  # (U-194 · 검토 S7-135 ②: [계산] makes the older version's roll files again)


_hook_base()


@data.get("/eqview/base/rep")
def eqview_base_rep(frm: str | None = Query(None, alias="from"), to: str | None = None):
    """rc6 parts.rep (걸음 0 §3): per equipment × model its representative bar · most different bar · ★ · ◆/◇ roll · per roll
    its own — picked from the kept bases (no reckoning · GET never makes one: none → 'missing' with the rolls and about
    how long). from · to: the explorer's period — the candidates only (the common shape is the data set's whole)."""
    from . import partsbase
    from .eqview import base as bs
    from .eqview import job

    def make():
        p, rt = job.ds_path(), job.rolls()
        out: dict = {}
        groups = list(rt.groupby(["eq", "product"], sort=False)) if len(rt) else []
        recs = {(str(eq), str(model)): partsbase.read(p, str(eq), str(model)) for (eq, model), _g in groups}
        ms = [r["base"].get("ms_med") for r in recs.values() if r and r.get("base", {}).get("ms_med")]
        per = float(np.median(ms)) / 1000 if ms else None
        for (eq, model), g in groups:
            k = f"{eq}|{model}"
            rec = recs[(str(eq), str(model))]
            if rec is None:
                out[k] = {"why": "missing", "n_rolls": len(g), "est_s": round(len(g) * per, 1) if per is not None else None}
                continue
            inside = None
            if frm or to:
                t0, t1 = g["t0"].astype(str), g["t1"].astype(str)
                ok = (t1 >= (frm or "")) & ((t0 <= to) if to else True)
                inside = set(g.loc[ok, "roll"].astype(str))
            out[k] = {**bs.rep(rec.get("base"), inside), "used": rec.get("used"), "total": rec.get("total")}
        return {"groups": out, "version": partsbase.version()}
    return store.memo(("eqview.base.rep", frm, to, job.stamp(), partsbase.version(), store.key), make)


@data.post("/eqview/base/make")
def eqview_base_make(eps: str = "", waiter: str | None = None):
    """rc6 parts.make (걸음 0 §3 ②): the chosen equipment × models — their rolls without a kept file made (the roll trend's own
    step · stoppable) → their bases. A job (progress · stop)."""
    from . import compjobs, partsbase
    from .rolltrend import heavy
    if not partsbase.ON:  # (repOn off: nothing made · nothing written in the data set's folder — S7-87b §3-2)
        raise HTTPException(409, "성분 바탕이 꺼져 있음")
    groups = [tuple(x.split("|", 1)) for x in eps.split(",") if "|" in x]
    if not groups:
        raise HTTPException(422, "eps= is required (eq|model, …)")

    def work(job) -> None:
        todo = [(eq, model, r) for eq, model in groups for r in _base_material(eq, model)[2]]
        job.enter("heavy", max(1, len(todo)))
        for i, (eq, model, r) in enumerate(todo):
            job.check()
            job.note = r
            heavy.features(eq, model, r)
            job.step(i + 1, r)
        job.enter("base", len(groups))
        for i, (eq, model) in enumerate(groups):
            job.check()
            _base_make(eq, model)
            job.step(i + 1, f"{eq} · {model}")
    key = f"basemake|{store.key}|{eps}"
    job = compjobs.start("basemake", key, [("heavy", "롤마다 큰 계산"), ("base", "성분 바탕")], work, _job_ctx(), [0.9, 0.1],
                         root=(store.data.info.get("id") if store.data else None), place=waiter[:80] if waiter else None)
    if waiter:
        compjobs.attach(job, waiter[:80])
    return job.snapshot()


def _similar_missing(eq: str, model: str) -> dict:
    """rc9 비슷한 것 찾기: no base for this group yet — its rolls and about how long [만들기] takes (GET never makes one)."""
    from . import partsbase
    from .eqview import job
    p, rt = job.ds_path(), job.rolls()
    n = int(((rt["eq"].astype(str) == eq) & (rt["product"].astype(str) == model)).sum()) if len(rt) else 0
    ms = []
    for (e, m_), _g in (rt.groupby(["eq", "product"], sort=False) if len(rt) else []):
        rec = partsbase.read(p, str(e), str(m_))
        if rec and rec.get("base", {}).get("ms_med"):
            ms.append(float(rec["base"]["ms_med"]))
    return {"state": "missing", "n_rolls": n, "est_s": round(n * float(np.median(ms)) / 1000, 1) if ms else None, "on": partsbase.ON}


@data.get("/eqview/similar/odd")
def eqview_similar_odd(eq: str, model: str, rolls: str = "", cams: str = "1111", axes: str = "xy"):
    """rc9 비슷한 것 찾기 §1 [이상 bar] (S8_rc9_step0_similar): every bar's '보통의 몇 배' from the kept base — cameras · axes
    narrowed: again over those signals from the roll files' traces (read only). No base → 'missing' (never made here)."""
    from . import partsbase
    from .eqview import base as bs
    from .eqview import job
    from .eqview import similar as sm
    try:
        sig = sm.signals(cams, axes)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None

    def make():
        rec = partsbase.read(job.ds_path(), eq, model)
        if rec is None or not rec.get("base"):
            return _similar_missing(eq, model)
        b = rec["base"]
        scores = None
        if not sm.is_all(sig):
            hs = _base_material(eq, model)[0]
            scores = sm.rescore(b, [bs.reduce(h) for h in hs], sig)
        inside = {x for x in rolls.split(",") if x} or None
        return {"state": "ready", "eq": eq, "model": model, "signals": sig, "n_rolls_all": b.get("n_rolls"), **sm.odd(b, inside, scores)}
    return store.memo(("eqview.similar.odd", eq, model, rolls, cams, axes, job.stamp(), partsbase.version(), store.key), make)


@data.get("/eqview/similar/near")
def eqview_similar_near(eq: str, model: str, cams: str = "1111", axes: str = "xy", cross: int = 0):
    """rc9 비슷한 것 찾기 §2 [찾기]: the group's common shape against the others' (the same model · or every model with cross=1)
    — 꼴 거리 = d ÷ max(f_A, f_B) · 닮음 r · 크기 비 — from the kept bases only (none: in 'missing' · this group none: 'missing')."""
    from . import partsbase
    from .eqview import job
    from .eqview import similar as sm
    try:
        sig = sm.signals(cams, axes)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None

    def make():
        p, rt = job.ds_path(), job.rolls()
        if partsbase.read(p, eq, model) is None:
            return _similar_missing(eq, model)
        groups = [(str(e), str(m_)) for (e, m_), _g in (rt.groupby(["eq", "product"], sort=False) if len(rt) else [])]
        bases = {(e, m_): (lambda r: r.get("base") if r else None)(partsbase.read(p, e, m_)) for e, m_ in groups}
        bases.setdefault((eq, model), (partsbase.read(p, eq, model) or {}).get("base"))
        return {"state": "ready", "signals": sig, "cross": bool(cross), **sm.near((eq, model), bases, sig, bool(cross))}
    return store.memo(("eqview.similar.near", eq, model, cams, axes, cross, job.stamp(), partsbase.version(), store.key), make)


@data.get("/eqview/similar/bar")
def eqview_similar_bar(eq: str, model: str, roll: str, uid: str, cams: str = "1111", axes: str = "xy"):
    """rc9 비슷한 것 찾기 §1 ③: one bar's eight signals over its roll's shape and 25 ~ 75 % band — from that roll's kept file
    (read only · none kept: 'missing')."""
    from .eqview import base as bs
    from .eqview import job
    from .eqview import similar as sm
    from .rolltrend import heavy
    try:
        sig = sm.signals(cams, axes)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None

    def make():
        h = heavy._read(heavy._path(eq, model, roll))
        if h is None:
            return {"state": "missing"}
        o = sm.bar_overlay(bs.reduce(h), uid, sig)
        return {"state": "ready", **o} if o else {"state": "none"}
    return store.memo(("eqview.similar.bar", eq, model, roll, uid, cams, axes, job.stamp(), store.key), make)


@data.get("/eqview/similar/shapes")
def eqview_similar_shapes(eq: str, model: str, others: str = "", cams: str = "1111", axes: str = "xy"):
    """rc9 비슷한 것 찾기 §2 왼쪽 위: the group's common shape (P_ep) and 25 ~ 75 % band, and up to three other groups' common
    shapes (others = 'eq|model,…') — from the kept bases only (read · never made; a group without one: in 'missing')."""
    from . import partsbase
    from .eqview import job
    from .eqview import similar as sm
    try:
        sig = sm.signals(cams, axes)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    want = [tuple(x.split("|", 1)) for x in others.split(",") if "|" in x][:3]

    def make():
        p = job.ds_path()
        rec = partsbase.read(p, eq, model)
        if rec is None or not rec.get("base"):
            return _similar_missing(eq, model)
        me = sm.shapes(rec["base"], sig)
        if me is None:
            return {"state": "none", "why": sm.left_why(rec["base"])}
        out, missing = [], []
        for e, m_ in want:
            o = sm.shapes((partsbase.read(p, e, m_) or {}).get("base"), sig, band=False)
            if o is None:
                missing.append({"eq": e, "model": m_})
            else:
                out.append({"eq": e, "model": m_, **o})
        return {"state": "ready", "eq": eq, "model": model, "signals": sig, "me": me, "others": out, "missing": missing}
    return store.memo(("eqview.similar.shapes", eq, model, others, cams, axes, job.stamp(), partsbase.version(), store.key), make)


@data.get("/eqview/base/shape")
def eqview_base_shape(eq: str, model: str, roll: str = ""):
    """rc9 비슷한 것 찾기 §4 공통 모양 3D: the group's common shape (P_ep) as one bar of 40 bins — per bin the four corners'
    dx · dy (µm) · its 25 ~ 75 % band · the middle layer count · a chosen roll's shape (roll=) — from the kept base only (read ·
    never made: none → 'missing' with the rolls and about how long)."""
    from . import partsbase
    from .eqview import job
    from .eqview import similar as sm

    def make():
        rec = partsbase.read(job.ds_path(), eq, model)
        if rec is None or not rec.get("base"):
            return _similar_missing(eq, model)
        o = sm.shape3d(rec["base"], roll or None)
        if o is None:
            return {"state": "none", "why": sm.left_why(rec["base"])}
        return {"state": "ready", "eq": eq, "model": model, **o}
    return store.memo(("eqview.base.shape", eq, model, roll, job.stamp(), partsbase.version(), store.key), make)


def _similar_epochs(eq: str) -> list[dict]:
    """§3's boundaries — the camera periods (the data set's epoch table: detected · maintenance.csv) and the equipment records
    of kind maintenance · camera (equip_records.json): [{at, source: 'epoch' | 'record', how, memo?}]."""
    from .causeanalysis import records
    out: list[dict] = []
    d = getattr(store, "data", None)
    et = getattr(d, "epoch_table", None) if d is not None else None
    if et is not None and not et.empty:
        for r in et[et["equip_id"].astype(str) == eq].itertuples():
            at = getattr(r, "boundary_time", None)
            if isinstance(at, str) and at:
                out.append({"at": at, "source": "epoch", "how": str(getattr(r, "source", "") or "")})
    for r in records.records_of([eq]).get(eq, []):
        if r.get("kind") in ("maintenance", "camera") and r.get("at"):
            out.append({"at": str(r["at"]), "source": "record", "how": str(r["kind"]), "memo": str(r.get("memo") or "")})
    return out


@data.get("/eqview/similar/chart")
def eqview_similar_chart(eq: str, model: str, cams: str = "1111", axes: str = "xy"):
    """rc9 비슷한 것 찾기 §3 [모양의 관리도]: the group's rolls in time order — each one's distance from the common shape ÷ the
    middle one · the limit (middle + 4.45 × MAD — five rolls or more) · the camera periods' and the maintenance records'
    boundaries — from the kept base only (none: 'missing' · never made here)."""
    from . import partsbase
    from .eqview import job
    from .eqview import similar as sm
    try:
        sig = sm.signals(cams, axes)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None

    def make():
        p, rt = job.ds_path(), job.rolls()
        rec = partsbase.read(p, eq, model)
        if rec is None or not rec.get("base"):
            return _similar_missing(eq, model)
        mine = rt[(rt["eq"].astype(str) == eq) & (rt["product"].astype(str) == model)] if len(rt) else rt
        t0s = {str(r.roll): str(r.t0) for r in mine.itertuples() if isinstance(getattr(r, "t0", None), str) and r.t0}
        return {"state": "ready", "eq": eq, "model": model, "signals": sig, **sm.chart(rec["base"], _similar_epochs(eq), sig, t0s)}
    return store.memo(("eqview.similar.chart", eq, model, cams, axes, job.stamp(), partsbase.version(), store.key), make)


@data.get("/eqview/cell")
def eqview_cell(eq: str, ph: str, model: str | None = None, frm: str | None = Query(None, alias="from"), to: str | None = None):
    """7단계 차례 1 걸음 6: one map cell's rolls (the detail card) — read · seen · came out · size, newest first."""
    from .eqview import api, job, phenom
    st, p = job.stamp(), job.ds_path()
    try:
        return store.memo(("eqview.cell", eq, model, ph, frm, to, st, job.moved(), store.key),
                          lambda: api.cell_rolls(job.rolls(), phenom.read(p, st) if p is not None else pd.DataFrame(), eq, model, ph, frm, to))
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


@data.get("/eqview/rollmarks")
def eqview_rollmarks(ph: str, eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None):
    """7단계 차례 3 걸음 3 (검토 S7-37 §2): one phenomenon's state per roll of the target — the timeline's marks."""
    from .eqview import api, job, phenom
    sp = lambda x: [v for v in x.split(",") if v]  # noqa: E731
    st, p = job.stamp(), job.ds_path()
    try:
        return store.memo(("eqview.rollmarks", ph, eqs, models, frm, to, st, job.moved(), store.key),
                          lambda: api.roll_marks(job.rolls(), phenom.read(p, st) if p is not None else pd.DataFrame(), ph, sp(eqs), sp(models), frm, to))
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


@data.get("/eqview/rollstates")
def eqview_rollstates(eq: str, rolls: str = ""):
    """U-180 (검토 S7-93a §2-1): the cause window's rolls — every phenomenon's L1 state per roll (read by name · not reckoned)."""
    from .eqview import api, job, phenom
    rl = [v for v in rolls.split(",") if v]
    st, p = job.stamp(), job.ds_path()
    return store.memo(("eqview.rollstates", eq, tuple(rl), st, job.moved(), store.key),
                      lambda: api.roll_states(job.rolls(), phenom.read(p, st) if p is not None else pd.DataFrame(), eq, rl))


@data.get("/eqview/camsigma")
def eqview_camsigma(frm: str | None = Query(None, alias="from"), to: str | None = None, eq: str | None = None):
    """U-183 C (검토 S7-94a): how much each camera shakes — the kept roll files' sigma (no layer read) · per equipment × camera
    × axis: σ · its other three · the whole · its place · the rolls' σ · 'all four large'. Its own switch (camsigma.ON)."""
    from .eqview import camsigma, job
    from .rolltrend import heavy
    if not camsigma.ON:
        return {"off": True, "eqs": {}}
    st = job.stamp()
    # (검토 S7-96 §2-4: the rolls' σ kept once without the equipment — another equipment: summarise only)
    rs, missing, old = store.memo(("eqview.camsigma.rows", frm, to, st, job.moved(), store.key),
                                  lambda: camsigma.rows(job.rolls(), lambda e, m, r: heavy._read(heavy._path(e, m, r)), frm, to, heavy.stale))
    out = camsigma.with_stale(camsigma.summarise(rs, eq), old)  # (eq: that equipment's rolls' σ too — the card · U-194: the stale rolls)
    out["missing"] = missing
    return out


@data.get("/eqview/control")
def eqview_control(eq: str, metric: str = "le_c", limits: str = "auto"):
    """7단계 차례 3 걸음 5: one equipment's control chart — rc8's timeline roll values of `metric` (the same numbers) with
    the centre · limits from its earlier rolls, the EWMA and rc8's change point (eqview.control). rc5 #2 (S7-67 답 3):
    `limits` eq | model | auto — the models and their roll counts always; each model's own chart when 'model'."""
    from .eqview import control
    if metric not in agg.METRICS and metric not in agg.QUALITY_METRICS:
        raise HTTPException(422, f"metric must be one of {[*agg.QUALITY_METRICS, *agg.METRICS]}")
    if limits not in ("auto", "eq", "model"):
        raise HTTPException(422, "limits must be auto, eq or model")
    tl = agg.timeline(metric, detail="roll", eqs=[eq])
    rows = next((e for e in tl["equipments"] if e["equip_id"] == eq), None)
    unit = _control_unit(metric)
    rolls = _control_rolls(rows)
    kw = {"bounded": unit == "%", "nonneg": metric in _NONNEG}
    chosen = control.choose_limits(rolls, limits)
    return {"eq": eq, "metric": metric, "unit": unit, **control.chart(rolls, **kw), "models": control.models_of(rolls),
            "limits": chosen, **({"by_model": control.by_model(rolls, **kw)} if chosen == "model" else {})}


def _control_rolls(row: dict | None) -> list[dict]:
    return [{"roll": r["roll_id"], "product": r["product"], "t0": r["start"], "t1": r.get("end"), "v": r["mean"]} for r in (row or {}).get("rolls", [])]


# (the indices that cannot be below 0 — D2 6: Tilt ‖g‖ · Bow ‖h‖ · Zigzag (with its own direction) · the periodic amplitude ·
#  Envelope RMS · BSI (Σ |f|) · Placement (a norm). Overlap loss is NOT one: design width − the layers' common width — below 0
#  when every layer is wider than the design (the sheet stretched) — 검토 S7-54 §4, from barshape.indices.overlap_indices)
_NONNEG = {"Tilt", "Bow", "Zigzag", "Periodicity", "Envelope", "BSI", "Placement"}


def _control_unit(metric: str) -> str:
    return agg.QUALITY_METRICS[metric][2] if metric in agg.QUALITY_METRICS else agg.METRICS[metric][2]


@data.get("/eqview/changes")
def eqview_changes(metric: str = "le_c", eqs: str = ""):
    """7단계 차례 3 걸음 5 (S7-37 §2 '바뀐 점'): every equipment's change point of `metric` at once (the timeline's dashed
    lines) — the same chart as /eqview/control, per equipment with 8 rolls or more."""
    from .eqview import control
    if metric not in agg.METRICS and metric not in agg.QUALITY_METRICS:
        raise HTTPException(422, f"metric must be one of {[*agg.QUALITY_METRICS, *agg.METRICS]}")
    want = [e for e in eqs.split(",") if e] or None
    unit = _control_unit(metric)

    def make():
        out = {}
        for row in agg.timeline(metric, detail="roll", eqs=want)["equipments"]:
            c = control.chart(_control_rolls(row), bounded=unit == "%", nonneg=metric in _NONNEG)
            if not c["few"] and c["change"]:
                out[row["equip_id"]] = {k: c["change"][k] for k in ("t0", "roll", "before", "after", "size")}
        return {"metric": metric, "unit": unit, "changes": out}
    return store.memo(("eqview.changes", metric, eqs, store.key), make)


@data.get("/eqview/levels")
def eqview_levels(eqs: str = ""):
    """7단계 차례 2 걸음 4 (D2 8.6): 레벨 기여 — each index's variation in four nested parts counted in order (eqview.levels)."""
    from .eqview import levels
    want = [e for e in eqs.split(",") if e] or None
    return store.memo(("eqview.levels", eqs, store.key), lambda: levels.contribution(store.bf, want))


@data.get("/eqview/pareto")
def eqview_pareto(eqs: str = ""):
    """7단계 차례 2 걸음 5: 손실 Pareto — the factors' mean %p use (rc8 compare's rank), the target's equipment only (eqview.pareto)."""
    from . import compare
    from .eqview import pareto
    want = [e for e in eqs.split(",") if e] or None
    return store.memo(("eqview.pareto", eqs, store.key), lambda: pareto.pareto(compare.frame(), want))


@data.get("/eqview/profiles")
def eqview_profiles(eqs: str = ""):
    """7단계 차례 2 걸음 6: 설비 × 요인 — every equipment's factor profile at once (rc8 factor_profile's numbers · eqview.profiles)."""
    from . import compare
    from .eqview import profiles
    want = [e for e in eqs.split(",") if e] or None

    def make():
        out = profiles.profiles(compare.frame(), want)
        c = compare.compare("C")  # (the rows' first order: 설비 순위's — rc8 compare's effects, the same answer the ranking draws)
        rank = [e["equip"] for e in c.get("effects", [])] if c.get("available") else []
        out["rank"] = [e for e in rank if e in set(out["rows"])] + [e for e in out["rows"] if e not in set(rank)]
        return out
    return store.memo(("eqview.profiles", eqs, store.key), make)


@data.get("/eqview/candidates")
def eqview_candidates(cut: str = "C", ph: str = "settle", eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None,
                      by: str = Query("eq", pattern="^(eq|ep)$")):
    """7단계 차례 6 (S7_차례6_걸음0_실험후보 · 검토 S7-47): 실험 후보의 표 — rc8 /compare's effects (the data set's) · map A's
    cells · map B's split for `ph` (the target's), joined by equipment (eqview.candidates — no new number)."""
    from .eqview import candidates, job
    from .eqview.api import FAMILIES
    if ph not in FAMILIES:
        raise HTTPException(422, f"ph must be one of {list(FAMILIES)}")
    rank = compare_equipments(cut)

    def make():
        a = eqview_map(kind="A", ph=None, eqs=eqs, models=models, frm=frm, to=to, piece="grid")
        b = eqview_map(kind="B", ph=ph, eqs=eqs, models=models, frm=frm, to=to, piece="split")
        qa = eqview_quality(metric="c" if cut == "C" else "b", eqs=eqs, models=models, frm=frm, to=to) if by == "ep" else None
        return candidates.join(rank, a, b, [e for e in eqs.split(",") if e] or None, ph, qa)
    return store.memo(("eqview.candidates", cut, ph, eqs, models, frm, to, by, job.stamp(), job.moved(), store.key), make)


@data.get("/eqview/flow")
def eqview_flow(eq: str, model: str, rolls: str = "", exclude: str = ""):
    """7단계 차례 5 걸음 1 (S7_차례5_걸음0_Sankey (a)): the group Sankey of one equipment × model inside the 원인 분석 window —
    its rolls (`rolls`: the window's; none: all the EP's) → the phenomenon types (the L1 marks — map A's counts) → the side of
    the window's own cause answer (the same `_cause` memo — not asked again). Counts only (eqview.flow)."""
    from .eqview import flow, job, phenom
    rl = _roll_list(rolls)
    ex = frozenset(x for x in exclude.split(",") if x)
    st, p = job.stamp(), job.ds_path()

    def make():
        t = job.rolls()
        t = t[(t["eq"] == eq) & (t["product"] == model)] if len(t) else t
        if rl and len(t):
            t = t[t["roll"].isin(set(rl))]
        rows = phenom.read(p, st) if p is not None else pd.DataFrame()
        verdicts = None
        if rl:
            res = _cause(eq, rl, ex)
            verdicts = {f"{eq}|{model}": {f["key"]: f["verdict"] for f in res.get("families", [])}}
        return {"eq": eq, "model": model, **flow.flow(t, rows, verdicts)}
    return store.memo(("eqview.flow", eq, model, rolls, exclude, st, job.moved(), store.key), make)


def _relation_pts(eqs: str, models: str, frm: str | None, to: str | None) -> pd.DataFrame:
    """The target's roll points for 관계 보기 (the table and the points' drawing read the same — kept per target and stamps)."""
    from . import compare
    from .eqview import job, phenom, relation, target
    sp = lambda x: [v for v in x.split(",") if v] or None  # noqa: E731
    st, p = job.stamp(), job.ds_path()

    def make():
        t = target.select(job.rolls(), sp(eqs), sp(models), frm, to)
        bf = store.bf
        keys = set(t["eq"].astype(str) + "|" + t["roll"].astype(str)) if len(t) else set()
        b = bf[(bf["equip_id"].astype(str) + "|" + bf["roll_id"].astype(str)).isin(keys)]
        rows = phenom.read(p, st) if p is not None else pd.DataFrame()
        return relation.points(b, compare.frame(), rows, t)
    return store.memo(("eqview.relation.pts", eqs, models, frm, to, st, job.moved(), store.key), make)


@data.get("/eqview/relation.xlsx")
def eqview_relation_xlsx(y: str = "final_margin", eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None):
    """7단계 차례 8 걸음 3 (검토 S7-55 §2): 관계 보기의 한눈표 as a file (sheets 관계 · 조건) — the same answer, the window's order
    and words. Small: given at once (no job)."""
    from datetime import datetime

    from . import xlsx
    from .eqview import job, relation
    d = eqview_relation(y, eqs, models, frm, to)
    yname = {k["key"]: k["name"] for k in d["ys"]}.get(y, y)
    cond = [("데이터 세트", store.key), ("설비", eqs.replace(",", " · ") or "전체"), ("모델", models.replace(",", " · ") or "전체"),
            ("기간", f"{frm or '처음'} ~ {to or '끝'}" if frm or to else "전체"), ("지수 Y", yname), ("점", f"롤 {d['n_points']} · 칸 {d['n_cells']}"),
            ("스탬프", str(job.stamp())), ("만든 때", datetime.now().strftime("%Y-%m-%d %H:%M")),
            ("말", "함께 나온다 ≠ 때문이다 · 층 수가 섞였을 수 있음 · 판단 불가는 무엇이 모자란지 창에서 봄")]
    return Response(xlsx.write_book(relation.sheets(d, cond)), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="relation_{y}.xlsx"'})


@data.get("/eqview/relation/points")
def eqview_relation_points(x: str, y: str = "final_margin", eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None):
    """차례 6 걸음 3 (점 그림 · rc5): one pair's points — every roll (cell · the value · the value with its cell's middle taken off),
    five bins' medians, and the pair's row as the table has it (the same q and state — the table is read, not counted again)."""
    from .eqview import job, relation
    tbl = eqview_relation(y, eqs, models, frm, to)
    row = next((r for r in tbl["rows"] if r["x"] == x), None)
    if row is None:
        raise HTTPException(422, f"x must be one of {[r['x'] for r in tbl['rows']]}")
    return store.memo(("eqview.relation.points", x, y, eqs, models, frm, to, job.stamp(), job.moved(), store.key),
                      lambda: {"x": x, "y": y, "row": row, **relation.scatter(_relation_pts(eqs, models, frm, to), y, x)})


@data.get("/eqview/relation")
def eqview_relation(y: str = "final_margin", eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None):
    """7단계 차례 6 (S7_차례6_걸음0_관계보기 · D2 §8.7): 관계 보기의 한눈표 — one index Y against every parameter over the target's
    rolls: Spearman ρ in three views (전체 · 같은 설비 × 모델 안 · 층 수 맞춤) with its interval (cells drawn again), n_eff,
    q (BH per view) and the state (eqview.relation). Kept per question, data set and L1 stamp (the phenomena are L1's)."""
    from . import compare
    from .eqview import job, phenom, relation, target
    sp = lambda x: [v for v in x.split(",") if v] or None  # noqa: E731
    st, p = job.stamp(), job.ds_path()

    def make():
        pts = _relation_pts(eqs, models, frm, to)
        ys, xs = relation.registry(set(pts.columns))
        if y not in {k["key"] for k in ys}:
            raise LookupError(f"y must be one of {[k['key'] for k in ys]}")
        tk = target.key(sp(eqs), sp(models), frm, to)
        d = relation.table(pts, y, xs, tk, f"{store.key}|{st}")
        return {"name": {"analysis": "eqview.relation", "y": y, "target": tk, "stamp": {"set": store.key, "l1": st}}, "ys": ys, "xs": xs, **d}
    try:
        return store.memo(("eqview.relation", y, eqs, models, frm, to, st, job.moved(), store.key), make)
    except LookupError as e:
        raise HTTPException(422, str(e)) from None


@data.post("/eqview/warm")
def eqview_warm():
    """검토 S7-52 §2 (G7 앞 — 첫 물음의 찬 캐시): after a data set is opened, its first windows' answers are made once in the
    background — compare(C) → map A → quality → profiles → candidates (the heavy shared tables: L1's roll table and rows ·
    compare.frame) — one job per data set and stamp (the frame's job list: '준비 중 a / b' · can be stopped). The map B and
    relation answers wait for their windows (per phenomenon · per index — not all made ahead)."""
    from . import compare, compjobs
    from .eqview import job as l1job
    steps = [("compare", "설비 비교"), ("map", "현상 지도"), ("quality", "품질 색"), ("profiles", "설비 × 요인"), ("cand", "실험 후보"), ("modelfit", "모델 맞춤")]
    calls = [lambda: compare_equipments("C"),
             lambda: eqview_map(kind="A", ph=None, eqs="", models="", frm=None, to=None, piece="grid"),
             lambda: eqview_quality(metric="c", eqs="", models="", frm=None, to=None),
             lambda: eqview_profiles(""),
             lambda: eqview_candidates("C", "settle", "", "", None, None, "eq"),
             lambda: _modelfit_polish(_modelfit_bars(), compare.levels())]

    def work(job) -> None:
        for (k, label), call in zip(steps, calls):
            job.enter(k, 1)
            job.check()
            job.note = label
            call()
            job.step(1, label)
    key = f"warm|{store.key}|{l1job.stamp()}"
    return compjobs.start("warm", key, steps, work, _job_ctx(), [0.2] * 6, root=(store.data.info.get("id") if store.data else None)).snapshot()


def _flowmany_target(eqs: str, models: str, frm: str | None, to: str | None):
    from .eqview import job, phenom, target
    sp = lambda x: [v for v in x.split(",") if v] or None  # noqa: E731
    st, p = job.stamp(), job.ds_path()
    t = target.select(job.rolls(), sp(eqs), sp(models), frm, to)
    rows = phenom.read(p, st) if p is not None else pd.DataFrame()
    return t, rows, f"{store.key}|{st}", f"causeflow|{store.key}|{st}|{target.key(sp(eqs), sp(models), frm, to)}"


@data.get("/eqview/flowmany")
def eqview_flowmany(eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None, all: int = 0):  # noqa: A002 (the query word)
    """7단계 차례 5 걸음 4 (S7_차례5_걸음4_걸음0_넓은레벨 · 검토 S7-54 §3 — 창 '원인 흐름'): the wide level's Sankey — the target's
    EPs (the busiest 12 by name, the rest folded) → the phenomenon types (L1 marks) → the side of each EP's cause verdict, as
    far as the job has made them (never computed here) · 'eps_done / eps_total' for the head · the running job's snapshot."""
    from . import compjobs
    from .eqview import flow
    t, rows, stamp, key = _flowmany_target(eqs, models, frm, to)
    out = flow.wide(t, rows, stamp, all_=bool(all))  # (all=1: '찾은 유형 없음' · '아직 읽지 않음' drawn too — S7-55 §1-1 [보이기])
    run = next((j for j in compjobs.running("causeflow") if j.key == key), None)
    return {**out, "job": run.snapshot() if run else None}


@data.post("/eqview/flowmany/verdicts")
def eqview_flowmany_verdicts(eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None):
    """[판정의 쪽까지 계산]: one job — each EP of the target with 3 rolls or more, its cause step on its latest 30 rolls (the same
    `_cause` memo as the 원인 분석 window), the verdicts kept as they come (the windows show the EPs done so far) · stoppable."""
    from . import compjobs
    from .eqview import flow
    t, _rows, stamp, key = _flowmany_target(eqs, models, frm, to)
    eps = flow.ep_rolls(t)

    def work(job) -> None:
        job.enter("eps", len(eps))
        for i, (ep, rl) in enumerate(eps.items()):
            job.check()
            job.note = ep
            if (stamp, ep) not in flow.VERDICTS:
                res = _cause(ep.split("|")[0], rl, frozenset())
                flow.VERDICTS[(stamp, ep)] = {f["key"]: f["verdict"] for f in res.get("families", [])}
            job.step(i + 1, ep)
    return compjobs.start("causeflow", key, [("eps", "설비 × 모델마다 원인 판정")], work, _job_ctx(), [1.0],
                          root=(store.data.info.get("id") if store.data else None)).snapshot()


@data.get("/eqview/candidates.xlsx")
def eqview_candidates_xlsx(cut: str = "C", ph: str = "settle", eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None,
                           by: str = Query("eq", pattern="^(eq|ep)$")):
    """걸음 3: the same rows as a file (sheets 후보 · 조건) — the window's ribbon 'Excel 로'. Small: given at once (no job)."""
    from datetime import datetime
    from . import xlsx
    from .eqview import candidates, job
    d = eqview_candidates(cut, ph, eqs, models, frm, to, by)
    cond = [("데이터 세트", store.key), ("고른 설비", eqs.replace(",", " · ") or "전체"), ("등급 기준", f"{cut} 이하"), ("가름의 현상", candidates.PH_WORD.get(ph, ph)),
            ("판정 문턱", f"bar {d['levels'].get('judge_min_bars', '–')}개 · 롤 {d['levels'].get('judge_min_rolls', '–')}개 이상"),
            ("순위의 셈", "데이터 세트 전체(설비 순위와 같음) — 고름은 줄만 줄임"), ("줄", f"설비 {len(d['rows'])} / {d['n_all']}"),
            ("현상 표지", f"{(d.get('l1') or {}).get('done', '–')} / {(d.get('l1') or {}).get('total', '–')} 롤"), ("스탬프", str(job.stamp())),
            ("만든 때", datetime.now().strftime("%Y-%m-%d %H:%M")), ("말", "함께 나온다 ≠ 때문이다 — 먼저 볼 설비를 고르는 표")]
    return Response(xlsx.write_book(candidates.sheets(d, cond)), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="experiment_candidates_{cut}{"_ep" if by == "ep" else ""}.xlsx"'})


@data.get("/eqview/beforeafter")
def eqview_beforeafter(eq: str, at: str, metric: str = "le_c", n: str = Query("4", pattern="^(4|8|all)$")):
    """7단계 차례 4 걸음 3 (PRECHECK_7 H · 검토 S7-45 §2-3): an equipment record's before and after — the 관리도's roll values of
    `metric`, n rolls a side (or every roll between the neighbouring records), each side cut at the equipment's other records,
    Welch (eqview.before_after) · the metric's good direction."""
    from .causeanalysis import records
    from .eqview import before_after
    if metric not in agg.METRICS and metric not in agg.QUALITY_METRICS:
        raise HTTPException(422, f"metric must be one of {[*agg.QUALITY_METRICS, *agg.METRICS]}")
    tl = agg.timeline(metric, detail="roll", eqs=[eq])
    row = next((e for e in tl["equipments"] if e["equip_id"] == eq), None)
    others = [r["at"] for r in records.records_of([eq]).get(eq, []) if r.get("at") and r["at"] != at]
    out = before_after.before_after(_control_rolls(row), at, None if n == "all" else int(n), others)
    return {"eq": eq, "metric": metric, "unit": _control_unit(metric), "better": "higher" if metric in ("score", "final_margin") else "lower", **out}


PARTS_MAX_EPS, PARTS_MAX_ROLLS = 6, 20  # (검토 S7-59a §2 — the level row refuses more before it is asked; said again here)


def _parts_target(eqs: str, models: str, frm: str | None, to: str | None, rolls: str, eps: str = ""):
    """성분 비교's groups: the target's rolls (as the other equipment windows choose them) — narrowed to the rolls picked
    ('eq|product|roll' · ',') when given — by equipment x model, oldest first."""
    from .eqview import job, target
    sp = lambda x: [v for v in x.split(",") if v] or None  # noqa: E731
    st = job.stamp()
    t = target.select(job.rolls(), sp(eqs), sp(models), frm, to)
    want = {tuple(x.split("|", 1)) for x in eps.split(",") if "|" in x}  # (the window's groups exactly — equipment x model)
    if want:
        t = t[[(str(e), str(m)) in want for e, m in zip(t["eq"], t["product"], strict=True)]]
    picked = {tuple(x.split("|", 2)) for x in rolls.split(",") if x.count("|") >= 2}
    if picked:
        has = {(a, b) for a, b, _ in picked}  # (a group with rolls picked: those rolls · a group without: all its rolls)
        t = t[[((str(e), str(m)) not in has) or ((str(e), str(m), str(r)) in picked) for e, m, r in zip(t["eq"], t["product"], t["roll"], strict=True)]]
    groups = [{"id": f"{e}|{m}", "eq": str(e), "product": str(m), "rolls": [str(x) for x in g.sort_values("t0")["roll"]]}
              for (e, m), g in t.groupby(["eq", "product"], sort=True)]
    return groups, f"parts|{store.key}|{st}|{target.key(sp(eqs), sp(models), frm, to)}|{eps}|{rolls}"


@data.get("/eqview/parts")
def eqview_parts(eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None, rolls: str = "", eps: str = "",
                 kind: str = Query("cam", pattern="^(cam|mode)$"), ma: int = Query(31, ge=1, le=201), line: int = Query(5, ge=1, le=21)):
    """검토 S7-59a (U-171) — 성분 비교 (반복 · 흐름): the target's groups (equipment x model) from the rolls' kept roll-trend
    values only (eqview/parts) — the rolls whose heavy step is not made yet are listed (`missing`) and made by the job
    (POST /eqview/parts/make); what is made is drawn at once · the running job's snapshot."""
    from . import compjobs
    from .eqview import parts
    from .rolltrend import heavy
    groups, key = _parts_target(eqs, models, frm, to, rolls, eps)
    n_rolls = sum(len(g["rolls"]) for g in groups)
    run = next((j for j in compjobs.running("parts") if j.key == key), None)
    if len(groups) > PARTS_MAX_EPS or n_rolls > PARTS_MAX_ROLLS:
        return {"too_many": {"eps": len(groups), "rolls": n_rolls, "max_eps": PARTS_MAX_EPS, "max_rolls": PARTS_MAX_ROLLS}, "groups": [], "missing": [], "job": None}
    ready, missing = [], []
    for g in groups:
        have = []
        for r in g["rolls"]:
            if heavy.stored(g["eq"], g["product"], r):
                have.append(heavy.features(g["eq"], g["product"], r))
            else:
                missing.append(f"{g['eq']}|{g['product']}|{r}")
        ready.append({**g, "rolls": have})
    from .rolltrend.settings import settings as rt_settings
    out = parts.compare([g for g in ready if g["rolls"]], kind, ma, line, float(rt_settings().get("gap_minutes", 30)))
    out["empty"] = [g["id"] for g in ready if not g["rolls"]]
    return {**out, "missing": missing, "n_rolls": n_rolls, "job": run.snapshot() if run else None}


@data.post("/eqview/parts/make")
def eqview_parts_make(eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None, rolls: str = "", eps: str = ""):
    """성분 비교's rolls whose roll-trend heavy step is not made — made and kept one by one (the 롤 경향's own work · stoppable);
    the window asks again while it runs and draws what is made."""
    from . import compjobs
    from .rolltrend import heavy
    groups, key = _parts_target(eqs, models, frm, to, rolls, eps)
    todo = [(g["eq"], g["product"], r) for g in groups for r in g["rolls"] if not heavy.stored(g["eq"], g["product"], r)][:PARTS_MAX_ROLLS]

    def work(job) -> None:
        job.enter("rolls", len(todo))
        for i, (e, m, r) in enumerate(todo):
            job.check()
            job.note = f"{e} · {m}"
            try:
                heavy.features(e, m, r, must_keep=True)
            except Exception:  # noqa: BLE001 — a roll that cannot be made stays out (said by `missing`)
                pass
            job.step(i + 1, r)
    return compjobs.start("parts", key, [("rolls", "롤 경향 값 만들기")], work, _job_ctx(), [1.0],
                          root=(store.data.info.get("id") if store.data else None)).snapshot()


@data.get("/eqview/parts.xlsx")
def eqview_parts_xlsx(eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None, rolls: str = "", eps: str = "",
                      kind: str = Query("cam", pattern="^(cam|mode)$"), ma: int = Query(31, ge=1, le=201), line: int = Query(5, ge=1, le=21), anon: int = 0):
    """성분 비교 as a file (sheets 결과 · 반복 · 흐름 · 조건) — the same answer; anon=1: the names as '묶음 1 · 롤 1-1' (the field
    can send the numbers without names — S7-59a §2)."""
    from datetime import datetime

    from . import xlsx
    from .eqview import parts
    d = eqview_parts(eqs, models, frm, to, rolls, eps, kind, ma, line)
    cond = [("데이터 세트", "—" if anon else store.key), ("신호", "모드 8" if kind == "mode" else "카메라 4 × X · Y"), ("반복 이동 창", ma), ("흐름 선", f"bar {line}"),
            ("만든 때", datetime.now().strftime("%Y-%m-%d %H:%M")), ("말", "시험 — 새 셈 · 문턱(10 % · 60 %)은 임시 · 원인이 아니라 '공통 모양' · '롤 사이의 차'")]
    return Response(xlsx.write_book(parts.sheets(d, cond, bool(anon))), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": 'attachment; filename="parts.xlsx"'})


@data.get("/eqview/records")
def eqview_records(eqs: str = ""):
    """7단계 차례 3 걸음 3 (검토 S7-37 §2): the equipment records (read only — rc8's table) of many equipment at once."""
    from .causeanalysis import records
    return {"records": records.records_of([v for v in eqs.split(",") if v])}


@data.get("/eqview/quality")
def eqview_quality(metric: str = Query("mid", pattern="^(c|b|mid)$"), eqs: str = "", models: str = "", frm: str | None = Query(None, alias="from"),
                   to: str | None = None):
    """7단계 차례 1 걸음 4 (S7_차례1_걸음4_걸음0 §2): the grid's quality colour — rc8 설비 비교's rows (clean bars with a final
    MARGIN · DB data sets) → equipment × model of the target: C · B or worse, or the model-adjusted MARGIN's middle."""
    from . import compare
    from .eqview import quality
    sp = lambda x: [v for v in x.split(",") if v]  # noqa: E731
    lv = compare.levels()

    def make():
        bf = store.bf
        starts = pd.Series(pd.to_datetime(bf["start_time"]).to_numpy(), index=bf["uid"].to_numpy()) if "start_time" in bf else None
        return quality.answer(compare.frame(), starts, lv, metric, sp(eqs), sp(models), frm, to, _set_stamps()["eqview.quality"])
    try:
        return store.memo(("eqview.quality", metric, eqs, models, frm, to, tuple(lv.values()), store.key), make)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


def _modelfit_polish(bars: pd.DataFrame, lv: dict) -> tuple[str, object]:
    """The data set's margin polish (equipment effect · residual — the tags' ground): once per data set and levels — /eqview/warm
    makes it ahead so a model's first answer stays fast (U-215 · 1.2 s → the model's own share)."""
    from .eqview import modelfit as mf
    sstamp = f"{store.key}|{'|'.join(str(x) for x in lv.values())}"
    return sstamp, store.memo(("eqview.modelfit.polish", sstamp), lambda: mf.polish(bars, f"{sstamp}|polish"))


def _modelfit_bars() -> pd.DataFrame:
    """모델 맞춤 보기: the data set's usable bars (in_stats · final margin · grade · groups · factors parsed) — kept per data set."""
    from .eqview import modelfit as mf

    def make():
        q = quality.bar_quality()
        fin = q["final"] if "final" in q else pd.Series(dtype=float)
        fm = q["final_margin"] if "final_margin" in q else pd.Series(dtype=float)
        return mf.bars_table(store.bf, fin, fm)
    return store.memo(("eqview.modelfit.bars", store.key), make)


def _modelfit_limits(model: str, eqs: list[str], uids: set[str]) -> dict:
    """The engine's grade limits (the layer rows' grade_a · b · c) of the model's bars — one set for all, else none and why.
    Per equipment its bars' distinct limit rows are kept (lazy data sets: the parts' four columns only — read, never written)."""
    from barshape import dataset as _dsmod
    from .eqview import modelfit as mf
    v = store.view
    lazy = getattr(getattr(v, "data", None), "lazy_path", None) if v is not None else None
    cols = ["uid", "grade_a", "grade_b", "grade_c"]

    def of(e: str) -> pd.DataFrame:
        try:
            if lazy is not None:
                f = Path(lazy) / _dsmod.PARTS / _dsmod._part_dir(e) / "layers.parquet"
                df = pd.read_parquet(f, columns=cols) if f.exists() else pd.DataFrame()
            else:
                df = v.part(e, "layers") if v is not None else pd.DataFrame()
        except Exception:  # noqa: BLE001 — the limits are a drawing aid
            df = pd.DataFrame()
        if not len(df) or not all(c in df for c in cols):
            return pd.DataFrame(columns=cols)
        df = df[cols].copy()
        df["uid"] = df["uid"].astype(str)
        return df.round(3).drop_duplicates(ignore_index=True)
    parts = [store.memo(("eqview.modelfit.lim_eq", e, store.key), lambda e=e: of(e)) for e in eqs]
    parts = [x[x["uid"].isin(uids)] for x in parts if len(x)]
    return mf.one_limit(pd.concat(parts) if parts else None)


def _modelfit_rolls() -> pd.DataFrame:
    """The rolls' eq · product · roll · t0 (what _impact_summary reads) — L1's roll table without its row stamps (those cost 2 s
    on the big copy and only the map needs them): the same bars (valid · ng), the same first start."""
    def make():
        bf = store.bf
        b = bf[bf["status"].isin(["valid", "ng"])]
        if b.empty:
            return pd.DataFrame(columns=["eq", "product", "roll", "t0"])
        g = b.assign(eq=b["equip_id"].astype(str), product=b["product"].astype(str), roll=b["roll_id"].astype(str),
                     t=b["start_time"] if "start_time" in b else "").groupby(["eq", "product", "roll"], sort=False)["t"].min()
        return g.astype(str).rename("t0").reset_index()
    return store.memo(("eqview.modelfit.rolls", store.key), make)


@data.get("/eqview/modelfit")
def eqview_modelfit(model: str, eqs: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None, good: str = "", low: str = "",
                    metric: str = Query("mid", pattern="^(mid|b|c)$")):
    """모델 맞춤 보기 (시험 · U-215 · 걸음 0 S8_rc9_step0_modelfit §2): one model's equipment ranking · two groups' margins ·
    the between-groups waterfall (impact.fall.fall_groups) · the phenomena compared (read only). Reads only: the bars table,
    the data set's margin polish, the phenomenon rows and the grade limits are kept in-process (a group change reckons ② ③ ④
    alone)."""
    from . import compare
    from .eqview import job, phenom, target
    from .eqview import modelfit as mf
    sp = lambda x: [v for v in x.split(",") if v]  # noqa: E731
    lv = compare.levels()
    st, p = job.stamp(), job.ds_path()
    try:
        a, b = target._when(frm), target._when(to, end=True)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    bars = _modelfit_bars()
    sstamp, pol = _modelfit_polish(bars, lv)
    ph = store.memo(("eqview.modelfit.phenom", st, job.moved(), store.key), lambda: phenom.read(p, st) if p is not None else pd.DataFrame())
    m = mf.select(bars, model, sp(eqs) or None, a, b)
    lim = store.memo(("eqview.modelfit.limits", model, eqs, frm, to, store.key),
                     lambda: _modelfit_limits(model, sorted(m["equip"].unique()), set(m["uid"])))
    rt = _modelfit_rolls()
    return mf.answer(bars, model, lv, sstamp, metric, sp(eqs) or None, a, b, sp(good), sp(low), pol, ph if len(ph) else None, lim,
                     impact=lambda e: _impact_summary(e, model, rt))


@data.get("/eqview/modelfit/models")
def eqview_modelfit_models(eqs: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None):
    """모델 맞춤 보기 · 모델 고르기 (REVIEW S8-24 §3 자): every model counted from the same bars table and level rules as
    /eqview/modelfit (equipments · comparable · trend only · top − bottom of the comparable ones' margin middles) — no new statistics.
    REVIEW S8-24b §2 ③: the comparable ones that are camera-marked counted per model (`judge_cam` — the same phenomenon rows
    /eqview/modelfit reads)."""
    from . import compare
    from .eqview import job, phenom, target
    from .eqview import modelfit as mf
    sp = lambda x: [v for v in x.split(",") if v]  # noqa: E731
    lv = compare.levels()
    st, p = job.stamp(), job.ds_path()
    try:
        a, b = target._when(frm), target._when(to, end=True)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    bars = _modelfit_bars()
    ph = store.memo(("eqview.modelfit.phenom", st, job.moved(), store.key), lambda: phenom.read(p, st) if p is not None else pd.DataFrame())
    return store.memo(("eqview.modelfit.models", eqs, frm, to, tuple(lv.values()), st, job.moved(), store.key),
                      lambda: mf.models(bars, lv, sp(eqs) or None, a, b, ph if len(ph) else None))


@data.get("/eqview/disp-missing")
def disp_missing():
    """검토 S7-165c 라: '셈한 층 값이 없는 설비 n / N' of the data set in use (headers only — the screens ask it at open)."""
    from .eqview import job
    from .store import disp_missing as dm
    p = job.ds_path()
    return dm(p) if p is not None else {"n": 0, "of": 0, "eqs": []}


@data.get("/eqview/phenom/status")
def l1_status():
    from .eqview import job
    return job.status()


@data.post("/jobs/rows")
def job_rows():
    """RC8 R6-1: the tuning summary's rows missing for these thresholds (a new version · a changed threshold) as one job."""
    from . import compjobs
    from .rolltrend import summary
    from .rolltrend.settings import digest
    key = f"rows|{store.key}|{digest()}"
    return compjobs.start("rows", key, [("list", "줄이 없는 롤 찾기"), ("rows", "요약 줄 만들기")], summary.make_rows_job, _job_ctx(), [0.02, 0.98]).snapshot()


@data.post("/jobs/rows-compare")
def job_rows_compare(pcts: str = "1,2,3"):
    """RC8 U-35: the tuning summary at several min_effect_pct (1 · 2 · 3 %) — the settings stay as they are."""
    from . import compjobs
    from .rolltrend import summary
    from .rolltrend.settings import digest
    try:
        vals = [float(x) for x in pcts.split(",") if x.strip()][:5]
    except ValueError:
        raise HTTPException(422, "pcts: 숫자를 쉼표로") from None
    if not vals or any(v <= 0 or v > 50 for v in vals):
        raise HTTPException(422, "pcts: 0 보다 크고 50 이하")
    key = f"cmp|{store.key}|{digest()}|{','.join(f'{v:g}' for v in vals)}"
    stages = [(f"p{j}", f"{v:g} % 의 요약 줄") for j, v in enumerate(vals)]
    return compjobs.start("compare", key, stages, lambda job: summary.make_compare_job(job, vals), _job_ctx(), [1 / len(vals)] * len(vals),
                           reuse_done=False).snapshot()  # (asked again after [더 계산]: fresh — the kept rows make it quick)


@data.post("/jobs/more")
def job_more(n: int = 100):
    """[더 계산] as one job (현장 A2 · A3): the rolls left made once, then roll by roll; one at a time per dataset."""
    from . import compjobs
    from .rolltrend import summary
    if not 1 <= n <= 2000:
        raise HTTPException(422, "n must be 1…2000")
    key = f"more|{store.key}"
    return compjobs.start("more", key, [("list", "남은 롤 찾기"), ("rolls", "롤마다 큰 계산")], lambda job: summary.make_more_job(job, n), _job_ctx(), [0.01, 0.99], reuse_done=False).snapshot()  # (RC8 5장: a press after a finished one makes more — it gave the finished one back for 10 min)


@data.post("/jobs/xlsx/quality")
def job_quality_xlsx(eqs: str | None = None, models: str = "", frm: str | None = Query(None, alias="from"), to: str | None = None, extra: int = 0):
    """The quality report (PLAN O5) as a job: the grades, equipment by equipment, the file. 7단계 차례 8 걸음 2 (검토 S7-55 §2):
    the 2판's ribbon asks `extra=1` — the target's models · period cut whole rolls (as the 2판 windows), and the sheets
    현상 지도 · 설비 순위 · 실험 후보 · 조건 follow rc8's three. rc8's button (no extra) is as it was."""
    from datetime import datetime

    from . import compjobs, report
    keep = [e for e in (eqs or "").split(",") if e] or None
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    mods = [m for m in models.split(",") if m]
    rolls = more = None
    if extra:
        from . import compare
        from .eqview import candidates, target
        from .eqview import job as l1
        if mods or frm or to:
            t = target.select(l1.rolls(), keep, mods or None, frm, to)
            rolls = set(zip(t["eq"].astype(str), t["product"].astype(str), t["roll"].astype(str)))

        def more():
            jb.enter("more", 3)
            mp = eqview_map("A", None, eqs or "", models, frm, to, "grid")
            jb.step(1, "현상 지도")
            cmp = compare.compare("C")
            jb.step(2, "설비 순위")
            cand = eqview_candidates("C", "settle", eqs or "", models, frm, to, "eq")
            jb.step(3, "실험 후보")
            _, head, rows = candidates.sheets(cand, [])[0]
            cond = [["데이터 세트", store.key], ["설비", " · ".join(keep) if keep else "전체"], ["모델", " · ".join(mods) if mods else "전체"],
                    ["기간", f"{frm or '처음'} ~ {to or '끝'}" if frm or to else "전체"],
                    ["설비 · 롤 · bar 시트", "대상의 롤 전부(롤이 기간에 걸치면 롤 전체)" if rolls is not None else "고른 설비의 모든 bar(옛 보고서와 같음)"],
                    ["현상 지도", f"지도 A · 현상 표지 {(mp.get('l1') or {}).get('done', '–')} / {(mp.get('l1') or {}).get('total', '–')} 롤"],
                    ["설비 순위 · 실험 후보", "C 이하 · 순위는 데이터 세트 전체에서 셈 — 대상은 줄만 줄임 · 가름의 현상 = 자리 잡기"],
                    ["만든 때", datetime.now().strftime("%Y-%m-%d %H:%M")], ["말", "함께 나온다 ≠ 때문이다"]]
            return [report.map_sheet(mp, candidates.PH_WORD), report.rank_sheet(cmp, set(keep) if keep else None), ("실험 후보", head, rows), ("조건", ["항목", "값"], cond)]
    jb = None

    def work(job) -> None:
        nonlocal jb
        jb = job
        job.enter("grades", 1)

        def on_step(i: int, n: int, eq: str) -> None:
            if job.stage != "eqs":
                job.enter("eqs", n)
            job.step(i, eq)
        body = report.workbook(keep, on_step, lambda: job.enter("write", 1), rolls, more if extra else None)
        job.step(1)
        job.file = (body, _XLSX, f"quality_report_{stamp}.xlsx")
    key = f"xlsx-quality|{store.key}|{eqs or ''}" + (f"|{models}|{frm or ''}|{to or ''}|2" if extra else "")
    if extra:
        stages, weights = [("grades", "등급 모으기"), ("eqs", "설비마다 정리"), ("more", "지도 · 순위 · 후보"), ("write", "파일 쓰기")], [0.2, 0.45, 0.25, 0.1]
    else:
        stages, weights = [("grades", "등급 모으기"), ("eqs", "설비마다 정리"), ("write", "파일 쓰기")], [0.3, 0.55, 0.15]
    return compjobs.start("xlsx", key, stages, work, _job_ctx(), weights).snapshot()


@data.post("/jobs/xlsx/fp-run")
def job_fp_run_xlsx(eq: str, rolls: str, product: str | None = None, value: str = "actual", ng: bool = True, layers: str | None = None,
                    ma: int = 31, parity: str = "all", x0: int | None = None, x1: int | None = None, turn: str | None = None):
    """The run chart's xlsx (PLAN R13) as a job: read, rows, write."""
    from . import compjobs
    if parity not in ("all", "odd", "even"):
        raise HTTPException(422, "parity must be all, odd or even")
    tn = _turn_arg(turn)

    def work(job) -> None:
        job.file = (_fp_run_xlsx(eq, rolls, product, value, ng, layers, ma, parity, x0, x1, job=job, turn=tn), _XLSX, f"FP_run_{eq}.xlsx")
    key = f"xlsx-fprun|{store.key}|{eq}|{rolls}|{product}|{value}|{ng}|{layers}|{ma}|{parity}|{x0}|{x1}|{turn or ''}"
    return compjobs.start("xlsx", key, [("read", "값 읽기"), ("rows", "줄 만들기"), ("write", "파일 쓰기")], work, _job_ctx(), [0.25, 0.35, 0.4]).snapshot()


@data.get("/jobs/{job_id}")
def job_status(job_id: str):
    from . import compjobs
    j = compjobs.get(job_id)
    if j is None:
        raise HTTPException(404, "그 작업이 없습니다 — 서버가 다시 시작되었거나 오래되어 정리됨")
    return j.snapshot()


@data.post("/jobs/{job_id}/cancel")
def job_cancel(job_id: str):
    """Stops the job on the server at its next step (between rolls · equipments)."""
    from . import compjobs
    j = compjobs.cancel(job_id)
    if j is None:
        raise HTTPException(404, "그 작업이 없습니다")
    return j.snapshot()


@data.get("/jobs/{job_id}/file")
def job_file(job_id: str):
    from . import compjobs
    j = compjobs.get(job_id)
    if j is None or j.file is None:
        raise HTTPException(404, "파일이 없습니다 — 작업이 아직 끝나지 않았거나 정리됨")
    body, media, name = j.file
    from urllib.parse import quote
    return Response(body, media_type=media, headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}"})


@data.get("/jobs")
def jobs_running(kind: str | None = None):
    """The jobs running now on this dataset (a screen come back to finds its [더 계산]; another dataset's job is not this
    screen's — RC8 R6-4: every key holds the dataset state)."""
    from . import compjobs
    mine = f"|{store.key}"
    return [j.snapshot() for j in compjobs.running(kind) if mine in j.key]


@data.post("/ops/rolltrend-summary/more")
def rolltrend_summary_more(max_new: int = 20):
    """Make the heavy step of up to max_new more rolls (bounded, so one click never runs for minutes)."""
    from .rolltrend import summary
    if not 1 <= max_new <= 200:
        raise HTTPException(422, "max_new must be 1…200")
    return summary.make_more(max_new)


@data.get("/equipments/{eq}/roll_layers")
def roll_layers(eq: str, roll: str, product: str | None = None, param: str = "tx", mode: str = MODE,
                ref: str = REF, n: int | None = REF_N):
    """Layer × bar values of one roll for the ③ layer heatmap (bar positions as in the matrix), in the
    same calculation reference as ③."""
    if param not in mx.LAYER_PARAMS:
        raise HTTPException(422, f"param must be one of {list(mx.LAYER_PARAMS)}")
    ref, n = _ref(ref, n)
    try:
        out = mx.roll_layers(eq, _product(eq, product), roll, param, mode, ref, n)
        return {**out, "reference": reference_label(ref, n)}
    except KeyError:
        raise HTTPException(404, f"unknown roll {roll}") from None


def _full(v: View):
    """The View's dataset with every table in memory (a save needs them): a lazily read one (storage 3, the
    server) is read in full from disk."""
    from barshape import dataset
    return v.data if v.data.lazy_path is None else dataset.load(v.data.lazy_path)


def _view(ds_id: str) -> View:
    try:
        return store.get(ds_id)
    except KeyError:
        raise HTTPException(404, f"데이터셋 {ds_id} 이 없습니다") from None


@app.post("/datasets/{ds_id}/rolls")
def set_rolls(ds_id: str, body: m.RollsUpdate, request: Request):
    """Roll re-estimation / manual correction of a dataset (saved to rolls_override.json, shared by every
    viewer). Concurrent changes: the later one wins; `overwrote` tells the client whose change it replaced.
    Only the grouping is recomputed (roll ids → layer-count reference → pooling flags → aggregates)."""
    from barshape import dataset

    from .store import ALIGNING
    if ds_id in ALIGNING:
        raise HTTPException(409, "이 데이터 세트를 맞추는 중 — 끝난 뒤 롤 나눔을 저장")
    v = _view(ds_id)
    t0 = time.perf_counter()
    timings = {}
    with v.lock, store.using(v):
        ov = {k: list(x) if isinstance(x, list) else x for k, x in v.data.rolls_override.items()}
        before = {"version": ov.get("version"), "by": ov.get("by")}
        overwrote = before if body.base_version is not None and before["version"] and body.base_version != before["version"] \
            else None
        if body.reset:
            ov = {}
        cfg = dataset.loader_settings()
        if body.gap_enabled is not None:
            ov["gap_enabled"] = None if body.gap_enabled == bool(cfg.get("roll_gap_enabled", False)) else bool(body.gap_enabled)
        if body.gap_minutes is not None:
            ov["gap_minutes"] = None if body.gap_minutes == cfg["roll_gap_minutes"] else float(body.gap_minutes)
            if body.gap_enabled is None and ov.get("gap_enabled") is None:  # a stop length alone keeps its meaning
                ov["gap_enabled"] = bool(cfg.get("roll_gap_enabled", False))
        for key, uid in (("split_before", body.split_before), ("merge_before", body.merge_before)):
            if uid:
                uid = _boundary_uid(uid, key)
                other = "merge_before" if key == "split_before" else "split_before"
                ov[other] = [u for u in ov.get(other, []) if u != uid]
                ov[key] = [*[u for u in ov.get(key, []) if u != uid], uid]
        if body.undo:
            for key in ("split_before", "merge_before"):
                ov[key] = [u for u in ov.get(key, []) if u != body.undo]
        ov["version"] = pd.Timestamp.now().isoformat()
        ov["by"] = request.client.host if request.client else None
        new = dataset.regroup(_full(v), store.meta or store.load_meta(), ov)
        timings["rolls_s"] = round(time.perf_counter() - t0, 3)
        save_keeping(new, store.registry.root)
        timings["save_s"] = round(time.perf_counter() - t0 - timings["rolls_s"], 3)
        if v.data.lazy_path is not None:  # the server keeps the bar tables only (PLAN P2)
            new = dataset.load(store.registry.path(new.info["id"]), lazy=True)
        v.replace(new)  # the screens re-aggregate on demand (per equipment)
        from . import summary  # noqa: PLC0415
        t1 = time.perf_counter()
        summary.ensure(v, store.registry.path(new.info["id"]))  # the rolls changed: summary tables made again
        timings["summary_s"] = round(time.perf_counter() - t1, 3)
        bf = store.bf
        corrections = {k: x for k, x in new.rolls_override.items() if k not in ("version", "by")}
        return {"rolls_override": corrections, "version": ov["version"], "overwrote": overwrote,
                "n_rolls": int(bf.groupby(["equip_id", "product"])["roll_id"].nunique().sum()),
                "status": mx.rolls.override_status(bf, new.rolls_override),
                "elapsed_s": round(time.perf_counter() - t0, 3), "timings": timings}


# ---------------------------------------------------------------- datasets

def _ds_info(d: dict, default: str | None, size: int | None = None) -> m.DatasetInfo:
    return m.DatasetInfo(id=d["id"], name=d["name"], format=d["format"], n_bars=d.get("n_bars", 0),
                         period=d.get("period"), created=d.get("created"), updated=d.get("updated"),
                         default=d["id"] == default, n_files=len(d.get("files", [])),
                         uploads=d.get("uploads", []), source=d.get("source", "file"), site=d.get("site"), tz=d.get("tz"), country=d.get("country"),
                         schema_version=int(d.get("schema_version", 1)), needs_reload=bool(d.get("needs_reload")), dummy_reload=jobmod.dummy_reload(d),
                         storage=d.get("storage"), notice=getattr(store.views.get(d["id"]), "notice", None),
                         size_bytes=size if size is not None else _size(d["id"]), n_rows=sum(int(f.get("n_rows") or 0) for f in d.get("files", [])) or None,
                         engine_current=_engine_current(d), health=_health(d["id"]))


def _health(ds_id: str) -> dict | None:
    """U-204 · S7-182a §2-1: the list reads only health.json (never the rows — 46 s on 9.7 M rows)."""
    try:
        h = json.loads((store.registry.path(ds_id) / "health.json").read_text(encoding="utf-8"))
        return {"todo": h.get("todo"), "why": h.get("why", []), "prepared": bool(h.get("prepared"))}
    except (OSError, ValueError):
        return None


def _size(ds_id: str) -> int | None:
    from . import ops
    try:
        return ops.size_of(store.registry.path(ds_id))
    except OSError:
        return None


def _engine_current(d: dict) -> bool | None:
    from barshape import dataset
    try:
        return d.get("cache_key") == dataset.engine_key(store.meta or store.load_meta(), d["format"])
    except Exception:  # noqa: BLE001 — a display hint
        return None


@app.get("/datasets", response_model=list[m.DatasetInfo])
def datasets():
    """Every dataset on this server (shared). `default` marks the first-visit choice (loaded last). Each dataset.json
    and folder size is read again only when that dataset.json changed (A-2: the first request of every screen)."""
    default = store.default()
    return [_ds_info(d, default, size) for d, size in _dataset_files()]


_DS_FILES: dict[str, tuple[tuple[int, int], dict, int | None]] = {}


def _dataset_files() -> list[tuple[dict, int | None]]:
    root = store.registry.root
    out, seen = [], set()
    for p in sorted(root.iterdir()) if root.exists() else []:
        f = p / "dataset.json"
        try:
            st = f.stat()
        except OSError:
            continue
        if not p.is_dir() or p.name.startswith("."):
            continue
        seen.add(p.name)
        stamp = (st.st_mtime_ns, st.st_size)
        hit = _DS_FILES.get(p.name)
        if hit is None or hit[0] != stamp:
            hit = _DS_FILES[p.name] = (stamp, json.loads(f.read_text(encoding="utf-8")), _size(p.name))
        out.append((hit[1], hit[2]))
    for k in set(_DS_FILES) - seen:
        _DS_FILES.pop(k, None)
    return out


@app.get("/changelog")
def changelog():
    """PLAN O9: this version's section of docs/CHANGELOG.md ("## v…" matching the running version; else the first)."""
    import re
    f = paths.ROOT / "docs" / "CHANGELOG.md"
    try:
        text = f.read_text(encoding="utf-8")
    except OSError:
        return {"version": paths.version(), "key": None, "markdown": ""}
    secs = re.split(r"(?m)^## ", text)[1:]
    ver = paths.version().lstrip("v")
    pick = next((x for x in secs if ver.startswith(x.split("\n", 1)[0].strip().lstrip("v"))), secs[0] if secs else "")
    head = pick.split("\n", 1)[0].strip()
    return {"version": paths.version(), "key": head or None, "markdown": "## " + pick if pick else ""}


@app.get("/settings/terms")
def settings_terms():
    """U-184 (검토 S7-94d): the field's word file — config/terms.json (the folder a new version does not replace) · read only.
    → {ok: True, data} · none: {ok: True, data: None} · broken: {ok: False, why} (the app keeps its own words · says so). The
    lines are checked by the app (known keys · the same slots · 200 characters)."""
    import json as _json
    from .paths import config_dir
    f = config_dir() / "terms.json"
    if not f.exists():
        return {"ok": True, "data": None, "file": str(f)}
    try:
        data = _json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        return {"ok": False, "why": f"{type(e).__name__}: {e}"[:200], "file": str(f)}
    if not isinstance(data, dict):
        return {"ok": False, "why": "not an object", "file": str(f)}
    return {"ok": True, "data": data, "file": str(f)}


@app.get("/settings/display")
def display_settings_get():
    """PLAN O8: the display table (built-in, overrides, in use) and its change history."""
    from . import display_settings as ds
    return {"base": ds.base(), "overrides": ds.overrides(), "display": ds.display(), "history": ds.history()}


@app.put("/settings/display")
def display_settings_put(body: dict):
    """PLAN O8: replace the overrides (checked; one history line with what changed). The cached screen answers are
    dropped so every screen uses the new limits / weights at once."""
    from . import display_settings as ds
    try:
        r = ds.save(body.get("overrides") or {}, body.get("note"))
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    _drop_caches()
    return {**r, "display": ds.display(), "history": ds.history()}


@app.post("/settings/display/revert")
def display_settings_revert(body: dict):
    """PLAN O8: undo one change (`at` of a history line) or back to the built-in values (`at` null)."""
    from . import display_settings as ds
    try:
        r = ds.revert(body.get("at"))
    except KeyError:
        raise HTTPException(404, "그 변경을 찾을 수 없습니다") from None
    _drop_caches()
    return {**r, "display": ds.display(), "history": ds.history()}


def _drop_caches() -> None:
    for v in list(store.views.values()):
        agg = getattr(v, "agg", None)
        if isinstance(agg, dict):
            agg.clear()
    from . import quality  # noqa: PLC0415
    for f in (getattr(quality, n, None) for n in dir(quality)):
        if hasattr(f, "cache_clear"):
            f.cache_clear()


@data.get("/settings/floors")
def floors_tool():
    """D3 재보정 도구 (tool only): the engine floors with the current dataset's distribution and the share over each."""
    from . import display_settings as ds
    return ds.floors_tool()


@app.get("/settings/equipment-sizes")
def equipment_sizes_get():
    """PLAN I7: the design sizes as editable text ("이름 규격" per line) and as parsed."""
    cfg = equipment_sizes.load()
    return {"text": equipment_sizes.to_text(cfg), "config": cfg}


@app.put("/settings/equipment-sizes")
def equipment_sizes_put(body: dict):
    """PLAN I7: pasted / loaded text → checked → config/equipment_sizes.yaml (dry_run: check only)."""
    cfg, bad = equipment_sizes.parse_text(str(body.get("text") or ""))
    if bad:
        raise HTTPException(422, "\n".join(bad))  # one problem per line (the screen lists them)
    if not body.get("dry_run"):
        equipment_sizes.save(cfg)
    return {"config": cfg, "saved": not body.get("dry_run")}


@app.post("/ops/usage")
def usage_add(body: dict = Body(...)):
    """RC5 2.7: the chart tools' use counts a screen gathered (counts only — who and when are not kept)."""
    from . import usage  # noqa: PLC0415
    usage.add(body.get("counts") or {})
    return {"ok": True}


@app.get("/ops/diagnostic.zip")
def diagnostic_bundle():
    """PLAN O4: version · settings (secrets and names masked) · masked logs · recent jobs · datasets' shape, one zip."""
    from datetime import datetime  # noqa: PLC0415

    from fastapi.responses import Response  # noqa: PLC0415

    from . import diagbundle
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    return Response(diagbundle.build(), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="r2r_diagnostic_{stamp}.zip"'})


@app.get("/accumulate")
def accumulate_get():
    """PLAN O6 자동 누적: the setting, the state (last run · success · error · job) and the next run."""
    from .accumulate import accumulator
    return accumulator.public()


@app.put("/accumulate")
def accumulate_put(body: dict):
    from .accumulate import accumulator, set_config
    try:
        set_config(body)
    except (ValueError, TypeError) as e:
        raise HTTPException(422, str(e)) from None
    return accumulator.public()


@app.post("/accumulate/run")
def accumulate_run():
    """[지금 실행]: one round now (the same as the daily one)."""
    from .accumulate import accumulator
    accumulator.run_once(force=True)
    return accumulator.public()


@app.post("/datasets/recompute-all")
def recompute_all():
    """PLAN O2: recompute every dataset not ready for this version, in the background (one job at a time)."""
    from . import ops
    try:
        return ops.start()
    except RuntimeError as e:
        raise HTTPException(409, str(e)) from None


@app.get("/datasets/recompute-all")
def recompute_all_status():
    from . import ops
    return ops.status()


@app.delete("/datasets/recompute-all")
def recompute_all_cancel():
    """Stops before the next dataset (the one in progress finishes)."""
    from . import ops
    return ops.cancel()


@app.get("/datasets/disk")
def datasets_disk():
    """PLAN O3: free space of the data folder's disk (with a warning), the datasets' and the DB row cache's size."""
    from . import ops
    return ops.disk()


@app.post("/datasets/cache/clear")
def datasets_cache_clear():
    """PLAN O3: empty the DB row cache (read again from the DB when needed). The datasets are not touched."""
    from . import ops
    return ops.clear_cache()


@app.get("/loads")
def recent_loads(limit: int = Query(20, ge=1, le=200)):
    """① 최근 로드: the last loads into any dataset on this server, newest first (<dataset>/loads.json)."""
    out = []
    root = store.registry.root
    for d in store.registry.list():
        f = root / d["id"] / "loads.json"
        if f.exists():
            try:
                out += [{**x, "dataset_name": d.get("name", x.get("dataset_name"))} for x in json.loads(f.read_text(encoding="utf-8"))]
            except ValueError:
                continue
    return sorted(out, key=lambda x: x.get("finished_at") or "", reverse=True)[:limit]


@app.patch("/datasets/{ds_id}", response_model=m.DatasetInfo)
def rename(ds_id: str, name: str):
    from barshape import dataset
    v = _view(ds_id)
    with v.lock:
        v.data.info["name"] = name.strip() or v.data.info["name"]
        dataset.save_info(store.registry.path(ds_id), v.data.info)
    return _ds_info(v.data.info, store.default())


@app.get("/datasets/{ds_id}/unused")
def unused_files(ds_id: str):
    """검토 S7-164 · 165 덧 ①: the calculation files no key of today uses — n · MB · by kind (nothing deleted)."""
    from . import tidy
    _tidy_here(ds_id)
    u = tidy.unused(store.registry.path(ds_id))
    return {"n": u["n"], "bytes": u["bytes"], "by": u["by"], "keep_whatif": tidy.KEEP_WHATIF}


@app.post("/datasets/{ds_id}/unused/clean")
def unused_clean(ds_id: str):
    """[정리] — deletes what /unused names now (the user's press only)."""
    from . import tidy
    _tidy_here(ds_id)
    r = tidy.clean(store.registry.path(ds_id))
    logging.getLogger("r2r.tidy").info("정리: %s — 파일 %d 개 · %.1f MB 지움 · 못 지움 %d", ds_id, r["n"], r["bytes"] / 1e6, r["failed"])
    return r


def _tidy_here(ds_id: str) -> None:
    """This request reads that data set's keys (each browser chooses its own data set — as use_dataset; an unknown id: 404)."""
    store.select(_view(ds_id))


@app.post("/datasets/{ds_id}/recompute", response_model=m.DatasetInfo)
def recompute(ds_id: str):
    """Recompute every index of a dataset with this version (an old schema-1 dataset → schema 2)."""
    from barshape import dataset
    v = _view(ds_id)
    with v.lock:
        new = dataset.ingest(_full(v), [], store.meta or store.load_meta(), recompute_all=True,
                             n_workers=store.settings.n_workers)
        save_keeping(new, store.registry.root)
        store.drop(ds_id)
    return _ds_info(new.info, store.default())


RECOMPUTE_STAGES = [("read", "읽기"), ("calc", "지수 계산"), ("group", "묶음"), ("save", "저장"), ("open", "열기")]
RECOMPUTE_WEIGHTS = [0.05, 0.75, 0.08, 0.1, 0.02]


@app.post("/datasets/{ds_id}/recompute/job")
def recompute_job(ds_id: str):
    """U-204 차례 3 (걸음 0-b §1-3): [다시 계산] as a job — the stages · n / N · the time left (the open's rebuild's form) instead of
    one request waiting minutes in silence. It goes on with nobody watching; stopped before the save only (the data set as it
    was); the same lock per data set as the request. The old frame's POST …/recompute stays as it is."""
    from barshape import dataset

    from . import compjobs
    if not (store.registry.path(ds_id) / "dataset.json").exists():
        raise HTTPException(404, f"데이터 세트 {ds_id} 이 없습니다")

    def fn(job) -> None:
        job.enter("read")
        v = _view(ds_id)
        with v.lock:
            data = _full(v)
            job.enter("calc")

            def prog(i, n, label=""):
                job.total, job.n, job.note = n, i, str(label or "")[:60]
            try:
                new = dataset.ingest(data, [], store.meta or store.load_meta(), recompute_all=True, n_workers=store.settings.n_workers,
                                     progress=prog, stage=lambda name: job.enter("group"), cancelled=job.cancel_ev.is_set)
            except InterruptedError:  # (시험표 G: the engine's own stop — said as stopped, not failed)
                raise compjobs.Cancelled() from None
            job.check()  # (the last place it stops — the save is not stopped)
            job.enter("save")
            save_keeping(new, store.registry.root)
            store.drop(ds_id)
        job.enter("open")
        job.result = {"dataset": ds_id, "bars": int(new.info.get("n_bars") or 0)}
        from . import eta
        eta.record("recompute", int(new.info.get("n_bars") or 0), time.time() - job.started, guess["s"])
    from . import eta as _eta
    info = json.loads((store.registry.path(ds_id) / "dataset.json").read_text(encoding="utf-8"))
    guess = _eta.eta("recompute", int(info.get("n_bars") or 0))
    job = compjobs.start("recompute", f"recompute|{ds_id}", RECOMPUTE_STAGES, fn, weights=RECOMPUTE_WEIGHTS, reuse_done=False, root=ds_id, steady=True)
    return {"job_id": job.id, "eta": guess}


DISPFIX_STAGES = [("read", "읽기"), ("recover", "켠 카메라 되찾기"), ("calc", "층 변위 셈"), ("save", "저장"), ("open", "열기")]
DISPFIX_WEIGHTS = [0.1, 0.05, 0.7, 0.13, 0.02]


@app.get("/datasets/{ds_id}/dispfix/plan")
def dispfix_plan(ds_id: str):
    """rc9 A (S8_rc9_걸음0 §A-2 ⑥ ⑦): 층 변위 [다시 셈] — what it would do, before anything starts (U-166 ④): the equipments whose
    displacement table is empty though their layer values are there · how many segments lost their active cameras · a guess of
    the time · `rows`: the data set keeps its DB rows — [받은 행부터 다시 만들기] is the better way then (said)."""
    p = store.registry.path(ds_id)
    if not (p / "dataset.json").exists():
        raise HTTPException(404, f"데이터 세트 {ds_id} 이 없습니다")
    from .store import disp_missing
    miss = disp_missing(p)
    from . import eta
    guess = eta.eta("recompute", max(1, len(miss["eqs"])) * 200)  # (no own record yet: a recompute's pace over the bars it touches)
    return {"n": miss["n"], "of": miss["of"], "eqs": miss["eqs"], "rows": (p / "db_rows.parquet").exists(), "eta": guess}


def _dispfix_record(ds_id: str, job, rep: dict, data) -> None:
    """rc9 A §A-2 ⑤: the report kept in the data set's record of loads (<dataset>/loads.json — '최근 로드' lists it · the DB plans read
    only source 'db'). A failure never fails the job."""
    from datetime import datetime as _dt

    from .jobs import LOADS_KEPT
    try:
        f = store.registry.path(ds_id) / "loads.json"
        old = json.loads(f.read_text(encoding="utf-8")) if f.exists() else []
        rec = {"job_id": job.id, "uploaded_at": _dt.fromtimestamp(job.started).isoformat(timespec="seconds"), "finished_at": _dt.now().isoformat(timespec="seconds"),
               "dataset_id": ds_id, "dataset_name": data.info.get("name"), "source": "dispfix", "site": None, "filter": None,
               "elapsed_s": round(time.time() - job.started, 2), "n_valid_bars": int(data.info.get("n_bars") or 0), "n_equipments": len(rep.get("eqs") or []),
               "warnings": [], "merge": None, "dispfix": rep}  # (the fields the recent-loads list reads)
        f.write_text(json.dumps([*old, rec][-LOADS_KEPT:], ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    except Exception as e:  # noqa: BLE001
        logging.getLogger("r2r.dispfix").warning("받은 기록에 남기지 못함: %s", type(e).__name__)


@app.post("/datasets/{ds_id}/dispfix")
def dispfix_job(ds_id: str):
    """rc9 A: 층 변위 [다시 셈] as a job — the equipments of /dispfix/plan only: their segments' active cameras found again (① the same
    file · ② the same equipment · channels · ③ the layer values) · those segments reckoned again by the engine's own functions ·
    that equipment regrouped · saved keeping (save_keeping — its guard: no equipment's displacement may be lost) · stopped before
    the save only (the data set as it was). The report (job.result): equipments · bars back · segments by way · not found ·
    bars whose status changed · bars graded."""
    from . import compjobs, dispfix
    from .store import disp_missing
    p = store.registry.path(ds_id)
    if not (p / "dataset.json").exists():
        raise HTTPException(404, f"데이터 세트 {ds_id} 이 없습니다")
    eqs = disp_missing(p)["eqs"]
    if not eqs:
        raise HTTPException(409, "셈한 층 변위가 없는 설비가 없음 — 다시 셈할 것이 없습니다")

    def fn(job) -> None:
        job.enter("read")
        v = _view(ds_id)
        with v.lock:
            data = _full(v)
            job.enter("recover")
            job.enter("calc")

            def prog(i, n, label=""):
                job.total, job.n, job.note = n, i, str(label or "")[:60]
            try:
                new, rep = dispfix.recompute(data, store.meta or store.load_meta(), eqs, n_workers=store.settings.n_workers, progress=prog,
                                             cancelled=job.cancel_ev.is_set)
            except InterruptedError:
                raise compjobs.Cancelled() from None
            job.check()  # (the last place it stops — the save is not stopped)
            job.enter("save")
            if new is not data:
                save_keeping(new, store.registry.root)
                store.drop(ds_id)
        job.enter("open")
        logging.getLogger("r2r.dispfix").info("층 변위 다시 셈: %s — %s", ds_id, json.dumps(rep, ensure_ascii=False))
        _dispfix_record(ds_id, job, rep, new if new is not data else data)
        job.result = {"dataset": ds_id, **rep}
    job = compjobs.start("dispfix", f"dispfix|{ds_id}", DISPFIX_STAGES, fn, weights=DISPFIX_WEIGHTS, reuse_done=False, root=ds_id, steady=True)
    return {"job_id": job.id}


ALIGN_STAGES = [("check", "점검"), ("fix", "고침"), ("prep", "미리 셈"), ("done", "끝")]
PLAN_STAGES = [("check", "점검")]


def _align_key(ds_id: str) -> str | None:
    from barshape import dataset
    try:
        d = json.loads((store.registry.path(ds_id) / "dataset.json").read_text(encoding="utf-8"))
        return dataset.engine_key(store.meta or store.load_meta(), d["format"])
    except Exception:  # noqa: BLE001
        return None


REBUILD_GB_PER_M_ROWS = 5.55 / 9.744597  # (S7-186a · 12/12: the big copy aligned — the server, the load's process and the engine's workers together, at most)


def _plan_row(ds_id: str, h: dict) -> dict:
    """One line of the plan (§9-4 ②): what to do · its size · the time it would take (app.eta — '어림' when unrecorded) · room."""
    from . import eta, ops
    d = json.loads((store.registry.path(ds_id) / "dataset.json").read_text(encoding="utf-8"))
    rows = (h.get("dup") or {}).get("rows") or 0
    bars = int((h.get("bars") or {}).get("valid", 0)) + int((h.get("bars") or {}).get("ng", 0))
    fix = eta.eta("rebuild", rows) if h["todo"] == "rebuild" else eta.eta("recompute", bars) if h["todo"] == "recompute" else {"s": 0.0, "basis": "기록", "n": 0}
    from .rolltrend import pool as _pool  # (S7-187 §4: the precompute's time by the workers this PC can give that set — fewer, longer)
    nw = _pool.workers(bars)[0]
    prep = eta.eta("prep_per_worker", max(1, bars // max(1, nw)))
    # (S7-182b §3 · S7-186a §2-4: the rebuild's peak ∝ rows — measured with the server and every process under it: 5.55 GB for
    #  9.74 M rows ≈ 0.57 GB a million, + 30 %; above the free memory (else 60 % of the total) the line cannot start — said with
    #  the GB. The precompute is no reason to refuse: its workers fit the memory left — pool.workers)
    need = round(rows / 1e6 * REBUILD_GB_PER_M_ROWS * 1.3, 1) if h["todo"] == "rebuild" else 0.0
    mem = ops.memory()
    lim = (mem["avail_bytes"] if mem.get("avail_bytes") else (mem.get("total_bytes") or 0) * 0.6) / 1e9
    from . import align as _al  # (read now — health.json's stamp does not follow the roll file)
    return {"id": ds_id, "roll_fixes": _al._roll_fixes(store.registry.path(ds_id)), "workers": nw, "valid": int((h.get("bars") or {}).get("valid", 0)), "ng": int((h.get("bars") or {}).get("ng", 0)), "mem_need_gb": need, "mem_ok": not need or not lim or need <= lim, "name": d.get("name"), "todo": h["todo"], "why": h.get("why", []), "rows": rows, "bars": bars,
            "dup": h.get("dup"), "eta_s": round(fix["s"] + prep["s"], 1), "basis": "어림" if "어림" in (fix["basis"], prep["basis"]) else "기록",
            "room": bool(h.get("room", True)), "ready": h["todo"] == "none" and h.get("prepared", False)}


@app.post("/align/plan")
def align_plan(ids: str = ""):
    """U-204 [모두 이 판에 맞추기] ① · ② (걸음 0-b §9-4 · S7-182a §2): the check of every data set (or of `ids`) as a job — its
    progress · stoppable · then the plan's lines in its result. Starts nothing else."""
    from . import align, compjobs
    want = [x for x in ids.split(",") if x] or [d["id"] for d, _ in _dataset_files()]

    def fn(job) -> None:
        job.enter("check", len(want))
        rows = []
        for i, ds in enumerate(want):
            job.step(i, note=ds)
            h = align.check(store.registry.path(ds), key=_align_key(ds), progress=lambda _i, _n: job.check())  # ([그만두기] within one data set — per equipment)
            rows.append(_plan_row(ds, h))
        job.step(len(want))
        job.result = {"rows": rows}
    job = compjobs.start("align_plan", f"align_plan|{','.join(want)}", PLAN_STAGES, fn, reuse_done=False, steady=True)
    return {"job_id": job.id}


def _align_one(job, row: dict, ds: str) -> None:
    """One data set at a time in ALIGNING (S7-188 §3-7) — its loads · delete · roll saves wait."""
    from .store import ALIGNING
    ALIGNING.add(ds)
    try:
        _align_steps(job, row, ds)
    finally:
        ALIGNING.discard(ds)


def _align_steps(job, row: dict, ds: str) -> None:
    """One data set's four steps (§9-1) — its line in the job's result kept up to date: the step · n / N · passed · left."""
    from . import align, compjobs
    from . import jobs as jobmod
    t0 = time.time()

    def say(step: str, n: int = 0, total: int = 0, note: str = "") -> None:
        row.update(state="running", step=step, n=n, total=total, note=note, elapsed_s=round(time.time() - t0, 1))
        job.check()

    row["eta0"] = row.get("eta_s")  # (the estimate as planned — the report sets it beside the actual)
    say("check")
    h = align.check(store.registry.path(ds), key=_align_key(ds), progress=lambda i, n: say("check", i, n))  # (n / N = equipments · stoppable between them)
    row["before"] = {"bars": h.get("bars"), "dup": h.get("dup")}
    if h["todo"] == "rebuild":
        lj = jobmod.jobs.create([], source="db", rebuild_of=ds, db={"from_align": True})  # (no after-load labels — step ③ below, once)
        jobmod.jobs.start(lj)
        while lj.status not in ("done", "failed", "cancelled"):
            if job.cancel_ev.is_set():
                jobmod.jobs.cancel(lj)
            # (a rebuild reads no DB — the load job's first steps are named for what it does here: S8_9d '고침 · DB 연결')
            say("fix", lj.stage_n, lj.stage_total, "받은 행 읽기" if lj.stage in jobmod.DOWNLOAD_STAGES else dict(lj.stages).get(lj.stage, lj.stage))
            time.sleep(0.5)
        if lj.status != "done":
            if job.cancel_ev.is_set():
                raise compjobs.Cancelled()  # (S7-188 §3-5: [모두 그만두기] during the rebuild — 'stopped', not 'failed')
            raise RuntimeError(lj.error or "다시 만들기를 그만둠")
        row["no_equipment_rows"] = int((lj.db.get("batches") or {}).get("no_equipment_rows") or 0)
    elif h["todo"] == "recompute":
        from barshape import dataset
        say("fix")
        v = _view(ds)
        with v.lock:
            try:
                new = dataset.ingest(_full(v), [], store.meta or store.load_meta(), recompute_all=True, n_workers=store.settings.n_workers,
                                     progress=lambda i, n, label="": say("fix", i, n, str(label)[:40]), cancelled=job.cancel_ev.is_set)
            except InterruptedError:  # (the engine's own stop — the align job's [그만두기])
                raise compjobs.Cancelled() from None
            job.check()
            save_keeping(new, store.registry.root)
            store.drop(ds)
    tp = time.time()
    say("prep", note="요약 표")
    v = store.get(ds)  # (the summary tables — the open's own preparation)
    store.select(v)
    from .eqview import job as l1
    def wait(lab) -> None:
        while lab is not None and lab.status in ("running", "queued"):
            if job.cancel_ev.is_set():
                compjobs.cancel(lab.id, "stopped")
            say("prep", lab.n, lab.total, dict(lab.stages).get(lab.stage, lab.stage))
            time.sleep(0.5)
    l1._start(_l1_labels, _l1_eq_pass, (lambda vv=v: store.select(vv)), None, None, False, True)  # (the labels and the older version's roll files)
    lab = l1._job()
    if lab is not None and getattr(lab, "root", ds) != ds:  # (S7-188 §3-8: another data set's labels (a load's · someone's) — waited for, then ours)
        wait(lab)
        l1._start(_l1_labels, _l1_eq_pass, (lambda vv=v: store.select(vv)), None, None, False, True)
        lab = l1._job()
    wait(lab)
    if lab is not None:
        row["prep_rolls"] = int(lab.total or 0)  # (the rolls the precomputation went through — the report)
    _release_engine_workers()  # (S7-186a: the engine's pool from opening the big set stayed — 2 idle workers 1.3 · 1.6 GB after the end)
    prep_ok = lab is None or lab.status == "done"
    if not prep_ok and job.cancel_ev.is_set():
        raise compjobs.Cancelled()  # (S7-188 §3-5: [모두 그만두기] during it — 'stopped', not 'failed')
    if prep_ok:  # (S7-188 §2-2: the speed recorded only from a precomputation that ended)
        from . import eta
        from .rolltrend import pool as _pool
        _bars = int((h.get("bars") or {}).get("valid", 0)) + int((h.get("bars") or {}).get("ng", 0))
        eta.record("prep_per_worker", max(1, _bars // max(1, _pool.workers(_bars)[0])), time.time() - tp)
    after = align.check(store.registry.path(ds), key=_align_key(ds), again=True)
    after["prepared"] = bool(prep_ok)
    try:
        (store.registry.path(ds) / align.FILE).write_text(json.dumps(after, ensure_ascii=False), encoding="utf-8")  # (written again — the list says 'ready' after the save)
    except OSError:
        pass
    row.update(elapsed_s=round(time.time() - t0, 1), after={"bars": after.get("bars"), "dup": after.get("dup")}, step="done")
    if not prep_ok:  # (S7-188 §2-2: fixed but not prepared — said, the list keeps it as to do)
        # (S7-191 ④ -2: the exception's words go to the log only — the screen says the why in words)
        logging.getLogger("r2r.align").warning("맞추기 %s: 미리 셈이 끝나지 않음(%s) — %s", ds, getattr(lab, "status", ""), getattr(lab, "error", None))
        row.update(state="partial", note="prep", error="")
    elif after.get("todo") != "none":  # (S7-188 §3-4: the check after still finds something — its why)
        row.update(state="partial", note="left", error=" · ".join(after.get("why") or []))
    else:
        row.update(state="done")


def _release_engine_workers() -> None:
    """The engine keeps a worker pool per size once started (barshape.dataset._POOLS — not changed here: the engine's
    fingerprint); after a data set's preparation in the align job its workers held the big set's memory while idle → let go
    (the next use starts them again, ≈ 1 s)."""
    from barshape import dataset as _ds
    with _ds._POOLS_LOCK:
        for ex in list(_ds._POOLS.values()):
            ex.shutdown(wait=False, cancel_futures=True)
        _ds._POOLS.clear()


def _cannot(p: dict) -> str | None:
    """A plan line the run does not start (S7-188 §2-3 · §3-6): its words."""
    if p.get("todo") == "reload":
        return "다시 만들 수 없음 — 받은 행이 없음 · 같은 범위를 새로 받음"
    if p.get("room") is False:
        return "디스크 모자람"
    if p.get("mem_ok") is False:
        return f"메모리 모자람(약 {p.get('mem_need_gb')} GB 필요)"
    return None


ALIGN_HOLD: set[str] = set()


@app.post("/align/job/{job_id}/hold")
def align_hold(job_id: str):
    """§9-4 ③ (S7-184 §2-4): [이것 끝나면 멈춤] — the data set being aligned goes to its end, the next ones are not started
    ([그만두기] stops the one running too, before its save)."""
    from . import compjobs
    if compjobs.get(job_id) is None:
        raise HTTPException(404, "그 일이 없습니다")
    ALIGN_HOLD.add(job_id)
    return {"job_id": job_id, "hold": True}


@app.get("/align/job/{job_id}")
def align_job(job_id: str):
    """The plan's or the run's job with its lines (the public shape + result.rows)."""
    from . import compjobs
    j = compjobs.get(job_id)
    if j is None or j.kind not in ("align", "align_plan"):
        raise HTTPException(404, "그 작업이 없습니다")
    return {**j.public(), "rows": (j.result or {}).get("rows", [])}


@app.post("/align/run")
def align_run(ids: str):
    """U-204 [모두 이 판에 맞추기] ③ (§9-4 · S7-182a §2): the chosen data sets one at a time — each its four steps · its own line
    (step · n / N · passed · left) and the whole · one that fails is said and the next goes on · [그만두기] reaches the step's own
    job · the time left corrected by the first one's actual speed. Nothing starts by itself (this is asked)."""
    from . import compjobs, eta
    want = [x for x in ids.split(",") if x]
    if not want:
        raise HTTPException(422, "ids= 가 비었습니다")
    running = next(iter(compjobs.running("align")), None)
    if running is not None:  # (S7-188 §3-7: one at a time — a second [시작] (another browser) is shown the running one)
        return {"job_id": running.id, "attached": True}
    plan = {}
    for ds in want:
        try:
            h = json.loads((store.registry.path(ds) / "health.json").read_text(encoding="utf-8"))
            plan[ds] = _plan_row(ds, h)
        except (OSError, ValueError, KeyError):
            plan[ds] = {"id": ds, "eta_s": None}

    def fn(job) -> None:
        rows = [{"id": ds, "name": plan[ds].get("name"), "state": "waiting", "step": None, "n": 0, "total": 0, "elapsed_s": 0.0,
                 "eta_s": plan[ds].get("eta_s")} for ds in want]
        job.result = {"rows": rows}
        job.enter("check", len(want))
        first_done = False
        for i, (row, ds) in enumerate(zip(rows, want, strict=True)):
            why = _cannot(plan.get(ds) or {})
            if why:  # (S7-188 §3-6: the server's own guard — the screen's choice is not the only one)
                row.update(state="failed", error=why)
                continue
            if job.id in ALIGN_HOLD:  # ([이것 끝나면 멈춤] — the one running finished; the rest stay as they are)
                for r in rows[i:]:
                    r.update(state="held")
                break
            job.step(i, note=row.get("name") or ds)
            try:
                _align_one(job, row, ds)
            except compjobs.Cancelled:
                row.update(state="stopped")
                raise
            except Exception as e:  # noqa: BLE001 — that one fails, said; the next goes on (S7-181e §2 ③)
                row.update(state="failed", error=str(e)[:200])
                continue
            if not first_done and row.get("eta_s"):
                first_done = True
                rest = [r for r in rows[i + 1:] if r.get("eta_s")]
                for r, e2 in zip(rest, eta.corrected([r["eta_s"] for r in rest], row["eta_s"], row["elapsed_s"]), strict=True):
                    r.update(eta_s=e2, corrected=True)
        job.step(len(want))
    job = compjobs.start("align", f"align|{','.join(want)}", ALIGN_STAGES, fn, reuse_done=False, steady=True)
    return {"job_id": job.id}


@app.get("/datasets/{ds_id}/view_settings", response_model=m.ViewSettings)
def get_view_settings(ds_id: str):
    """Dataset default of the view settings (used by a viewer with no own choice in the URL or browser)."""
    _view(ds_id)
    f = store.registry.path(ds_id) / "view_settings.json"
    if f.exists():  # rc3 files may hold another reference: read as the Datum (models.ViewSettings)
        return m.ViewSettings(**json.loads(f.read_text(encoding="utf-8")))
    return m.ViewSettings()  # file and DB datasets: the standard Datum


@app.put("/datasets/{ds_id}/view_settings", response_model=m.ViewSettings)
def put_view_settings(ds_id: str, body: m.ViewSettings):
    """Only from the explicit [이 설정을 데이터셋 기본값으로 저장] button (changes every viewer's default)."""
    _view(ds_id)
    f = store.registry.path(ds_id) / "view_settings.json"
    f.write_text(body.model_dump_json(indent=1), encoding="utf-8")
    return body


@app.delete("/datasets/{ds_id}")
def delete_dataset(ds_id: str):
    reg = store.registry
    from .store import ALIGNING
    if ds_id in ALIGNING:
        raise HTTPException(409, "이 데이터 세트를 맞추는 중 — 끝난 뒤 지움")
    with store.lock:
        if not (reg.path(ds_id) / "dataset.json").exists():
            raise HTTPException(404, f"unknown dataset {ds_id}")
        from .store import DELETED
        DELETED.add(ds_id)  # (first: a screen still on it no longer writes into its folder)
        for i in range(5):  # (gate u204f: a screen's cache file written while the folder goes → rmtree's OSError · a 500 and a half-deleted
            try:            #  folder; the writers no longer make the folder again, so the next try finds it still or empty)
                reg.path(ds_id).mkdir(exist_ok=True)  # (a try that removed the folder but failed after: the registry still to be written)
                reg.delete(ds_id)
                break
            except OSError:
                if i == 4:
                    DELETED.discard(ds_id)  # (not deleted after all — its screens write again)
                    raise
                time.sleep(0.2)
        store.drop(ds_id)
    return {"deleted": ds_id, "default": store.default()}


@app.post("/datasets/scan", response_model=m.ScanResult)
def scan(force: bool = False):
    t0 = time.perf_counter()
    data = store.scan_raw(force=force)
    return m.ScanResult(n_bars=len(data.bar_features), key=store.key, elapsed_s=round(time.perf_counter() - t0, 3))


# ---------------------------------------------------------------- load jobs

def _safe_rel(name: str) -> str:
    parts = [p for p in PurePosixPath(name.replace("\\", "/")).parts if p not in ("", ".", "..", "/")]
    return "/".join(re.sub(r"[\x00-\x1f]", "_", p) for p in parts) or "upload"


@app.post("/load")
async def load(request: Request):
    """multipart: files (several .zip/.csv; folder drops send relative paths as file names), optional
    fields dataset (target id), new_dataset_name, new_dataset (true = never accumulate), overrides (json), site (rc9 · 8단계 걸음 0
    §2-2: the data's site — its country · time zone written into the data set as a DB load's are; an unknown id: 422)."""
    form = await request.form(max_files=20000, max_fields=1000)
    files: list[UploadFile] = [f for f in form.getlist("files") if hasattr(f, "filename")]
    if not files:
        raise HTTPException(422, "no files")
    fsite = None
    if form.get("site"):  # (the site's screen values only — never its server's)
        from . import db as dbmod
        try:
            s = dbmod.site(str(form.get("site")))
        except HTTPException:
            raise HTTPException(422, f"없는 사이트: {form.get('site')}") from None
        fsite = {"file_site": s.id, "tz": s.tz, "country": s.country}
        tgt = form.get("dataset") or None
        if tgt and str(form.get("new_dataset") or "").lower() not in ("1", "true", "yes"):  # (one data set = one site — 8단계 걸음 0 §4)
            try:
                had = json.loads((store.registry.path(str(tgt)) / "dataset.json").read_text(encoding="utf-8")).get("site")
            except (OSError, ValueError):
                had = None
            if had and had != s.id:
                raise HTTPException(409, "다른 사이트의 자료 — 새 데이터 세트로 받으세요")
    job = jobmod.jobs.create(
        [], dataset_id=(form.get("dataset") or None), new_dataset_name=(form.get("new_dataset_name") or None),
        force_new=str(form.get("new_dataset") or "").lower() in ("1", "true", "yes"),
        overrides=json.loads(form.get("overrides") or "{}"), **({"db": fsite} if fsite else {}))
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
async def load_status(job_id: str, since: int = 0):
    """The job's snapshot (logs after `since`) — the load window asks this when its event stream is cut (S7-31a: the
    window closed the stream on one error and never heard of the job again). async: never waits for a pool thread."""
    return _job(job_id).snapshot(since=max(0, since))


@app.get("/load/{job_id}/events")
async def load_events(job_id: str, request: Request, since: int = 0):
    job = _job(job_id)

    async def gen():
        sent = max(0, since)  # (S7-31a: a stream opened again goes on from the logs the window has)
        while True:
            snap = job.snapshot(since=sent)
            sent = snap["log_count"]
            yield f"data: {json.dumps(snap, ensure_ascii=False, default=str)}\n\n"
            # end on the status that was *sent* (the job may finish between snapshot and this check)
            if snap["status"] in ("done", "failed", "cancelled") or await request.is_disconnected():
                break
            await asyncio.sleep(0.25)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})




@app.get("/loads/running")
async def loads_running():  # (not /loads — that is ① 최근 로드)
    """S7-31a ④ (가): the loads not finished — a page opened again (or reloaded) finds the running load: the status line
    and the load window come back to it (rc3: the page forgot it, and with it the only [취소])."""
    return [{"job_id": j.id, "status": j.status, "stage": j.stage, "source": j.source} for j in list(jobmod.jobs.jobs.values())
            if j.status in ("queued", "running", "cancelling")]


@app.post("/load/{job_id}/abandon")
async def load_abandon(job_id: str):
    """S7-31a ④ (나): give the load up now — ended as cancelled (abandoned), the queue free for a new one, the data sets
    as they were. Answered within 2 s (its own pool)."""
    job = _job(job_id)
    refused = await jobmod.answer_soon(jobmod.jobs.abandon, job)
    return {"job_id": job_id, "status": job.status, **({"not_cancellable": refused} if refused else {})}


@app.post("/load/{job_id}/cancel")
async def load_cancel(job_id: str):  # (S7-31a ②: the cancel never queues behind the pool's threads — the DB-bound sync paths hold them)
    job = _job(job_id)
    # E4: running SQL is stopped at once, the job ends within ABANDON_S. On its own small pool, answered within 2 s
    # whatever the driver does (an interrupt on a DB that does not answer may wait — the flag is set first, it goes on)
    refused = await jobmod.answer_soon(jobmod.jobs.cancel, job)
    return {"job_id": job_id, "status": job.status, **({"not_cancellable": refused, "stage": job.stage} if refused else {})}  # F10 (가)


@app.post("/load/{job_id}/pause")
def load_pause(job_id: str):
    """E5b: a DB load stops at the next page boundary (its connection back in the pool, the pings go on); the pages
    read so far stay in memory. 409 when it is not a running DB load."""
    job = _job(job_id)
    if job.source != "db" or job.status != "running":
        raise HTTPException(409, "일시정지는 진행 중인 DB 로드만 가능합니다")
    job.token.pause()
    job.log("info", "일시정지 — 받던 조각을 끝까지 받고 멈춤(받은 조각은 유지)")
    return {"job_id": job_id, "paused": True}


@app.post("/load/{job_id}/resume")
def load_resume(job_id: str):
    job = _job(job_id)
    if job.token.paused:
        paused = time.time() - (job.token.paused_at or time.time())
        job.token.resume()
        job.log("info", f"재개 — 다음 조각부터 받음 (멈춘 시간 {paused:.0f}초)")
    return {"job_id": job_id, "paused": False}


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


app.include_router(data)


def _data_stamps() -> dict[str, str]:
    """Each dataset's version (the same parts as store.key — id · cache key · updated), short: the 2판 results are stale
    when theirs changes (ARCH_04 6.7)."""
    import hashlib
    out = {}
    for d, _ in _dataset_files():
        if d.get("id"):
            out[str(d["id"])] = hashlib.sha1(f"{d['id']}{d.get('cache_key') or ''}{d.get('updated') or ''}".encode()).hexdigest()[:12]
    return out


def _set_stamps() -> dict[str, str]:
    """The settings each analysis reads (ARCH_04 6.7 ③ — anyone may change them)."""
    from .rolltrend.settings import digest
    d = digest()
    from .eqview import job as l1job
    from . import compare as _cmp
    from . import causeledger
    return {"rolltrend": d, "diagnosis": d, "cause": d, "eqview.map": f"{d}|{l1job.moved()}|{causeledger.version()}", "eqview.ctx": f"{d}|{l1job.moved()}|{causeledger.version()}|{_CAUSE_MADE['n']}",  # (7-나 걸음 1: a new cause verdict — the windows' context asks again)  # (U-175: a new verdict — the maps ask again)  # (7단계 차례 1: L1 rows came — the maps ask again)
            "eqview.quality": "|".join(str(v) for v in _cmp.levels().values())}  # (걸음 4: rc8's two sample levels — the screen's overrides)


app.include_router(qapi.router(_data_stamps, _set_stamps, _BOOT))


@app.middleware("http")
async def stamp_headers(request: Request, call_next):
    """Every answer of a dataset carries its stamp (ARCH_04 6.7 ① — the 2판 adapter reads it): the dataset's version
    and the server's start."""
    resp = await call_next(request)
    ds = request.query_params.get("dataset")
    if ds:
        k = _data_stamps().get(ds)
        if k:
            resp.headers["X-Anda-Data"] = k
    resp.headers["X-Anda-Boot"] = _BOOT
    return resp
app.include_router(dbapi.router)
