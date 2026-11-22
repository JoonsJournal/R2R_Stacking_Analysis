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

LAYER_PARAM_COLUMNS = ["tx", "ty", "rot", "shear", "dx", "dy", "dbar", "mxx", "myy", "myx", "mxy",
                       "residual", "diag13", "diag24"]  # all µm (decompose: size-free since v0.6)
L_COLUMNS = [f"l{i}_{ax}" for i in range(1, 5) for ax in "xy"]  # canonical TL,TR,BR,BL as 1..4
CH_NAMES = [f"{c}_{ax}" for c in ("fp1", "fp2", "fp3", "fp4") for ax in "xy"]


# The common reference's parity offset error (공통 기준, D2 2.1): the one index defined against the bar
# median, kept under its own names next to the Datum indices
COMMON_PREFIX = "common__"
DATUM_N = reference.DATUM_N  # official N (표준 정의) of every stored index, margin and GRADE


def analyze_fp(layer_idx: np.ndarray, fp: np.ndarray, meta: io.Meta | Nominal, ref: np.ndarray | None = None,
               P: np.ndarray | None = None, corner_cols: list[int | None] | None = None,
               odd: np.ndarray | None = None, out: dict | None = None) -> tuple:
    """The analysis core of one segment (D2 2.1, rc5): every stored value and every screen uses it.

    fp (N, m, 2): the 4 canonical corners TL, TR, BR, BL first, then any extra active channels.
    P (m, 2) design coordinates of those points (default: the canonical rectangle of the nominal).
    odd (N,): the normalised odd column (LAYER_NAME first, else LAYER_NO — D4); layer numbers when None.
      1. the odd / even design offset (pattern_nominal, or AB_STACK for DB bars) is removed: FP′ = FP − O(odd)
      2. R0 = per-point bar median (internal only) and LOO outlier cleaning of the m points
      3. the common reference's parity offset error (공통 기준) from those displacements
      4. the standard Datum (odd / even means of layers 1…20, the official N) → datum_view: decomposition,
         the 4 corners (an OFF corner = the fitted affine) and every index
    corner_cols: column of fp for each canonical corner, or None when that corner's camera is off.
    `out` (optional dict) receives d_all (N, m, 2) — the cleaned Datum displacements of all m points.
    Returns (r0, d4 (N, 4, 2), outlier point (N,), params, features).
    """
    nom = meta.nominal if isinstance(meta, io.Meta) else meta
    th = indices.thresholds()
    P = decompose.arms(nom.a, nom.b) if P is None else np.asarray(P, dtype=float)
    o = reference.odd_of(layer_idx, odd)
    fp = np.asarray(fp, dtype=float) - nom.parity_offset(layer_idx, o)[:, None, :]
    r0 = reference.r0_median(fp) if ref is None else ref
    L = reference.displacement(fp, r0)
    oc, d = decompose.flag_outliers(L, nom.a, nom.b, **th["loo"], P=P)
    p0 = decompose.layer_params(d, P)
    common, _ = indices.parity_indices(np.asarray(layer_idx, dtype=float), p0["tx"], p0["ty"], o)
    d_all, d4, params, feats = datum_view(layer_idx, d, o, nom, P, corner_cols, DATUM_N)
    # the parity offset error is defined against a common reference (the Datum absorbs the odd / even difference
    # it measures): the stored value under its own name is the common reference's, also kept as common__*
    pe = {k: v for k, v in common.items() if k.startswith("parity_offset_error")}
    feats.update(pe)
    feats.update({f"{COMMON_PREFIX}{k}": v for k, v in pe.items()})
    cols = list(range(4)) if corner_cols is None else corner_cols
    # 설계 엇갈림 대비 편차 (처음 20층): (even Datum − odd Datum) of the design-corrected displacements, per corner
    mo, me, _, _ = reference.datum_parts(d, layer_idx, DATUM_N, o)
    dev = (me - mo)[0]
    for j, c in enumerate(cols):
        for k, ax in enumerate("xy"):
            feats[f"datum_dev_l{j + 1}_{ax}"] = float(dev[c, k]) if c is not None else float("nan")
    r0 = np.array([r0[c] if c is not None else [np.nan, np.nan] for c in cols])
    if out is not None:
        out["d_all"] = d_all
    return r0, d4, oc, params, feats


def datum_view(layer_idx: np.ndarray, d: np.ndarray, odd: np.ndarray, nom: Nominal, P: np.ndarray,
               corner_cols: list[int | None] | None, n: int | None, with_features: bool = True) -> tuple:
    """Datum displacements of all m points for N (each layer minus its parity's mean of layers 1…N — the
    same for d relative to any per-parity constant), their decomposition, the 4 canonical corners and every
    index. The official N (20) at load; ④ / ③ exploration with another N calls the same function.
    Returns (d_all (N, m, 2), d4 (N, 4, 2), params, features — None without with_features)."""
    d = np.asarray(d, dtype=float)
    d_all = d - reference.reference_shift(d, "datum", n, layer_idx, odd)
    params = decompose.layer_params(d_all, P)
    cols = list(range(4)) if corner_cols is None else corner_cols
    if any(c is None for c in cols):  # a corner camera is off: its displacement from the fitted affine
        d4 = np.empty((len(d_all), 4, 2))
        for j, (xi, eta) in enumerate(decompose.arms(1.0, 1.0)):  # normalised corner positions
            if cols[j] is not None:
                d4[:, j] = d_all[:, cols[j]]
            else:
                d4[:, j, 0] = params["tx"] + params["mxx"] * xi + params["mxy"] * eta
                d4[:, j, 1] = params["ty"] + params["myx"] * xi + params["myy"] * eta
    else:
        d4 = d_all[:, cols]
    if "diag13" not in params:
        params["diag13"] = np.linalg.norm(d4[:, 0] - d4[:, 2], axis=1)
        params["diag24"] = np.linalg.norm(d4[:, 1] - d4[:, 3], axis=1)
    if not with_features:  # ③ layer heatmap: the layer values only
        return d_all, d4, params, None
    feats = indices.bar_indices_subsets(layer_idx, params, d4, nom.a, nom.b, nom.layer_pitch_mm, odd)
    return d_all, d4, params, feats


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
