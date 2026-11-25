"""④ decisive layers and the index cards' one-line conclusions (PLAN B5 · B9, rc4 0-1).

  bar_decisive(uid)        barshape.decisive on the bar's stored arrays (its equipment's part only — PLAN P2)
  index_story(uid, index)  for an index card (tilt, bow, zigzag, scale_profile, twist, overlap, …): one sentence from
                           the bar's stored trend segments / events and its decisive layers, with those rows
"""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from barshape import decisive, labels

from . import layer_name
from .store import bar_geometry, bar_layers, bar_margin, bar_segments, store

# index card → the trend signals and the decisive kinds that explain it
STORY = {
    "tilt": (("tilt_md", "tilt_cd"), ("tilt",)),
    "bow": ((), ("bow",)),
    "zigzag": (("zigzag",), ()),
    "scale_profile": (("scale",), ()),
    "scale": (("scale",), ()),
    "twist": (("twist",), ()),
    "overlap": ((), ("overlap",)),
    "envelope": (("jitter",), ()),
    "bsi": (("tilt_md", "tilt_cd", "scale", "twist", "zigzag"), ("overlap", "tilt", "bow")),
}
CLASS_KO = {"up": "늘어남", "down": "줄어듦", "weak_up": "약하게 늘어남", "weak_down": "약하게 줄어듦", "jitter_up": "흔들림 커짐"}
KIND_KO = {"step": "계단", "kink": "꺾임", "spike": "튐"}
PATTERN_KO = {"translation": "전체 이동", "scale": "간격", "rotation": "회전", "shear": "전단", "single_cam": "한 카메라",
              "mixed": "섞임"}


@lru_cache(maxsize=256)
def bar_decisive(uid: str, key: str) -> list[dict]:
    g = bar_geometry(uid)
    base = bar_layers(uid, "datum", None, key)
    z = np.asarray(store.layers[uid]["layer_idx"])
    mg = bar_margin(uid, key)
    margin = None
    if mg is not None:
        db, calc = np.asarray(mg["margin_db"], float), np.asarray(mg["margin_calc"], float)
        margin = np.where(np.isfinite(db), db, calc)
    p = base["params"]
    return decisive.decisive(z, base["d"], g["nom"].a, g["nom"].b, p["tx"], p["ty"], margin)


def bar_overlap(uid: str, key: str) -> dict | None:
    """B7: the bar's all-layer intersection polygon and its edges' layers (barshape.decisive.overlap_polygon)."""
    g = bar_geometry(uid)
    base = bar_layers(uid, "datum", None, key)
    z = np.asarray(store.layers[uid]["layer_idx"])
    return decisive.overlap_polygon(z, base["d"], g["nom"].a, g["nom"].b)


def _num(v, nd=2) -> str:
    return f"{v:+.{nd}f}" if v is not None and np.isfinite(v) else "–"


def index_story(uid: str, index: str, key: str) -> dict:
    sig, kinds = STORY.get(index, ((), ()))
    dn = layer_name.bar_dummy(uid)  # (the machine's layer numbers — U-133; 0 until dummies are received)
    seg = bar_segments(uid, key)
    segs = [s for s in seg["segments"] if s["metric"] in sig]
    evs = [e for e in seg["events"] if e["signal"] in sig]
    dec = [d for d in bar_decisive(uid, key) if d["kind"] in kinds]
    parts = []
    moving = [s for s in segs if s["class"] != "flat"]
    if moving:
        s = max(moving, key=lambda s: abs(s.get("delta_um") or 0.0))
        parts.append(f"{labels.name(s['metric'])} 이 {layer_name.span(s['k_start'], s['k_end'], dn)}에서 {_num(s['delta_um'])} µm "
                     f"{CLASS_KO.get(s['class'], s['class'])} ({_num(s['slope_um_per_100'])} µm/100층, t {s['t_hac']:.1f}"
                     f"{', ' + PATTERN_KO.get(s['pattern'], s['pattern']) + (' ' + s['pattern_cam'] if s.get('pattern_cam') else '') if s.get('pattern') else ''})")
    big = [e for e in evs if e["kind"] in ("step", "kink")]
    if big:
        e = max(big, key=lambda e: abs(e["size"]))
        unit = " µm/100층" if e["kind"] == "kink" else " µm"
        parts.append(f"{layer_name.name(e['layer'], dn)} {KIND_KO[e['kind']]} {_num(e['size'])}{unit} ({PATTERN_KO.get(e['pattern'], e['pattern'])}"
                     f"{' ' + e['pattern_cam'] if e.get('pattern_cam') else ''})")
    if dec:
        by: dict[str, list] = {}
        for d in dec:
            by.setdefault(d["kind"], []).append(d)
        for k, ds in by.items():
            if k == "overlap":
                parts.append("교집합의 변을 만든 층: " + ", ".join(f"{layer_name.name(d['layer'], dn)}({d['side']})" for d in ds))
            elif k in ("tilt", "bow"):
                parts.append(f"{labels.name(k)} 영향 상위 층: " + ", ".join(layer_name.name(d['layer'], dn) for d in ds))
    if not parts:
        parts.append("뚜렷한 추세 구간·사건 없음")
    return {"index": index, "sentence": " · ".join(parts), "segments": segs, "events": evs, "decisive": dec}
