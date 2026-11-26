"""U-136 (S5_U136_걸음0 §1 · review S5-15): a bar's dummy layers as the site wrote them — not new storage: the load keeps
every DB row of the data set in `db_rows.parquet`, and the bar's `src.db_index` is the range of its rows (dummies
included). Read by range (pyarrow filters on `index` — a site-scale file is not read whole); the dummies of the bar's
last piece (the run that went on — the one the run chart draws): its rows with LAYER_NO ≤ n.

For drawing only (the FP run chart's "더미 층 보임"): nothing is computed from them — the product's numbers never change."""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from . import layer_name
from .store import bar_cams, store


def _src(uid: str) -> dict:
    bf = store.bf
    rows = bf[bf.uid == uid] if bf is not None and len(bf) else None
    if rows is None or rows.empty or "src" not in rows:
        return {}
    s = rows.iloc[0]["src"]
    try:
        return json.loads(s) if isinstance(s, str) and s else {}
    except ValueError:
        return {}


def bar_dummies(uid: str, value: str = "actual") -> dict | None:
    """{n, estimated, layers (the site's numbers 1 … n), time, cams: {FPi: {x, y}}} of a dummy bar — None without dummies or
    rows. `value`: actual / raw = as in the DB; rel = less the bar's own parity Datum (the product's — S5-15 Q2)."""
    src = _src(uid)
    d = src.get("dummy") or {}
    n = layer_name.dummy_of(src)
    rng = src.get("db_index")
    if n < 1 or not (isinstance(rng, list) and len(rng) == 2):
        return None
    v = store.view
    if v is None:
        return None
    path = store.registry.path(v.id) / "db_rows.parquet"
    if not path.exists():
        return None
    import pyarrow.parquet as pq
    cols = [c for c in pq.read_schema(path).names if c in ("index", "time", "layer_no") or c.startswith("fp")]
    df = pq.read_table(path, columns=cols, filters=[("index", ">=", int(rng[0])), ("index", "<=", int(rng[1]))]).to_pandas()
    if df.empty:
        return None
    df = df.sort_values(["time", "index"], kind="stable").reset_index(drop=True)
    lay = pd.to_numeric(df["layer_no"], errors="coerce").to_numpy(float)
    piece = np.concatenate([[0], np.cumsum(np.diff(lay) < 0)])
    last = df[(piece == piece.max()) & (lay <= n)]
    if last.empty:
        return None
    c = bar_cams(uid, None, store.key, False)
    chans = list(c["channels"]) if c else []
    layers = last["layer_no"].astype(int).to_numpy()
    odd = layers % 2 == 1
    cams = {}
    for j, ch in enumerate(chans):
        i = ch[2:]
        if f"fp{i}_dx" not in last:
            continue
        x = pd.to_numeric(last[f"fp{i}_dx"], errors="coerce").to_numpy(float)
        y = pd.to_numeric(last[f"fp{i}_dy"], errors="coerce").to_numpy(float)
        on = last[f"fp{i}_enable"].astype(bool).to_numpy() if f"fp{i}_enable" in last else np.ones(len(x), bool)
        x, y = np.where(on, x, np.nan), np.where(on, y, np.nan)
        if value == "rel" and c is not None:
            do, de = np.asarray(c["datum_odd"], float)[j], np.asarray(c["datum_even"], float)[j]
            x = x - np.where(odd, do[0], de[0])
            y = y - np.where(odd, do[1], de[1])
        cams[ch] = {"x": [None if not np.isfinite(v) else round(float(v), 3) for v in x],
                    "y": [None if not np.isfinite(v) else round(float(v), 3) for v in y]}
    return {"n": n, "estimated": bool(d.get("estimated")), "layers": layers.tolist(),
            "time": [str(t) for t in last["time"]], "cams": cams}


def run_dummies(eq: str, product: str | None, rolls: list[str], value: str = "actual") -> dict:
    """The chosen rolls' dummy bars (the run chart's bars — each bar's last segment), uid → bar_dummies; and whether the
    data set has recorded · estimated ones at all (the options' 'off with a reason')."""
    bf = store.frame(eq, product)
    bf = bf[bf["roll_id"].astype(str).isin(rolls) & bf["status"].isin(["valid", "ng"])]
    bf = bf.sort_values(["start_time", "seg_no"]).groupby(["roll_id", "bar_id"], sort=False).tail(1)
    out, rec, est = {}, 0, 0
    for r in bf.itertuples():
        if layer_name.dummy_of(getattr(r, "src", None)) < 1:
            continue
        b = bar_dummies(r.uid, value)
        if b is None:
            continue
        out[str(r.uid)] = b
        est, rec = est + int(b["estimated"]), rec + int(not b["estimated"])
    return {"bars": out, "recorded": rec, "estimated": est}
