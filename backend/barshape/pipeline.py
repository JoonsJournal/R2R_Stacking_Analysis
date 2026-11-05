"""Per-bar analysis core (analyze_fp) and the legacy directory → parquet cache (design v0.3 §3.6).

Multi-format loading, segments and datasets live in `barshape.dataset`.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

from . import __version__, decompose, indices, io, reference
from .nominal import Nominal

LAYER_PARAM_COLUMNS = ["tx", "ty", "theta", "gamma", "sx", "sy", "exx", "eyy", "eyx", "exy",
                       "residual", "diag13", "diag24", "area_ppm"]
L_COLUMNS = [f"l{i}_{ax}" for i in range(1, 5) for ax in "xy"]  # canonical TL,TR,BR,BL as 1..4
CH_NAMES = [f"{c}_{ax}" for c in ("fp1", "fp2", "fp3", "fp4") for ax in "xy"]


def analyze_fp(layer_idx: np.ndarray, fp: np.ndarray, meta: io.Meta | Nominal, ref: np.ndarray | None = None,
               P: np.ndarray | None = None, corner_cols: list[int | None] | None = None) -> tuple:
    """fp (N, m, 2): the 4 canonical corners TL, TR, BR, BL first, then any extra active channels.

    P (m, 2) design coordinates of those points (default: the canonical rectangle of the nominal).
    The design odd/even stagger is removed first: FP′ = FP − parity_offset(k); R0, the
    decomposition and all indices use FP′ (design v0.3 §3.3, offset term O(k)).
    The affine fit uses all m points (closed form when m = 4); stored displacements are the 4 corners.
    corner_cols: column of fp for each canonical corner TL, TR, BR, BL, or None when that corner's
    camera is off — its displacement is then the fitted affine at the corner (≥ 3 points needed).
    Default: the first four columns.
    Features include odd__* / even__* / diff__* subsets (indices.bar_indices_subsets).
    Returns (r0, d_clean (N, 4, 2), outlier point (N,), params, features).
    """
    nom = meta.nominal if isinstance(meta, io.Meta) else meta
    th = indices.thresholds()
    P = decompose.arms(nom.a, nom.b) if P is None else np.asarray(P, dtype=float)
    fp = np.asarray(fp, dtype=float) - nom.parity_offset(layer_idx)[:, None, :]
    r0 = reference.r0_median(fp) if ref is None else ref
    L = reference.displacement(fp, r0)
    oc, d = decompose.flag_outliers(L, nom.a, nom.b, **th["loo"], P=P)
    params = decompose.layer_params(d, P)
    cols = list(range(4)) if corner_cols is None else corner_cols
    if any(c is None for c in cols):  # a corner camera is off: its displacement from the fitted affine
        d4 = np.empty((len(d), 4, 2))
        for j, (px, py) in enumerate(decompose.arms(nom.a, nom.b)):
            if cols[j] is not None:
                d4[:, j] = d[:, cols[j]]
            else:
                d4[:, j, 0] = params["tx"] + (params["exx"] * px + params["exy"] * py) * 1e-6
                d4[:, j, 1] = params["ty"] + (params["eyx"] * px + params["eyy"] * py) * 1e-6
        r0 = np.array([r0[c] if c is not None else [np.nan, np.nan] for c in cols])
    else:
        d4 = d[:, cols]
        r0 = r0[cols]
    if "diag13" not in params:
        params["diag13"] = np.linalg.norm(d4[:, 0] - d4[:, 2], axis=1)
        params["diag24"] = np.linalg.norm(d4[:, 1] - d4[:, 3], axis=1)
    feats = indices.bar_indices_subsets(layer_idx, params, d4, nom.a, nom.b, nom.layer_pitch_mm)
    return r0, d4, oc, params, feats


def cache_key(raw_dir: Path, meta_dir: Path) -> str:
    h = hashlib.sha256(f"barshape {__version__}".encode())
    h.update(indices.THRESHOLDS_PATH.read_bytes())
    pkg = Path(__file__).parent
    for src in sorted([*pkg.glob("*.py"), *pkg.glob("*.json"), *(pkg / "formats").glob("*.py"),
                       *(pkg / "formats").glob("*.yaml")]):  # engine changes invalidate the cache
        h.update(src.read_bytes())
    for _, _, p in io.scan_dir(raw_dir):
        st = p.stat()
        h.update(f"{p.name}:{st.st_size}:{st.st_mtime_ns}".encode())
    for name in ("roll_map.csv", "maintenance.csv"):
        f = Path(meta_dir) / name
        if f.exists():
            h.update(name.encode() + f.read_bytes())
    for name, nom in sorted(io.load_meta(meta_dir).nominals.items()):
        h.update(f"{name}:{nom.digest()}".encode())
    return h.hexdigest()[:16]


@dataclass
class Dataset:
    bar_features: pd.DataFrame
    layer_disp: pd.DataFrame
    epoch_table: pd.DataFrame
    key: str


def build(raw_dir: Path, meta_dir: Path, n_workers: int | None = None) -> Dataset:
    """Legacy entry point: every synthetic_v0 csv in raw_dir as one in-memory dataset (dataset.ingest)."""
    from . import dataset, formats

    meta = io.load_meta(meta_dir)
    raws = [formats.read_path(p) for _, _, p in io.scan_dir(raw_dir)]
    data = dataset.ingest(dataset.empty("synthetic_v0", "synthetic_v0"), raws, meta, n_workers=n_workers)
    return Dataset(data.bar_features, data.layer_disp, data.epoch_table, cache_key(raw_dir, meta_dir))


def run(raw_dir: Path, meta_dir: Path, processed_dir: Path, force: bool = False) -> Dataset:
    """Load cached parquet if the input hash matches, otherwise rebuild and write."""
    processed_dir = Path(processed_dir)
    key = cache_key(raw_dir, meta_dir)
    key_file = processed_dir / "cache_key.json"
    names = {"bar_features": "bar_features.parquet", "layer_disp": "layer_disp.parquet",
             "epoch_table": "epoch_table.parquet"}
    if not force and key_file.exists() and json.loads(key_file.read_text(encoding="utf-8")).get("key") == key \
            and all((processed_dir / n).exists() for n in names.values()):
        return Dataset(*(pd.read_parquet(processed_dir / names[k]) for k in names), key=key)
    ds = build(raw_dir, meta_dir)
    processed_dir.mkdir(parents=True, exist_ok=True)
    ds.bar_features.to_parquet(processed_dir / names["bar_features"], index=False)
    ds.layer_disp.to_parquet(processed_dir / names["layer_disp"], index=False)
    ds.epoch_table.to_parquet(processed_dir / names["epoch_table"], index=False)
    key_file.write_text(json.dumps({"key": key}), encoding="utf-8")
    return ds
