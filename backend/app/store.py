"""In-memory store of the active dataset: tables, per-segment layer arrays and pre-aggregates.

After a load every ②/③ query is a lookup here (no recomputation): bar detail arrays are kept per
uid, ribbons for all metrics and the default pooled trends are aggregated once per
(equipment, product) when a dataset becomes active (load job stage 7).
"""

from __future__ import annotations

import os
import threading
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from barshape import dataset, decompose, formats, indices, io, pipeline

ROOT = Path(__file__).resolve().parents[2]


@dataclass
class Settings:
    raw_dir: Path = Path(os.environ.get("R2R_RAW_DIR", ROOT / "data" / "raw"))
    meta_dir: Path = Path(os.environ.get("R2R_META_DIR", ROOT / "data" / "meta"))
    datasets_dir: Path = Path(os.environ.get("R2R_DATASETS_DIR", ROOT / "data" / "datasets"))
    incoming_dir: Path = Path(os.environ.get("R2R_INCOMING_DIR", ROOT / "data" / "incoming"))
    n_workers: int | None = None  # None → loader.json


@dataclass
class Store:
    settings: Settings = field(default_factory=Settings)
    data: dataset.Data | None = None
    meta: io.Meta | None = None
    layers: dict = field(default_factory=dict)  # uid -> {column: ndarray}
    agg: dict = field(default_factory=dict)  # pre-aggregated responses, key -> value
    lock: threading.RLock = field(default_factory=threading.RLock)

    @property
    def registry(self) -> dataset.Registry:
        return dataset.Registry(self.settings.datasets_dir)

    @property
    def key(self) -> str:
        return (self.data.info.get("cache_key") or "") + (self.data.info.get("updated") or "") if self.data else ""

    @property
    def bf(self) -> pd.DataFrame:
        if self.data is None:
            self.startup()
        return self.data.bar_features if self.data is not None else pd.DataFrame()

    def load_meta(self) -> io.Meta:
        self.meta = io.load_meta(self.settings.meta_dir)
        return self.meta

    def startup(self) -> None:
        """Activate the remembered dataset (recompute if its cache key is stale); bootstrap the
        synthetic_v0 dataset from raw_dir when there is none."""
        with self.lock:
            meta = self.load_meta()
            reg = self.registry
            if reg.active:
                data = dataset.load(reg.path(reg.active))
                fresh = dataset.refresh(data, meta, n_workers=self.settings.n_workers)
                if fresh is not data:
                    dataset.save(fresh, reg.root)
                self.activate(fresh)
                return
            if any(True for _ in io.scan_dir(self.settings.raw_dir)):
                self.scan_raw(force=True)

    def scan_raw(self, force: bool = False) -> dataset.Data:
        """Legacy: (re)load every synthetic_v0 csv in raw_dir into the dataset named synthetic_v0."""
        with self.lock:
            meta = self.meta or self.load_meta()
            reg = self.registry
            raw_key = pipeline.cache_key(self.settings.raw_dir, self.settings.meta_dir)
            existing = next((d for d in reg.list() if d["name"] == "synthetic_v0" and d["format"] == "synthetic_v0"), None)
            if existing and not force and existing.get("raw_dir_key") == raw_key:
                if self.data is None or self.data.info["id"] != existing["id"]:
                    self.activate(dataset.load(reg.path(existing["id"])))
                    reg.activate(existing["id"])
                return self.data
            raws = [formats.read_path(p) for _, _, p in io.scan_dir(self.settings.raw_dir)]
            base = dataset.empty("synthetic_v0", "synthetic_v0", existing["id"] if existing else None)
            data = dataset.ingest(base, raws, meta, n_workers=self.settings.n_workers)
            data.info["raw_dir_key"] = raw_key
            dataset.save(data, reg.root)
            reg.activate(data.info["id"])
            self.activate(data)
            return data

    def activate(self, data: dataset.Data) -> None:
        with self.lock:
            self.data = data
            self.layers = {}
            ld = data.layer_disp
            if len(ld):
                for uid, g in ld.groupby("uid", sort=False):
                    self.layers[uid] = {c: g[c].to_numpy() for c in g.columns if c not in ("equip_id", "bar_id", "uid")}
            self.agg = {}
            bar_detail.cache_clear()

    def frame(self, eq: str, product: str | None = None) -> pd.DataFrame:
        bf = self.bf
        g = bf[bf.equip_id == eq]
        if product is not None:
            g = g[g["product"] == product]
        return g

    def products(self, eq: str) -> list[str]:
        g = self.frame(eq)
        return sorted(g["product"].unique().tolist()) if len(g) else []

    def nominal_for(self, product: str):
        spec = formats.formats()[self.data.fmt]
        return self.meta.nominal_for(product, spec.get("nominal_fallback", "default"))


store = Store()


@lru_cache(maxsize=256)
def bar_detail(uid: str, ref: str, n: int, key: str) -> dict:
    """Layer displacements + decomposition for a reference choice. Cached per dataset key."""
    lay = store.layers[uid]
    d = np.stack([lay[c] for c in pipeline.L_COLUMNS], axis=1).reshape(-1, 4, 2)
    if ref == "early":
        # L' = FP − R0' = L − median(L[:n])  (outlier-cleaned layers)
        d = d - np.median(d[: max(1, n)], axis=0, keepdims=True)
        row = store.bf[store.bf.uid == uid].iloc[0]
        nom = store.nominal_for(row["product"])
        params = decompose.closed_form(d, nom.a, nom.b)
    else:
        params = {c: lay[c] for c in pipeline.LAYER_PARAM_COLUMNS}
    return {"d": d, "params": params, "layer_idx": lay["layer_idx"], "outlier_corner": lay["outlier_corner"],
            "grade": lay.get("grade")}


SKIP = {"equip_id", "bar_id", "roll_id", "epoch_id", "shape_label", "shape_kinds", "weak_kinds", "quality",
        "measurement_suspect", "flags", "channels", "uid", "label", "status", "product", "source", "content_hash",
        "identity", "file_ts", "start_time", "end_time", "pos", "encoding", "time_format", "active_fp", "nominal",
        "diff__kinds"}
PREFIXES = ("r0_", "odd__", "even__", "diff__", "b_rel_fp")


def _jsonable(v):
    if v is None or (isinstance(v, float) and not np.isfinite(v)):
        return None
    if isinstance(v, (bool, np.bool_)):
        return bool(v)
    if isinstance(v, (int, float, np.number)):
        f = float(v)
        return f if np.isfinite(f) else None
    if isinstance(v, pd.Timestamp):
        return v.isoformat()
    return v


def feature_dict(row: pd.Series, mode: str = "all") -> dict:
    """Index values for one bar. mode odd/even returns that subset's indices under the plain names."""
    out = {}
    if mode in ("odd", "even"):
        pre = f"{mode}__"
        for k, v in row.items():
            if k.startswith(pre):
                out[k[len(pre):]] = _jsonable(v)
        return out
    for k, v in row.items():
        if k in SKIP or k.startswith(PREFIXES):
            continue
        out[k] = _jsonable(v)
    return out


def diff_dict(row: pd.Series) -> dict:
    return {k[len("diff__"):]: _jsonable(v) for k, v in row.items() if k.startswith("diff__")}


def threshold_config() -> dict:
    return indices.thresholds()
