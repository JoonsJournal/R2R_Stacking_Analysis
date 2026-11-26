"""log.BarsData rows → RawFile (one per bar), the same form a csv file produces, so segments,
duplicates, indices, rolls and datasets work unchanged (docs/PLAN_v2_db.md 2.4–2.7, D1 §15).

Bars and rolls (부산 measurements, 2026-11-06). FIRST_LAYER has no usable meaning and BAR_NO /
LAYER_NO = 1 do not mark a roll start: none of them is used (FIRST_LAYER is only kept per layer).
  bar  = rows of one (EquipmentName, roll code, BAR_NO) in time order; a gap > roll_gap_minutes_db
         (loader.json, 180) between two rows splits it (the same roll code used again later)
  roll = bars of one (EquipmentName, roll code) in time order; a gap > roll_gap_minutes_db between a
         bar's end and the next bar's start starts a new roll. The roll id ("<code>@<first time>") is
         given by rolls.assign_rolls over the whole dataset, so loading and merging in pieces gives
         the same rolls as one load (bars cut at a load boundary are joined by dbsource.stitch).
Roll codes may repeat on several equipments — the equipment is always part of the key.

Cameras (2.5): a channel exists when its ENABLE is 1 somewhere in the bar or its values are not all
zero; the number of existing channels picks the layout (4 / 5 / 6). An existing channel with
ENABLE = 0 on every row of the bar is off for the bar (left out of the fit); off on some rows only
→ those layers are left out ("계산 불가", src.cam_off_layers).

AB stacking (2.6): AB_STACK_Y ≠ 0 → Y stacking, odd-layer Y += AB_STACK_Y; AB_STACK_X ∉ {0, 1} → X
stacking, values already corrected (AB_STACK_X = 1 means nothing). Odd / even = LAYER_NAME ('true' =
odd = A layer, 'false' = even = B; '' or unreadable → LAYER_NO).
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime

import numpy as np
import pandas as pd

from .. import formats, margin
from . import dummy_guess, timing
from .query import Filter

FMT = "mssql_barsdata_v1"
LAYOUTS = {4, 5, 6}
ODD = {"true", "t", "1", "odd", "y", "yes", "a", "홀", "홀수"}
EVEN = {"false", "f", "0", "even", "n", "no", "b", "짝", "짝수"}


def parse_layer_name(v) -> bool | None:
    """True = odd layer, False = even, None = unreadable (then LAYER_NO decides).
    'A' = odd / 'B' = even (attached site document)."""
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


def gap_minutes() -> float:
    from ..dataset import loader_settings
    return float(loader_settings()["roll_gap_minutes_db"])


def frame(names: list[str], rows, tz: str = "Asia/Seoul") -> pd.DataFrame:
    df = rows.copy() if isinstance(rows, pd.DataFrame) else pd.DataFrame.from_records(rows, columns=names)
    df["time"] = pd.to_datetime(df["time"])
    # Time = site local time; OccurredAtUtc is the DB write time (not UTC) and is not read
    df["time_utc"] = df["time"].dt.tz_localize(tz, ambiguous="NaT", nonexistent="NaT").dt.tz_convert("UTC").dt.tz_localize(None)
    df["roll"] = df["roll"].astype(str).str.strip()
    df["equip_name"] = df["equip_name"].astype(str).str.strip()
    for c in ("bar_no", "layer_no", "total_layer"):
        df[c] = pd.to_numeric(df[c], errors="coerce")
    if "first_layer" in df:
        df["first_layer"] = df["first_layer"].fillna(0).astype(int).astype(bool)
    return df.sort_values(["equip_name", "roll", "bar_no", "time", "index"], kind="stable").reset_index(drop=True)


def bar_pieces(df: pd.DataFrame, gap_min: float) -> pd.Series:
    """Piece number per row within (equipment, roll code, BAR_NO): +1 after a gap > gap_min."""
    gap = df.groupby(["equip_name", "roll", "bar_no"], sort=False)["time"].diff() > pd.Timedelta(minutes=gap_min)
    return gap.groupby([df["equip_name"], df["roll"], df["bar_no"]], sort=False).cumsum()


def roll_pieces(raws: list[formats.RawFile], gap_min: float) -> list[list[formats.RawFile]]:
    """Bars of one (equipment, roll code) in time order, split where bar end → next start > gap_min."""
    out: list[list[formats.RawFile]] = []
    by: dict[tuple, list[formats.RawFile]] = {}
    for r in raws:
        by.setdefault((r.equip, r.roll), []).append(r)
    gap = np.timedelta64(int(gap_min * 60), "s")
    for bars in by.values():
        bars.sort(key=lambda r: (r.time.min(), r.bar_no))
        cur, end = [], None
        for r in bars:
            if cur and r.time.min() - end > gap:
                out.append(cur)
                cur = []
            cur.append(r)
            end = r.time.max() if end is None or not cur[:-1] else max(end, r.time.max())
        out.append(cur)
    return out


def normalize(names: list[str], rows, site_id: str, f: Filter | None = None,
              n_channels: int = 6, in_progress_minutes: float | None = None, tz: str = "Asia/Seoul",
              now: datetime | None = None, gap_min: float | None = None) -> tuple[list[formats.RawFile], dict]:
    """(RawFiles, report). `rows`: tuples in `names` order or a DataFrame with those columns. The
    report counts rolls, bars, head-cut (first bar number > 1) and still-stacking rolls, camera
    layouts and off channels, AB stacking kinds and LAYER_NAME / LAYER_NO disagreements.
    Still stacking = the roll's last layer is newer than now − `in_progress_minutes` (loader.json
    roll_in_progress_minutes, 20; `now` = site wall clock, injectable for tests)."""
    rep: dict = {"rows": len(rows), "rolls": 0, "bars": 0, "head_cut": [], "in_progress": [], "layouts": {},
                 "cam_off_bars": 0, "cam_off_layers": 0, "stacking": {}, "parity_name_unreadable": 0,
                 "parity_name_disagrees": 0, "dropped_outside_period": 0, "dummy_bars": 0, "dummy_rows": 0, "dummy_only": 0,
                 "dummy_varies": 0, "dummy_unknown": 0, "dummy_estimated": 0, "dummy_estimated_rows": 0,
                 "dummy_estimate_unconfirmed": 0}
    if not len(rows):
        return [], rep
    gap_min = gap_minutes() if gap_min is None else gap_min
    df = frame(names, rows, tz)
    rep["additional_datum_read"] = "additional_datum" in df  # (U-133: the column was read — n 0 is then known, not missing)
    df["piece"] = bar_pieces(df, gap_min)
    bars: list[formats.RawFile] = []
    for (equip, roll, bar_no, _), b in df.groupby(["equip_name", "roll", "bar_no", "piece"], sort=False):
        raw = _bar(b, site_id, str(equip), str(roll), int(bar_no), n_channels, rep)
        if raw is not None:
            eq_id = pd.to_numeric(b["equip_id"], errors="coerce").dropna() if "equip_id" in b else pd.Series(dtype=float)
            raw.src["equip_id_db"] = int(eq_id.iloc[0]) if len(eq_id) else None
            bars.append(raw)
    out: list[formats.RawFile] = []
    for piece in roll_pieces(bars, gap_min):
        first = min(r.time.min() for r in piece)
        last = max(r.time.max() for r in piece)
        if f is not None and f.boundary == "roll_complete" and (last < np.datetime64(f.t_from) or first > np.datetime64(f.t_to)):
            rep["dropped_outside_period"] += sum(r.src["rows"] for r in piece)
            continue
        out += piece
        rep["rolls"] += 1
        label = f"{piece[0].equip} {roll_key(piece[0].roll, first)}"
        if min(r.bar_no for r in piece) > 1:
            rep["head_cut"].append(label)
        if timing.in_progress(last, tz, now, in_progress_minutes):
            rep["in_progress"].append(label)
    rep["bars"] = len(out)
    rep["margin"] = None  # 마진율 재현: per segment after the analysis (dataset.margin_summary, the load job)
    return out, rep


def _grade_text(v) -> str:
    """GRADE as text: NULL → "", 1.0 (an int column with NULLs becomes float) → "1"."""
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return ""
    if isinstance(v, (float, np.floating)) and float(v).is_integer():
        return str(int(v))
    return str(v)


# kept per layer (DB values): design margins, grade limits, the site's MARGIN and point margin rates
MARGIN_COLUMNS = ("margin", "w_margin", "l_margin", "grade_a", "grade_b", "grade_c",
                  *[f"{lw}_margin{i}" for i in range(1, 7) for lw in ("l", "w")])
# ours next to them are computed per segment by the analysis (dataset.analyze_segment → layer_disp)


def _bar(b: pd.DataFrame, site_id: str, equip: str, roll: str, bar_no: int, n_ch: int, rep: dict) -> formats.RawFile | None:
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
    # U-133 (review S5-5 · NOTE_1125d §9.1): the bar's dummy layers — n = the largest ADDITIONAL_DATUM of its rows (NULL or
    # no column → 0; the site writes the same n on every row of a bar). Rows LAYER_NO ≤ n are dummies (the site numbers them
    # 1 … n and the product goes on from n + 1): left out of the layer table in every piece, the product renumbered
    # LAYER_NO − n, TOTAL_LAYER − n carried (the site's TOTAL counts the dummies). Odd / even is decided below from the
    # original number (or LAYER_NAME), before the renumbering — so an odd n does not turn it over.
    nd = 0
    est: dummy_guess.Guess | None = None
    layer_no_all = b["layer_no"].to_numpy(dtype=float)
    unknown = False  # (review S5-13 §3 · the user 11/26: 0 = no dummy · n = n · NULL = written before the column — unknown)
    if "additional_datum" in b:
        adv = pd.to_numeric(b["additional_datum"], errors="coerce")
        unknown = not adv.notna().any()  # (every row NULL — computed as n 0, said apart)
        if unknown:  # U-135 (review S5-14a · S5_U135_걸음0): guessed from the FP — taken only when the split closes
            est = dummy_guess.guess(layer_no_all, np.stack([dx, dy], axis=2), en)
            if est.m:
                nd, unknown = est.m, False
                rep["dummy_estimated"] += 1
            elif est.why == "unconfirmed":
                rep["dummy_estimate_unconfirmed"] += 1
        if adv.notna().any() and float(adv.max()) >= 1:
            nd = int(adv.max())
            if adv.dropna().nunique() > 1:  # (none on 11/26 — the largest, said once)
                rep["dummy_varies"] += 1
                warnings.append(f"bar 안에서 ADDITIONAL_DATUM 값이 바뀜 — 가장 큰 값 {nd} 사용")
    dummy = keep & (layer_no <= nd) if nd else np.zeros(n, bool)
    if nd and est is None:
        rep["dummy_bars"] += 1
        rep["dummy_rows"] += int(dummy.sum())
    elif nd:
        rep["dummy_estimated_rows"] += int(dummy.sum())
    keep &= ~dummy
    off_rows = (~en[:, partial]).any(axis=1) if partial.any() else np.zeros(n, bool)
    cam_off_layers = {ch: sorted(int(x) - nd for x in layer_no[~en[:, i] & keep]) for i, ch in enumerate(channels) if partial[i]}
    keep &= ~off_rows
    if off_bar.any():
        rep["cam_off_bars"] += 1
    rep["cam_off_layers"] += int(off_rows.sum())
    if not keep.any():
        if dummy.any():  # (a piece of dummies only — a restart inside the dummies: counted, not a bar)
            rep["dummy_only"] += 1
        return None
    # odd / even: LAYER_NAME first, LAYER_NO when unreadable (the original number — before the dummies' renumbering)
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
        stacking = "Y"  # the engine removes it with the odd column (rc5: FP stored as in the DB)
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
    layer = layer_no[keep].astype(int) - nd
    time = b["time"].to_numpy(dtype="datetime64[us]")[keep]
    # GRADE may be NULL (no point to judge): "" — pandas 3 keeps NaN through astype(str)
    grade = b["grade"].map(_grade_text).to_numpy(dtype=object)[keep] if "grade" in b else None
    fpk = fp[keep]
    total = pd.to_numeric(b["total_layer"], errors="coerce").median()
    extra = {"db_index": b["index"].to_numpy(dtype=np.int64)[keep], "odd": odd[keep].astype(bool)}
    for c in ("time_utc", "first_layer", *MARGIN_COLUMNS):
        if c in b:
            extra[c] = (b[c].to_numpy(dtype="datetime64[us]") if c == "time_utc" else
                        b[c].to_numpy(dtype=bool) if c == "first_layer" else
                        pd.to_numeric(b[c], errors="coerce").to_numpy(float))[keep]
    first_ts = pd.Timestamp(time.min()).to_pydatetime()
    src = {"source": "db", "site": site_id, "layout": layout, "ab_stack": [abx, aby], "stacking": stacking,
           "total_layer": int(total) - nd if pd.notna(total) else None,
           "cam_off": [ch for i, ch in enumerate(channels) if off_bar[i]], "cam_off_layers": cam_off_layers,
           "db_index": [int(b["index"].min()), int(b["index"].max())], "rows": int(n),
           "fp_raw": True}  # rc5: FP as in the DB (no AB_STACK added) + the odd column — the engine corrects
    if unknown:  # (the dummies of this bar are not known — it may carry some as ordinary layers)
        rep["dummy_unknown"] += 1
        src["dummy_unknown"] = True
        if est is not None:  # (why not guessed — the tooltip says it: S5-14b Q2)
            src["dummy_why"] = est.why
    if nd:  # (U-133: what was split off — app/layer_name reads `n` and shows the machine's number = internal + n)
        dt = b["time"].to_numpy(dtype="datetime64[us]")[dummy]
        src["dummy"] = {"n": nd, "total_layer": int(total) if pd.notna(total) else None, "rows": int(dummy.sum()),
                        "t_from": str(dt.min()) if len(dt) else None, "t_to": str(dt.max()) if len(dt) else None}
        if est is not None:  # U-135: guessed, not recorded — said so wherever it is shown
            src["dummy"].update(estimated=True, g_before=round(est.g_before, 1), g_after=round(est.g_after, 1))
    name = f"{site_id}/{equip}/{roll}/Bar{bar_no}@{first_ts:%Y%m%dT%H%M%S}"
    return formats.RawFile(
        name=name, source=f"db:{name}", fmt=FMT, equip=equip, product=product, bar_no=bar_no, file_ts=first_ts,
        encoding="db", time_format="datetime2", row_order="asc", layer=layer, grade=grade, time=time, fp=fpk,
        channels=channels, active=active, content_hash=formats.content_hash(layer, fpk, grade, time),
        warnings=warnings, site=site_id, roll=roll, src=src, extra=extra)
