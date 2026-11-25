"""PLAN K3 · K4 (common 2.4 · 2.5): what the roll and the equipment know, handed down to one bar when it is opened
(not stored — the baseline moves as data is added, the bar is not recomputed).

  baseline     per index the median and quartiles of the same equipment × model (≥ BASELINE_MIN bars): this bar's
               value, "n× the usual" (against the median) and its percentile
  recurring    this bar's events that also occur in other bars of its roll — same signal and kind within ±RECUR_LAYERS
               layers — in ≥ RECUR_BARS bars and ≥ RECUR_SHARE of the roll's bars
  stop         the pause before it (≥ 30 min), restarted, its place in the roll ("16개 중 12번째")
  change       the roll's change points of the bar indices (barshape.datumtrend.change_points) — this bar on one / right after
  datum        this bar's Datum against the roll's (the Datum trend: its translation, the roll's series for a sparkline)
  equipment    the equipment's index medians against all equipments' (≥ 1.5× is a character)
  flags (K4)   기준 불확실 · 한 카메라 의심 · 측정 정리 많음 · 카메라 OFF · 재시작·미완 — a result is never hidden, only flagged
A part without enough data is None.
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from barshape import datumtrend as dt

from . import layer_name
from .store import bar_segments, store

BASELINE_MIN = 30
BASELINE_FEW = 15  # fix 24: 15 … 29 bars → the usual shown faint ("표본 적음, 참고")
RECUR_LAYERS = 5
RECUR_BARS = 3
RECUR_SHARE = 0.3
PAUSE_MIN = 30.0
CLEANED_SHARE = 0.05
EQUIP_CHARACTER = 1.5
# the index cards' columns (④): key → (column, display name, unit, absolute value)
INDICES = {"tilt": ("tilt_um_per_layer", "경사 (Tilt)", "µm/층", True), "bow": ("bow_um", "휨 (Bow)", "µm", True),
           "zigzag": ("zigzag_um_per_100", "엇갈림 드리프트 (Zigzag)", "µm/100층", True),
           "scale": ("scale_profile_um", "간격 프로파일 (Scale-profile)", "µm", True),
           "twist": ("twist_um_per_100", "비틀림 (Twist)", "µm/100층", True), "overlap": ("overlap_loss_um", "겹침 손실 (Overlap)", "µm", False),
           "bsi": ("bsi", "BSI", "", False)}


def context(uid: str, key: str) -> dict:
    bf = store.bf
    row = bf[bf.uid == uid]
    if row.empty:
        raise KeyError(uid)
    r = row.iloc[0]
    same = store.frame(r["equip_id"], r["product"])
    valid = same[same["status"] == "valid"]
    roll = _roll_bars(same, r)
    out = {"uid": uid, "baseline": _baseline(valid, r), "stop": _stop(roll, r), "recurring": _recurring(roll, uid),
           "change": _change(roll, uid), "datum": _datum(roll, uid, key), "equipment": _equipment(bf, valid, r),
           "equip_profile": _equip_profile(str(r["equip_id"]))}
    out["flags"] = flags(uid, r, out, key)
    return out


def _roll_bars(same: pd.DataFrame, r) -> pd.DataFrame:
    g = same[(same["roll_id"].astype(str) == str(r["roll_id"])) & same["status"].isin(["valid", "ng"])]
    return g.sort_values(["start_time", "seg_no"]).groupby("bar_id", sort=False).tail(1).reset_index(drop=True)


def _num(v) -> float:
    try:
        v = float(v)
    except (TypeError, ValueError):
        return np.nan
    return v


def _baseline(valid: pd.DataFrame, r) -> dict | None:
    if len(valid) < BASELINE_FEW:
        return None
    out = {}
    for k, (col, name, unit, absolute) in INDICES.items():
        if col not in valid:
            continue
        s = pd.to_numeric(valid[col], errors="coerce").dropna()
        s = s.abs() if absolute else s
        v = _num(r.get(col))
        v = abs(v) if absolute and np.isfinite(v) else v
        if len(s) < BASELINE_FEW or not np.isfinite(v):
            continue
        med = float(s.median())
        out[k] = {"name": name, "unit": unit, "value": v, "median": med, "q1": float(s.quantile(0.25)), "q3": float(s.quantile(0.75)),
                  "ratio": v / med if med else None, "percentile": float((s <= v).mean() * 100), "n": int(len(s)),
                  "few": bool(len(s) < BASELINE_MIN)}
    return out or None


def _stop(roll: pd.DataFrame, r) -> dict | None:
    if roll.empty:
        return None
    i = roll.index[roll["uid"] == r["uid"]]
    pos = int(i[0]) if len(i) else None
    gap = None
    if pos:
        a, b = pd.to_datetime(roll.at[pos - 1, "end_time"]), pd.to_datetime(roll.at[pos, "start_time"])
        if pd.notna(a) and pd.notna(b):
            m = (b - a).total_seconds() / 60
            gap = round(m, 1) if m >= PAUSE_MIN else None
    fl = json.loads(r["flags"]) if isinstance(r.get("flags"), str) else {}
    return {"position": None if pos is None else pos + 1, "n_in_roll": int(len(roll)), "pause_before_min": gap,
            "restarted": bool(fl.get("restarts", 0)) or int(r.get("n_segments", 1) or 1) > 1, "ng": r["status"] == "ng"}


def _recurring(roll: pd.DataFrame, uid: str) -> list[dict] | None:
    if len(roll) < RECUR_BARS:
        return None
    evs = {u: bar_segments(u, store.key)["events"] for u in roll["uid"]}
    mine = [e for e in evs.get(uid, []) if e["kind"] in ("step", "kink")]
    out = []
    for e in mine:
        bars = [u for u, es in evs.items() if any(x["signal"] == e["signal"] and x["kind"] == e["kind"] and abs(x["layer"] - e["layer"]) <= RECUR_LAYERS for x in es)]
        share = len(bars) / len(roll)
        if len(bars) >= RECUR_BARS and share >= RECUR_SHARE:
            out.append({"layer": e["layer"], "signal": e["signal"], "kind": e["kind"], "n_bars": len(bars), "n_roll": int(len(roll)), "share": share})
    return out


def _change(roll: pd.DataFrame, uid: str) -> dict | None:
    if len(roll) < 2 * dt.MIN_BARS:
        return None
    i = roll.index[roll["uid"] == uid]
    if not len(i):
        return None
    pos = int(i[0])
    hits = []
    for k, (col, name, _unit, absolute) in INDICES.items():
        if col not in roll:
            continue
        v = pd.to_numeric(roll[col], errors="coerce").to_numpy(float)
        cp = dt.change_points(np.abs(v) if absolute else v)
        for j, s in enumerate(cp["starts"]):
            if s == pos or s == pos - 1:
                hits.append({"index": k, "name": name, "at": int(s) + 1, "this": s == pos, "before": cp["means"][j], "after": cp["means"][j + 1]})
    return {"position": pos + 1, "hits": hits}


def _datum(roll: pd.DataFrame, uid: str, key: str) -> dict | None:
    from .datumtrend import datum_trend
    if len(roll) < 3:
        return None
    r = store.memo(("datum-trend", str(roll.at[0, "equip_id"]), str(roll.at[0, "product"]), (str(roll.at[0, "roll_id"]),), key),
                   lambda: datum_trend(str(roll.at[0, "equip_id"]), str(roll.at[0, "product"]), [str(roll.at[0, "roll_id"])], key))
    idx = [b["uid"] for b in r["bars"]]
    if uid not in idx:
        return None
    j = idx.index(uid)
    md, cd = r["components"]["translation_md"], r["components"]["translation_cd"]
    mag = [None if a is None or b is None else float(np.hypot(a, b)) for a, b in zip(md, cd)]
    ok = [m for m in mag if m is not None]
    return {"index": j, "translation_md": md, "translation_cd": cd, "magnitude": mag[j],
            "rank": None if mag[j] is None else int(sum(m <= mag[j] for m in ok)), "n": len(ok)}


def _equipment(bf: pd.DataFrame, valid: pd.DataFrame, r) -> list[dict] | None:
    allv = bf[bf["status"] == "valid"]
    if allv["equip_id"].nunique() < 3 or len(valid) < BASELINE_MIN:
        return None
    out = []
    for k, (col, name, _unit, absolute) in INDICES.items():
        if col not in allv or k == "bsi":
            continue
        f = (lambda s: pd.to_numeric(s, errors="coerce").abs()) if absolute else (lambda s: pd.to_numeric(s, errors="coerce"))  # noqa: E731
        mine = float(f(valid[col]).median())
        per = allv.assign(_v=f(allv[col])).groupby("equip_id")["_v"].median()
        ref = float(per.median())
        if ref and np.isfinite(mine) and mine / ref >= EQUIP_CHARACTER:
            out.append({"index": k, "name": name, "ratio": mine / ref})
    return out


def _equip_profile(eq: str) -> dict | None:
    """Fix 24: what is common on this equipment (② 진단): the factor it uses more than all (CI above 0, the largest)
    and the camera its bars' decisive points gather on (≥ 50 % of ≥ 10). None without DB margins."""
    from . import compare  # noqa: PLC0415
    try:
        d = compare.diagnose(eq)
    except Exception:  # noqa: BLE001 — a hint
        return None
    if not d.get("available"):
        return None
    top = next((p for p in d.get("profile", []) if p["ci_lo"] > 0), None)
    cams = d.get("cameras") or []
    tot = sum(c["n"] for c in cams)
    cam = cams[0]["cam"] if cams and tot >= 10 and cams[0]["n"] / tot >= 0.5 else None
    return {"factor": top["factor"] if top else None, "factor_name": top["name"] if top else None, "camera": cam} if top or cam else None


def flags(uid: str, r, ctx: dict, key: str) -> list[dict]:
    """K4: what to read with care (never hides a value)."""
    from .store import bar_cams
    out = []
    seg = bar_segments(uid, key)
    early = [e for e in seg["events"] if e["layer"] <= 20 and e["kind"] in ("step", "spike")]
    sig_bar = sig_roll = None
    c = bar_cams(uid, None, key)
    if c is not None:
        z, d = np.asarray(c["layer_idx"], float), np.asarray(c["d"], float)
        first = z <= 20
        with np.errstate(all="ignore"):
            sig_bar = float(np.nanmean(np.nanstd(d[first], axis=0))) if first.sum() >= 4 else None
    dq = ctx.get("datum")
    if dq is not None:
        sig_roll = None  # the roll's σ_D median: from the trend's quality rows
        from .datumtrend import datum_trend
        rr = store.memo(("datum-trend", str(r["equip_id"]), str(r["product"]), (str(r["roll_id"]),), key),
                        lambda: datum_trend(str(r["equip_id"]), str(r["product"]), [str(r["roll_id"])], key))
        s = [v for v in rr["quality"]["sigma_um"] if v is not None]
        sig_roll = float(np.median(s)) if s else None
    if early or (sig_bar is not None and sig_roll and sig_bar >= 2 * sig_roll):
        why = []
        if sig_bar is not None and sig_roll and sig_bar >= 2 * sig_roll:
            why.append(f"Datum 층 흔들림 {sig_bar:.2f} µm = 롤 평소의 {sig_bar / sig_roll:.1f}배")
        if early:
            why.append(f"Datum 층 안 사건 {', '.join(layer_name.name(e['layer'], layer_name.bar_dummy(uid)) for e in early[:3])}")
        out.append({"key": "datum_uncertain", "text": "기준 불확실", "why": " · ".join(why), "affects": "마진율·등급, 모든 지수", "tone": "caution"})
    single = [s for s in seg["segments"] if s.get("pattern") == "single_cam" and s["class"] != "flat"] + \
             [e for e in seg["events"] if e.get("pattern") == "single_cam" and e["kind"] != "spike"]
    if single:
        cams = sorted({x.get("pattern_cam") for x in single if x.get("pattern_cam")})
        out.append({"key": "single_cam", "text": "한 카메라 의심", "why": f"{', '.join(cams)} 만 움직인 구간·사건 {len(single)}개",
                    "affects": "간격·회전·전단, 그 사건을 포함한 요인", "tone": "caution"})
    n, no = _num(r.get("n_layers")), _num(r.get("n_outlier_layers"))
    if np.isfinite(n) and n > 0 and np.isfinite(no) and no / n >= CLEANED_SHARE:
        out.append({"key": "cleaned", "text": "측정 정리 많음", "why": f"정리된 층 {int(no)}/{int(n)} ({no / n * 100:.0f} %)",
                    "affects": "흔들림, 국부", "tone": "info"})
    fl = json.loads(r["flags"]) if isinstance(r.get("flags"), str) else {}
    if fl.get("cam_off") or fl.get("cam_off_layers"):
        out.append({"key": "cam_off", "text": "카메라 OFF 포함", "why": "OFF 층의 값은 추정", "affects": "그 층들의 값", "tone": "info"})
    st = ctx.get("stop") or {}
    if st.get("restarted") or st.get("ng"):
        out.append({"key": "restart", "text": "미완 (NG)" if st.get("ng") else "재시작", "why": "짧은 층 수의 지수", "affects": "지수", "tone": "info"})
    return out


def roll_recurring(eq: str, product: str, rolls: list[str]) -> list[dict]:
    """K3 반복 층 for ③ (the layer heatmap's lines): per roll, the step / kink layers of the same signal found within
    ±RECUR_LAYERS layers in ≥ RECUR_BARS bars and ≥ RECUR_SHARE of the roll's bars — one entry per cluster (its
    median layer), the same rule as a bar's context."""
    same = store.frame(eq, product)
    out = []
    for roll in rolls:
        g = same[(same["roll_id"].astype(str) == str(roll)) & same["status"].isin(["valid", "ng"])]
        g = g.sort_values(["start_time", "seg_no"]).groupby("bar_id", sort=False).tail(1)
        n = len(g)
        if n < RECUR_BARS:
            continue
        evs = []
        for u in g["uid"]:
            for e in bar_segments(u, store.key)["events"]:
                if e["kind"] in ("step", "kink"):
                    evs.append((e["signal"], e["kind"], int(e["layer"]), u))
        used: set[int] = set()
        evs.sort(key=lambda x: (x[0], x[1], x[2]))
        for i, (sig, kind, layer, _u) in enumerate(evs):
            if i in used:
                continue
            members = [j for j, x in enumerate(evs) if j not in used and x[0] == sig and x[1] == kind and abs(x[2] - layer) <= RECUR_LAYERS]
            bars = {evs[j][3] for j in members}
            if len(bars) >= RECUR_BARS and len(bars) / n >= RECUR_SHARE:
                used.update(members)
                layers = sorted(evs[j][2] for j in members)
                out.append({"roll_id": str(roll), "layer": layers[len(layers) // 2], "from": layers[0], "to": layers[-1],
                            "signal": sig, "kind": kind, "n_bars": len(bars), "n_roll": n})
    return out
