"""Raw camera CSV I/O and metadata joins (design v0.2 §3.1, §3.5)."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

FILENAME_RE = re.compile(r"^(EQ\d{2})_BAR(\d{4})\.csv$")
RAW_COLUMNS = ["Stacking_num", "FP1_X", "FP1_Y", "FP2_X", "FP2_Y", "FP3_X", "FP3_Y", "FP4_X", "FP4_Y"]
FP_COLUMNS = [c.lower() for c in RAW_COLUMNS[1:]]  # fp1_x ... fp4_y
CANONICAL_COLUMNS = ["equip_id", "roll_id", "epoch_id", "bar_id", "layer_idx", "ts", *FP_COLUMNS]
CORNER_SIGNS = {"TL": (-1, 1), "TR": (1, 1), "BR": (1, -1), "BL": (-1, -1)}
CANONICAL_CORNERS = ["TL", "TR", "BR", "BL"]


class RawFormatError(ValueError):
    pass


@dataclass
class Meta:
    nominal: dict
    roll_map: pd.DataFrame
    maintenance: pd.DataFrame

    @property
    def a(self) -> float:
        return float(self.nominal["a_um"])

    @property
    def b(self) -> float:
        return float(self.nominal["b_um"])

    @property
    def layer_pitch_mm(self) -> float:
        return float(self.nominal.get("layer_pitch_mm", 10.0))

    def corner_order(self) -> list[int]:
        """Indices into FP1..FP4 giving canonical corner order TL, TR, BR, BL."""
        mapping = self.nominal.get("fp_corner", {"FP1": "TL", "FP2": "TR", "FP3": "BR", "FP4": "BL"})
        inv = {corner: int(fp[2:]) - 1 for fp, corner in mapping.items()}
        return [inv[c] for c in CANONICAL_CORNERS]


@dataclass
class BarData:
    equip_id: str
    bar_id: int
    path: Path
    layer_idx: np.ndarray  # (N,) int, Stacking_num
    fp: np.ndarray  # (N, 4, 2) µm in FP1..FP4 order, each in its own camera frame
    flags: dict = field(default_factory=dict)


def parse_filename(name: str) -> tuple[str, int]:
    m = FILENAME_RE.match(name)
    if not m:
        raise RawFormatError(f"filename does not match EQnn_BARnnnn.csv: {name}")
    return m.group(1), int(m.group(2))


def scan_dir(raw_dir: Path) -> list[tuple[str, int, Path]]:
    out = []
    for p in sorted(Path(raw_dir).glob("*.csv")):
        try:
            eq, bar = parse_filename(p.name)
        except RawFormatError:
            continue
        out.append((eq, bar, p))
    return out


def read_bar(path: Path) -> BarData:
    eq, bar = parse_filename(Path(path).name)
    df = pd.read_csv(path)
    if list(df.columns) != RAW_COLUMNS:
        raise RawFormatError(f"{path.name}: expected columns {RAW_COLUMNS}, got {list(df.columns)}")
    df = df.apply(pd.to_numeric, errors="coerce")
    flags: dict = {}
    nan_rows = df[df.isna().any(axis=1)]
    if len(nan_rows):
        flags["nan_rows"] = nan_rows["Stacking_num"].dropna().astype(int).tolist()
        df = df.dropna()
    if df["Stacking_num"].duplicated().any():
        flags["duplicate_layers"] = df.loc[df["Stacking_num"].duplicated(), "Stacking_num"].astype(int).tolist()
        df = df.drop_duplicates("Stacking_num", keep="first")
    df = df.sort_values("Stacking_num")
    layers = df["Stacking_num"].to_numpy(dtype=int)
    if len(layers):
        expected = np.arange(1, layers.max() + 1)
        missing = np.setdiff1d(expected, layers)
        if len(missing):
            flags["missing_layers"] = missing.tolist()
    fp = df[RAW_COLUMNS[1:]].to_numpy(dtype=float).reshape(-1, 4, 2)
    return BarData(eq, bar, Path(path), layers, fp, flags)


def load_meta(meta_dir: Path) -> Meta:
    meta_dir = Path(meta_dir)
    nominal = json.loads((meta_dir / "pattern_nominal.json").read_text())
    rm_path = meta_dir / "roll_map.csv"
    roll_map = (pd.read_csv(rm_path) if rm_path.exists()
                else pd.DataFrame(columns=["equip_id", "roll_id", "bar_from", "bar_to"]))
    mt_path = meta_dir / "maintenance.csv"
    maintenance = (pd.read_csv(mt_path) if mt_path.exists()
                   else pd.DataFrame(columns=["equip_id", "date", "bar_after", "note"]))
    return Meta(nominal, roll_map, maintenance)


def assign_roll(equip_id: str, bar_id: int, roll_map: pd.DataFrame) -> str:
    """Roll id from roll_map.csv; without a mapping the whole bar range is one roll ('ROLL_ALL')."""
    rows = roll_map[(roll_map["equip_id"] == equip_id)
                    & (roll_map["bar_from"] <= bar_id) & (roll_map["bar_to"] >= bar_id)]
    return str(rows.iloc[0]["roll_id"]) if len(rows) else "ROLL_ALL"


def to_canonical(bar: BarData, roll_id: str, epoch_id: str | None = None) -> pd.DataFrame:
    """Internal canonical schema (design appendix B); missing columns are null."""
    df = pd.DataFrame(bar.fp.reshape(len(bar.layer_idx), 8), columns=FP_COLUMNS)
    df.insert(0, "ts", pd.NaT)
    df.insert(0, "layer_idx", bar.layer_idx)
    df.insert(0, "bar_id", bar.bar_id)
    df.insert(0, "epoch_id", epoch_id)
    df.insert(0, "roll_id", roll_id)
    df.insert(0, "equip_id", bar.equip_id)
    return df[CANONICAL_COLUMNS]
