"""적층 시간 (U-130 · 5단계 차례 7 걸음 1 — S5_차례7_걸음0 §2): per bar its stacking cycle, its pauses and its late layers,
from the layer table's times — product layers only (NOTE_1125d §9.2: the dummy layers are not in the layer table; their
time is the dummy rows' — U-136). Not new storage and not the analysis core (barshape 0 lines): read when asked, kept
in memory per question.

The rules (the user's — U-130; the same as docs/v070_review/tools/field_time_check.py, the gate's separate count):
  interval  = the time from the layer before (seconds; the site's clock is 1-second — so the median is not the cycle)
  late      = interval ≥ AFTER_K × the bar's median interval
  pause     = interval ≥ PAUSE_K × the median and ≥ PAUSE_MIN_S seconds
  cycle     = the mean interval of the layers that are not late (and > 0) — seconds per layer
A data set loaded from files has no layer times: no rows (the screens say so)."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

PAUSE_K = 5.0
PAUSE_MIN_S = 30.0
AFTER_K = 3.0


def _files(ds: Path, equips: set[str] | None) -> list[Path]:
    parts = sorted((ds / "parts").glob("*/layers.parquet"))
    if parts:
        return [f for f in parts if equips is None or f.parent.name in equips]
    f = ds / "layers.parquet"
    return [f] if f.exists() else []


def layer_times(ds: Path, uids: list[str], equips: set[str] | None = None) -> pd.DataFrame:
    """uid · layer_idx · t (Timestamp) of these bars, layer order — only the three columns, only their rows."""
    import pyarrow.parquet as pq
    want = list(dict.fromkeys(uids))
    out = []
    for f in _files(ds, equips):
        try:
            if "time" not in pq.read_schema(f).names:
                continue
            t = pq.read_table(f, columns=["uid", "layer_idx", "time"], filters=[("uid", "in", want)]).to_pandas()
        except Exception:  # noqa: BLE001 — a file that cannot be read gives no rows (the load says so itself)
            continue
        if len(t):
            out.append(t)
    if not out:
        return pd.DataFrame(columns=["uid", "layer_idx", "t"])
    d = pd.concat(out, ignore_index=True)
    d["t"] = pd.to_datetime(d["time"], errors="coerce")
    return d.dropna(subset=["t"]).drop(columns=["time"]).sort_values(["uid", "layer_idx"], kind="stable").reset_index(drop=True)


def _marked(d: pd.DataFrame) -> pd.DataFrame:
    d = d.copy()
    d["dt"] = d.groupby("uid", sort=False)["t"].diff().dt.total_seconds()
    med = d.groupby("uid", sort=False)["dt"].transform("median")
    d["ratio"] = d["dt"] / med.where(med > 0)
    d["pause"] = (d["ratio"] >= PAUSE_K) & (d["dt"] >= PAUSE_MIN_S)
    d["late"] = d["ratio"] >= AFTER_K
    return d


def bar_rows(d: pd.DataFrame) -> pd.DataFrame:
    """Per bar: cycle_s · median_s · n_intervals · pauses · longest_pause_s · late — from layer_times(); late_at: its late
    layers as "layer:dt:ratio:pause" (a pause is late too) — the layer axis' marks and tooltips (걸음 2)."""
    if d.empty:
        return pd.DataFrame(columns=["uid", "cycle_s", "median_s", "n_intervals", "pauses", "longest_pause_s", "late", "late_at"])
    d = _marked(d)
    g = d.groupby("uid", sort=False)
    norm = d["dt"].where(~d["late"] & (d["dt"] > 0))
    longest = d["dt"].where(d["pause"]).groupby(d["uid"], sort=False).max()
    b = pd.DataFrame({"cycle_s": norm.groupby(d["uid"], sort=False).mean(), "median_s": g["dt"].median(),
                      "n_intervals": g["dt"].count(), "pauses": d["pause"].groupby(d["uid"], sort=False).sum(),
                      "longest_pause_s": longest, "late": d["late"].groupby(d["uid"], sort=False).sum()})
    lt = d[d["late"]]
    b["late_at"] = (lt["layer_idx"].astype(int).astype(str) + ":" + lt["dt"].round(1).astype(str) + ":" + lt["ratio"].round(1).astype(str)
                    + ":" + lt["pause"].astype(int).astype(str)).groupby(lt["uid"], sort=False).agg(" ".join)
    b["late_at"] = b["late_at"].fillna("")
    return b.reset_index().rename(columns={"index": "uid"})


def bar_layers(d: pd.DataFrame) -> dict:
    """One bar's layers: its interval · ratio to its median · pause · late per layer (the layer tooltip · the axis marks)."""
    if d.empty:
        return {"layers": [], "dt_s": [], "ratio": [], "pause": [], "late": [], "median_s": None}
    d = _marked(d)
    r = lambda a, k: [None if not np.isfinite(x) else round(float(x), k) for x in a]  # noqa: E731
    med = d["dt"].median()
    return {"layers": d["layer_idx"].astype(int).tolist(), "dt_s": r(d["dt"].to_numpy(float), 1),
            "ratio": r(d["ratio"].to_numpy(float), 2), "pause": d["pause"].astype(bool).tolist(),
            "late": d["late"].astype(bool).tolist(), "median_s": None if not np.isfinite(med) else round(float(med), 1)}


CACHE = "stacktime.parquet"  # (in the data set's folder — outside the engine key, beside rolltrend · S5-26 Q3)


def _stamp(ds: Path) -> str:
    import json
    try:
        info = json.loads((ds / "dataset.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    return f"{info.get('updated') or info.get('created') or ''}|{info.get('n_bars', '')}"


def cached_rows(ds: Path, uids: list[str], equips: set[str] | None = None) -> pd.DataFrame:
    """bar_rows() of these bars, kept in the data set's folder: a bar counted once is read back. The file carries the
    data set's stamp (updated · n_bars) — a data set changed since (added to · loaded again · computed again) makes it
    stale: it is deleted and counted again (S5-26 Q3)."""
    import os

    import pyarrow as pa
    import pyarrow.parquet as pq
    f, stamp = ds / CACHE, _stamp(ds)
    have = pd.DataFrame(columns=["uid", "cycle_s", "median_s", "n_intervals", "pauses", "longest_pause_s", "late", "late_at"])
    if f.exists():
        try:
            t = pq.read_table(f)
            if (t.schema.metadata or {}).get(b"stamp", b"").decode() == stamp and "late_at" in t.schema.names:
                have = t.to_pandas()
            else:
                f.unlink()  # (the data set changed: not one row of it is kept)
        except Exception:  # noqa: BLE001 — a broken cache is counted again
            f.unlink(missing_ok=True)
    want = list(dict.fromkeys(uids))
    miss = [u for u in want if u not in set(have["uid"])]
    if miss:
        new = bar_rows(layer_times(ds, miss, equips))
        if len(new):
            have = pd.concat([have, new], ignore_index=True) if len(have) else new
            t = pa.Table.from_pandas(have.reset_index(drop=True), preserve_index=False)
            t = t.replace_schema_metadata({**(t.schema.metadata or {}), b"stamp": stamp.encode()})
            tmp = f.with_suffix(f".{os.getpid()}.tmp")
            pq.write_table(t, tmp)
            os.replace(tmp, f)
    return have[have["uid"].isin(want)].reset_index(drop=True)
