"""Datasets: normalised segments → per-segment indices → equipment × product grouping (D1 §5–10).

On disk (`data/datasets/{id}/`, replaced atomically):
  dataset.json      name, format, cache key, file list (hash, identity, rows)
  segments.parquet  one row per segment (identity, status NG/valid, flags, times)
  layers.parquet    normalised layer rows (all format channels, LayerGrad, StackTime)
  bar_features.parquet / layer_disp.parquet / epoch_table.parquet   computed (cache)
The computed tables are rebuilt from segments + layers whenever the cache key changes
(engine version/sources, thresholds, loader settings, format YAML, pattern_nominal).
"""

from __future__ import annotations

import gc
import hashlib
import json
import os
import threading
import shutil
import uuid
from concurrent.futures import ProcessPoolExecutor, as_completed
from concurrent.futures.process import BrokenProcessPool
from dataclasses import dataclass, field
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd

from . import __version__, formats, indices, io, pipeline, reference, rolls
from .dedup import ExistingFile
from .nominal import Nominal, resolve
from .segments import Segment

LOADER_SETTINGS_PATH = Path(__file__).with_name("loader.json")
SEG_COLUMNS = ["uid", "label", "status", "equip_id", "product", "bar_id", "file_ts", "seg_no", "n_segments",
               "start_time", "end_time", "source", "content_hash", "identity", "n_layers", "flags",
               "channels", "active_fp", "encoding", "time_format", "roll_db", "src"]
EXTRA_LAYER_COLUMNS = ("db_index", "time_utc", "first_layer", "odd", "margin", "w_margin", "l_margin", "grade_a", "grade_b",
                       "grade_c", *[f"{lw}_margin{i}" for i in range(1, 7) for lw in ("l", "w")])  # DB source only
# computed per segment (layer_disp, D2 2.2): our point rates, MARGIN, GRADE A–D (1–4), outside the box
CALC_COLUMNS = ("margin_calc", "grade_calc", "outside", *[f"{lw}_calc{i}" for i in range(1, 7) for lw in ("l", "w")])
NG_EXCLUDED = "NG 세그먼트: 진단용 지수만 (epoch·풀링·추세·설비 통계 제외)"


@lru_cache(maxsize=1)
def loader_settings() -> dict:
    return json.loads(LOADER_SETTINGS_PATH.read_text(encoding="utf-8"))


def engine_key(meta: io.Meta, fmt: str) -> str:
    h = hashlib.sha256(f"barshape {__version__} {fmt}".encode())
    pkg = Path(__file__).parent
    for src in sorted([*pkg.glob("*.py"), *pkg.glob("*.json"), *(pkg / "formats").glob("*.py"),
                       *(pkg / "formats").glob("*.yaml")]):
        h.update(src.name.encode() + src.read_bytes())
    for name, nom in sorted(meta.nominals.items()):
        h.update(f"{name}:{nom.digest()}".encode())
    for df in (meta.roll_map, meta.maintenance):
        h.update(df.to_csv(index=False).encode())
    return h.hexdigest()[:16]


# ---------------------------------------------------------------- per-segment analysis (worker)

def _iso(t) -> str | None:
    if t is None or (isinstance(t, float) and np.isnan(t)) or pd.isna(t):
        return None
    return pd.Timestamp(t).isoformat()


def segment_row(seg: Segment, raw_meta: dict) -> dict:
    end = seg.time.max().astype("datetime64[us]").item() if seg.time is not None and len(seg.time) else seg.start_time
    return {
        "uid": seg.uid, "label": seg.label, "status": seg.status, "equip_id": seg.equip, "product": seg.product,
        "bar_id": seg.bar_no, "file_ts": seg.file_ts, "seg_no": seg.seg_no, "n_segments": seg.n_segments,
        "start_time": seg.start_time, "end_time": end, "source": seg.source, "content_hash": seg.content_hash,
        "identity": raw_meta["identity"], "n_layers": seg.n_layers, "flags": json.dumps(seg.flags),
        "channels": json.dumps(raw_meta["channels"]), "active_fp": ",".join(raw_meta["active"]),
        "encoding": raw_meta.get("encoding"), "time_format": raw_meta.get("time_format"),
        "roll_db": seg.roll, "src": json.dumps(seg.src) if seg.src else None,
    }


def analyze_segment(seg: Segment, channels: list[str], active: list[str], nom: Nominal) -> tuple[dict, pd.DataFrame | None]:
    """Indices of one segment (NG too, for diagnosis). Returns (feature row, layer_disp frame or None)."""
    flags = dict(seg.flags)
    db = seg.src.get("source") == "db"
    if db:  # camera layout of this bar; the AB stacking as the odd layers' offset (rc5: FP stored as in the DB)
        nom = nom.for_source(seg.src.get("layout"), design_offset=False)
        if seg.src.get("fp_raw"):
            nom = nom.with_ab_stack(seg.src.get("stacking"), seg.src.get("ab_stack"))
        if seg.src.get("cam_off"):
            flags["cam_off"] = seg.src["cam_off"]
        if seg.src.get("cam_off_layers"):
            flags["cam_off_layers"] = seg.src["cam_off_layers"]
    row: dict = {"uid": seg.uid, "nominal": nom.name, "nominal_default": bool(nom.is_default)}
    corners = nom.corner_channels()
    off = [c for c in corners if c not in active]
    extras = [c for c in active if c not in corners and nom.channel_xy(c) is not None]
    no_xy = [c for c in active if c not in corners and nom.channel_xy(c) is None]
    if no_xy:
        flags["active_without_design_xy"] = no_xy
    if off:
        flags["inactive_corner"] = off
    present = [c for c in corners if c in active]
    # files: all four corners are needed (as before); DB: any ≥ 3 points fit (an off corner is estimated)
    enough = not off if not db else len(present) + len(extras) >= 3
    usable = enough and not flags.get("too_short")
    row["usable"] = usable
    if not usable:
        if db and not enough:
            flags["too_few_cameras"] = len(present) + len(extras)
        row["quality"] = json.dumps(flags)
        return row, None
    chans = present + extras
    fp = seg.fp[:, [channels.index(c) for c in chans]]
    P = nom.design_points(chans)
    corner_cols = [present.index(c) if c in present else None for c in corners]
    odd = segment_odd(seg)
    got: dict = {}
    r0, d, oc, params, feats = pipeline.analyze_fp(seg.layer_idx, fp, nom, P=P, corner_cols=corner_cols, odd=odd, out=got)
    row.update(feats)
    row.update({f"r0_{c}": v for c, v in zip(pipeline.CH_NAMES, r0.reshape(-1))})
    if (oc >= 0).any():
        flags["outlier_layers"] = seg.layer_idx[oc >= 0].tolist()
    row["n_outlier_layers"] = int((oc >= 0).sum())
    row["n_missing_layers"] = len(flags.get("missing_layers", []))
    row["quality"] = json.dumps(flags)
    lf = pd.DataFrame(d.reshape(len(seg.layer_idx), 8), columns=pipeline.L_COLUMNS)
    for c in pipeline.LAYER_PARAM_COLUMNS:
        lf[c] = params[c]
    lf.insert(0, "layer_idx", seg.layer_idx.astype(np.int32))
    lf.insert(0, "uid", seg.uid)
    lf["outlier_corner"] = oc.astype(np.int8)
    lf["odd"] = odd
    # the cleaned Datum displacements of every used camera (④ camera table, actual-coordinate 3D)
    for j, c in enumerate(chans):
        lf[f"d_{c}_x"], lf[f"d_{c}_y"] = got["d_all"][:, j, 0], got["d_all"][:, j, 1]
    if seg.grade is not None:
        lf["grade"] = seg.grade
    if db:
        mc = segment_margin(seg, channels, active, odd)
        if mc is not None:
            for k, v in mc["layers"].items():
                lf[k] = v
            row.update(mc["bar"])
            row.update(segment_cause(seg, channels, active, odd, mc, params, nom, chans, P))
    row.update(segment_trend(seg, odd, params, got["d_all"], chans, P, row.pop("_decisive", None)))
    indices.add_event_kinds(row, row.get("_events") or [])  # B8 계단형 · 꺾임형
    if len(chans) >= 5:  # B11 변 휨: 5 · 6 cameras only
        row.update(indices.edge_bow(seg.layer_idx, got["d_all"], P))
    return row, lf


def segment_cause(seg: Segment, channels: list[str], active: list[str], odd: np.ndarray, mc: dict, params: dict,
                  nom: Nominal, chans: list[str], P: np.ndarray) -> dict:
    """The grade-change cause of a DB segment for the bar table (PLAN A3–A5, rc3 ③ 품질 사슬): the same
    barshape.cause.analyze as the ④ panel on the margin's own displacement (FP − the company Datum)."""
    from . import cause, decompose, margin
    x = seg.extra
    n = len(seg.layer_idx)
    col = lambda k: np.asarray(x[k], dtype=float) if k in x else np.full(n, np.nan)  # noqa: E731
    enable = np.tile(np.array([c in active for c in channels]), (n, 1))
    fp = np.asarray(seg.fp, dtype=float)
    dat = margin.datum(fp, odd, seg.layer_idx, enable)
    d = fp - np.where(odd[:, None, None], dat[0][None], dat[1][None])
    lp = np.stack([mc["layers"][f"l_calc{i + 1}"] for i in range(len(channels))], axis=1)
    wp = np.stack([mc["layers"][f"w_calc{i + 1}"] for i in range(len(channels))], axis=1)
    ax, by = decompose.half_extent(P)
    xi = np.array([(P[chans.index(c)] / [ax, by]) if c in chans else [np.nan, np.nan] for c in channels])
    dbg = pd.to_numeric(pd.Series(seg.grade), errors="coerce").to_numpy(float) if seg.grade is not None else None
    try:
        r = cause.analyze(seg.layer_idx, odd, d, lp, wp, col("l_margin"), col("w_margin"), col("grade_a"), col("grade_b"),
                          col("grade_c"), mc["bar"]["margin_variant"] or "Y", params, xi, db_grade=dbg, points=list(channels))
    except Exception:  # noqa: BLE001 — a cause is an explanation; it never fails a load
        return {"margin_cause_status": "error"}
    out = cause.bar_summary(r)
    if r.get("status") == "ok":  # for the trend segments' margin used (%p): the decisive point by channel name
        dec = r["decisive"]
        out["_decisive"] = {"channel": channels[dec["index"]], "axis": "xy".index(dec["axis"]), "design_um": dec["design_um"],
                            "d_um": dec["d_um"], "layer": r["layer"]}
    return out


TREND_SUMMARY_KINDS = ("step", "kink", "spike")


def segment_trend(seg: Segment, odd: np.ndarray, params: dict, d_all: np.ndarray, chans: list[str], P: np.ndarray,
                  decisive: dict | None) -> dict:
    """PLAN T1 · B1 · X4 · X5: the trend segments and events of one segment (barshape.segments_trend) — returned in
    private keys for the dataset tables (bar_segments, bar_events) and as a short summary for the bar table."""
    from . import decompose, segments_trend
    try:
        ax, by = decompose.half_extent(P)
        xi = np.asarray(P, float) / [ax, by]
        dec = None
        if decisive and decisive["channel"] in chans:
            dec = {**decisive, "index": chans.index(decisive["channel"])}
        r = segments_trend.analyze(seg.layer_idx, odd, params, d_all, xi, list(chans), seg.src.get("stacking") if seg.src else None, dec)
    except Exception:  # noqa: BLE001 — an explanation; it never fails a load
        return {"trend_status": "error"}
    ev = r["events"]
    summ = {k: sum(1 for e in ev if e["kind"] == k) for k in TREND_SUMMARY_KINDS}
    return {"trend_status": "ok", "trend_n_segments": sum(1 for x in r["segments"] if x["class"] not in ("flat",)),
            "n_events": sum(summ[k] for k in ("step", "kink")), "trend_events": json.dumps(summ),
            "_segments": r["segments"], "_events": r["events"]}


def mark_reload(data: "Data") -> None:
    """info.needs_reload: DB bars normalised before rc5 (AB-corrected FP, no odd column) — they open with the
    layer numbers' parity but should be loaded again (D1 §15, the rc5 calculation rules)."""
    if data.info.get("source") == "db" and len(data.segments) and "src" in data.segments:
        data.info["needs_reload"] = bool(any(isinstance(x, str) and '"fp_raw": true' not in x for x in data.segments["src"]))


def segment_odd(seg: Segment) -> np.ndarray:
    """The odd layers of a segment: the normalised odd column (DB rc5: LAYER_NAME first, else LAYER_NO),
    else the layer numbers' parity (files; DB datasets loaded before rc5 → 'needs_reload')."""
    o = seg.extra.get("odd")
    if o is None or len(o) != len(seg.layer_idx) or pd.isna(pd.Series(o)).any():
        return np.asarray(seg.layer_idx) % 2 == 1
    return np.asarray(o, dtype=bool)


def segment_margin(seg: Segment, channels: list[str], active: list[str], odd: np.ndarray) -> dict | None:
    """Our margin rates, MARGIN and GRADE of a DB segment (company formula, official N = 20, the odd column),
    next to the DB's (D2 2.2): this segment's rows only (after the restart split and the dropped partly-OFF
    layers), cameras OFF for the bar left out. L / W direction: the bar's stacking, else the variant closer to
    the DB values ('자동 판정'). GRADE A–D (1–4): below C is D even when the rate is negative — 'outside'
    (마진율 < 0) is its own flag. None without the DB margin columns."""
    from . import margin
    x = seg.extra
    n_ch = len(channels)
    if "l_margin" not in x or "w_margin" not in x:
        return None
    col = lambda k: np.asarray(x[k], dtype=float) if k in x else np.full(len(seg.layer_idx), np.nan)  # noqa: E731
    db_l = np.stack([col(f"l_margin{i}") for i in range(1, n_ch + 1)], axis=1)
    db_w = np.stack([col(f"w_margin{i}") for i in range(1, n_ch + 1)], axis=1)
    enable = np.tile(np.array([c in active for c in channels]), (len(seg.layer_idx), 1))
    db_grade = pd.to_numeric(pd.Series(seg.grade), errors="coerce").to_numpy(float) if seg.grade is not None else None
    lim = (col("grade_a"), col("grade_b"), col("grade_c"))
    mc = margin.compare(np.asarray(seg.fp, dtype=float), odd, seg.layer_idx, enable, col("l_margin"), col("w_margin"),
                        seg.src.get("stacking", "none"), db_l, db_w, col("margin"), db_grade, lim)
    layers = {f"{lw}_calc{i + 1}": mc[k][:, i] for i in range(n_ch) for lw, k in (("l", "lp"), ("w", "wp"))}
    layers["margin_calc"] = mc["margin"]
    layers["grade_calc"] = mc.get("grade", np.full(len(seg.layer_idx), np.nan))
    with np.errstate(invalid="ignore"):
        layers["outside"] = np.nanmin(np.where(np.isfinite(np.c_[mc["lp"], mc["wp"]]), np.c_[mc["lp"], mc["wp"]], np.inf), axis=1) < 0
    err = mc["errors"]
    bar = {"margin_variant": mc["variant"], "margin_auto": bool(mc["auto"]), "margin_n_points": int(err.size),
           "margin_err_median": float(np.median(err)) if err.size else np.nan,
           "margin_grade_match": int(mc.get("grade_match", 0)), "margin_n_grade": int(mc.get("n_grade", 0))}
    return {"layers": layers, "bar": bar}


def margin_summary(data: "Data", uids: list[str] | None = None) -> dict | None:
    """마진율 재현 over the DB segments (all, or `uids`): |ours − DB| %p median / p95, MARGIN, GRADE agreement —
    from the stored tables (layer_disp ours, layers the DB's), segment by segment."""
    from . import margin
    ld, lt = data.layer_disp, data.layers
    if ld is None or ld.empty or "l_calc1" not in ld or "l_margin1" not in lt:
        return None
    if uids is not None:
        ld, lt = ld[ld.uid.isin(uids)], lt[lt.uid.isin(uids)]
    m = ld.merge(lt.drop(columns=[c for c in ("grade",) if c in lt]), on=["uid", "layer_idx"], how="inner", suffixes=("", "_db"))
    if m.empty:
        return None
    errs, merr = [], []
    for i in range(1, 7):
        for lw in ("l", "w"):
            a, b = f"{lw}_calc{i}", f"{lw}_margin{i}"
            if a in m and b in m:
                e = (pd.to_numeric(m[a], errors="coerce") - pd.to_numeric(m[b], errors="coerce")).abs().dropna()
                errs.append(e.to_numpy(float))
    if "margin" in m and "margin_calc" in m:
        dm, cm = pd.to_numeric(m["margin"], errors="coerce"), pd.to_numeric(m["margin_calc"], errors="coerce")
        ok = dm.notna() & cm.notna()
        merr.append((cm[ok].round() - dm[ok]).abs().to_numpy(float))
    bf = data.bar_features
    bf = bf[bf.uid.isin(m.uid.unique())] if len(bf) else bf
    gm = int(bf["margin_grade_match"].fillna(0).sum()) if "margin_grade_match" in bf else 0
    ng = int(bf["margin_n_grade"].fillna(0).sum()) if "margin_n_grade" in bf else 0
    out = margin.summary(errs, gm, ng, merr)
    if out is not None and "margin_auto" in bf:
        out["auto_bars"] = int(bf["margin_auto"].fillna(False).astype(bool).sum())
    return out


def default_workers() -> int:
    return max(1, min((os.cpu_count() or 2) // 2, 4))


def _analyze_job(args):
    return analyze_segment(*args)


def analyze_all(jobs: list[tuple], n_workers: int = 0, progress: Callable[[int, int, str], None] | None = None,
                cancelled: Callable[[], bool] | None = None) -> list[tuple[dict, pd.DataFrame | None]]:
    """jobs: (segment, channels, active, nominal). Parallel over processes unless n_workers == 1."""
    n = len(jobs)
    if n_workers <= 0:  # PLAN P7: half the cores, at most 4 — the rest stays with the screens' requests
        n_workers = default_workers()
    out: list = [None] * n
    if n_workers == 1 or n < 8:
        for i, j in enumerate(jobs):
            if cancelled and cancelled():
                raise InterruptedError
            out[i] = analyze_segment(*j)
            if progress:
                progress(i + 1, n, j[0].label)
        return out
    ex = _pool(n_workers)
    try:
        futs = {ex.submit(_analyze_job, j): i for i, j in enumerate(jobs)}
    except BrokenProcessPool:  # a worker died earlier: a fresh pool
        _POOLS.pop(n_workers, None)
        ex = _pool(n_workers)
        futs = {ex.submit(_analyze_job, j): i for i, j in enumerate(jobs)}
    try:
        for done, fut in enumerate(as_completed(futs), 1):
            if cancelled and cancelled():
                raise InterruptedError
            i = futs[fut]
            out[i] = fut.result()
            if progress:
                progress(done, n, jobs[i][0].label)
    except BaseException:
        for f in futs:
            f.cancel()
        if not isinstance(_POOLS.get(n_workers), ProcessPoolExecutor) or any(
                f.exception() is not None and isinstance(f.exception(), BrokenProcessPool) for f in futs if f.done() and not f.cancelled()):
            _POOLS.pop(n_workers, None)
        raise
    return out


# worker pools kept between loads: starting and stopping one cost ≈ 2 s per load (spawn of 8 processes)
_POOLS: dict[int, ProcessPoolExecutor] = {}
_POOLS_LOCK = threading.Lock()


def exit_with_parent(ppid: int) -> None:
    """Pool worker initializer: leave when the process that started the pool is gone — a server that was killed
    must not leave its workers behind (rc4: they piled up over restarts, ~45 MB each)."""
    def watch() -> None:
        import time
        while True:
            time.sleep(2.0)
            if os.getppid() != ppid:
                os._exit(0)
    threading.Thread(target=watch, daemon=True, name="exit-with-parent").start()


def _pool(n_workers: int) -> ProcessPoolExecutor:
    with _POOLS_LOCK:
        ex = _POOLS.get(n_workers)
        if ex is None:
            ex = _POOLS[n_workers] = ProcessPoolExecutor(max_workers=n_workers, initializer=exit_with_parent,
                                                         initargs=(os.getpid(),))
        return ex


# ---------------------------------------------------------------- grouping (equipment × product)

def _positions(bf: pd.DataFrame) -> tuple[pd.Series, pd.Series, pd.Series]:
    """Ordering positions: epoch seconds of segment start / end, or the bar number without times."""
    st = pd.to_datetime(bf["start_time"])
    en = pd.to_datetime(bf["end_time"])
    sec = lambda s: s.map(lambda t: t.timestamp() if pd.notna(t) else np.nan)  # noqa: E731
    pos = sec(st).where(st.notna(), bf["bar_id"].astype(float))
    end = sec(en).where(en.notna(), pos)
    return pos, end, st


def group(bf: pd.DataFrame, meta: io.Meta, equips: list[str] | None = None,
          old_epochs: pd.DataFrame | None = None, overrides: dict | None = None) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Rolls, epochs, R1 placement, layer-count reference for the given equipments (default: all).

    Only valid, usable bars define epochs, R1 and the reference layer count; NG segments are
    labelled (roll, epoch) but never contribute.
    """
    cfg = loader_settings()
    th = indices.thresholds()
    bf = bf.copy()
    bf["pos"], bf["end_pos"], st = _positions(bf)
    bf["pos_sort"] = bf["pos"]
    bf["too_short"] = bf["flags"].map(lambda s: bool(json.loads(s).get("too_short")))
    r0_cols = [f"r0_{c}" for c in pipeline.CH_NAMES]
    for c in r0_cols:
        if c not in bf:
            bf[c] = np.nan
    usable = bf["usable"].fillna(False).astype(bool)
    equips = sorted(bf["equip_id"].unique()) if equips is None else equips
    epoch_rows = [] if old_epochs is None else [r for r in old_epochs.to_dict("records") if r["equip_id"] not in equips]
    bf["epoch_uncertain"] = False
    for col, default in (("roll_id", None), ("roll_estimated", False), ("bar_reset", False), ("roll_manual", ""), ("epoch_id", None),
                         ("ref_layers", np.nan), ("layer_mismatch", False)):
        if col not in bf:
            bf[col] = default
    b_cols = [f"b_rel_{c}" for c in pipeline.CH_NAMES]
    for c in [*b_cols, "b_rel_norm_um"]:
        if c not in bf:
            bf[c] = np.nan
    for eq in equips:
        ge = bf[bf["equip_id"] == eq]
        if ge.empty:
            continue
        time_based = bool(st[ge.index].notna().all())
        tol = cfg["epoch_merge_hours"] * 3600.0 if time_based else float(cfg["epoch_merge_bars"])
        mt = meta.maintenance[meta.maintenance["equip_id"] == eq]
        g_ep = ge.assign(status=np.where(usable[ge.index], ge["status"], "unusable"))
        bounds = reference.equipment_epochs(g_ep, r0_cols, mt, tol, time_based, th["epoch"])
        evid: dict[str, list[str]] = {}
        for product, gp in g_ep.groupby("product"):
            ep_cfg = th["epoch"]
            lab, unc, ev = reference.label_product(gp, bounds, r0_cols, ep_cfg.get("min_side", 3),
                                                   ep_cfg.get("self_jump_um", ep_cfg["jump_um"] / 2),
                                                   ep_cfg.get("min_channels", 2))
            bf.loc[gp.index, "epoch_id"] = [f"{eq}-E{int(i)}" for i in lab]
            bf.loc[gp.index, "epoch_uncertain"] = unc
            evid[str(product)] = ev
        iso = (lambda v: pd.Timestamp(v, unit="s").isoformat()) if time_based else (lambda v: None)  # noqa: E731
        for i, b in enumerate(bounds):
            epoch_rows.append({
                "equip_id": eq, "epoch_id": f"{eq}-E{i + 1}", "bar_after": int(b.get("bar_after", -1)),
                "boundary_time": iso(b["pos"]), "interval_lo": iso(b["lo"]), "interval_hi": iso(b["hi"]),
                "source": b["source"], "confirmed_by_detection": bool(b["confirmed_by_detection"]),
                "detected_in": json.dumps(b["detected_in"]),
                "evidence": json.dumps({p: ev[i] for p, ev in evid.items()}),
                "jump_um": json.dumps([round(v, 2) for v in b.get("jump_um", [])])})
        for product, gp in bf[bf["equip_id"] == eq].groupby("product"):
            r = rolls.assign_rolls(gp, meta.roll_map, cfg, overrides)
            cols = ["roll_id", "roll_estimated", "bar_reset", "roll_manual"]
            bf.loc[gp.index, cols] = r[cols].values
        for (product, ep), gp in bf[bf["equip_id"] == eq].groupby(["product", "epoch_id"]):
            use = gp[(gp["status"] == "valid") & usable[gp.index] & ~gp["epoch_uncertain"].astype(bool)]
            if use.empty:
                continue
            B = use[r0_cols].to_numpy(dtype=float)
            with np.errstate(all="ignore"):  # NaN = corner camera off in a DB bar (all off → NaN reference)
                R1 = np.array([np.nanmedian(col) if np.isfinite(col).any() else np.nan for col in B.T])
            rel = gp[r0_cols].to_numpy(dtype=float) - R1
            bf.loc[gp.index, b_cols] = rel
            bf.loc[gp.index, "b_rel_norm_um"] = np.linalg.norm(rel.reshape(-1, 4, 2), axis=2).mean(axis=1)
        for product, gp in bf[bf["equip_id"] == eq].groupby("product"):
            lc = rolls.layer_consistency(gp.assign(too_short=gp["too_short"] | ~usable[gp.index],
                                                   exclude_ref=gp["epoch_uncertain"].astype(bool)))
            bf.loc[gp.index, ["ref_layers", "layer_mismatch"]] = lc[["ref_layers", "layer_mismatch"]].values
    bf["layer_mismatch"] = bf["layer_mismatch"].fillna(False).astype(bool)
    bf["roll_estimated"] = bf["roll_estimated"].fillna(False).astype(bool)
    bf["bar_reset"] = bf["bar_reset"].fillna(False).astype(bool)
    bf["roll_manual"] = bf["roll_manual"].fillna("").astype(str)
    bf["ng"] = bf["status"] == "ng"
    bf["in_stats"] = (bf["status"] == "valid") & usable
    bf["epoch_uncertain"] = bf["epoch_uncertain"].fillna(False).astype(bool)
    bf["in_pooling"] = bf["in_stats"] & ~bf["layer_mismatch"] & ~bf["epoch_uncertain"]
    nm = bf["n_missing_layers"].fillna(0) if "n_missing_layers" in bf else 0
    no = bf["n_outlier_layers"].fillna(0) if "n_outlier_layers" in bf else 0
    bf["measurement_suspect"] = (nm > 0) | (no > 0)
    for c in ["bar_id", "seg_no", "n_segments", "n_layers"]:
        bf[c] = bf[c].astype(int)
    for c in [*b_cols, "b_rel_norm_um", "ref_layers"]:
        bf[c] = pd.to_numeric(bf[c], errors="coerce")
    for c in indices.UNOBSERVABLE:
        if c in bf:
            bf[c] = bf[c].astype(float)
    bf = bf.infer_objects()
    bf = bf.sort_values(["equip_id", "product", "pos", "seg_no"]).drop(columns=["pos_sort", "too_short", "end_pos"]).reset_index(drop=True)
    et = pd.DataFrame(epoch_rows, columns=["equip_id", "epoch_id", "bar_after", "boundary_time", "interval_lo",
                                           "interval_hi", "source", "confirmed_by_detection", "detected_in",
                                           "evidence", "jump_um"])
    return bf, et.sort_values(["equip_id", "epoch_id"]).reset_index(drop=True)


# ---------------------------------------------------------------- dataset container

@dataclass
class Data:
    """In-memory dataset tables."""
    info: dict
    segments: pd.DataFrame
    layers: pd.DataFrame
    bar_features: pd.DataFrame = field(default_factory=pd.DataFrame)
    layer_disp: pd.DataFrame = field(default_factory=pd.DataFrame)
    epoch_table: pd.DataFrame = field(default_factory=pd.DataFrame)
    rolls_override: dict = field(default_factory=dict)  # rolls_override.json (manual roll corrections)
    db_rows: pd.DataFrame = field(default_factory=pd.DataFrame)  # DB source: the rows the bars were built from (stitch)
    db_rows_file: str | None = None  # rc4: those rows already written (a parquet of _for_parquet) — moved in by save
    # PLAN T1 · B1 (approval 1): the trend segments and events of every bar, stored at load (barshape.segments_trend)
    bar_segments: pd.DataFrame = field(default_factory=pd.DataFrame)
    bar_events: pd.DataFrame = field(default_factory=pd.DataFrame)
    # storage 3 read lazily (load(lazy=True), the server): the PARTED tables stay on disk, read per equipment with
    # read_part(); never saved from this object (save refuses it)
    lazy_path: Path | None = None
    # ingest_stream (rc4 memory): the layer tables already written per equipment there (moved in by save) and the
    # 마진율 재현 summary made on the way (margin_summary needs the layer tables)
    spill_dir: Path | None = None
    spill_margin: dict | None = None

    @property
    def fmt(self) -> str:
        return self.info["format"]

    def existing_files(self) -> list[ExistingFile]:
        return [ExistingFile(f["content_hash"], f["identity"], int(f["n_rows"]), f["source"])
                for f in self.info.get("files", [])]


def empty(name: str, fmt: str, ds_id: str | None = None) -> Data:
    now = datetime.now().isoformat(timespec="seconds")
    info = {"id": ds_id or uuid.uuid4().hex[:10], "name": name, "format": fmt, "created": now, "updated": now,
            "engine_version": __version__, "cache_key": None, "files": []}
    return Data(info, pd.DataFrame(columns=SEG_COLUMNS), pd.DataFrame())


def _layer_rows(seg: Segment, channels: list[str]) -> pd.DataFrame:
    df = pd.DataFrame({"uid": seg.uid, "layer_idx": seg.layer_idx.astype(np.int32)})
    for i, c in enumerate(channels):
        df[f"{c}_x"] = seg.fp[:, i, 0]
        df[f"{c}_y"] = seg.fp[:, i, 1]
    df["grade"] = seg.grade if seg.grade is not None else None
    df["time"] = seg.time if seg.time is not None else pd.NaT
    for k in EXTRA_LAYER_COLUMNS:
        if k in seg.extra:
            df[k] = seg.extra[k]
    return df


def _str_or_none(v) -> str | None:
    return None if v is None or (isinstance(v, float) and np.isnan(v)) or pd.isna(v) else str(v)


def _json_or_empty(v) -> dict:
    return json.loads(v) if isinstance(v, str) and v else {}


def rebuild_segments(data: Data, uids: list[str] | None = None) -> list[tuple[Segment, list[str], list[str]]]:
    """Segments back from the normalised tables (for recompute after an engine/config change)."""
    sg = data.segments if uids is None else data.segments[data.segments["uid"].isin(uids)]
    # one sort and one split into row positions (rc4 P7: a sub-frame and a sort per segment took a third of a
    # company-scale recompute), then array slices per segment
    lt = data.layers.sort_values(["uid", "layer_idx"], kind="stable")
    rows_of = lt.groupby("uid", sort=False).indices if len(lt) else {}
    col = {c: lt[c].to_numpy() for c in lt.columns}
    na = {c: lt[c].isna().to_numpy() for c in ("time", "grade", *EXTRA_LAYER_COLUMNS) if c in lt}
    try:
        times = lt["time"].to_numpy(dtype="datetime64[us]")
    except (TypeError, ValueError):
        times = None
    out = []
    for r in sg.itertuples():
        ch = json.loads(r.channels)
        ix = rows_of[r.uid]
        fp = np.stack([np.column_stack([col[f"{c}_x"][ix], col[f"{c}_y"][ix]]).astype(float) for c in ch], axis=1)
        t = None
        if not na["time"][ix].any():
            t = times[ix] if times is not None else pd.Series(col["time"][ix]).to_numpy(dtype="datetime64[us]")
        grade = np.asarray(col["grade"][ix], dtype=str) if not na["grade"][ix].any() else None
        seg = Segment(uid=r.uid, label=r.label, status=r.status, equip=r.equip_id, product=r.product,
                      bar_no=int(r.bar_id), file_ts=None if pd.isna(r.file_ts) else pd.Timestamp(r.file_ts).to_pydatetime(),
                      seg_no=int(r.seg_no), n_segments=int(r.n_segments), layer_idx=col["layer_idx"][ix],
                      fp=fp, grade=grade, time=t,
                      start_time=None if pd.isna(r.start_time) else pd.Timestamp(r.start_time).to_pydatetime(),
                      source=r.source, content_hash=r.content_hash, flags=json.loads(r.flags),
                      roll=_str_or_none(getattr(r, "roll_db", None)), src=_json_or_empty(getattr(r, "src", None)),
                      extra={k: col[k][ix] for k in EXTRA_LAYER_COLUMNS if k in col and not na[k][ix].all()})
        out.append((seg, ch, r.active_fp.split(",") if r.active_fp else []))
    return out


def ingest(data: Data, raws: list[formats.RawFile], meta: io.Meta, remove_hashes: set | None = None,
           n_workers: int | None = None, progress: Callable | None = None, stage: Callable | None = None,
           cancelled: Callable[[], bool] | None = None, recompute_all: bool = False) -> Data:
    """New Data with `raws` added (split into segments), files in `remove_hashes` removed and only the
    affected equipments regrouped. `stage(name)` marks the grouping step; `progress(i, n, label)` the
    per-segment computation. Raises InterruptedError when `cancelled()` (the input `data` is untouched).
    """
    from . import segments as segmod

    remove_hashes = set(remove_hashes or ())
    spec = formats.formats()[data.fmt]
    policy = spec.get("restart_policy", "last_valid")
    min_layers = int(spec.get("min_segment_layers", 20))
    fallback = spec.get("nominal_fallback", "default")
    new_segs, seg_rows, lay_frames, files = [], [], [], []
    for raw in raws:
        if raw.fmt != data.fmt:
            raise ValueError(f"format mismatch: {raw.fmt} into {data.fmt} dataset")
        ident = "|".join(str(x) for x in raw.identity)
        rm = {"identity": ident, "channels": raw.channels, "active": raw.active, "encoding": raw.encoding,
              "time_format": raw.time_format}
        for seg in segmod.split(raw, policy, min_layers):
            new_segs.append((seg, raw.channels, raw.active))
            seg_rows.append(segment_row(seg, rm))
            lay_frames.append(_layer_rows(seg, raw.channels))
        files.append({"name": raw.name, "source": raw.source, "content_hash": raw.content_hash, "identity": ident,
                      "n_rows": int(len(raw.layer)), "encoding": raw.encoding, "time_format": raw.time_format,
                      "active_fp": raw.active, "warnings": raw.warnings})
    keep = ~data.segments["content_hash"].isin(remove_hashes) if len(data.segments) else pd.Series(dtype=bool)
    old_seg = data.segments[keep] if len(data.segments) else data.segments
    removed_uids = set(data.segments.loc[~keep, "uid"]) if len(data.segments) else set()
    parts = [df for df in (old_seg, pd.DataFrame(seg_rows, columns=SEG_COLUMNS)) if len(df)]
    segs_df = (pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=SEG_COLUMNS)).infer_objects()
    old_lay = data.layers[~data.layers["uid"].isin(removed_uids)] if len(data.layers) else data.layers
    layers = pd.concat([old_lay, *lay_frames], ignore_index=True) if lay_frames else old_lay.reset_index(drop=True)
    info = {**data.info, "files": [f for f in data.info.get("files", []) if f["content_hash"] not in remove_hashes] + files,
            "updated": datetime.now().isoformat(timespec="seconds")}
    new = Data(info, segs_df, layers, rolls_override=dict(data.rolls_override), db_rows=data.db_rows)

    key = engine_key(meta, data.fmt)
    full = recompute_all or data.info.get("cache_key") != key or data.bar_features.empty
    if full:
        jobs_src = rebuild_segments(new) if len(old_seg) else []
        jobs_src = [j for j in jobs_src if j[0].uid not in {s.uid for s, _, _ in new_segs}] + new_segs
    else:
        jobs_src = new_segs
    jobs = [(seg, ch, act, resolve(meta.nominals, seg.product, fallback)) for seg, ch, act in jobs_src]
    results = analyze_all(jobs, loader_settings()["n_workers"] if n_workers is None else n_workers,
                          progress, cancelled)
    rows = [r for r, _ in results]
    segs_new, evs_new = _trend_tables(rows)
    lds = [l for _, l in results if l is not None]
    feat = pd.DataFrame(rows)
    seg_cols = segs_df.set_index("uid")
    feat = seg_cols.loc[feat["uid"]].reset_index().merge(feat, on="uid") if len(feat) else feat
    for c, default in (("shape_label", "unusable"), ("shape_kinds", ""), ("weak_kinds", ""), ("bsi", np.nan),
                       ("n_outlier_layers", 0), ("n_missing_layers", 0)):
        if len(feat) and c not in feat:
            feat[c] = default
    if len(feat):
        unusable = ~feat["usable"].astype(bool)
        feat.loc[unusable, "shape_label"] = "unusable"
        feat.loc[unusable, ["shape_kinds", "weak_kinds"]] = ""
    if stage:
        stage("group")
    if full:
        bf_all, ld_all = feat, (pd.concat(lds, ignore_index=True) if lds else pd.DataFrame())
        new.bar_segments, new.bar_events = segs_new, evs_new
        affected = None
        old_ep = None
    else:
        old_bf = data.bar_features[~data.bar_features["uid"].isin(removed_uids)]
        bf_all = pd.concat([old_bf, feat], ignore_index=True)
        old_ld = data.layer_disp[~data.layer_disp["uid"].isin(removed_uids)] if len(data.layer_disp) else data.layer_disp
        ld_all = pd.concat([old_ld, *lds], ignore_index=True) if lds else old_ld
        done = removed_uids | set(feat["uid"]) if len(feat) else removed_uids
        keep_old = lambda t: t[~t["uid"].isin(done)] if len(t) and "uid" in t else t  # noqa: E731
        def joined(old_t, new_t):  # an empty result (every old row removed, nothing new) is an empty table
            parts = [x for x in (keep_old(old_t), new_t) if len(x)]
            return pd.concat(parts, ignore_index=True) if parts else pd.DataFrame()
        new.bar_segments = joined(data.bar_segments, segs_new)
        new.bar_events = joined(data.bar_events, evs_new)
        touched = set(feat["equip_id"]) if len(feat) else set()
        touched |= set(data.segments.loc[data.segments["uid"].isin(removed_uids), "equip_id"]) if removed_uids else set()
        affected = sorted(touched)
        old_ep = data.epoch_table
    if cancelled and cancelled():
        raise InterruptedError
    if len(bf_all):
        new.bar_features, new.epoch_table = group(bf_all, meta, affected, old_ep, new.rolls_override)
    else:
        new.bar_features, new.epoch_table = bf_all, pd.DataFrame()
    if len(ld_all):
        ids = new.bar_features.set_index("uid")[["equip_id", "bar_id"]]
        ld_all = ld_all.drop(columns=[c for c in ("equip_id", "bar_id") if c in ld_all])
        ld_all = ld_all.join(ids, on="uid")
        front = ["equip_id", "bar_id", "uid"]
        ld_all = ld_all[front + [c for c in ld_all.columns if c not in front]]
    new.layer_disp = ld_all
    new.info["cache_key"] = key
    new.info["engine_version"] = __version__
    new.info["schema_version"] = SCHEMA_VERSION
    # DB bars normalised before rc5 carry AB-corrected FP and no odd column: they open (the layer numbers' parity)
    # but should be loaded again (D1 §15, the rc5 calculation rules)
    mark_reload(new)
    new.info["n_bars"] = int((new.bar_features["status"] == "valid").sum()) if len(new.bar_features) else 0
    if len(new.bar_features) and new.bar_features["start_time"].notna().any():
        st = pd.to_datetime(new.bar_features["start_time"])
        new.info["period"] = [st.min().isoformat(), st.max().isoformat()]
    else:
        new.info["period"] = None
    return new


STREAM_TABLES = ("layers", "layer_disp")


def _margin_errors(ld: pd.DataFrame, lt: pd.DataFrame) -> tuple[list, list, set]:
    """margin_summary's per-layer errors of one piece (|ours − DB| point rates, MARGIN) and the uids it covered."""
    if ld is None or ld.empty or "l_calc1" not in ld or "l_margin1" not in lt:
        return [], [], set()
    m = ld.merge(lt.drop(columns=[c for c in ("grade",) if c in lt]), on=["uid", "layer_idx"], how="inner", suffixes=("", "_db"))
    errs, merr = [], []
    for i in range(1, 7):
        for lw in ("l", "w"):
            a, b = f"{lw}_calc{i}", f"{lw}_margin{i}"
            if a in m and b in m:
                errs.append((pd.to_numeric(m[a], errors="coerce") - pd.to_numeric(m[b], errors="coerce")).abs().dropna().to_numpy(float))
    if "margin" in m and "margin_calc" in m:
        dm, cm = pd.to_numeric(m["margin"], errors="coerce"), pd.to_numeric(m["margin_calc"], errors="coerce")
        ok = dm.notna() & cm.notna()
        merr.append((cm[ok].round() - dm[ok]).abs().to_numpy(float))
    return errs, merr, set(m["uid"].unique())


def _write_piece(df: pd.DataFrame, eq: pd.Series, root: Path, name: str, offset: int) -> None:
    """The rows of one piece written per equipment (each equipment is in one piece only); _row = offset + place."""
    eq = eq.reset_index(drop=True)
    plan = _parquet_plan(df)
    for e, idx in eq.groupby(eq.fillna("\x00"), sort=True).indices.items():
        d = root / PARTS / _part_dir(None if e == "\x00" else e)
        d.mkdir(parents=True, exist_ok=True)
        part = _for_parquet(df.iloc[idx], plan).reset_index(drop=True)
        part[ROW] = (idx + offset).astype(np.int64)
        part.to_parquet(d / f"{name}.parquet", index=False)


def ingest_stream(data: Data, raws: list, meta: io.Meta, spill: Path, n_workers: int | None = None,
                  progress: Callable | None = None, stage: Callable | None = None,
                  cancelled: Callable[[], bool] | None = None, piece_layers: int | None = None) -> Data:
    """ingest() of a new (empty) dataset in equipment pieces (rc4 memory): each piece is split, computed and its
    layer tables (layers, layer_disp) written to `spill`/parts at once — the whole day's layer tables are never in
    memory. `raws` is consumed (its entries set to None as their piece is done). The result carries the parts
    folder (Data.spill_dir) that save() moves in; its bar-level tables are the same as ingest()'s."""
    from . import margin as margin_mod
    from . import segments as segmod

    if len(data.segments) or not data.bar_features.empty:
        raise ValueError("ingest_stream: an empty dataset only")
    spill = Path(spill)
    spec = formats.formats()[data.fmt]
    policy, min_layers = spec.get("restart_policy", "last_valid"), int(spec.get("min_segment_layers", 20))
    fallback = spec.get("nominal_fallback", "default")
    piece_layers = int(piece_layers or loader_settings().get("stream_layers", 200_000))
    nw = loader_settings()["n_workers"] if n_workers is None else n_workers
    # equipment pieces of ≈ piece_layers layers, in the raws' order of first appearance
    by_eq: dict = {}
    for i, r in enumerate(raws):
        by_eq.setdefault(r.equip, []).append(i)
    pieces, cur, n_cur = [], [], 0
    for idx in by_eq.values():
        cur += idx
        n_cur += sum(len(raws[i].layer) for i in idx)
        if n_cur >= piece_layers:
            pieces.append(cur)
            cur, n_cur = [], 0
    if cur:
        pieces.append(cur)
    n_total, n_done = len(raws), 0
    seg_rows, files, rows = [], [], []
    errs, merr, m_uids = [], [], set()
    offset = dict.fromkeys(STREAM_TABLES, 0)
    ld_cols: list[str] | None = None
    for piece in pieces:
        new_segs, lay_frames, p_rows = [], [], []
        for i in piece:
            raw = raws[i]
            if raw.fmt != data.fmt:
                raise ValueError(f"format mismatch: {raw.fmt} into {data.fmt} dataset")
            ident = "|".join(str(x) for x in raw.identity)
            rm = {"identity": ident, "channels": raw.channels, "active": raw.active, "encoding": raw.encoding,
                  "time_format": raw.time_format}
            for seg in segmod.split(raw, policy, min_layers):
                new_segs.append((seg, raw.channels, raw.active))
                p_rows.append(segment_row(seg, rm))
                lay_frames.append(_layer_rows(seg, raw.channels))
            files.append({"name": raw.name, "source": raw.source, "content_hash": raw.content_hash, "identity": ident,
                          "n_rows": int(len(raw.layer)), "encoding": raw.encoding, "time_format": raw.time_format,
                          "active_fp": raw.active, "warnings": raw.warnings})
            raws[i] = None
        del raw
        jobs = [(seg, ch, act, resolve(meta.nominals, seg.product, fallback)) for seg, ch, act in new_segs]
        del new_segs
        base_done = n_done

        def prog(i, n, label, _b=base_done, _n=len(piece)):
            if progress:
                progress(min(n_total, _b + round(i / max(n, 1) * _n)), n_total, label)
        results = analyze_all(jobs, nw, prog, cancelled)
        del jobs
        n_done += len(piece)
        rows += [r for r, _ in results]
        seg_rows += p_rows
        eq_of = {r["uid"]: r["equip_id"] for r in p_rows}
        lt = pd.concat(lay_frames, ignore_index=True) if lay_frames else pd.DataFrame()
        del lay_frames
        lds = [x for _, x in results if x is not None]
        del results
        ld = pd.concat(lds, ignore_index=True) if lds else pd.DataFrame()
        del lds
        a, b, u = _margin_errors(ld, lt)
        errs += a
        merr += b
        m_uids |= u
        for name, df in (("layers", lt), ("layer_disp", ld)):
            if len(df):
                if name == "layer_disp":
                    df = df.drop(columns=[c for c in ("equip_id", "bar_id") if c in df])
                    ld_cols = ld_cols or list(df.columns)
                _write_piece(df, df["uid"].map(eq_of), spill, name, offset[name])
                offset[name] += len(df)
        del lt, ld, df
        gc.collect()  # the piece's frames and segments (cycles included) given back before the next piece
        if cancelled and cancelled():
            raise InterruptedError
    segs_df = pd.DataFrame(seg_rows, columns=SEG_COLUMNS).infer_objects()
    info = {**data.info, "files": files, "updated": datetime.now().isoformat(timespec="seconds")}
    new = Data(info, segs_df, pd.DataFrame(), rolls_override=dict(data.rolls_override), db_rows=data.db_rows)
    segs_new, evs_new = _trend_tables(rows)
    feat = pd.DataFrame(rows)
    feat = segs_df.set_index("uid").loc[feat["uid"]].reset_index().merge(feat, on="uid") if len(feat) else feat
    for c, default in (("shape_label", "unusable"), ("shape_kinds", ""), ("weak_kinds", ""), ("bsi", np.nan),
                       ("n_outlier_layers", 0), ("n_missing_layers", 0)):
        if len(feat) and c not in feat:
            feat[c] = default
    if len(feat):
        unusable = ~feat["usable"].astype(bool)
        feat.loc[unusable, "shape_label"] = "unusable"
        feat.loc[unusable, ["shape_kinds", "weak_kinds"]] = ""
    if stage:
        stage("group")
    new.bar_segments, new.bar_events = segs_new, evs_new
    if len(feat):
        new.bar_features, new.epoch_table = group(feat, meta, None, None, new.rolls_override)
    else:
        new.bar_features, new.epoch_table = feat, pd.DataFrame()
    # layer_disp carries the grouped equip_id · bar_id in front (as ingest): each equipment's part rewritten
    if ld_cols is not None and len(new.bar_features):
        ids = new.bar_features.set_index("uid")[["equip_id", "bar_id"]]
        front = ["equip_id", "bar_id", "uid"]
        for f in sorted((spill / PARTS).glob("*/layer_disp.parquet")):
            p = pd.read_parquet(f).join(ids, on="uid")
            p[front + [c for c in p.columns if c not in front]].to_parquet(f, index=False)
    bf = new.bar_features
    if errs or merr:
        bm = bf[bf.uid.isin(m_uids)] if len(bf) else bf
        gm = int(bm["margin_grade_match"].fillna(0).sum()) if "margin_grade_match" in bm else 0
        ng = int(bm["margin_n_grade"].fillna(0).sum()) if "margin_n_grade" in bm else 0
        mg = margin_mod.summary(errs, gm, ng, merr)
        if mg is not None and "margin_auto" in bm:
            mg["auto_bars"] = int(bm["margin_auto"].fillna(False).astype(bool).sum())
    else:
        mg = None
    new.spill_dir, new.spill_margin = spill, mg
    new.info["cache_key"] = engine_key(meta, data.fmt)
    new.info["engine_version"] = __version__
    new.info["schema_version"] = SCHEMA_VERSION
    mark_reload(new)
    new.info["n_bars"] = int((bf["status"] == "valid").sum()) if len(bf) else 0
    if len(bf) and bf["start_time"].notna().any():
        st = pd.to_datetime(bf["start_time"])
        new.info["period"] = [st.min().isoformat(), st.max().isoformat()]
    else:
        new.info["period"] = None
    return new


SEG_TABLE_JSON = ("cam_vectors", "pattern_top2")
EVT_TABLE_JSON = ("comp_change", "cam_change", "pattern_top2")


def _trend_tables(rows: list[dict]) -> tuple[pd.DataFrame, pd.DataFrame]:
    """bar_segments / bar_events rows from the workers' private keys (popped from the feature rows); nested fields
    as JSON text."""
    segs, evs = [], []
    for r in rows:
        for x in r.pop("_segments", None) or []:
            segs.append({"uid": r["uid"], **{k: (json.dumps(v) if k in SEG_TABLE_JSON else v) for k, v in x.items()}})
        for x in r.pop("_events", None) or []:
            evs.append({"uid": r["uid"], **{k: (json.dumps(v) if k in EVT_TABLE_JSON else v) for k, v in x.items()}})
    return pd.DataFrame(segs), pd.DataFrame(evs)


def regroup(data: Data, meta: io.Meta, overrides: dict, equips: list[str] | None = None) -> Data:
    """New Data with rolls re-assigned under `overrides` (no index recomputation): roll ids, layer-count
    reference, mismatch and pooling flags follow; epochs are recomputed but do not depend on rolls."""
    clean = {k: v for k, v in overrides.items() if v not in (None, [], "")}
    new = Data({**data.info, "updated": datetime.now().isoformat(timespec="seconds")}, data.segments, data.layers,
               data.bar_features, data.layer_disp, data.epoch_table, rolls_override=clean, db_rows=data.db_rows,
               bar_segments=data.bar_segments, bar_events=data.bar_events)
    if len(data.bar_features):
        new.bar_features, new.epoch_table = group(data.bar_features, meta, equips,
                                                  data.epoch_table if equips is not None else None, clean)
    return new


def refresh(data: Data, meta: io.Meta, **kw) -> Data:
    """Recompute indices if the cache key changed (engine / settings / nominal edits)."""
    if data.info.get("cache_key") == engine_key(meta, data.fmt) and not data.bar_features.empty:
        return data
    return ingest(data, [], meta, recompute_all=True, **kw)


# ---------------------------------------------------------------- persistence

ROLLS_OVERRIDE = "rolls_override.json"
TABLES = ("segments", "layers", "bar_features", "layer_disp", "epoch_table", "db_rows", "bar_segments", "bar_events")
# storage 3 (rc4 PLAN P2): the layer-level tables split per equipment, parts/<equipment>/<table>.parquet (a column
# _row keeps their order); the server reads only the equipments it shows. Older datasets are converted once.
STORAGE = 3
PARTED = ("layers", "layer_disp", "bar_segments", "bar_events")
LAZY_SKIP = ("db_rows",)  # the DB rows of a load (stitching the next load): never read by the screens
PARTS = "parts"
ROW = "_row"


def save_info(path: Path, info: dict) -> None:
    """Rewrite only dataset.json (a rename): the tables stay as they are."""
    f = Path(path) / "dataset.json"
    tmp = f.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(info, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    os.replace(tmp, f)


def _write_parts(data: Data, df: pd.DataFrame, tmp: Path, name: str) -> None:
    """One parquet per equipment — each part converted on its own (rc4: never a converted copy of the whole table:
    a company-scale day's layer tables are ≈ 1 GB)."""
    if not len(df):  # no rows: the columns are kept
        out = _for_parquet(df).reset_index(drop=True)
        out[ROW] = np.arange(0, dtype=np.int64)
        (tmp / PARTS / "_empty").mkdir(parents=True, exist_ok=True)
        out.to_parquet(tmp / PARTS / "_empty" / f"{name}.parquet", index=False)
        return
    eq = _equip_of_rows(data, df).reset_index(drop=True)
    plan = _parquet_plan(df)  # the same column types in every part
    for e, idx in eq.groupby(eq.fillna("\x00"), sort=True).indices.items():
        d = tmp / PARTS / _part_dir(None if e == "\x00" else e)
        d.mkdir(parents=True, exist_ok=True)
        part = _for_parquet(df.iloc[idx], plan).reset_index(drop=True)
        part[ROW] = idx.astype(np.int64)  # the row's place in the whole table (as before)
        part.to_parquet(d / f"{name}.parquet", index=False)
        del part


class StorageMismatch(RuntimeError):
    """The tables read back after a conversion differ from the ones written (the dataset is left as it was)."""


def _verify(data: Data, tmp: Path) -> None:
    for name in PARTED:
        df = getattr(data, name)
        if df is None or not len(df.columns):
            continue
        back = _read_parts(tmp, name)
        want = _for_parquet(df).reset_index(drop=True)
        if list(back.columns) != list(want.columns) or len(back) != len(want):
            raise StorageMismatch(f"{name}: {len(back)} rows / {len(back.columns)} columns read back, {len(want)} / {len(want.columns)} written")
        try:
            pd.testing.assert_frame_equal(back, want, check_dtype=False, check_index_type=False)
        except AssertionError as e:
            raise StorageMismatch(f"{name}: {str(e).splitlines()[0]}") from None


def _parquet_plan(df: pd.DataFrame) -> dict[str, str]:
    """How each object column is written (decided on the whole table once): bool · num · time · str."""
    plan = {}
    for c in df.columns:
        if df[c].dtype == object:
            vals = df[c].dropna()
            if len(vals) and not all(isinstance(v, str) for v in vals):
                if all(isinstance(v, (bool, np.bool_)) for v in vals):
                    plan[c] = "bool"
                elif all(isinstance(v, (int, float, np.number)) and not isinstance(v, bool) for v in vals):
                    plan[c] = "num"
                elif all(isinstance(v, (datetime, pd.Timestamp)) for v in vals):
                    plan[c] = "time"
                else:
                    plan[c] = "str"
    return plan


def _for_parquet(df: pd.DataFrame, plan: dict[str, str] | None = None) -> pd.DataFrame:
    plan = _parquet_plan(df) if plan is None else plan
    df = df.copy()
    for c, k in plan.items():
        if k == "bool":
            df[c] = df[c].astype("boolean")
        elif k == "num":
            df[c] = pd.to_numeric(df[c], errors="coerce")
        elif k == "time":
            df[c] = pd.to_datetime(df[c])
        else:
            df[c] = df[c].map(lambda v: None if v is None else str(v))
    return df


KEEP_FILES = ("loads.json",)  # app.jobs.record_load: the dataset's load history (① 최근 로드)
SCHEMA_VERSION = 3  # 3 = rc5: DB FP as stored in the DB + the odd column, Datum N = 20 indices; 2 = v0.5; 1 = before


def save(data: Data, root: Path, verify: bool = False) -> Path:
    """Write atomically: a temp dir next to the target, then swap. Always storage 3 (the layer-level tables per
    equipment). verify=True (the conversion of an older dataset): read the written tables back and compare them
    with `data` before the swap — on a difference the temp dir is removed and the dataset stays as it was."""
    if data.lazy_path is not None:
        raise ValueError("a lazily read dataset (its layer tables on disk) cannot be saved — load it in full")
    root = Path(root)
    root.mkdir(parents=True, exist_ok=True)
    target = root / data.info["id"]
    tmp = root / f".{data.info['id']}.tmp-{uuid.uuid4().hex[:6]}"
    tmp.mkdir()
    data.info["storage"] = STORAGE
    try:
        spilled = ()
        if data.spill_dir is not None and (Path(data.spill_dir) / PARTS).exists():
            shutil.move(str(Path(data.spill_dir) / PARTS), tmp / PARTS)
            spilled = STREAM_TABLES
        if data.db_rows_file and Path(data.db_rows_file).exists():
            spilled = (*spilled, "db_rows")  # the file written after the normalisation is the table (moved in below)
        for name in TABLES:
            df = getattr(data, name)
            if name in spilled or df is None or not len(df.columns):
                continue
            if name in PARTED:
                _write_parts(data, df, tmp, name)
            else:
                _for_parquet(df).to_parquet(tmp / f"{name}.parquet", index=False)
        if data.db_rows_file and Path(data.db_rows_file).exists():
            shutil.move(data.db_rows_file, tmp / "db_rows.parquet")  # written once after the normalisation (rc4)
            data.db_rows_file = None
        if verify:
            _verify(data, tmp)
    except Exception:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    (tmp / "dataset.json").write_text(json.dumps(data.info, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    if data.rolls_override:
        (tmp / ROLLS_OVERRIDE).write_text(json.dumps(data.rolls_override, ensure_ascii=False, indent=1), encoding="utf-8")
    old = None
    if target.exists():
        for name in KEEP_FILES:  # written by others (the load history): carried into the new folder
            if (target / name).exists() and not (tmp / name).exists():
                shutil.copy2(target / name, tmp / name)
        old = root / f".{data.info['id']}.old-{uuid.uuid4().hex[:6]}"
        target.rename(old)
    tmp.rename(target)
    if old is not None:
        shutil.rmtree(old, ignore_errors=True)
    return target


def load(path: Path, lazy: bool = False) -> Data:
    """The dataset at path. Storage 3 (PLAN P2): the layer-level tables are read from every equipment's part (in
    their saved order) — or, lazy=True, left on disk for read_part (the server keeps only what it shows)."""
    path = Path(path)
    info = json.loads((path / "dataset.json").read_text(encoding="utf-8"))
    parted = info.get("storage") == STORAGE
    tabs = {}
    for name in TABLES:
        if parted and name in PARTED:
            tabs[name] = pd.DataFrame() if lazy else _read_parts(path, name)
            continue
        if parted and lazy and name in LAZY_SKIP:
            tabs[name] = pd.DataFrame()
            continue
        f = path / f"{name}.parquet"
        tabs[name] = pd.read_parquet(f) if f.exists() else pd.DataFrame(columns=SEG_COLUMNS if name == "segments" else None)
    ro = path / ROLLS_OVERRIDE
    return Data(info, **tabs, rolls_override=json.loads(ro.read_text(encoding="utf-8")) if ro.exists() else {},
                lazy_path=path if parted and lazy else None)


def _read_parts(path: Path, name: str) -> pd.DataFrame:
    fs = sorted((path / PARTS).glob(f"*/{name}.parquet"))
    if not fs:
        return pd.DataFrame()
    df = pd.concat([pd.read_parquet(f) for f in fs], ignore_index=True)
    if ROW in df:
        df = df.sort_values(ROW, kind="stable").drop(columns=[ROW]).reset_index(drop=True)
    return df


def read_part(path: Path, equip: str, name: str) -> pd.DataFrame:
    """One equipment's rows of a layer-level table (storage 3), in their saved order (empty if none)."""
    f = Path(path) / PARTS / _part_dir(equip) / f"{name}.parquet"
    if not f.exists():
        return pd.DataFrame()
    df = pd.read_parquet(f)
    return df.drop(columns=[ROW]).reset_index(drop=True) if ROW in df else df


def _part_dir(equip) -> str:
    """A folder name for an equipment id (anything but letters, digits, - and _ escaped)."""
    s = str(equip) if equip is not None and equip == equip else "_none"
    return "".join(c if c.isalnum() or c in "-_" else f"%{ord(c):02X}" for c in s)


def _equip_of_rows(data: Data, df: pd.DataFrame) -> pd.Series:
    """The equipment of every row of a layer-level table: its equip_id, else by its uid (segments)."""
    if "equip_id" in df:
        return df["equip_id"]
    if "uid" in df and len(data.segments):
        return df["uid"].map(dict(zip(data.segments["uid"], data.segments["equip_id"])))
    return pd.Series([None] * len(df), index=df.index)


class Registry:
    """All datasets under one root. "active" in registry.json = the first-visit default (the dataset loaded
    last); which dataset a screen shows is each viewer's own choice."""

    def __init__(self, root: Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.file = self.root / "registry.json"

    def _read(self) -> dict:
        return json.loads(self.file.read_text(encoding="utf-8")) if self.file.exists() else {"active": None}

    def _write(self, d: dict) -> None:
        tmp = self.file.with_suffix(".tmp")
        tmp.write_text(json.dumps(d, indent=1), encoding="utf-8")
        os.replace(tmp, self.file)

    def list(self) -> list[dict]:
        out = []
        for p in sorted(self.root.iterdir()):
            if p.is_dir() and not p.name.startswith(".") and (p / "dataset.json").exists():
                out.append(json.loads((p / "dataset.json").read_text(encoding="utf-8")))
        return out

    @property
    def active(self) -> str | None:
        a = self._read().get("active")
        return a if a and (self.root / a / "dataset.json").exists() else None

    def activate(self, ds_id: str) -> None:
        if not (self.root / ds_id / "dataset.json").exists():
            raise KeyError(ds_id)
        reg = self._read()
        history = [h for h in reg.get("history", []) if h != ds_id][-19:] + [ds_id]  # earlier defaults, newest last
        self._write({**reg, "active": ds_id, "history": history})

    def path(self, ds_id: str) -> Path:
        return self.root / ds_id

    def delete(self, ds_id: str) -> None:
        p = self.root / ds_id
        if not p.exists():
            raise KeyError(ds_id)
        shutil.rmtree(p)
        reg = self._read()
        history = [h for h in reg.get("history", []) if h != ds_id and (self.root / h / "dataset.json").exists()]
        if reg.get("active") == ds_id:
            # the default goes back to the previous default, else to the dataset loaded / changed last
            def last(d: dict) -> tuple[str, str]:  # latest upload first, then the last change
                ups = d.get("uploads") or []
                return max([u.get("at") or "" for u in ups], default=""), d.get("updated") or d.get("created") or ""
            rest = sorted(self.list(), key=last)
            active = history[-1] if history else rest[-1]["id"] if rest else None
            reg = {**reg, "active": active}
        self._write({**reg, "history": history})

    def hashes_elsewhere(self, exclude: str | None) -> dict[str, list[str]]:
        out: dict[str, list[str]] = {}
        for d in self.list():
            if d["id"] == exclude:
                continue
            for f in d.get("files", []):
                out.setdefault(f["content_hash"], []).append(d["name"])
        return out
