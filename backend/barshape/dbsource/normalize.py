"""log.BarsData rows → RawFile (one per roll instance × BAR_NO), the same form a csv file produces,
so segments, duplicates, indices, rolls and datasets work unchanged (docs/PLAN_v2_db.md 2.4–2.7).

Roll instance = (equipment, Roll) rows split at FIRST_LAYER = 1 (Roll values may repeat over time);
roll id = "<Roll>@<first time YYYYMMDDTHHMM>". Rows before the first FIRST_LAYER of a pair are an
instance marked head_cut. With the boundary "roll complete" only instances that touch the period
are kept.

Cameras (2.5): a channel exists when its ENABLE is 1 somewhere in the bar or its values are not all
zero; the number of existing channels picks the layout (4 / 5 / 6). An existing channel with
ENABLE = 0 on every row of the bar is off for the bar (left out of the fit); off on some rows only
→ those layers are left out ("계산 불가", src.cam_off_layers) — per-layer refitting is "가능하면".

AB stacking (2.6): AB_STACK_Y ≠ 0 → Y stacking, odd-layer Y += AB_STACK_Y; AB_STACK_X ∉ {0, 1} → X
stacking, values already corrected. Values are corrected here, so the engine subtracts no design
offset for this format. Odd / even = LAYER_NAME ('true' = odd; lenient spellings), else LAYER_NO.
Layers keep GRADE, MARGIN, W_MARGIN, L_MARGIN only (D0 decision 8); MARGIN1~6 are not read.
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime

import numpy as np
import pandas as pd

from .. import formats
from .query import Filter

FMT = "mssql_barsdata_v1"
LAYOUTS = {4, 5, 6}
ODD = {"true", "t", "1", "odd", "y", "yes", "a", "홀", "홀수"}
EVEN = {"false", "f", "0", "even", "n", "no", "b", "짝", "짝수"}


def parse_layer_name(v) -> bool | None:
    """True = odd layer, False = even, None = unreadable (then LAYER_NO decides).
    'A' = odd / 'B' = even (attached company document)."""
    if v is None:
        return None
    if isinstance(v, (bool, np.bool_)):
        return bool(v)
    if isinstance(v, (int, float, np.number)) and not (isinstance(v, float) and np.isnan(v)):
        return {1: True, 0: False}.get(int(v))
    s = str(v).strip().lower()
    return True if s in ODD else False if s in EVEN else None


def roll_key(roll: str, first: datetime) -> str:
    return f"{roll}@{pd.Timestamp(first):%Y%m%dT%H%M}"


def frame(names: list[str], rows: list[tuple], tz: str = "Asia/Seoul") -> pd.DataFrame:
    df = pd.DataFrame.from_records(rows, columns=names)
    df["time"] = pd.to_datetime(df["time"])
    # Time = site local time; OccurredAtUtc is the DB write time (not UTC) and is not read
    df["time_utc"] = df["time"].dt.tz_localize(tz, ambiguous="NaT", nonexistent="NaT").dt.tz_convert("UTC").dt.tz_localize(None)
    df["roll"] = df["roll"].astype(str).str.strip()
    for c in ("bar_no", "layer_no", "total_layer"):
        df[c] = pd.to_numeric(df[c], errors="coerce")
    df["first_layer"] = df["first_layer"].fillna(0).astype(int).astype(bool)
    return df.sort_values(["equip_id", "roll", "time", "index"], kind="stable").reset_index(drop=True)


def instances(df: pd.DataFrame) -> pd.Series:
    """Roll instance number per row within (equipment, Roll): +1 at every FIRST_LAYER row."""
    return df.groupby(["equip_id", "roll"], sort=False)["first_layer"].cumsum()


def normalize(names: list[str], rows: list[tuple], site_id: str, f: Filter | None = None,
              n_channels: int = 6, in_progress_minutes: float | None = None, tz: str = "Asia/Seoul") -> tuple[list[formats.RawFile], dict]:
    """(RawFiles, report). The report counts rolls, bars, head-cut and still-stacking rolls, camera
    layouts and off channels, AB stacking kinds and LAYER_NAME / LAYER_NO disagreements.
    A roll is still stacking when its last bar is below TOTAL_LAYER and its last row is within
    `in_progress_minutes` (loader.json roll_in_progress_minutes, 30) of the newest row read."""
    if in_progress_minutes is None:
        from ..dataset import loader_settings
        in_progress_minutes = float(loader_settings().get("roll_in_progress_minutes", 30))
    rep: dict = {"rows": len(rows), "rolls": 0, "bars": 0, "head_cut": [], "in_progress": [], "layouts": {},
                 "cam_off_bars": 0, "cam_off_layers": 0, "stacking": {}, "parity_name_unreadable": 0,
                 "parity_name_disagrees": 0, "dropped_outside_period": 0}
    if not rows:
        return [], rep
    df = frame(names, rows, tz)
    df["inst"] = instances(df)
    out: list[formats.RawFile] = []
    t_max = df["time"].max()
    for (eq_id, roll, inst), g in df.groupby(["equip_id", "roll", "inst"], sort=False):
        first = g["time"].min()
        last = g["time"].max()
        if f is not None and f.boundary == "roll_complete" and (last < f.t_from or first > f.t_to):
            rep["dropped_outside_period"] += len(g)
            continue
        key = roll_key(roll, first)
        head_cut = inst == 0 or not bool(g["first_layer"].any())
        equip = str(g["equip_name"].iloc[0])
        bars_here = []
        for bar_no, b in g.groupby("bar_no", sort=True):
            raw = _bar(b, site_id, equip, key, int(bar_no), n_channels, rep)
            if raw is not None:
                raw.src.update({"roll_head_cut": bool(head_cut), "equip_id_db": int(eq_id) if pd.notna(eq_id) else None})
                out.append(raw)
                bars_here.append(raw)
        if not bars_here:
            continue
        rep["rolls"] += 1
        if head_cut:
            rep["head_cut"].append(f"{equip} {key}")
        lastbar = max(bars_here, key=lambda r: r.bar_no)
        total = lastbar.src.get("total_layer")
        if total and int(lastbar.layer.max()) < int(total) and last >= t_max - pd.Timedelta(minutes=in_progress_minutes):
            rep["in_progress"].append(f"{equip} {key}")
            for r in bars_here:
                r.src["roll_in_progress"] = True
    rep["bars"] = len(out)
    return out, rep


def _bar(b: pd.DataFrame, site_id: str, equip: str, key: str, bar_no: int, n_ch: int, rep: dict) -> formats.RawFile | None:
    b = b.sort_values(["time", "index"], kind="stable")
    n = len(b)
    dx = np.stack([pd.to_numeric(b[f"fp{i}_dx"], errors="coerce").to_numpy(float) for i in range(1, n_ch + 1)], axis=1)
    dy = np.stack([pd.to_numeric(b[f"fp{i}_dy"], errors="coerce").to_numpy(float) for i in range(1, n_ch + 1)], axis=1)
    en = np.stack([pd.to_numeric(b[f"fp{i}_enable"], errors="coerce").fillna(0).to_numpy(float) > 0
                   for i in range(1, n_ch + 1)], axis=1)
    fp = np.nan_to_num(np.stack([dx, dy], axis=2))  # (n, ch, 2)
    exists = en.any(axis=0) | (fp != 0).any(axis=(0, 2))
    off_bar = exists & ~en.any(axis=0)
    partial = exists & en.any(axis=0) & ~en.all(axis=0)
    layout = int(exists.sum())
    rep["layouts"][layout] = rep["layouts"].get(layout, 0) + 1
    channels = [f"FP{i}" for i in range(1, n_ch + 1)]
    warnings = []
    if layout not in LAYOUTS:
        warnings.append(f"카메라 {layout}대 — 배치 4·5·6 이 아님")
    layer_no = b["layer_no"].to_numpy(dtype=float)
    keep = np.isfinite(layer_no)
    off_rows = (~en[:, partial]).any(axis=1) if partial.any() else np.zeros(n, bool)
    cam_off_layers = {ch: sorted(int(x) for x in layer_no[~en[:, i] & keep]) for i, ch in enumerate(channels) if partial[i]}
    keep &= ~off_rows
    if off_bar.any():
        rep["cam_off_bars"] += 1
    rep["cam_off_layers"] += int(off_rows.sum())
    if not keep.any():
        return None
    # odd / even: LAYER_NAME first, LAYER_NO when unreadable
    names = [parse_layer_name(v) for v in b["layer_name"]] if "layer_name" in b else [None] * n
    by_no = (layer_no % 2 == 1)
    unread = np.array([x is None for x in names])
    odd = np.where(unread, by_no, np.array([bool(x) if x is not None else False for x in names]))
    rep["parity_name_unreadable"] += int(unread.sum())
    rep["parity_name_disagrees"] += int(((odd != by_no) & ~unread & keep).sum())
    abx = float(pd.to_numeric(b["ab_stack_x"], errors="coerce").median()) if "ab_stack_x" in b else 0.0
    aby = float(pd.to_numeric(b["ab_stack_y"], errors="coerce").median()) if "ab_stack_y" in b else 0.0
    abx, aby = (0.0 if np.isnan(abx) else abx), (0.0 if np.isnan(aby) else aby)
    if aby != 0:
        stacking = "Y"
        fp[odd, :, 1] += aby
    elif abx not in (0.0, 1.0):
        stacking = "X"  # DB values already corrected
    else:
        stacking = "none"
    rep["stacking"][stacking] = rep["stacking"].get(stacking, 0) + 1
    varies = {c: int(pd.to_numeric(b[c], errors="coerce").nunique()) for c in ("ab_stack_x", "ab_stack_y") if c in b}
    if any(v > 1 for v in varies.values()):
        warnings.append(f"bar 안에서 AB_STACK 값이 바뀜 {varies} — 중앙값 사용")
    active = [ch for i, ch in enumerate(channels) if exists[i] and not off_bar[i]]
    models = Counter(str(m) for m in b["model"])
    product = models.most_common(1)[0][0]
    if len(models) > 1:
        warnings.append(f"bar 안에 모델 {len(models)}종 — {product} 사용")
    layer = layer_no[keep].astype(int)
    time = b["time"].to_numpy(dtype="datetime64[us]")[keep]
    grade = b["grade"].astype(str).to_numpy()[keep] if "grade" in b else None
    fpk = fp[keep]
    total = pd.to_numeric(b["total_layer"], errors="coerce").median()
    extra = {"db_index": b["index"].to_numpy(dtype=np.int64)[keep]}
    for c in ("time_utc", "margin", "w_margin", "l_margin"):
        if c in b:
            extra[c] = (b[c].to_numpy(dtype="datetime64[us]") if c == "time_utc" else
                        pd.to_numeric(b[c], errors="coerce").to_numpy(float))[keep]
    first_ts = pd.Timestamp(time.min()).to_pydatetime()
    src = {"source": "db", "site": site_id, "layout": layout, "ab_stack": [abx, aby], "stacking": stacking,
           "total_layer": int(total) if pd.notna(total) else None, "first_layer_seen": bool(b["first_layer"].any()),
           "cam_off": [ch for i, ch in enumerate(channels) if off_bar[i]], "cam_off_layers": cam_off_layers,
           "db_index": [int(b["index"].min()), int(b["index"].max())], "rows": int(n)}
    name = f"{site_id}/{equip}/{key}/Bar{bar_no}"
    return formats.RawFile(
        name=name, source=f"db:{name}", fmt=FMT, equip=equip, product=product, bar_no=bar_no, file_ts=first_ts,
        encoding="db", time_format="datetime2", row_order="asc", layer=layer, grade=grade, time=time, fp=fpk,
        channels=channels, active=active, content_hash=formats.content_hash(layer, fpk, grade, time),
        warnings=warnings, site=site_id, roll=key, src=src, extra=extra)
