"""In-memory dataset store: pipeline cache + per-bar arrays indexed for fast lookup."""

from __future__ import annotations

import os
import threading
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from barshape import decompose, indices, io, pipeline

ROOT = Path(__file__).resolve().parents[2]


@dataclass
class Settings:
    raw_dir: Path = Path(os.environ.get("R2R_RAW_DIR", ROOT / "data" / "raw"))
    meta_dir: Path = Path(os.environ.get("R2R_META_DIR", ROOT / "data" / "meta"))
    processed_dir: Path = Path(os.environ.get("R2R_PROCESSED_DIR", ROOT / "data" / "processed"))


@dataclass
class Store:
    settings: Settings = field(default_factory=Settings)
    ds: pipeline.Dataset | None = None
    meta: io.Meta | None = None
    layers: dict = field(default_factory=dict)  # (eq, bar) -> DataFrame slice as numpy dict
    lock: threading.Lock = field(default_factory=threading.Lock)

    def load(self, force: bool = False) -> pipeline.Dataset:
        with self.lock:
            s = self.settings
            self.meta = io.load_meta(s.meta_dir)
            self.ds = pipeline.run(s.raw_dir, s.meta_dir, s.processed_dir, force=force)
            ld = self.ds.layer_disp
            self.layers = {}
            if len(ld):
                for (eq, bar), g in ld.groupby(["equip_id", "bar_id"], sort=False):
                    self.layers[(eq, int(bar))] = {c: g[c].to_numpy() for c in g.columns
                                                   if c not in ("equip_id", "bar_id")}
            bar_detail.cache_clear()
            return self.ds

    @property
    def bf(self) -> pd.DataFrame:
        if self.ds is None:
            self.load()
        return self.ds.bar_features


store = Store()


@lru_cache(maxsize=256)
def bar_detail(eq: str, bar: int, ref: str, n: int, key: str) -> dict:
    """Layer displacements + decomposition for a reference choice. Cached per dataset key."""
    lay = store.layers[(eq, bar)]
    meta = store.meta
    d = np.stack([lay[c] for c in pipeline.L_COLUMNS], axis=1).reshape(-1, 4, 2)
    if ref == "early":
        # L' = FP − R0' = L − median(L[:n])  (outlier-cleaned layers)
        d = d - np.median(d[: max(1, n)], axis=0, keepdims=True)
        params = decompose.closed_form(d, meta.a, meta.b)
    else:
        params = {c: lay[c] for c in pipeline.LAYER_PARAM_COLUMNS}
    return {"d": d, "params": params, "layer_idx": lay["layer_idx"], "outlier_corner": lay["outlier_corner"]}


def feature_dict(row: pd.Series) -> dict:
    skip = {"equip_id", "bar_id", "roll_id", "epoch_id", "shape_label", "shape_kinds", "weak_kinds", "quality",
            "measurement_suspect"}
    out = {}
    for k, v in row.items():
        if k in skip or k.startswith(("r0_", "odd__", "even__", "diff__")):
            continue
        out[k] = None if (isinstance(v, float) and not np.isfinite(v)) else (float(v) if isinstance(v, (int, float, np.number)) else v)
    return out


def threshold_config() -> dict:
    return indices.thresholds()
