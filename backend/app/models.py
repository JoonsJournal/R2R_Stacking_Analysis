from __future__ import annotations

from pydantic import BaseModel


class RollInfo(BaseModel):
    roll_id: str
    bar_from: int
    bar_to: int


class EpochInfo(BaseModel):
    epoch_id: str
    bar_after: int
    source: str
    confirmed_by_detection: bool
    jump_um: list[float]


class EquipmentSummary(BaseModel):
    equip_id: str
    n_bars: int
    bar_from: int
    bar_to: int
    rolls: list[RollInfo]
    epochs: list[EpochInfo]
    label_counts: dict[str, int]


class BarSummary(BaseModel):
    equip_id: str
    bar_id: int
    roll_id: str
    epoch_id: str
    shape_label: str
    shape_kinds: list[str]
    weak_kinds: list[str] = []
    bsi: float
    measurement_suspect: bool
    features: dict[str, float | int | str | bool | None]
    feature_notes: dict[str, str] = {}


class BarList(BaseModel):
    equip_id: str
    bars: list[BarSummary]


class ReferenceInfo(BaseModel):
    kind: str  # "median" | "early"
    n_layers: int | None
    label: str


class LayerSeries(BaseModel):
    """Column-oriented per-layer data. d: 8 series l1_x..l4_y (TL,TR,BR,BL), µm."""
    layer_idx: list[int]
    d: dict[str, list[float]]
    tx: list[float]
    ty: list[float]
    theta: list[float]
    gamma: list[float]
    sx: list[float]
    sy: list[float]
    residual: list[float]
    outlier_corner: list[int]


class BarDetail(BaseModel):
    equip_id: str
    bar_id: int
    roll_id: str
    epoch_id: str
    reference: ReferenceInfo
    nominal: dict[str, float]
    shape_label: str
    shape_kinds: list[str]
    weak_kinds: list[str] = []
    bsi: float
    features: dict[str, float | int | str | bool | None]
    feature_notes: dict[str, str] = {}
    quality: dict
    measurement_suspect: bool
    layers: LayerSeries


class RibbonBar(BaseModel):
    bar_id: int
    roll_id: str
    epoch_id: str
    value: float | None
    shape_label: str
    measurement_suspect: bool
    significance: str | None = None  # metric with a t statistic: "confirmed" | "weak" | "none"


class RollSummary(BaseModel):
    roll_id: str
    n_bars: int
    mean: float | None
    median: float | None
    p90: float | None
    slope_per_bar: float | None
    label_counts: dict[str, int]


class Ribbon(BaseModel):
    equip_id: str
    metric: str
    column: str
    unit: str
    bars: list[RibbonBar]
    trend: list[float | None]
    rolls: list[RollInfo]
    roll_summary: list[RollSummary]
    epochs: list[EpochInfo]


class Heatmap(BaseModel):
    equip_id: str
    param: str
    unit: str
    bar_ids: list[int]
    layer_bins: list[int]  # bin start layer
    values: list[list[float | None]]  # [bin][bar]


class ScanResult(BaseModel):
    n_bars: int
    key: str
    elapsed_s: float


class PooledWindow(BaseModel):
    bar_from: int
    bar_to: int
    n_bars: int
    center: float
    epoch_id: str
    roll_id: str
    value: float
    se: float
    t: float
    ci95_lo: float
    ci95_hi: float
    tier: str  # "confirmed" (|t|>3) | "weak" (2<|t|≤3) | "none"


class Pooled(BaseModel):
    equip_id: str
    metric: str
    unit: str
    k: int
    note: str
    windows: list[PooledWindow]
