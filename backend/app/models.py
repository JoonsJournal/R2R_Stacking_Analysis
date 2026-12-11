from __future__ import annotations

from pydantic import BaseModel, Field, model_validator


class RollInfo(BaseModel):
    roll_id: str
    bar_from: int
    bar_to: int
    index_from: int = 0
    index_to: int = 0
    estimated: bool = False
    n_bars: int = 0
    n_ng: int = 0
    n_layer_mismatch: int = 0
    ref_layers: float | None = None


class EpochInfo(BaseModel):
    epoch_id: str
    bar_after: int
    index: int = 0
    source: str
    confirmed_by_detection: bool
    jump_um: list[float]
    detected_in: list[str] = []
    boundary_time: str | None = None
    propagated: bool = False  # boundary from another product; bars inside `interval` are epoch-uncertain
    evidence: str = "detected"  # detected | self | propagated | maintenance (for this product)
    interval: list[str] | None = None  # [last old bar end, first new bar start] of the detection
    n_uncertain: int = 0


class ProductSummary(BaseModel):
    product: str
    n_bars: int
    n_ng: int
    n_layer_mismatch: int
    period: list[str] | None
    nominal: str
    nominal_default: bool


class EquipmentSummary(BaseModel):
    equip_id: str
    n_bars: int
    bar_from: int
    bar_to: int
    rolls: list[RollInfo]
    epochs: list[EpochInfo]
    label_counts: dict[str, int]
    products: list[ProductSummary] = []


class BarSummary(BaseModel):
    uid: str
    label: str
    status: str
    product: str
    equip_id: str
    bar_id: int
    roll_id: str
    epoch_id: str
    start_time: str | None = None
    n_layers: int
    ref_layers: float | None = None
    layer_mismatch: bool = False
    restarts: int = 0
    usable: bool = True
    epoch_uncertain: bool = False
    shape_label: str
    shape_kinds: list[str]
    weak_kinds: list[str] = []
    bsi: float | None
    measurement_suspect: bool
    features: dict[str, float | int | str | bool | None]
    feature_notes: dict[str, str] = {}


class BarList(BaseModel):
    equip_id: str
    product: str | None = None
    bars: list[BarSummary]


class ReferenceInfo(BaseModel):
    kind: str  # "datum" — the standard Datum (the only reference; rc3 values are read as it)
    n_layers: int | None  # N: layers 1…N behind the Datum
    label: str


class ViewSettings(BaseModel):
    """Per-dataset default of the per-viewer view settings (URL → browser → this → built-in)."""
    ref: str = Field("datum", pattern="^(median|mean|raw|early|datum)$")
    n: int | None = Field(None, ge=1, le=100000)  # Datum N (None = 20)
    ma: int = Field(31, ge=5, le=201)  # moving-average window (odd)

    @model_validator(mode="after")
    def _datum(self):
        """rc3 settings (median / mean / raw / early) → datum; an N that is not even 4…100 → 20 (None)."""
        old = self.ref != "datum"
        self.ref = "datum"
        if self.n is not None and (old or self.n % 2 or not 4 <= self.n <= 100):
            self.n = None
        return self


class LayerSeries(BaseModel):
    """Column-oriented per-layer data. d: 8 series l1_x..l4_y (TL,TR,BR,BL), µm (design offset removed)."""
    layer_idx: list[int]
    d: dict[str, list[float]]
    tx: list[float]
    ty: list[float]
    rot: list[float]  # rotation displacement m_yx − m_xy (µm, decompose)
    shear: list[float]  # shear displacement m_yx + m_xy (µm)
    dx: list[float]  # left–right camera spacing change 2 m_xx (µm)
    dy: list[float]  # top–bottom camera spacing change 2 m_yy (µm)
    residual: list[float]
    outlier_corner: list[int]
    grade: list[str] | None = None
    odd: list[bool] | None = None  # the normalised odd column (D4): LAYER_NAME first, else the layer number


class BarDetail(BaseModel):
    uid: str
    label: str
    status: str
    product: str
    equip_id: str
    bar_id: int
    roll_id: str
    epoch_id: str
    mode: str = "all"
    reference: ReferenceInfo
    nominal: dict
    dummy: int = 0  # the first n layers the source marked as dummies (U-133 — none yet): a person reads layer k as k + n
    shape_label: str
    shape_kinds: list[str]
    weak_kinds: list[str] = []
    bsi: float | None
    features: dict[str, float | int | str | bool | None]
    diff: dict[str, float | int | str | bool | None] = {}
    feature_notes: dict[str, str] = {}
    quality: dict
    measurement_suspect: bool
    layers: LayerSeries
    # standard Datum reference only: layers behind it (odd n / even m), "기준 불안정", deviation from the design stagger
    datum: dict | None = None
    # DB bars: per point margin rates, MARGIN and GRADE — ours (우리 계산) and the DB's, for the layer detail
    margin: dict | None = None
    # per camera (all used ones): actual FP (as in the DB / file), the Datum (odd / even) and d per layer,
    # our L / W margin rates from d (DB bars with L / W) — the ④ coordinate modes and the camera table
    cams: dict | None = None
    size_mm: float | None = None  # configured design side (config/equipment_sizes.yaml), display reference only
    grade_quality: dict | None = None  # final grade, layer-grade shares, score, first drop (app/quality.bar_row, PLAN H1)


class RibbonBar(BaseModel):
    uid: str
    label: str
    status: str
    index: int
    bar_id: int
    roll_id: str
    epoch_id: str
    value: float | None
    shape_label: str
    measurement_suspect: bool
    significance: str | None = None  # metric with a t statistic: "confirmed" | "weak" | "none"
    n_layers: int
    ref_layers: float | None = None
    layer_mismatch: bool = False
    restarts: int = 0
    bar_reset: bool = False
    usable: bool = True
    epoch_uncertain: bool = False
    start_time: str | None = None


class RollSummary(BaseModel):
    roll_id: str
    n_bars: int
    n_ng: int = 0
    n_layer_mismatch: int = 0
    mean: float | None
    median: float | None
    p90: float | None
    slope_per_bar: float | None
    label_counts: dict[str, int]


class Ribbon(BaseModel):
    equip_id: str
    product: str
    metric: str
    column: str
    unit: str
    bars: list[RibbonBar]
    trend: list[float | None]
    rolls: list[RollInfo]
    roll_summary: list[RollSummary]
    epochs: list[EpochInfo]


class ScanResult(BaseModel):
    n_bars: int
    key: str
    elapsed_s: float


class PooledWindow(BaseModel):
    bar_from: int
    bar_to: int
    index_from: int
    index_to: int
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
    product: str
    metric: str
    unit: str
    k: int
    note: str
    windows: list[PooledWindow]


class DatasetInfo(BaseModel):
    id: str
    name: str
    format: str
    n_bars: int = 0
    period: list[str] | None = None
    created: str | None = None
    updated: str | None = None
    default: bool = False  # first-visit default (the dataset loaded last); the choice is per viewer
    n_files: int = 0
    uploads: list[dict] = []  # {at (server time, ISO), n_files, n_new, source, filter (DB)}
    source: str = "file"  # file | db
    site: str | None = None  # DB source: site id
    tz: str | None = None  # DB source: the site's time zone (times are shown in it)
    country: str | None = None  # DB source: the site's country (8단계 §4 — KR · CN · PH; an older data set: none → '—')
    schema_version: int = 1  # 3 = rc5 tables; 2 = v0.5; 1 = made before (open → recomputed when the engine changed)
    needs_reload: bool = False  # DB dataset loaded before rc5: load it again (the cache spares the DB)
    dummy_reload: bool = False  # U-133: a DB load reaching 2026-11-25 made before the dummy split — load those bars again
    storage: int | None = None  # 3 = layer tables per equipment (rc4 PLAN P2); None = before (converted when opened)
    size_bytes: int | None = None  # PLAN O3: on disk
    n_rows: int | None = None  # PLAN O3: layer rows of its files
    engine_current: bool | None = None  # PLAN O2: computed with this version's engine (else recomputed when opened)
    notice: str | None = None  # why it was opened the old way (conversion skipped for disk space / failed)
    health: dict | None = None  # (U-204: the last check of [이 판에 맞추기] — health.json's todo · why · prepared · or none yet)


class RollsUpdate(BaseModel):
    gap_enabled: bool | None = None  # stop rule on top of the bar-1 rule (None = unchanged)
    gap_minutes: float | None = None
    split_before: str | None = None  # segment uid: a new roll starts here
    merge_before: str | None = None  # segment uid (first of a roll): merge with the previous roll
    undo: str | None = None  # remove the correction at this uid
    reset: bool = False  # drop all corrections and the gap override
    base_version: str | None = None  # rolls_override version the client saw (later change wins; reported)
