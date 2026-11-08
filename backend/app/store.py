"""In-memory datasets: tables, per-segment layer arrays and pre-aggregates, one View per dataset.

Datasets are shared by everyone who opens the server; *which* dataset a screen shows is the viewer's
choice, sent with every query (?dataset=<id>). A request selects its View (app.main.use_dataset) and
`store.data / bf / layers / agg / frame …` then answer for that dataset only — a context variable,
so two browsers on two datasets never see each other's. Up to MAX_VIEWS datasets stay in memory
(least recently used dropped, reloaded from disk on the next query). Outside a request (load jobs,
tests, start-up) the default dataset — the one loaded last, the first-visit default — answers.
"""

from __future__ import annotations

import json
import threading
from collections import OrderedDict
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from barshape import dataset, decompose, formats, indices, io, pipeline

from . import paths

ROOT = paths.ROOT
MAX_VIEWS = 4


@dataclass
class Settings:
    raw_dir: Path = field(default_factory=paths.raw_dir)
    meta_dir: Path = field(default_factory=paths.meta_dir)
    datasets_dir: Path = field(default_factory=paths.datasets_dir)
    incoming_dir: Path = field(default_factory=paths.incoming_dir)
    n_workers: int | None = None  # None → loader.json


@dataclass
class View:
    """One dataset in memory."""
    data: dataset.Data
    layers: dict = field(default_factory=dict)  # uid -> {column: ndarray}
    agg: dict = field(default_factory=dict)  # pre-aggregated responses, key -> value
    lock: threading.RLock = field(default_factory=threading.RLock)

    @classmethod
    def of(cls, data: dataset.Data) -> View:
        layers = {}
        ld = data.layer_disp
        if len(ld):
            for uid, g in ld.groupby("uid", sort=False):
                layers[uid] = {c: g[c].to_numpy() for c in g.columns if c not in ("equip_id", "bar_id", "uid")}
        return cls(data=data, layers=layers)

    @property
    def id(self) -> str:
        return self.data.info["id"]

    def replace(self, data: dataset.Data) -> None:
        """Same dataset, new grouping (roll correction): bar tables change, layer arrays stay."""
        self.data = data
        self.agg = {}


_current: ContextVar[View | None] = ContextVar("r2r_view", default=None)


@dataclass
class Store:
    settings: Settings = field(default_factory=Settings)
    meta: io.Meta | None = None
    views: OrderedDict = field(default_factory=OrderedDict)  # id -> View, least recently used first
    default_id: str | None = None
    lock: threading.RLock = field(default_factory=threading.RLock)

    # ---------------------------------------------------------------- the dataset of this request
    @property
    def view(self) -> View | None:
        v = _current.get()
        if v is not None:
            return v
        return self.views.get(self.default_id) if self.default_id else None

    @property
    def data(self) -> dataset.Data | None:
        v = self.view
        return v.data if v is not None else None

    @data.setter
    def data(self, value) -> None:
        if value is not None:
            raise ValueError("store.data = <Data> is not supported: use store.put(data)")
        with self.lock:  # reset (tests): forget every dataset in memory
            self.views.clear()
            self.default_id = None

    @property
    def layers(self) -> dict:
        v = self.view
        return v.layers if v is not None else {}

    @property
    def agg(self) -> dict:
        v = self.view
        return v.agg if v is not None else {}

    @agg.setter
    def agg(self, value: dict) -> None:
        if self.view is not None:
            self.view.agg = value

    @property
    def registry(self) -> dataset.Registry:
        return dataset.Registry(self.settings.datasets_dir)

    @property
    def key(self) -> str:
        d = self.data
        return d.info["id"] + (d.info.get("cache_key") or "") + (d.info.get("updated") or "") if d else ""

    @property
    def bf(self) -> pd.DataFrame:
        if self.data is None and not self.views:
            self.startup()
        return self.data.bar_features if self.data is not None else pd.DataFrame()

    # ---------------------------------------------------------------- datasets in memory
    @contextmanager
    def using(self, view: View):
        token = _current.set(view)
        try:
            yield view
        finally:
            _current.reset(token)

    def select(self, view: View) -> None:
        """Select a View for the rest of the current context (one request)."""
        _current.set(view)

    def get(self, ds_id: str) -> View:
        """The View of a dataset, loaded from disk (and refreshed if its cache key is stale) when not in
        memory. KeyError for an unknown id."""
        with self.lock:
            v = self.views.get(ds_id)
            if v is not None:
                self.views.move_to_end(ds_id)
                return v
            reg = self.registry
            if not (reg.path(ds_id) / "dataset.json").exists():
                raise KeyError(ds_id)
            meta = self.meta or self.load_meta()
            data = dataset.load(reg.path(ds_id))
            fresh = dataset.refresh(data, meta, n_workers=self.settings.n_workers)
            if fresh is not data:
                dataset.save(fresh, reg.root)
            v = self.put(fresh)
        from . import aggregate  # late: aggregate imports this module
        with self.using(v):
            aggregate.precompute()
        return v

    def put(self, data: dataset.Data) -> View:
        """Keep (or replace) a dataset in memory; the least recently used one leaves when full."""
        with self.lock:
            v = View.of(data)
            self.views[v.id] = v
            self.views.move_to_end(v.id)
            while len(self.views) > MAX_VIEWS:
                old, _ = self.views.popitem(last=False)
                if old == self.default_id:
                    self.default_id = None
            return v

    def drop(self, ds_id: str) -> None:
        with self.lock:
            self.views.pop(ds_id, None)
            if self.default_id == ds_id:
                self.default_id = None

    def activate(self, data: dataset.Data) -> View:
        """Keep a dataset in memory and make it the default (start-up, the dataset loaded last)."""
        with self.lock:
            v = self.put(data)
            self.default_id = v.id
            return v

    def default(self) -> str | None:
        """First-visit default: the dataset loaded last (registry), if it still exists."""
        reg = self.registry
        ids = {d["id"] for d in reg.list()}
        if reg.active in ids:
            return reg.active
        return next(iter(sorted(ids)), None) if ids else None

    def load_meta(self) -> io.Meta:
        self.meta = io.load_meta(self.settings.meta_dir)
        return self.meta

    def startup(self) -> None:
        """Load the default dataset (recompute if its cache key is stale); bootstrap the synthetic_v0
        dataset from raw_dir when there is none."""
        with self.lock:
            self.load_meta()
            reg = self.registry
            if reg.active and (reg.path(reg.active) / "dataset.json").exists():
                self.views.pop(reg.active, None)
                v = self.get(reg.active)
                self.default_id = v.id
                return
            if any(True for _ in io.scan_dir(self.settings.raw_dir)):
                self.scan_raw(force=True)
                from . import aggregate
                with self.using(self.views[self.default_id]):
                    aggregate.precompute()

    def scan_raw(self, force: bool = False) -> dataset.Data:
        """Legacy: (re)load every synthetic_v0 csv in raw_dir into the dataset named synthetic_v0."""
        with self.lock:
            meta = self.meta or self.load_meta()
            reg = self.registry
            raw_key = pipeline.cache_key(self.settings.raw_dir, self.settings.meta_dir)
            existing = next((d for d in reg.list() if d["name"] == "synthetic_v0" and d["format"] == "synthetic_v0"), None)
            if existing and not force and existing.get("raw_dir_key") == raw_key:
                if existing["id"] not in self.views:
                    self.activate(dataset.load(reg.path(existing["id"])))
                    reg.activate(existing["id"])
                return self.views[existing["id"]].data
            raws = [formats.read_path(p) for _, _, p in io.scan_dir(self.settings.raw_dir)]
            base = dataset.empty("synthetic_v0", "synthetic_v0", existing["id"] if existing else None)
            data = dataset.ingest(base, raws, meta, n_workers=self.settings.n_workers)
            data.info["raw_dir_key"] = raw_key
            dataset.save(data, reg.root)
            reg.activate(data.info["id"])
            self.activate(data)
            return data

    def frame(self, eq: str, product: str | None = None) -> pd.DataFrame:
        bf = self.bf
        g = bf[bf.equip_id == eq]
        if product is not None:
            g = g[g["product"] == product]
        return g

    def products(self, eq: str) -> list[str]:
        g = self.frame(eq)
        return sorted(g["product"].unique().tolist()) if len(g) else []

    def nominal_for(self, product: str):
        spec = formats.formats()[self.data.fmt]
        meta = self.meta or self.load_meta()
        return meta.nominal_for(product, spec.get("nominal_fallback", "default"))


store = Store()


@lru_cache(maxsize=1024)
def bar_layers(uid: str, ref: str, n: int | None, key: str) -> dict:
    """Displacements from the company Datum (reference.reference_shift, layers 1…N per parity) and their
    per-layer decomposition. The load stored the bar-median displacements; the Datum shifts them by a
    constant per corner and parity. Cached per dataset key."""
    from barshape import reference
    lay = store.layers[uid]
    d = np.stack([lay[c] for c in pipeline.L_COLUMNS], axis=1).reshape(-1, 4, 2)
    row = store.bf[store.bf.uid == uid].iloc[0]
    nom = store.nominal_for(row["product"])
    dr = d - reference.reference_shift(d, ref, n, lay["layer_idx"])
    out = {"d": dr, "params": decompose.closed_form(dr, nom.a, nom.b), "n": reference.datum_n(n)}
    src = row.get("src") if "src" in row else None
    info = json.loads(src) if isinstance(src, str) and src else {}
    # design stagger known: DB bars with Y / X stacking, file bars whose model sets a parity offset
    design = info.get("stacking") in ("Y", "X") if info.get("source") == "db" else bool(np.any(nom.parity_even) or np.any(nom.parity_odd))
    out["datum"] = reference.datum_info(d, lay["layer_idx"], design, n)
    return out


@lru_cache(maxsize=256)
def bar_margin(uid: str, key: str) -> dict | None:
    """DB bars: the company's margin rates per point and layer next to ours (load time, barshape.margin),
    MARGIN, GRADE, the design L / W and the A / B / C limits — None for file bars or older DB datasets."""
    lt = store.data.layers if store.data is not None else None
    if lt is None or "l_margin1" not in lt:
        return None
    g = lt[lt["uid"] == uid].sort_values("layer_idx")
    if g.empty or not g["l_margin1"].notna().any():
        return None
    col = lambda c: pd.to_numeric(g[c], errors="coerce").to_numpy(float) if c in g else np.full(len(g), np.nan)  # noqa: E731
    pts = [i for i in range(1, 7) if np.isfinite(col(f"l_margin{i}")).any() or np.isfinite(col(f"l_calc{i}")).any()]
    out = {"layer_idx": g["layer_idx"].to_numpy(int), "points": [f"FP{i}" for i in pts]}
    for k, c in (("l_db", "l_margin"), ("w_db", "w_margin"), ("l_calc", "l_calc"), ("w_calc", "w_calc")):
        out[k] = np.stack([col(f"{c}{i}") for i in pts], axis=1) if pts else np.zeros((len(g), 0))
    for k, c in (("margin_db", "margin"), ("margin_calc", "margin_calc"), ("grade_calc", "grade_calc"), ("L_um", "l_margin"),
                 ("W_um", "w_margin"), ("A", "grade_a"), ("B", "grade_b"), ("C", "grade_c")):
        out[k] = col(c)
    return out


@lru_cache(maxsize=256)
def bar_cams(uid: str, n: int | None, key: str) -> dict | None:
    """Per camera of the bar (all used cameras, 4 / 5 / 6), per layer (D2 2.3, ④ coordinate modes):
      actual = the FP value as in the DB / file (camera image centre, camera offset included) — the DB's
               Y stacking correction (odd layers + AB_STACK_Y at load) taken back out
      datum  = mean of actual over the odd / even layers 1…N (company Datum, the layer number's parity)
      d      = actual − the Datum of the layer's parity (= the engine's Datum displacement of that point)
      l_pct / w_pct = our margin rates from d (barshape.margin rule; DB bars with L / W only)
    A camera OFF for the whole bar comes too (off = True): its actual = the DB value (junk), no Datum, d or
    rates. (Layers with a camera off for part of the bar are not in the dataset at all.)
    None when the bar has no layer rows (older datasets)."""
    from barshape import reference
    lt = store.data.layers if store.data is not None else None
    if lt is None:
        return None
    g = lt[lt["uid"] == uid].sort_values("layer_idx")
    if g.empty:
        return None
    row = store.bf[store.bf.uid == uid].iloc[0]
    src = json.loads(row["src"]) if isinstance(row.get("src"), str) and row.get("src") else {}
    db = src.get("source") == "db"
    nom = store.nominal_for(row["product"])
    if db:
        nom = nom.for_source(src.get("layout"), design_offset=False)
    active = [c for c in str(row.get("active_fp") or "").split(",") if c]
    off_bar = [c for c in (src.get("cam_off") or []) if c not in active]  # off for the whole bar (DB values kept)
    chans = [c for c in [*active, *off_bar] if nom.channel_xy(c) is not None and f"{c}_x" in g]
    if not [c for c in chans if c in active]:
        return None
    off = np.array([c in off_bar for c in chans])
    li = g["layer_idx"].to_numpy(int)
    fp = np.stack([g[[f"{c}_x", f"{c}_y"]].to_numpy(float) for c in chans], axis=1)  # (layers, cams, 2)
    restored = False
    if db and src.get("stacking") == "Y":  # load: odd layers y += AB_STACK_Y (LAYER_NAME; the layer number here)
        fp[li % 2 == 1, :, 1] -= float((src.get("ab_stack") or [0, 0])[1])
        restored = True
    calc = fp.copy()
    calc[:, off] = np.nan  # an OFF camera never enters the Datum, d or the margin rates (its values are junk)
    mo, me, no, ne = reference.datum_parts(calc, li, n)
    if not no:  # no odd (even) layer among 1…N in the dataset (a bar cut at the period start): no Datum
        mo = np.full_like(mo, np.nan)
    if not ne:
        me = np.full_like(me, np.nan)
    odd = li % 2 == 1
    d = calc - np.where(odd[:, None, None], mo, me)
    out = {"layer_idx": li, "channels": chans, "off": off.tolist(), "corner": [nom.channels.get(c) if nom.channels.get(c) in ("TL", "TR", "BR", "BL") else "mid" for c in chans],
           "design_xy": [nom.channel_xy(c).tolist() for c in chans], "actual": fp, "d": d,
           "datum_odd": mo[0], "datum_even": me[0], "n": reference.datum_n(n), "restored_ab_stack": restored,
           "variant": None, "l_pct": None, "w_pct": None}
    mg = bar_margin(uid, key)
    if db and mg is not None and len(mg["layer_idx"]) == len(li):
        variant = src.get("stacking") if src.get("stacking") in ("Y", "X") else src.get("margin_variant")
        if variant in ("Y", "X"):
            ax_l, ax_w = (1, 0) if variant == "Y" else (0, 1)
            L, W = mg["L_um"][:, None], mg["W_um"][:, None]
            with np.errstate(invalid="ignore", divide="ignore"):
                out["l_pct"] = np.where(L > 0, 100.0 * (L - np.abs(d[:, :, ax_l])) / L, np.nan)
                out["w_pct"] = np.where(W > 0, 100.0 * (W - np.abs(d[:, :, ax_w])) / W, np.nan)
            out["variant"] = variant
    return out


@lru_cache(maxsize=256)
def bar_detail(uid: str, ref: str, n: int | None, key: str) -> dict:
    """bar_layers + every index from the Datum displacements (features, shape label, BSI)."""
    lay = store.layers[uid]
    base = bar_layers(uid, ref, n, key)
    row = store.bf[store.bf.uid == uid].iloc[0]
    nom = store.nominal_for(row["product"])
    feats = indices.bar_indices_subsets(lay["layer_idx"], base["params"], base["d"], nom.a, nom.b, nom.layer_pitch_mm)
    return {"layer_idx": lay["layer_idx"], "outlier_corner": lay["outlier_corner"], "grade": lay.get("grade"),
            "n": base["n"], "params": base["params"], "d": base["d"], "features": feats, "datum": base["datum"]}


SKIP = {"equip_id", "bar_id", "roll_id", "epoch_id", "shape_label", "shape_kinds", "weak_kinds", "quality",
        "measurement_suspect", "flags", "channels", "uid", "label", "status", "product", "source", "content_hash",
        "identity", "file_ts", "start_time", "end_time", "pos", "encoding", "time_format", "active_fp", "nominal",
        "diff__kinds"}
PREFIXES = ("r0_", "odd__", "even__", "diff__", "b_rel_fp")


def _jsonable(v):
    # pd.NA / NaT: a merge concatenates bar tables, and a bool column with gaps becomes a nullable one
    if v is None or v is pd.NA or v is pd.NaT or (isinstance(v, float) and not np.isfinite(v)):
        return None
    if isinstance(v, (bool, np.bool_)):
        return bool(v)
    if isinstance(v, (int, float, np.number)):
        f = float(v)
        return f if np.isfinite(f) else None
    if isinstance(v, pd.Timestamp):
        return v.isoformat()
    return v


def feature_dict(row: pd.Series, mode: str = "all") -> dict:
    """Index values for one bar. mode odd/even returns that subset's indices under the plain names."""
    out = {}
    if mode in ("odd", "even"):
        pre = f"{mode}__"
        for k, v in row.items():
            if k.startswith(pre):
                out[k[len(pre):]] = _jsonable(v)
        return out
    for k, v in row.items():
        if k in SKIP or k.startswith(PREFIXES):
            continue
        out[k] = _jsonable(v)
    return out


def diff_dict(row: pd.Series) -> dict:
    return {k[len("diff__"):]: _jsonable(v) for k, v in row.items() if k.startswith("diff__")}


def threshold_config() -> dict:
    return indices.thresholds()
