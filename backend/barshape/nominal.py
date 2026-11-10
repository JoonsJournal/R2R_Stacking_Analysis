"""Per-product design constants (pattern_nominal/{PRODUCT}.json, design v0.3 §3.5).

Every value here is a placeholder [확인필요] until confirmed from the pattern drawing.
Corner design coordinates: TL=(−a,+b), TR=(+a,+b), BR=(+a,−b), BL=(−a,−b); x = MD, y = up/CD.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

CANONICAL_CORNERS = ["TL", "TR", "BR", "BL"]
CORNER_SIGNS = {"TL": (-1, 1), "TR": (1, 1), "BR": (1, -1), "BL": (-1, -1)}
LEGACY_FP_CORNER = {"FP1": "TL", "FP2": "TR", "FP3": "BR", "FP4": "BL"}
# camera layouts of the DB source by camera count (docs/PLAN_v2_db.md 2.5); ML / MR = middle of the
# left / right side (−a, 0) / (+a, 0). A pattern_nominal file may override them under "layouts".
LAYOUTS = {
    4: {"FP1": "TL", "FP3": "TR", "FP2": "BL", "FP4": "BR"},
    5: {"FP1": "TL", "FP4": "TR", "FP2": "ML", "FP3": "BL", "FP5": "BR"},
    6: {"FP1": "TL", "FP4": "TR", "FP2": "ML", "FP5": "MR", "FP3": "BL", "FP6": "BR"},
}
MID_SIGNS = {"ML": (-1, 0), "MR": (1, 0)}
DISPLAY_ONLY_KEYS = {"pattern_pitch_mm", "_pattern_pitch_note", "layer_thickness_um", "_layer_thickness_note"}


@dataclass
class Nominal:
    name: str  # file stem the values came from
    a: float
    b: float
    channels: dict  # "FP1" -> "TL" | ... | None (no known design corner)
    extra_xy: dict  # "FP5" -> [x, y] µm design coordinate for non-corner channels, or None
    parity_even: np.ndarray  # (2,) design offset of even layers (µm)
    parity_odd: np.ndarray  # (2,) design offset of odd layers (µm)
    layer_pitch_mm: float = 10.0
    is_default: bool = False  # True when the product had no own file and default.json was used
    raw: dict = field(default_factory=dict)

    @classmethod
    def from_dict(cls, name: str, d: dict, is_default: bool = False) -> "Nominal":
        channels = d.get("channels") or d.get("fp_corner") or LEGACY_FP_CORNER
        po = d.get("parity_offset_um", {})
        even = po.get("even", {})
        odd = po.get("odd", {})
        return cls(
            name=name, a=float(d["a_um"]), b=float(d["b_um"]),
            channels={k: v for k, v in channels.items()},
            extra_xy={k: v for k, v in d.get("channel_xy_um", {}).items()},
            parity_even=np.array([float(even.get("dx", 0.0)), float(even.get("dy", 0.0))]),
            parity_odd=np.array([float(odd.get("dx", 0.0)), float(odd.get("dy", 0.0))]),
            layer_pitch_mm=float(d.get("layer_pitch_mm", 10.0)),
            is_default=is_default, raw=d,
        )

    def corner_xy(self, corner: str) -> np.ndarray:
        sx, sy = CORNER_SIGNS[corner]
        return np.array([sx * self.a, sy * self.b])

    def channel_xy(self, ch: str) -> np.ndarray | None:
        """Design coordinate of an FP channel, or None if unknown."""
        corner = self.channels.get(ch)
        if corner in CORNER_SIGNS:
            return self.corner_xy(corner)
        xy = self.extra_xy.get(ch)
        return None if xy is None else np.asarray(xy, dtype=float)

    def corner_channels(self) -> list[str]:
        """FP channel names in canonical corner order TL, TR, BR, BL."""
        inv = {v: k for k, v in self.channels.items() if v in CORNER_SIGNS}
        missing = [c for c in CANONICAL_CORNERS if c not in inv]
        if missing:
            raise ValueError(f"pattern_nominal {self.name}: no channel mapped to corners {missing}")
        return [inv[c] for c in CANONICAL_CORNERS]

    def design_points(self, chans: list[str]) -> np.ndarray:
        """(n, 2) design coordinates for the given channels (channels without one are an error)."""
        pts = [self.channel_xy(c) for c in chans]
        if any(p is None for p in pts):
            raise ValueError(f"pattern_nominal {self.name}: no design coordinate for "
                             f"{[c for c, p in zip(chans, pts) if p is None]}")
        return np.stack(pts)

    def parity_offset(self, layer_idx: np.ndarray, odd: np.ndarray | None = None) -> np.ndarray:
        """(N, 2) design offset per layer: even layers → parity_even, odd → parity_odd. `odd` = the
        normalised odd column (D4), else the layer numbers' parity."""
        o = np.asarray(layer_idx) % 2 == 1 if odd is None else np.asarray(odd, dtype=bool)
        return np.where(o[:, None], self.parity_odd[None], self.parity_even[None])

    @property
    def pattern_pitch_mm(self) -> float | None:
        """Web length per stacked layer for display axes only (None = unknown) [확인필요]."""
        v = self.raw.get("pattern_pitch_mm")
        return float(v) if isinstance(v, (int, float)) and v > 0 else None

    @property
    def layer_thickness_um(self) -> float | None:
        """Stacked layer thickness (µm) for the 3D Z scale only (None = unknown) [확인필요]."""
        v = self.raw.get("layer_thickness_um")
        return float(v) if isinstance(v, (int, float)) and v > 0 else None

    def for_source(self, layout: int | None, design_offset: bool = True) -> "Nominal":
        """This product's constants for one bar of a source: the camera layout picks the channel map
        (a, b stay the product's), and design_offset=False drops the odd/even design offset (the DB
        source corrects values with AB_STACK before the engine)."""
        out = Nominal(**self.__dict__)
        layouts = {int(k): v for k, v in (self.raw.get("layouts") or {}).items()}
        lay = layouts.get(layout) or LAYOUTS.get(layout) if layout else None
        if lay:
            out.channels = {ch: (pos if pos in CORNER_SIGNS else None) for ch, pos in lay.items()}
            out.extra_xy = {ch: [MID_SIGNS[pos][0] * self.a, MID_SIGNS[pos][1] * self.b]
                            for ch, pos in lay.items() if pos in MID_SIGNS}
        if not design_offset:
            out.parity_even = np.zeros(2)
            out.parity_odd = np.zeros(2)
        return out

    def with_ab_stack(self, stacking: str | None, ab_stack) -> "Nominal":
        """DB bars (rc5: raw FP stored): Y stacking = the odd layers' Y is low by AB_STACK_Y, removed as the
        odd layers' design offset (0, −AB_STACK_Y); X stacking values are already corrected by the
        equipment; no stacking → none."""
        out = Nominal(**self.__dict__)
        out.parity_even = np.zeros(2)
        out.parity_odd = np.array([0.0, -float((ab_stack or [0, 0])[1])]) if stacking == "Y" else np.zeros(2)
        return out

    def corners(self) -> list[dict]:
        """Canonical corners in engine order (displacement columns l1..l4 = TL, TR, BR, BL) with the
        FP channel mapped to each and its design coordinate (µm)."""
        chans = self.corner_channels()
        return [{"corner": c, "channel": ch, "xy_um": self.corner_xy(c).tolist()} for c, ch in zip(CANONICAL_CORNERS, chans)]

    def digest(self) -> str:
        # display-only keys never invalidate computed indices
        d = {k: v for k, v in self.raw.items() if k not in DISPLAY_ONLY_KEYS}
        return hashlib.sha256(json.dumps(d, sort_keys=True).encode()).hexdigest()[:12]


def load_dir(meta_dir: Path) -> dict[str, Nominal]:
    """All nominal files: pattern_nominal/*.json, plus legacy pattern_nominal.json as 'synthetic_v0'."""
    meta_dir = Path(meta_dir)
    out: dict[str, Nominal] = {}
    legacy = meta_dir / "pattern_nominal.json"
    if legacy.exists():
        out["synthetic_v0"] = Nominal.from_dict("synthetic_v0", json.loads(legacy.read_text(encoding="utf-8")))
    d = meta_dir / "pattern_nominal"
    if d.is_dir():
        for p in sorted(d.glob("*.json")):
            out[p.stem] = Nominal.from_dict(p.stem, json.loads(p.read_text(encoding="utf-8")))
    return out


def resolve(nominals: dict[str, Nominal], product: str, fallback: str = "default") -> Nominal:
    """Product's own file if present, else `fallback` (flagged is_default when that is default.json)."""
    if product in nominals:
        return nominals[product]
    if fallback not in nominals:
        raise KeyError(f"no pattern_nominal for product {product!r} and no {fallback}.json")
    n = nominals[fallback]
    return Nominal(**{**n.__dict__, "is_default": fallback == "default"})
