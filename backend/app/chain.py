"""③ 품질 사슬 (PLAN H9): one roll's bars in the matrix order, three rows that line up — the final grade, the margin
each group / factor used at the bar's cause layer (the bar table's margin_groups / margin_factors, the same numbers
as the ④ cause panel) with the B and C limits, and a shape index (default: the index of the roll's main factor) —
and a rule-based one-line conclusion ("경사 (Tilt) 이(가) 커지며 bar 8부터 B, bar 12부터 C")."""

from __future__ import annotations

import json
from collections import Counter

import numpy as np
import pandas as pd

from barshape import labels

from . import aggregate as agg
from . import quality
from .matrix import MATRIX_METRICS
from .store import store

# the shape index that goes with each factor (the third row's default)
FACTOR_METRIC = {"f_tilt": "Tilt", "f_bow": "Bow", "f_zigzag": "Zigzag", "f_scale_profile": "Scale", "f_scale_drift": "Scale",
                 "f_twist": "Twist", "f_envelope": "Envelope", "f_scale_jitter": "Envelope", "f_rotation_jitter": "Envelope",
                 "f_shear_jitter": "Envelope", "f_residual": "Envelope", "f_datum": "Overlap"}
# the third row's name: the dictionary's "한글 (English)" of the index shown (rc4: never the bare matrix key)
METRIC_NAME = {"Tilt": "tilt", "Bow": "bow", "Zigzag": "zigzag", "Scale": "scale_profile", "Twist": "twist",
               "Envelope": "envelope_index", "Overlap": "overlap_loss", "BSI": "bsi", "Tilt_MD": "tilt_md", "Tilt_CD": "tilt_cd"}
TREND_RHO = 0.3  # |Spearman ρ| over the bars for "커지며 / 작아지며"


def _json(v) -> dict:
    try:
        return json.loads(v) if isinstance(v, str) and v else {}
    except ValueError:
        return {}


def _str(v) -> str | None:
    """A bar-table text cell: None for NaN / empty (bars without a cause split)."""
    return v if isinstance(v, str) and v else None


def _value(spec: dict, r) -> float | None:
    v = getattr(r, spec["col"], None)
    if v is None or (isinstance(v, float) and not np.isfinite(v)) or pd.isna(v):
        return None
    v = float(v) * spec.get("scale", 1.0)
    return abs(v) if spec.get("abs") else v


def _limits(uid: str) -> tuple[float | None, float | None, float | None]:
    """The A, B and C limits of the bar's last layer (the margin table), None when the bar has none: the bar falls to
    B when it used more than 100 − A %p, to C beyond 100 − B."""
    from .store import bar_margin
    try:
        mg = bar_margin(uid, store.key)
    except Exception:  # noqa: BLE001 — limits are a drawing aid
        mg = None
    if not mg:
        return None, None, None
    out = []
    for k in ("A", "B", "C"):
        v = pd.to_numeric(pd.Series(mg.get(k, [])), errors="coerce").dropna()
        out.append(float(v.iloc[-1]) if len(v) else None)
    return out[0], out[1], out[2]


def chain(eq: str, product: str, roll: str, metric: str | None = None) -> dict:
    g = agg.ordered(eq, product)
    h = g[(g["roll_id"].astype(str) == str(roll)) & (g["status"] == "valid")]
    if h.empty:
        raise KeyError(roll)
    q = quality.bar_quality()
    bars = []
    for pos, r in enumerate(h.itertuples(), start=1):
        fin = quality.grade_letter(q.at[r.uid, "final"]) if r.uid in q.index else None
        fm = q.at[r.uid, "final_margin"] if r.uid in q.index and "final_margin" in q else np.nan
        la, lb, lc = _limits(r.uid)
        bars.append({"pos": pos, "uid": r.uid, "label": r.label, "final_grade": fin,
                     "final_margin": None if pd.isna(fm) else round(float(fm), 3),
                     "groups": _json(getattr(r, "margin_groups", None)), "factors": _json(getattr(r, "margin_factors", None)),
                     "main_factor": _str(getattr(r, "margin_main_factor", None)),
                     "main_group": _str(getattr(r, "margin_main_group", None)), "limit_a": la, "limit_b": lb, "limit_c": lc, "_r": r})
    worse = [b for b in bars if b["final_grade"] and b["final_grade"] != "A" and b["main_factor"]]
    main = Counter(b["main_factor"] for b in worse).most_common(1)[0][0] if worse else None
    # fix 20: the main group first, then the factor inside it (the rule table Q1)
    gw = Counter(b["main_group"] for b in worse if b["main_group"])
    mgroup, gn = gw.most_common(1)[0] if gw else (None, 0)
    fin = Counter(b["main_factor"] for b in worse if b["main_group"] == mgroup) if mgroup else Counter()
    mfac = fin.most_common(1)[0][0] if fin else main
    if metric is None or metric not in MATRIX_METRICS or MATRIX_METRICS[metric].get("quality") or MATRIX_METRICS[metric]["kind"] == "categorical":
        metric = FACTOR_METRIC.get(main or "", "Tilt")
    spec = MATRIX_METRICS[metric]
    for b in bars:
        b["value"] = _value(spec, b.pop("_r"))
    first = {}
    for cut in ("B", "C"):
        hit = next((b for b in bars if b["final_grade"] and "ABCDE".index(b["final_grade"]) >= "ABCDE".index(cut)), None)
        first[cut] = hit["pos"] if hit else None
    vals = [(b["pos"], b["value"]) for b in bars if b["value"] is not None]
    rho = None
    if len(vals) >= 5:
        x, y = np.array(vals, float).T
        rho = float(pd.Series(x).rank().corr(pd.Series(y).rank()))
    return _clean({"equip_id": eq, "product": product, "roll_id": str(roll), "metric": metric,
            "metric_label": labels.name(METRIC_NAME[metric]) if metric in METRIC_NAME else spec["label"],
            "unit": spec["unit"], "main_factor": main, "rho": rho, "first_b": first["B"], "first_c": first["C"],
            **_conclusion_of(mgroup, gn / len(worse) if worse else 0.0, mfac, rho, first, any(b["final_grade"] for b in bars)), "bars": bars})


def _conclusion_of(group, share, factor, rho, first, graded) -> dict:
    from .conclude import conclude_chain  # noqa: PLC0415
    c = conclude_chain(group, share, factor, rho, first, graded)
    return {"conclusion": c["text"], "conclusion_fragments": c["fragments"]}


def _clean(x):
    """JSON-safe: non-finite floats → None, numpy scalars → Python."""
    if isinstance(x, dict):
        return {k: _clean(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_clean(v) for v in x]
    if isinstance(x, (float, np.floating)):
        return float(x) if np.isfinite(x) else None
    if isinstance(x, np.integer):
        return int(x)
    return x


def conclusion(main: str | None, rho: float | None, first: dict, graded: bool = True, group: str | None = None,
               share: float = 1.0) -> str:
    """The conclusion line (docs/D3_conclusion_rules.md 4장 Q rules, app/conclude.conclude_chain)."""
    from .conclude import conclude_chain  # noqa: PLC0415
    return conclude_chain(group, share, main, rho, first, graded)["text"]
