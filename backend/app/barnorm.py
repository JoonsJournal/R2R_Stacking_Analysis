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
K = 3.0  # (U-140 · 검토 S7-41a §2-1: off the usual = |value − median| ≥ 3 × 1.4826 × MAD — 3σ were it normal; fixed)
SIGMA_PER_MAD = 1.4826  # (검토 S7-43 §2: k is in σ units — z_mad stays plain MADs on screen)
K_MAD = K * SIGMA_PER_MAD
# (a bar's labels: the off indices with the largest |z|, one per family — tilt · its X · Y are one; the zigzags · the envelopes too)
FAMILY = {"tilt_x_um_per_layer": "tilt_um_per_layer", "tilt_y_um_per_layer": "tilt_um_per_layer", "zigzag_alt_rms_um": "zigzag_um_per_100", "envelope_p99_um": "envelope_rms_um"}
LABEL_WORDS = {"parity_offset_error_um": "엇갈림 변동"}  # (U-140 ③: the stagger judged against its usual only — the recipe's offset is a value)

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


def why_not_clean(r: pd.Series) -> str | None:
    """Why a bar is not counted in the usual (None: it is) — NG · unusable · dummy unknown (review S6-2 §2a ②)."""
    if "status" in r and r["status"] != "valid":
        return "ng"
    if "usable" in r and r["usable"] is not None and not bool(r["usable"]):
        return "unusable"
    if "src" in r and _dummy_unknown(r["src"]):
        return "dummy_unknown"
    return None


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
    return f"{info.get('updated') or info.get('created') or ''}|{info.get('n_bars', '')}|{info.get('cache_key') or ''}"  # (review S6-2 §2a: the engine's fingerprint too — computed again: counted again)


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


class Ctx:
    """What a bar's answer reads, counted once (6단계 — many bars at once): the clean bars' sorted columns (the percentile by
    binary search) · whether a column takes both signs · the usual looked up by (level, equip, product, index)."""

    def __init__(self, bf: pd.DataFrame, tab: pd.DataFrame):
        c = clean(bf)
        self.bf = bf.set_index(bf["uid"].astype(str), drop=False)
        self.cols = {k: np.sort(c[k].dropna().to_numpy(dtype=float)) for k, _, _ in INDICES if k in c.columns}
        self.usual = {(r.level, r.equip_id, r.product, r.index): r for r in tab.itertuples(index=False)}
        # (U-140: the data set's percentiles shown beside — the clean bars' p50 · p90 · p95, counted per data set, never fixed)
        # (검토 S7-43 §2-2: a signed index's percentiles are of its size |value| — a signed p50 sits near 0 and says nothing)
        self.signed = {k: bool(v.size and v[0] < 0) for k, v in self.cols.items()}
        self.pcts = {k: tuple(float(x) for x in np.percentile(np.abs(v) if self.signed[k] else v, (50, 90, 95))) if v.size else (None, None, None) for k, v in self.cols.items()}


def bar_norm(bf: pd.DataFrame, tab: pd.DataFrame, uid: str, ctx: Ctx | None = None, mixed: bool = False) -> dict:
    """One bar (module doc) — `ctx`: counted once for many bars · `mixed`: the data set was loaded before the receiving side
    split the dummy layers (U-133 `dummy_reload`) — every bar may carry them, so each says so ('dummy_mixed' — review S6-9 §4);
    the usual is still counted from them (else this data set has none) — its words say '참고'."""
    cx = ctx or Ctx(bf, tab)
    if uid not in cx.bf.index:
        return {"uid": uid, "found": False, "indices": []}
    r = cx.bf.loc[[uid]].iloc[-1]
    eq, prod = str(r["equip_id"]), str(r["product"])
    whole = bool(pd.isna(r.get("equip_id")) or pd.isna(r.get("product")))  # (no equipment · model: the data set's usual only)
    why = why_not_clean(r) or ('dummy_mixed' if mixed else None)
    out = []
    for key, words, scale in INDICES:
        if key not in cx.cols:
            continue
        v = r[key]
        if v is None or (isinstance(v, float) and np.isnan(v)):
            continue
        g = None
        for level, e, p in ((("all", "", ""),) if whole else (("model", eq, prod), ("equip", eq, ""), ("all", "", ""))):
            m = cx.usual.get((level, e, p, key))
            if m is not None and int(m.n) >= MIN_GROUP:
                g = m
                break
        col = cx.cols[key]
        x = float(v)
        pct = float((np.searchsorted(col, x, "left") + np.searchsorted(col, x, "right")) / 2 / col.size * 100) if col.size else None
        mad = float(g.mad) if g is not None else None
        z = (x - float(g.median)) / mad if g is not None and mad and mad > 0 else None  # (review S6-2 §2a ①: plain MADs — U-140's k is in MADs)
        p50, p90, p95 = cx.pcts.get(key, (None, None, None))
        out.append({"key": key, "words": words, "scale": scale, "value": x, "signed": bool(col.size and col[0] < 0),
                    "level": g.level if g is not None else None, "n": int(g.n) if g is not None else 0,
                    "median": float(g.median) if g is not None else None, "mad": mad, "z_mad": z, "pct": pct,
                    "p50": p50, "p90": p90, "p95": p95, "pct_abs": cx.signed.get(key, False),
                    "out": bool(why is None and z is not None and abs(z) >= K_MAD)})  # (검토 S7-43 §2-1: a bar not clean is not judged)
    return {"uid": uid, "found": True, "equip_id": eq, "product": prod, "min_group": MIN_GROUP, "k": K, "k_mad": round(K_MAD, 2), "clean": why is None, "why": why,
            "indices": out, "labels": labels(out)}


def labels(indices: list[dict]) -> list[dict]:
    """U-140 ②: the bar's largest one or two kinds — the off indices by |z|, one per family, in the words of the table
    (the stagger as '엇갈림 변동'). None off → [] (the screen says '평소 범위')."""
    seen, out = set(), []
    for x in sorted((i for i in indices if i.get("out")), key=lambda i: -abs(i["z_mad"])):
        fam = FAMILY.get(x["key"], x["key"])
        if fam in seen:
            continue
        seen.add(fam)
        out.append({"key": x["key"], "words": LABEL_WORDS.get(x["key"], x["words"]), "z_mad": x["z_mad"]})
        if len(out) == 2:
            break
    return out


def bars_norm(bf: pd.DataFrame, tab: pd.DataFrame, uids: list[str], mixed: bool = False) -> dict:
    """Many bars (6단계 형상 지수 — one table): each bar's answer, counted once · the found ones only (`missing`: the others)."""
    cx = Ctx(bf, tab)
    rows = [bar_norm(bf, tab, u, cx, mixed) for u in dict.fromkeys(uids)]
    return {"bars": [x for x in rows if x["found"]], "missing": [x["uid"] for x in rows if not x["found"]], "min_group": MIN_GROUP}
