"""Directory → cached bar_features / layer_disp / epoch_table parquet (design v0.3 §3.6)."""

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


@dataclass
class BarResult:
    equip_id: str
    bar_id: int
    layer_idx: np.ndarray
    fp: np.ndarray  # (N, 4, 2) canonical corner order
    r0: np.ndarray  # (4, 2)
    d: np.ndarray  # (N, 4, 2) displacement after outlier replacement
    outlier_corner: np.ndarray  # (N,)
    params: dict
    features: dict
    quality: dict


def analyze_fp(layer_idx: np.ndarray, fp: np.ndarray, meta: io.Meta | Nominal, ref: np.ndarray | None = None,
               P: np.ndarray | None = None) -> tuple:
    """fp (N, m, 2): the 4 canonical corners TL, TR, BR, BL first, then any extra active channels.

    P (m, 2) design coordinates of those points (default: the canonical rectangle of the nominal).
    The design odd/even stagger is removed first: FP′ = FP − parity_offset(k); R0, the
    decomposition and all indices use FP′ (design v0.3 §3.3, offset term O(k)).
    The affine fit uses all m points (closed form when m = 4); stored displacements are the 4 corners.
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
    d4 = d[:, :4]
    if "diag13" not in params:
        params["diag13"] = np.linalg.norm(d4[:, 0] - d4[:, 2], axis=1)
        params["diag24"] = np.linalg.norm(d4[:, 1] - d4[:, 3], axis=1)
    feats = indices.bar_indices_subsets(layer_idx, params, d4, nom.a, nom.b, nom.layer_pitch_mm)
    return r0[:4], d4, oc, params, feats


def analyze_bar(bar: io.BarData, meta: io.Meta) -> BarResult:
    fp = bar.fp[:, meta.corner_order()]
    r0, d, oc, params, feats = analyze_fp(bar.layer_idx, fp, meta)
    quality = dict(bar.flags)
    if (oc >= 0).any():
        quality["outlier_layers"] = bar.layer_idx[oc >= 0].tolist()
    return BarResult(bar.equip_id, bar.bar_id, bar.layer_idx, fp, r0, d, oc, params, feats, quality)


def cache_key(raw_dir: Path, meta_dir: Path) -> str:
    h = hashlib.sha256(f"barshape {__version__}".encode())
    h.update(indices.THRESHOLDS_PATH.read_bytes())
    for src in sorted(Path(__file__).parent.glob("*.py")):  # engine code changes invalidate the cache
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


def build(raw_dir: Path, meta_dir: Path) -> Dataset:
    meta = io.load_meta(meta_dir)
    th = indices.thresholds()
    feat_rows, layer_frames, epoch_rows = [], [], []
    files = io.scan_dir(raw_dir)
    results = [analyze_bar(io.read_bar(p), meta) for _, _, p in files]

    for eq in sorted({r.equip_id for r in results}):
        rs = sorted((r for r in results if r.equip_id == eq), key=lambda r: r.bar_id)
        bar_ids = np.array([r.bar_id for r in rs])
        B = np.stack([r.r0.reshape(-1) for r in rs])
        detected = reference.detect_epochs(B, bar_ids, **th["epoch"])
        mt = meta.maintenance[meta.maintenance["equip_id"] == eq]
        epochs = reference.merge_epochs(detected, mt["bar_after"].astype(int).tolist())
        boundaries = [e["bar_after"] for e in epochs]
        ep = reference.epoch_labels(bar_ids, boundaries)
        R1 = reference.r1_baseline(B, ep)
        for i, e in enumerate(epochs):
            epoch_rows.append({"equip_id": eq, "epoch_id": f"{eq}-E{i + 1}", "bar_after": e["bar_after"],
                               "source": e["source"], "confirmed_by_detection": e["confirmed_by_detection"],
                               "jump_um": json.dumps([round(v, 2) for v in e.get("jump_um", [])])})
        for r, e_idx, b_rel in zip(rs, ep, B - R1):
            row = {"equip_id": eq, "bar_id": r.bar_id, "roll_id": io.assign_roll(eq, r.bar_id, meta.roll_map),
                   "epoch_id": f"{eq}-E{int(e_idx)}", "n_layers": len(r.layer_idx)}
            row.update(r.features)
            row.update({f"r0_{c}": v for c, v in zip(CH_NAMES, r.r0.reshape(-1))})
            row.update({f"b_rel_{c}": v for c, v in zip(CH_NAMES, b_rel)})
            row["b_rel_norm_um"] = float(np.linalg.norm(b_rel.reshape(4, 2), axis=1).mean())
            row["n_outlier_layers"] = int((r.outlier_corner >= 0).sum())
            row["n_missing_layers"] = len(r.quality.get("missing_layers", []))
            row["quality"] = json.dumps(r.quality)
            row["measurement_suspect"] = bool(row["n_outlier_layers"] or row["n_missing_layers"])
            feat_rows.append(row)

            lf = pd.DataFrame(r.d.reshape(len(r.layer_idx), 8), columns=L_COLUMNS)
            for c in LAYER_PARAM_COLUMNS:
                lf[c] = r.params[c]
            lf.insert(0, "layer_idx", r.layer_idx.astype(np.int32))
            lf.insert(0, "bar_id", np.int32(r.bar_id))
            lf.insert(0, "equip_id", eq)
            lf["outlier_corner"] = r.outlier_corner.astype(np.int8)
            layer_frames.append(lf)

    bf = pd.DataFrame(feat_rows)
    for c in indices.UNOBSERVABLE:
        bf[c] = bf[c].astype(float)
    bf = bf.sort_values(["equip_id", "bar_id"]).reset_index(drop=True)
    ld = pd.concat(layer_frames, ignore_index=True) if layer_frames else pd.DataFrame()
    et = pd.DataFrame(epoch_rows, columns=["equip_id", "epoch_id", "bar_after", "source",
                                           "confirmed_by_detection", "jump_um"])
    return Dataset(bf, ld, et, cache_key(raw_dir, meta_dir))


def run(raw_dir: Path, meta_dir: Path, processed_dir: Path, force: bool = False) -> Dataset:
    """Load cached parquet if the input hash matches, otherwise rebuild and write."""
    processed_dir = Path(processed_dir)
    key = cache_key(raw_dir, meta_dir)
    key_file = processed_dir / "cache_key.json"
    names = {"bar_features": "bar_features.parquet", "layer_disp": "layer_disp.parquet",
             "epoch_table": "epoch_table.parquet"}
    if not force and key_file.exists() and json.loads(key_file.read_text()).get("key") == key \
            and all((processed_dir / n).exists() for n in names.values()):
        return Dataset(*(pd.read_parquet(processed_dir / names[k]) for k in names), key=key)
    ds = build(raw_dir, meta_dir)
    processed_dir.mkdir(parents=True, exist_ok=True)
    ds.bar_features.to_parquet(processed_dir / names["bar_features"], index=False)
    ds.layer_disp.to_parquet(processed_dir / names["layer_disp"], index=False)
    ds.epoch_table.to_parquet(processed_dir / names["epoch_table"], index=False)
    key_file.write_text(json.dumps({"key": key}))
    return ds
