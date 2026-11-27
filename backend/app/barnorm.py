"""U-140 (6단계 걸음 2 · PRECHECK_6 §4): a bar's shape indices against the usual of its equipment x product model — the
value · how far from the usual (in MADs, signed) · the percentile among every clean bar of the data set. Computed here in
the app from the engine's `bar_features` (barshape 0 lines — U-93): the engine's labels and criteria are not used.

- **Clean bars only** (PRECHECK_6 §4 ②): valid · usable · not "dummy unknown" (a bar whose dummy layers are neither recorded
  nor estimated — its bow · S · zigzag · envelope may hold them). A bar whose start layer is out of place (the survey's 'mixed')
  is not known here yet — taken in when the receiving side marks it.
- **The usual = the median and the MAD** (not mean · s.d. — the field's tails are long) · **signed values stay signed** (the
  column's own sign) · the group is the equipment x model; **under 20 clean bars it widens** to the equipment, then the data
  set, and says so (`level`). The bar itself is in its group (a large group: no difference; a small one: widened).
- **The data set's**: the usual changes with the data set (its period) — kept in its folder with its stamp (as stacktime).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

CACHE = "barnorm.parquet"
MIN_GROUP = 20
MAD_K = 1.4826  # (a normal's s.d. from its MAD)

# the field survey's indices (docs/v070_review/tools/field_bar_survey.py INDICES — B1): key · words · shown scale
INDICES: list[tuple[str, str, float]] = [
    ("tilt_um_per_layer", "기울기 /100층", 100.0), ("tilt_x_um_per_layer", "기울기 X /100층", 100.0), ("tilt_y_um_per_layer", "기울기 Y /100층", 100.0),
    ("bow_um", "휨", 1.0), ("s_shape_um", "S 자", 1.0), ("edge_bow_um", "edge_bow", 1.0), ("zigzag_um_per_100", "지그재그 /100층", 1.0),
    ("zigzag_alt_rms_um", "지그재그 rms", 1.0), ("parity_offset_error_um", "홀짝 엇갈림", 1.0), ("twist_um_per_100", "비틀림 /100층", 1.0),
    ("scale_profile_um", "배율 프로파일", 1.0), ("scale_drift_um_per_100", "배율 drift /100층", 1.0), ("period_amp_um", "주기 진폭", 1.0),
    ("envelope_rms_um", "envelope rms", 1.0), ("envelope_p99_um", "envelope p99", 1.0), ("anisotropy_drift_um_per_100", "비등방 drift /100층", 1.0),
    ("anisotropy_profile_um", "비등방 프로파일", 1.0), ("shear_drift_um_per_100", "shear drift /100층", 1.0), ("anisotropy_mean_um", "비등방 평균", 1.0),
    ("shear_mean_um", "shear 평균", 1.0), ("rot_mean_um", "회전 평균", 1.0), ("scale_mean_um", "배율 평균", 1.0),
]


def _dummy_unknown(src: object) -> bool:
    try:
        d = src if isinstance(src, dict) else json.loads(src) if isinstance(src, str) and src.startswith("{") else {}
    except ValueError:
        return False
    return bool(d.get("dummy_unknown"))


def clean(bf: pd.DataFrame) -> pd.DataFrame:
    """The bars the usual is counted from (module doc)."""
    ok = bf["status"].eq("valid") if "status" in bf else pd.Series(True, index=bf.index)
    if "usable" in bf:
        ok &= bf["usable"].fillna(False).astype(bool)
    if "src" in bf:
        ok &= ~bf["src"].map(_dummy_unknown)
    return bf[ok]


def _stamp(ds: Path) -> str:
    try:
        info = json.loads((ds / "dataset.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    return f"{info.get('updated') or info.get('created') or ''}|{info.get('n_bars', '')}"


def table(bf: pd.DataFrame) -> pd.DataFrame:
    """The usual per (level, equip_id, product, index): n · median · mad — level 'model' (equipment x model) · 'equip' ·
    'all' (the data set; equip_id = product = '')."""
    c = clean(bf)
    keys = [k for k, _, _ in INDICES if k in c.columns]
    long = c[["equip_id", "product", *keys]].melt(id_vars=["equip_id", "product"], var_name="index", value_name="v").dropna(subset=["v"])
    long["equip_id"] = long["equip_id"].astype(str)
    long["product"] = long["product"].astype(str)
    out = []
    for level, by in (("model", ["equip_id", "product", "index"]), ("equip", ["equip_id", "index"]), ("all", ["index"])):
        g = long.groupby(by)["v"]
        med = g.median().rename("median")
        mad = long.join(med, on=by).assign(d=lambda x: (x["v"] - x["median"]).abs()).groupby(by)["d"].median().rename("mad")
        t = pd.concat([g.size().rename("n"), med, mad], axis=1).reset_index()
        for col in ("equip_id", "product"):
            if col not in t:
                t[col] = ""
        t["level"] = level
        out.append(t[["level", "equip_id", "product", "index", "n", "median", "mad"]])
    return pd.concat(out, ignore_index=True)


def cached_table(ds: Path, bf: pd.DataFrame) -> pd.DataFrame:
    """table() kept in the data set's folder with its stamp — a changed data set counts again."""
    import pyarrow as pa
    import pyarrow.parquet as pq
    f, stamp = ds / CACHE, _stamp(ds)
    if f.exists():
        try:
            t = pq.read_table(f)
            if (t.schema.metadata or {}).get(b"stamp", b"").decode() == stamp:
                return t.to_pandas()
            f.unlink()
        except Exception:  # noqa: BLE001 — a broken cache is counted again
            f.unlink(missing_ok=True)
    tab = table(bf)
    try:
        at = pa.Table.from_pandas(tab, preserve_index=False)
        pq.write_table(at.replace_schema_metadata({**(at.schema.metadata or {}), b"stamp": stamp.encode()}), f)
    except OSError:
        pass  # (not kept: counted again next time)
    return tab


def bar_norm(bf: pd.DataFrame, tab: pd.DataFrame, uid: str) -> dict:
    """One bar: per index its value · the group used (level · n) · median · mad · z (signed MADs from the median) · the
    percentile among the data set's clean bars · signed (the column takes both signs)."""
    row = bf[bf["uid"].astype(str) == uid]
    if row.empty:
        return {"uid": uid, "found": False, "indices": []}
    r = row.iloc[-1]
    eq, prod = str(r["equip_id"]), str(r["product"])
    c = clean(bf)
    out = []
    for key, words, scale in INDICES:
        if key not in bf.columns:
            continue
        v = r[key]
        if v is None or (isinstance(v, float) and np.isnan(v)):
            continue
        g = None
        for level, e, p in (("model", eq, prod), ("equip", eq, ""), ("all", "", "")):
            m = tab[(tab["level"] == level) & (tab["equip_id"] == e) & (tab["product"] == p) & (tab["index"] == key)]
            if not m.empty and int(m.iloc[0]["n"]) >= MIN_GROUP:
                g = m.iloc[0]
                break
        col = c[key].dropna().to_numpy(dtype=float)
        pct = float((col < float(v)).mean() * 100 + (col == float(v)).mean() * 50) if col.size else None
        mad = float(g["mad"]) if g is not None else None
        z = (float(v) - float(g["median"])) / (MAD_K * mad) if g is not None and mad and mad > 0 else None
        out.append({"key": key, "words": words, "scale": scale, "value": float(v), "signed": bool(col.size and (col < 0).any()),
                    "level": g["level"] if g is not None else None, "n": int(g["n"]) if g is not None else 0,
                    "median": float(g["median"]) if g is not None else None, "mad": mad, "z": z, "pct": pct})
    return {"uid": uid, "found": True, "equip_id": eq, "product": prod, "min_group": MIN_GROUP, "indices": out}
