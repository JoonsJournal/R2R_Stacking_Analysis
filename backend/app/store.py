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
from concurrent.futures.process import BrokenProcessPool
import logging
import re
import shutil
import threading
import time
import warnings
from collections import OrderedDict
from collections.abc import Mapping
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from barshape import dataset, decompose, formats, indices, io, pipeline

from . import paths, site_values

ROOT = paths.ROOT
LOG = logging.getLogger("r2r.api")
MAX_VIEWS = 4


LEFTOVER_AGE_S = 3600  # a save / conversion writes its folder well within this; older = left by a stopped server
STAGING_AGE_S = 12 * 3600  # a load's staging files (its DB rows, its spilled pieces) live while it runs


# 검토 S7-164 ⑤ ①: the files the app makes in a data set's folder that are keyed by what the rolls ARE (U-201 ⑤ — rollstamp) —
# the engine's dataset.save writes a new folder and carries only its KEEP_FILES (loads.json), so every append dropped them all:
# every roll file · every label row was made again after each DB pull. save_keeping carries these into the new folder.
DERIVED = ("rolltrend", "phenom.parquet", "whatif", "partsbase", "cause", "impact")  # (impact: 영향 보기 ② 의 요약 — 걸음 0 영향보기 ② ④ §1-3)  # (rc9 B: the cause answers — keyed by the rolls' content)
# 검토 S7-181a §1-1: what the user put into a data set's folder by hand — 확정 사례 · 설비 기록 · 롤 이력 · 보기 기본값. Kept across
# every save as the derived ones are (the engine's save replaced the folder and they were lost — since 0.6). A file the app writes
# into a data set's folder is on one of these lists (test_user_files_kept reads the code).
USER_FILES = ("cause_cases.json", "equip_records.json", "roll_history.json", "view_settings.json")
REMADE = ("cause_ledger.json", "engine_refused.json", "bar_summary.parquet", "roll_summary.parquet", "equip_summary.parquet", "summary.json", "health.json")  # (made again from the data — may go with a save; the summary tables: the load's 화면 준비)


REFUSED = "engine_refused.json"
REFUSED_SAY = "다른 판이 셈한 데이터 세트 — 이 판으로 다시 셈하면 셈한 층 값이 빠지는 설비가 있어 다시 셈하지 않고 저장된 셈 그대로 엶 — 설비 지도 위 또는 데이터 세트 창의 [다시 셈 ▸] 로 빠진 설비만 되살림"
NOT_DONE_SAY = "다른 판이 셈한 데이터 세트 — 이 판으로 다시 셈이 끝나지 않아({why}) 저장된 셈 그대로 엶 — 셈한 층 값이 빠진 설비는 설비 지도 위 또는 데이터 세트 창의 [다시 셈 ▸] 로"


def _stored_storage(path: Path):
    try:
        return json.loads((Path(path) / "dataset.json").read_text(encoding="utf-8")).get("storage")
    except (OSError, ValueError):
        return None


def _engine_of(path: Path, meta) -> tuple[str | None, str | None]:
    try:
        info = json.loads((Path(path) / "dataset.json").read_text(encoding="utf-8"))
        return dataset.engine_key(meta, info["format"]), info.get("cache_key")
    except (OSError, ValueError, KeyError):
        return None, None


def _refused(path: Path, meta) -> str | None:
    """검토 S7-167 §1: this engine already refused to recompute this data set (its save would drop computed layer values) —
    the notice (open what is stored, no recompute); None: not refused, or refused under another engine · another stored key."""
    try:
        m = json.loads((Path(path) / REFUSED).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    eng, ck = _engine_of(path, meta)
    say = m.get("say") or f"{REFUSED_SAY} — {m.get('why', '')}"
    return say if eng and m.get("engine") == eng and m.get("cache_key") == ck else None


def _refuse(path: Path, meta, why: str, say: str | None = None) -> str:
    """Mark the refusal (this engine · the stored key) so the next opens skip the recompute · → the notice."""
    eng, ck = _engine_of(path, meta)
    say = say or f"{REFUSED_SAY} — {why}"
    try:
        (Path(path) / REFUSED).write_text(json.dumps({"engine": eng, "cache_key": ck, "why": why, "say": say, "at": time.strftime("%Y-%m-%dT%H:%M:%S")},
                                                     ensure_ascii=False), encoding="utf-8")
    except OSError as e:
        LOG.warning("dataset %s: the refusal not marked: %s", Path(path).name, e)
    LOG.warning("dataset %s: %s", Path(path).name, say)
    return say


class DispLoss(ValueError):
    """검토 S7-165c 다: a save that would leave equipments with layer values but no computed displacement table — refused."""


def _disp_rows(parts: Path) -> dict[str, int]:
    """Equipment → rows of its computed displacement table (parquet headers only)."""
    import pyarrow.parquet as pq
    out = {}
    for d in parts.iterdir() if parts.is_dir() else []:
        f = d / "layer_disp.parquet"
        try:
            out[d.name] = pq.ParquetFile(f).metadata.num_rows if f.exists() else 0
        except Exception:  # noqa: BLE001 — unreadable: counted as none
            out[d.name] = 0
    return out


def disp_missing(ds: Path) -> dict:
    """검토 S7-165c 라: the equipments of a data set folder whose layer values are there but whose computed displacement table is
    empty (parquet headers only — cheap at open) → {n, of, eqs, nousable}.
    검토 S8-13b §2: split in two — an equipment none of whose valid · ng bars is usable gets no table from the engine (the right
    way — not a loss): `nousable` [{eq, bars, why {short · cams · other}}] (said in a line, no [다시 셈]); `n` · `eqs` = the
    rest only (lost — [다시 셈 ▸]). The why from the bar table's flags the engine writes (too_short · too_few_cameras ·
    inactive_corner)."""
    import pyarrow.parquet as pq
    eqs, of = [], 0
    parts = Path(ds) / "parts"
    for d in sorted(parts.iterdir()) if parts.is_dir() else []:
        lt, ld = d / "layers.parquet", d / "layer_disp.parquet"
        try:
            n_lt = pq.ParquetFile(lt).metadata.num_rows if lt.exists() else 0
            n_ld = pq.ParquetFile(ld).metadata.num_rows if ld.exists() else 0
        except Exception:  # noqa: BLE001
            continue
        if n_lt > 0:
            of += 1
            if n_ld == 0:
                eqs.append(d.name)
    nousable = _no_usable(Path(ds), eqs) if eqs else []
    gone = {x["eq"] for x in nousable}
    lost = [e for e in eqs if e not in gone]
    return {"n": len(lost), "of": of, "eqs": lost, "nousable": nousable}


def _no_usable(ds: Path, eqs: list[str]) -> list[dict]:
    """Of these equipments, those whose valid · ng bars are all 'usable' False (from bar_features.parquet — its few columns)."""
    import pandas as pd
    f = ds / "bar_features.parquet"
    if not f.exists():
        return []
    try:
        bf = pd.read_parquet(f, columns=["equip_id", "status", "usable", "flags"])
    except Exception:  # noqa: BLE001 — an old table without these columns: nothing told (as before)
        return []
    bf = bf[bf["equip_id"].astype(str).isin(set(eqs)) & bf["status"].isin(["valid", "ng"])]
    out = []
    for eq, g in bf.groupby(bf["equip_id"].astype(str)):
        if not len(g) or g["usable"].astype(bool).any():
            continue
        why = {"short": 0, "cams": 0, "other": 0}
        for fl in g["flags"]:
            try:
                k = json.loads(fl) if isinstance(fl, str) else dict(fl or {})
            except Exception:  # noqa: BLE001
                k = {}
            why["short" if k.get("too_short") else "cams" if (k.get("too_few_cameras") is not None or k.get("inactive_corner")) else "other"] += 1
        out.append({"eq": eq, "bars": int(len(g)), "why": why})
    return out


def disp_guard(data, target: Path) -> None:
    """검토 S7-165c 다 — before every save: an equipment that HAD displacement rows in the folder being replaced, still has
    valid · ng bars, and would have none → DispLoss (the save not made · the old folder kept · the job fails, said). The field's
    data set lost them on 137 of 168 equipments in a full recompute whose segments had no active cameras (active_fp '')."""
    old = _disp_rows(Path(target) / "parts")
    if not any(old.values()):
        return
    ld = getattr(data, "layer_disp", None)
    if ld is not None and len(ld) and "equip_id" in ld.columns:
        new = ld["equip_id"].astype(str).value_counts().to_dict()
    elif getattr(data, "spill_dir", None) is not None and (Path(data.spill_dir) / "parts").is_dir():
        new = _disp_rows(Path(data.spill_dir) / "parts")
    else:
        new = {}
    bf = getattr(data, "bar_features", None)
    live = set(bf.loc[bf["status"].isin(["valid", "ng"]), "equip_id"].astype(str)) if bf is not None and len(bf) and "status" in bf else set()
    lost = sorted(e for e, n in old.items() if n > 0 and new.get(e, 0) == 0 and e in live)
    if lost:
        raise DispLoss(f"저장하지 않음 — 셈한 층 변위 표가 빠질 설비 {len(lost)}: {', '.join(lost[:8])}{' …' if len(lost) > 8 else ''}"
                       " (층 값은 있음 · 옛 데이터 세트 그대로)")


def save_keeping(data, root: Path, **kw) -> Path:
    """dataset.save — the DERIVED entries and the user's own files (USER_FILES) of the folder it replaces set aside (".<id>.keep-*") and put back into the new one
    (what the new folder already has is left as it is). A save that fails: they go back into the folder as it was.
    검토 S7-165c 다: refused first when it would drop an equipment's displacement table (disp_guard)."""
    import uuid
    root = Path(root)
    target = root / str(data.info["id"])
    disp_guard(data, target)
    aside = None
    if target.is_dir():
        have = [n for n in (*DERIVED, *USER_FILES) if (target / n).exists()]
        if have:
            aside = root / f".{data.info['id']}.keep-{uuid.uuid4().hex[:6]}"
            aside.mkdir()
            try:
                for n in have:
                    _rename(target / n, aside / n)
            except PermissionError:
                _put_back(aside, target)
                raise
    try:
        out = dataset.save(data, root, **kw)
    except BaseException:
        if aside is not None:
            _put_back(aside, target)
        raise
    if aside is not None:
        _put_back(aside, out)
    return out


DELETED: set[str] = set()
ALIGNING: set[str] = set()  # (S7-188 §3-7: data sets the align job is working on — a load into · a delete of · a roll save to them waits)  # (data sets deleted while this server runs — a screen still working on one never makes its folder again)


RENAME_TRIES, RENAME_WAIT_S = 3, 0.5


def _rename(src: Path, dst: Path) -> None:
    """걸음 0-b §1-4 · 시험표 L: on Windows a rename fails while another program (a viewer · an antivirus · the precomputation)
    holds a file in it — tried again 3 times 0.5 s apart, then said in words (the file's name only, no server folder)."""
    for i in range(RENAME_TRIES + 1):
        try:
            src.rename(dst)
            return
        except PermissionError:
            if i == RENAME_TRIES:
                raise PermissionError(f"다른 프로그램이 파일을 잡고 있음 — {src.name} (0.5 초 간격 {RENAME_TRIES} 번 다시 해 봄)") from None
            time.sleep(RENAME_WAIT_S)


def _put_back(aside: Path, target: Path) -> None:
    for p in list(aside.iterdir()):
        if target.is_dir() and not (target / p.name).exists():
            try:
                _rename(p, target / p.name)
            except PermissionError:
                return  # (left aside — recover_leftovers puts it back at the next start; the folder is never lost)
    shutil.rmtree(aside, ignore_errors=True)


def recover_leftovers(root: Path, now: float | None = None) -> list[str]:
    """At server start (item 3 of the 11/14 install check): what a server stopped in the middle of a save left in
    the datasets folder (dataset.save writes ".<id>.tmp-*", swaps the folder through ".<id>.old-*").
    - ".<id>.old-*" with no "<id>": the server stopped between the two renames — renamed back (the dataset is the
      one before the save, which the next open converts again);
    - ".<id>.tmp-*", ".<id>.old-*" (with "<id>") and ".staging/*" older than their age: removed (an unfinished
      copy; a folder another server on the same shared folder is still writing is younger).
    → what was done, one line each (logged)."""
    root, now = Path(root), time.time() if now is None else now
    out: list[str] = []
    if not root.is_dir():
        return out

    def age(p: Path) -> float:
        try:
            return now - max([p.stat().st_mtime, *(f.stat().st_mtime for f in p.rglob("*"))])
        except OSError:
            return 0.0
    for p in sorted(root.iterdir()):
        m = re.fullmatch(r"\.(.+)\.(tmp|old|keep)-[0-9a-f]{6}", p.name)
        if not m or not p.is_dir():
            continue
        target = root / m.group(1)
        if m.group(2) == "keep":  # (save_keeping stopped in the middle: the derived files go back where they are missing)
            if target.is_dir():
                _put_back(p, target)
                out.append(f"되돌림: {m.group(1)} 의 셈 파일(저장 도중 멈춘 서버가 비켜 둔 것)")
            continue
        try:
            if m.group(2) == "old" and not target.exists() and (p / "dataset.json").exists():
                p.rename(target)
                out.append(f"되살림: {m.group(1)} (저장 도중 멈춘 서버가 남긴 이전 폴더)")
            elif age(p) > LEFTOVER_AGE_S:
                size = sum(f.stat().st_size for f in p.rglob("*") if f.is_file())
                shutil.rmtree(p)
                out.append(f"지움: {p.name} ({size / 2**20:.0f} MB, 끝나지 않은 저장)")
        except OSError as e:
            out.append(f"정리 못 함: {p.name} ({e})")
    st = root / ".staging"
    if st.is_dir():
        for p in st.iterdir():
            if age(p) > STAGING_AGE_S:
                try:
                    shutil.rmtree(p) if p.is_dir() else p.unlink()
                    out.append(f"지움: .staging/{p.name} (끝나지 않은 로드)")
                except OSError as e:
                    out.append(f"정리 못 함: .staging/{p.name} ({e})")
    for line in out:
        LOG.warning("datasets folder: %s", line)
    return out


@dataclass
class Settings:
    raw_dir: Path = field(default_factory=paths.raw_dir)
    meta_dir: Path = field(default_factory=paths.meta_dir)
    datasets_dir: Path = field(default_factory=paths.datasets_dir)
    incoming_dir: Path = field(default_factory=paths.incoming_dir)
    n_workers: int | None = None  # None → loader.json


class LazyLayers(Mapping):
    """uid -> {column: ndarray} of the layer_disp table, split per bar on first use from its equipment's rows
    (PLAN P0 · P2: never every bar of a dataset at once; storage 3 reads only that equipment's part)."""

    def __init__(self, view: View):
        self._view = view
        self._bars: dict = {}  # (equipment, uid) -> arrays, for the equipments still held by the View

    def _split(self, eq) -> dict:
        ld = self._view.part(eq, "layer_disp")
        if not len(ld) or "uid" not in ld:
            return {}
        arr = {c: ld[c].to_numpy() for c in ld.columns if c not in ("equip_id", "bar_id", "uid")}
        return {u: {c: a[rows] for c, a in arr.items()} for u, rows in ld.groupby("uid", sort=False).indices.items()}

    def _of(self, uid) -> dict | None:
        eq = self._view.equip_of(uid)
        if eq is None:
            return None
        bars = self._bars.get(eq)
        if bars is None or not self._view.holds(eq, "layer_disp"):
            bars = self._bars[eq] = self._split(eq)
            for k in [k for k in self._bars if k != eq and not self._view.holds(k, "layer_disp")]:
                self._bars.pop(k, None)  # follows the View's part cache
        return bars.get(uid)

    def __getitem__(self, uid):
        lay = self._of(uid)
        if lay is None:
            raise KeyError(uid)
        return lay

    def __iter__(self):  # every bar of the dataset (reads every equipment: not for the screens)
        for eq in sorted({e for e in self._view.equip_map().values() if e is not None}, key=str):
            yield from list(self._of_eq(eq))

    def _of_eq(self, eq) -> dict:
        self._of(next(u for u, e in self._view.equip_map().items() if e == eq))
        return self._bars.get(eq, {})

    def __len__(self) -> int:
        return sum(1 for _ in self)

    def __contains__(self, uid) -> bool:
        return self._of(uid) is not None


@dataclass
class View:
    """One dataset in memory."""
    data: dataset.Data
    layers: Mapping = field(default_factory=dict)  # uid -> {column: ndarray} (LazyLayers)
    agg: dict = field(default_factory=dict)  # pre-aggregated responses, key -> value
    lock: threading.RLock = field(default_factory=threading.RLock)
    flight: dict = field(default_factory=dict)  # agg key -> Event while one request computes it (single flight)
    flight_lock: threading.Lock = field(default_factory=threading.Lock)
    summary: dict | None = None  # app.summary tables (PLAN P1) — None: the screens compute from the layers
    parts: OrderedDict = field(default_factory=OrderedDict)  # (equipment, table) -> rows, least recently used first
    parts_lock: threading.Lock = field(default_factory=threading.Lock)
    notice: str | None = None  # why the dataset was opened the old way (storage conversion skipped / failed)
    _equips: dict | None = None
    _full_eq: dict = field(default_factory=dict)  # (in-memory tables) table -> equipment of every row

    @classmethod
    def of(cls, data: dataset.Data) -> View:
        v = cls(data=data)
        v.layers = LazyLayers(v)
        return v

    def equip_map(self) -> dict:
        if self._equips is None:
            seg = self.data.segments
            self._equips = dict(zip(seg["uid"], seg["equip_id"])) if len(seg) and "uid" in seg else {}
        return self._equips

    def equip_of(self, uid):
        return self.equip_map().get(uid)

    def holds(self, eq, name: str) -> bool:
        return (eq, name) in self.parts

    def part(self, eq, name: str) -> pd.DataFrame:
        """One equipment's rows of a layer-level table (PLAN P2): read from its part file (storage 3) or taken from
        the table in memory; the last few equipments are kept (loader.json layer_cache_equips / _mb)."""
        key = (eq, name)
        with self.parts_lock:
            df = self.parts.get(key)
            if df is not None:
                self.parts.move_to_end(key)
                return df
        d = self.data
        if d.lazy_path is not None:
            df = dataset.read_part(d.lazy_path, eq, name)
        else:
            full = getattr(d, name, None)
            if full is None or not len(full):
                df = pd.DataFrame(columns=full.columns if full is not None else None)
            else:
                eqs = self._full_eq.get(name)
                if eqs is None:
                    eqs = self._full_eq[name] = dataset._equip_of_rows(d, full).to_numpy()
                df = full[eqs == eq].reset_index(drop=True)
        if name in ("layers", "layer_disp"):  # (U-133: a dummy bar's site GRADE · MARGIN are not ours — app/site_values)
            df = site_values.mask(df, self.dummy_uids)
        with self.parts_lock:
            self.parts[key] = df
            self._trim()
        return df

    def _trim(self) -> None:
        cfg = dataset.loader_settings()
        n_eq, mb = int(cfg.get("layer_cache_equips", 8)), float(cfg.get("layer_cache_mb", 1024))
        while len(self.parts) > 1:
            eqs = {k[0] for k in self.parts}
            size = sum(int(df.memory_usage(index=False).sum()) for df in self.parts.values()) / 2**20
            if len(eqs) <= n_eq and size <= mb:
                return
            self.parts.popitem(last=False)

    @property
    def dummy_uids(self) -> frozenset[str]:
        """The bars with dummy layers (U-133 — their segments' src), read once per view."""
        u = getattr(self, "_dummy_uids", None)
        if u is None:
            u = self._dummy_uids = site_values.dummy_uids(getattr(self.data, "segments", None))
        return u

    def rows(self, uid, name: str) -> pd.DataFrame:
        """One bar's rows of a layer-level table (its equipment's part, then the bar)."""
        eq = self.equip_of(uid)
        df = self.part(eq, name) if eq is not None else pd.DataFrame()
        return df[df["uid"] == uid] if len(df) and "uid" in df else df.iloc[0:0]

    @property
    def id(self) -> str:
        return self.data.info["id"]

    def replace(self, data: dataset.Data) -> None:
        """Same dataset, new grouping (roll correction): bar tables change, layer arrays stay (the summary tables
        are made again by the caller, app.summary.ensure)."""
        self.data = data
        self.summary = None
        self.agg = {}
        self._equips = None  # (the layer parts stay: the same bars, new grouping)


_current: ContextVar[View | None] = ContextVar("r2r_view", default=None)


@dataclass
class Store:
    settings: Settings = field(default_factory=Settings)
    meta: io.Meta | None = None
    views: OrderedDict = field(default_factory=OrderedDict)  # id -> View, least recently used first
    default_id: str | None = None
    lock: threading.RLock = field(default_factory=threading.RLock)
    opening: dict = field(default_factory=dict)  # dataset id -> Lock while it is read from disk (per dataset)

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

    def memo(self, key, make):
        """The agg cache of the current dataset with a single flight (PLAN P5): the first request computes,
        requests for the same key meanwhile wait for that result instead of computing it again."""
        v = self.view
        if v is None:
            return make()
        if key in v.agg:
            return v.agg[key]
        with v.flight_lock:
            ev = v.flight.get(key)
            mine = ev is None
            if mine:
                ev = v.flight[key] = threading.Event()
        if not mine:
            ev.wait()
            return v.agg[key] if key in v.agg else self.memo(key, make)  # the first one failed: compute here
        try:
            out = make()
            v.agg[key] = out
            return out
        finally:
            with v.flight_lock:
                v.flight.pop(key, None)
            ev.set()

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
            self.startup(preload=True)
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
        memory. KeyError for an unknown id. Reading one dataset never blocks requests for another (a lock per
        dataset; the screens compute their aggregates on demand, per equipment — PLAN P0: pre-aggregating
        every equipment here took 76 s of a site-scale day)."""
        with self.lock:
            v = self.views.get(ds_id)
            if v is not None:
                self.views.move_to_end(ds_id)
                return v
            gate = self.opening.setdefault(ds_id, threading.Lock())
        with gate:  # one reader per dataset; the others wait for it
            with self.lock:
                v = self.views.get(ds_id)
                if v is not None:
                    return v
            reg = self.registry
            path = reg.path(ds_id)
            if not (path / "dataset.json").exists():
                raise KeyError(ds_id)
            meta = self.meta or self.load_meta()
            from . import summary  # noqa: PLC0415 (summary imports this module)
            # PLAN P2 · approval #2 #3: recompute / convert to storage 3 / summary tables in the worker process, then
            # only the bar tables in memory; a conversion skipped (disk) or failed opens the dataset the old way
            refused = _refused(path, meta)
            try:
                ready = {"storage": dataset.STORAGE, "notice": refused} if refused else {"storage": dataset.STORAGE} if summary.ready(path, meta) else \
                    summary.prepare(path, self.settings.meta_dir, self.settings.n_workers)
            except Exception as e:  # noqa: BLE001
                if type(e).__name__ == "DispLoss":  # (검토 S7-167 §1: the recompute would drop computed layer values — open what is stored)
                    ready = {"storage": dataset.STORAGE, "notice": _refuse(path, meta, str(e))}
                elif isinstance(e, (TimeoutError, BrokenProcessPool)) and _stored_storage(path) == dataset.STORAGE:
                    # (검토 S7-168 §1: the recompute did not finish (time · its worker died) — a storage-3 data set opens as stored;
                    #  the old way (all in memory · recomputed · not saved) is left to the very old data sets alone)
                    lim = float(getattr(summary, "PREPARE_TIMEOUT_S", 0))
                    why = (f"{round(lim / 60)}분 넘김" if lim >= 120 else f"{lim:.0f}초 넘김") if isinstance(e, TimeoutError) else f"일꾼이 죽음({type(e).__name__})"
                    ready = {"storage": dataset.STORAGE, "notice": _refuse(path, meta, why, NOT_DONE_SAY.format(why=why))}
                else:
                    LOG.warning("dataset %s: storage conversion failed, opened as before: %s: %s", ds_id, type(e).__name__, e)
                    ready = {"storage": None, "notice": f"저장 형식 변환에 실패해 이전 형식으로 엽니다 ({type(e).__name__}: {e})"}
            if ready.get("storage") == dataset.STORAGE:
                v = self.put(dataset.load(path, lazy=True))
                v.notice = ready.get("notice")
                summary.ensure(v, path)
                if v.summary is not None:
                    return v
                LOG.warning("dataset %s: no summary tables — opened with every table in memory", ds_id)
            if ready.get("notice"):
                LOG.warning("dataset %s: %s", ds_id, ready["notice"])
            data = dataset.load(path)  # the old way: every table in memory, recomputed here (not saved)
            fresh = dataset.refresh(data, meta, n_workers=self.settings.n_workers)
            v = self.put(fresh)
            v.notice = ready.get("notice")
            if fresh is data:
                summary.ensure(v, path)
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
        ids = {p.name for p in reg.root.iterdir() if (p / "dataset.json").exists()} if reg.root.exists() else set()
        if reg.active in ids:
            return reg.active
        return next(iter(sorted(ids)), None) if ids else None

    def load_meta(self) -> io.Meta:
        self.meta = io.load_meta(self.settings.meta_dir)
        return self.meta

    def startup(self, preload: bool = False) -> None:
        """Read the metadata; a dataset is read from disk on its first request (PLAN P0: preloading the default
        one kept a site-scale server from answering for 80 s). preload=True (tests, the legacy path): load the
        default dataset now. Bootstraps the synthetic_v0 dataset from raw_dir when there is none."""
        with self.lock:
            self.load_meta()
            reg = self.registry
            if reg.active and (reg.path(reg.active) / "dataset.json").exists():
                if preload:
                    self.views.pop(reg.active, None)
                    self.default_id = self.get(reg.active).id
                return
            if any(True for _ in io.scan_dir(self.settings.raw_dir)):
                self.scan_raw(force=True)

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
            save_keeping(data, reg.root)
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


def bar_geometry(uid: str) -> dict:
    """The bar's nominal (DB: camera layout + AB stacking), used cameras (corners first), their design
    points and the corner columns — the same as the load's analysis (dataset.analyze_segment). Cached per dataset
    key (rc4: ③ FP run chart asks for 2 × 50 bars at once; each call scanned the bar table)."""
    return _bar_geometry(uid, store.key)


@lru_cache(maxsize=4096)
def _bar_geometry(uid: str, key: str) -> dict:
    row = store.bf[store.bf.uid == uid].iloc[0]
    src = json.loads(row["src"]) if isinstance(row.get("src"), str) and row.get("src") else {}
    db = src.get("source") == "db"
    nom = store.nominal_for(row["product"])
    if db:
        nom = nom.for_source(src.get("layout"), design_offset=False)
        if src.get("fp_raw"):
            nom = nom.with_ab_stack(src.get("stacking"), src.get("ab_stack"))
    active = [c for c in str(row.get("active_fp") or "").split(",") if c]
    corners = nom.corner_channels()
    present = [c for c in corners if c in active]
    extras = [c for c in active if c not in corners and nom.channel_xy(c) is not None]
    chans = present + extras
    return {"row": row, "src": src, "db": db, "nom": nom, "chans": chans, "P": nom.design_points(chans),
            "corner_cols": [present.index(c) if c in present else None for c in corners],
            "off": [c for c in (src.get("cam_off") or []) if c not in active]}


def _odd(lay: dict) -> np.ndarray:
    o = lay.get("odd")
    if o is None or pd.isna(pd.Series(o)).any():
        return np.asarray(lay["layer_idx"]) % 2 == 1
    return np.asarray(o, dtype=bool)


def _d_all(lay: dict, chans: list[str]) -> np.ndarray:
    """The stored cleaned Datum (official N) displacements of the used cameras (N, m, 2)."""
    return np.stack([np.stack([np.asarray(lay[f"d_{c}_x"], float), np.asarray(lay[f"d_{c}_y"], float)], axis=1)
                     for c in chans], axis=1)


@lru_cache(maxsize=1024)
def bar_layers(uid: str, ref: str, n: int | None, key: str) -> dict:
    """Datum displacements and their decomposition (D2 2.1). The official N (20) = the stored values of the
    load (the same numbers ②③ use); another N (④ / ③ exploration) = the same analysis core
    (pipeline.datum_view) on the stored cleaned displacements. Cached per dataset key."""
    from barshape import pipeline, reference
    lay = store.layers[uid]
    n = reference.datum_n(n)
    odd = _odd(lay)
    li = np.asarray(lay["layer_idx"])
    g = bar_geometry(uid)
    if n == pipeline.DATUM_N or not all(f"d_{c}_x" in lay for c in g["chans"]):
        d = np.stack([lay[c] for c in pipeline.L_COLUMNS], axis=1).reshape(-1, 4, 2)
        out = {"d": d, "params": {c: lay[c] for c in pipeline.LAYER_PARAM_COLUMNS}, "n": pipeline.DATUM_N if n == pipeline.DATUM_N else n,
               "features": None, "odd": odd}
        d_all = _d_all(lay, g["chans"]) if all(f"d_{c}_x" in lay for c in g["chans"]) else None
    else:
        d_all, d, params, feats = pipeline.datum_view(li, _d_all(lay, g["chans"]), odd, g["nom"], g["P"], g["corner_cols"], n)
        out = {"d": d, "params": params, "n": n, "features": feats, "odd": odd}
    out["d_all"] = d_all
    out["datum"] = _datum_info(g, lay, d_all, li, odd, n)
    return out


@lru_cache(maxsize=4096)
def bar_params(uid: str, n: int | None, key: str) -> dict:
    """The layer values of bar_layers alone (③ layer heatmap): the stored ones at the official N, else
    pipeline.datum_view without the bar indices."""
    from barshape import pipeline, reference
    lay = store.layers[uid]
    n = reference.datum_n(n)
    g = bar_geometry(uid)
    if n == pipeline.DATUM_N or not all(f"d_{c}_x" in lay for c in g["chans"]):
        return {c: lay[c] for c in pipeline.LAYER_PARAM_COLUMNS}
    return pipeline.datum_view(np.asarray(lay["layer_idx"]), _d_all(lay, g["chans"]), _odd(lay), g["nom"], g["P"],
                               g["corner_cols"], n, with_features=False)[2]


def _datum_info(g: dict, lay: dict, d_all: np.ndarray | None, li: np.ndarray, odd: np.ndarray, n: int) -> dict:
    """Layers behind the Datum, '기준 불안정' and the deviation from the design stagger (first N layers):
    the load's deviation at N = 20 (bar_features datum_dev_*) moved by the N's own per-parity means."""
    from barshape import pipeline, reference
    first = li <= n
    no, ne = int((first & odd).sum()), int((first & ~odd).sum())
    src, nom = g["src"], g["nom"]
    design = src.get("stacking") in ("Y", "X") if g["db"] else bool(np.any(nom.parity_even) or np.any(nom.parity_odd))
    dev = None
    row = g["row"]
    if design and "datum_dev_l1_x" in row and pd.notna(row.get("datum_dev_l1_x")):
        dev = np.array([[row[f"datum_dev_l{i}_{ax}"] for ax in "xy"] for i in range(1, 5)], dtype=float)
        if n != pipeline.DATUM_N and d_all is not None:
            d4 = np.stack([lay[c] for c in pipeline.L_COLUMNS], axis=1).reshape(-1, 4, 2)
            mo, me, _, _ = reference.datum_parts(d4, li, n, odd)
            dev = dev + (me - mo)[0]
    half = n // 2
    return {"n": n, "odd": no, "even": ne, "unstable": no < half or ne < half,
            "deviation_um": None if dev is None else [[round(float(v), 3) for v in c] for c in dev],
            "deviation_mean_um": None if dev is None else [round(float(np.nanmean(dev[:, 0])), 3),
                                                          round(float(np.nanmean(dev[:, 1])), 3)]}


@lru_cache(maxsize=256)
def bar_margin(uid: str, key: str) -> dict | None:
    """DB bars: the site's margin rates per point and layer next to ours (the analysis core, official N = 20,
    this segment's rows — layer_disp), MARGIN, GRADE (ours A–D), 'outside', the design L / W and the A / B / C
    limits. None for file bars or datasets without the DB margin columns. A bar without layers 1…20 keeps the DB's
    MARGIN · GRADE (ours NaN, no_datum = True — fix 21: "원인 분해 불가 — 앞 시간대를 추가 로드")."""
    v = store.view
    lay = store.layers.get(uid)
    if v is None or lay is None:
        return None
    g = v.rows(uid, "layers")  # PLAN P2: the bar's rows of its equipment, not a scan of every layer
    if "l_margin1" not in g:
        return None
    g = g.sort_values("layer_idx")
    ours = any(c in lay and np.isfinite(np.asarray(lay[c], dtype=float)).any() for c in ("l_calc1", "w_calc1"))
    if g.empty or not (g["l_margin1"].notna().any() or ours):  # (U-133: a dummy bar's site rates are blanked — ours stand)
        return None
    li = np.asarray(lay["layer_idx"])
    g = g.set_index("layer_idx").reindex(li)
    col = lambda c: pd.to_numeric(g[c], errors="coerce").to_numpy(float) if c in g else np.full(len(li), np.nan)  # noqa: E731
    calc = lambda c: np.asarray(lay[c], dtype=float) if c in lay else np.full(len(li), np.nan)  # noqa: E731
    pts = [i for i in range(1, 7) if np.isfinite(col(f"l_margin{i}")).any() or np.isfinite(calc(f"l_calc{i}")).any()]
    out = {"layer_idx": li, "points": [f"FP{i}" for i in pts]}
    for k, c, f in (("l_db", "l_margin", col), ("w_db", "w_margin", col), ("l_calc", "l_calc", calc), ("w_calc", "w_calc", calc)):
        out[k] = np.stack([f(f"{c}{i}") for i in pts], axis=1) if pts else np.zeros((len(li), 0))
    for k, c, f in (("margin_db", "margin", col), ("margin_calc", "margin_calc", calc), ("grade_calc", "grade_calc", calc),
                    ("L_um", "l_margin", col), ("W_um", "w_margin", col), ("A", "grade_a", col), ("B", "grade_b", col),
                    ("C", "grade_c", col)):
        out[k] = f(c)
    out["outside"] = np.asarray(lay["outside"], dtype=float) if "outside" in lay else np.full(len(li), np.nan)
    out["no_datum"] = not (np.isfinite(out["l_calc"]).any() or np.isfinite(out["w_calc"]).any())  # no rate of ours (= cause no_margin)
    return out


@lru_cache(maxsize=256)
def bar_cams(uid: str, n: int | None, key: str, margin: bool = True) -> dict | None:
    """Per camera (all used ones + a camera OFF for the whole bar), per layer (D2 2.3):
      actual = the FP value as in the DB / file (rc5 DB datasets store it as is; older ones carry the AB
               correction — 'needs reload')
      d      = the analysis core's cleaned Datum displacement (official N, or the exploration N) — the same
               numbers as the corners and the indices
      datum  = per parity, the mean of (actual − d) over that parity's layers without an outlier
      l_pct / w_pct = our margin rates (official N = 20 always — the standard definition); margin=False: left out
    An OFF camera: actual only. None when the bar has no layer rows."""
    from barshape import reference
    v = store.view
    lay = store.layers.get(uid)
    if v is None or lay is None:
        return None
    g = bar_geometry(uid)
    li = np.asarray(lay["layer_idx"])
    raw = v.rows(uid, "layers").set_index("layer_idx").reindex(li)
    chans = [c for c in g["chans"] if f"{c}_x" in raw] + [c for c in g["off"] if f"{c}_x" in raw]
    if not g["chans"]:
        return None
    n = reference.datum_n(n)
    base = bar_layers(uid, "datum", n, key)
    d_all = base.get("d_all")
    odd = base["odd"]
    clean = np.asarray(lay.get("outlier_corner", np.full(len(li), -1))) < 0
    mg = bar_margin(uid, key) if margin else None
    fp, d, dat_o, dat_e, off, lp, wp = [], [], [], [], [], [], []
    for c in chans:
        a = raw[[f"{c}_x", f"{c}_y"]].to_numpy(float)
        fp.append(a)
        is_off = c not in g["chans"]
        off.append(is_off)
        if is_off or d_all is None:
            d.append(np.full_like(a, np.nan))
            dat_o.append([np.nan, np.nan]), dat_e.append([np.nan, np.nan])
        else:
            dj = d_all[:, g["chans"].index(c)]
            d.append(dj)
            base_ = a - dj
            for par, acc in ((odd, dat_o), (~odd, dat_e)):
                m = par & clean & np.isfinite(base_).all(axis=1)
                acc.append(base_[m].mean(axis=0).tolist() if m.any() else [np.nan, np.nan])
        j = mg["points"].index(c) if mg is not None and c in mg["points"] else -1
        lp.append(mg["l_calc"][:, j] if j >= 0 and not is_off else np.full(len(li), np.nan))
        wp.append(mg["w_calc"][:, j] if j >= 0 and not is_off else np.full(len(li), np.nan))
    nom = g["nom"]
    return {"layer_idx": li, "odd": odd, "channels": chans, "off": off,
            "corner": [nom.channels.get(c) if nom.channels.get(c) in ("TL", "TR", "BR", "BL") else "mid" for c in chans],
            "design_xy": [(nom.channel_xy(c).tolist() if nom.channel_xy(c) is not None else [0.0, 0.0]) for c in chans],
            "actual": np.stack(fp, axis=1), "d": np.stack(d, axis=1),
            "datum_odd": np.array(dat_o, dtype=float), "datum_even": np.array(dat_e, dtype=float), "n": n,
            "fp_raw": bool(g["src"].get("fp_raw")) or not g["db"],
            "variant": (g["src"].get("stacking") if g["src"].get("stacking") in ("Y", "X") else g["row"].get("margin_variant"))
            if mg is not None else None,
            "l_pct": np.stack(lp, axis=1) if mg is not None else None, "w_pct": np.stack(wp, axis=1) if mg is not None else None}


PREFIX_STEPS = 150  # prefixes evaluated per bar (every ⌈n / 150⌉ layers + the last)
PREFIX_MIN = 10  # fewer layers: no value


@lru_cache(maxsize=128)
def bar_prefix(uid: str, n: int | None, key: str) -> dict:
    """④ playback: the indices of the first k layers with the same estimators as the static cards
    (indices.card_indices / overlap_prefixes on the Datum values, the odd column) — at the last layer the
    stored / static values. k = every ⌈n_layers / 150⌉ layers and the last."""
    from barshape import indices
    base = bar_layers(uid, "datum", n, key)
    lay = store.layers[uid]
    g = bar_geometry(uid)
    li = np.asarray(lay["layer_idx"])
    nl = len(li)
    step = max(1, -(-nl // PREFIX_STEPS))
    ks = sorted({*range(PREFIX_MIN, nl + 1, step), nl}) if nl >= PREFIX_MIN else []
    keys = ("tilt_um_per_layer", "bow_um", "scale_profile_um")
    out = {"k": [int(k) for k in ks], **{k: [] for k in keys}}
    nom = g["nom"]
    params = {c: np.asarray(base["params"][c]) for c in ("tx", "ty", "dx", "dy")}
    for k in ks:  # the static cards' fits without SE / CI / label (indices.card_indices)
        f = indices.card_indices(li[:k], {c: v[:k] for c, v in params.items()}, base["odd"][:k])
        for c in keys:
            out[c].append(float(f[c]) if np.isfinite(f[c]) else None)
    out["overlap_loss_um"] = indices.overlap_prefixes(np.asarray(base["d"]), nom.a, nom.b, ks)
    return out


@lru_cache(maxsize=256)
def bar_detail(uid: str, ref: str, n: int | None, key: str) -> dict:
    """bar_layers + every index: the official N = the stored row (the same as ②③); another N = the analysis
    core's indices for that N. The parity offset error is always the common reference's (stored)."""
    lay = store.layers[uid]
    base = bar_layers(uid, ref, n, key)
    row = store.bf[store.bf.uid == uid].iloc[0]
    return {"layer_idx": lay["layer_idx"], "outlier_corner": lay["outlier_corner"], "grade": lay.get("grade"),
            "odd": base["odd"], "n": base["n"], "params": base["params"], "d": base["d"],
            "features": base["features"] if base["features"] is not None else row, "datum": base["datum"]}


SKIP = {"equip_id", "bar_id", "roll_id", "epoch_id", "shape_label", "shape_kinds", "weak_kinds", "quality",
        "margin_drops", "margin_cause_status", "margin_cause_layer", "margin_decisive", "margin_factors", "margin_main_factor",
        "margin_groups", "margin_main_group", "trend_status", "trend_events",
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


@lru_cache(maxsize=256)
def cause_inputs(uid: str, key: str) -> dict | None:
    """The arrays of barshape.cause / barshape.whatif for one bar: the margin's own displacement (the FP as stored
    minus the standard Datum of its parity, the same numbers as our margin rates), the rates, design margins and
    limits, the layer decomposition of the analysis core, each camera's normalised design position. None for a
    bar without our margin (file bars)."""
    from barshape import decompose, margin
    mg = bar_margin(uid, key)
    cams = bar_cams(uid, None, key)
    if mg is None or cams is None or cams.get("l_pct") is None:
        return None
    g = bar_geometry(uid)
    li = np.asarray(cams["layer_idx"])
    odd = np.asarray(cams["odd"], dtype=bool)
    actual = np.asarray(cams["actual"], dtype=float)
    on = ~np.asarray(cams["off"], dtype=bool)
    enable = np.isfinite(actual).all(axis=2) & on[None, :]
    dat = margin.datum(actual, odd, li, enable)
    d = actual - np.where(odd[:, None, None], dat[0][None], dat[1][None])
    P = np.asarray(g["P"], dtype=float)
    ax, by = decompose.half_extent(P)
    xi = np.array([(P[g["chans"].index(c)] / [ax, by]) if c in g["chans"] else [np.nan, np.nan] for c in cams["channels"]])
    base = bar_layers(uid, "datum", None, key)
    lay = store.layers.get(uid) or {}
    dbg = pd.to_numeric(pd.Series(lay.get("grade", np.full(len(li), np.nan))), errors="coerce").to_numpy(float)
    return {"z": li, "odd": odd, "d": d, "actual": actual, "lp": np.asarray(cams["l_pct"], float), "wp": np.asarray(cams["w_pct"], float),
            "L": mg["L_um"], "W": mg["W_um"], "A": mg["A"], "B": mg["B"], "C": mg["C"], "variant": cams["variant"] or "Y",
            "params": base["params"], "xi": xi, "dbg": dbg, "points": list(cams["channels"]),
            "P": np.array([P[g["chans"].index(c)] if c in g["chans"] else [np.nan, np.nan] for c in cams["channels"]], float)}  # (만약 보기 M2: the points' design places for the leave-one-out)


@lru_cache(maxsize=64)
def _components(uid: str, key: str):
    from barshape import whatif
    x = cause_inputs(uid, key)
    return None if x is None else whatif.components(x["z"], x["odd"], x["d"], x["params"], x["xi"])


def bar_margin_cause(uid: str, layer: int | None, key: str) -> dict | None:
    """④ 원인 패널 (PLAN A3–A6, A9, A10, F1, F3; rc3 A7 · F2 · F4 · F5): barshape.cause.analyze on the bar's stored
    arrays, with the decisive point's arrows at that layer, the Datum quality of its first 20 layers, the grades
    with other references and its point cloud (barshape.whatif). None for a bar without our margin (file bars);
    status 'no_margin' when layers 1…20 are not in the dataset."""
    from barshape import cause, whatif
    x = cause_inputs(uid, key)
    if x is None:
        return None
    r = cause.analyze(x["z"], x["odd"], x["d"], x["lp"], x["wp"], x["L"], x["W"], x["A"], x["B"], x["C"], x["variant"],
                      x["params"], x["xi"], db_grade=x["dbg"], points=x["points"], layer=layer)
    if r.get("status") != "ok":
        return r
    from . import layer_name  # (review S5-5 B5: the engine writes '{k}층' with its numbers — a person reads the machine's)
    r["conclusion"] = layer_name.rewrite(r.get("conclusion"), layer_name.bar_dummy(uid))
    j, ax, row = r["decisive"]["index"], "xy".index(r["decisive"]["axis"]), r["row"]
    # (7-나 걸음 5 · §4-1: why this camera — the eight margin rates at that layer (cameras × L · W), smallest first; no new sum)
    r["rates"] = sorted(({"point": pt, "lw": lw, "pct": float(arr[row, k])} for k, pt in enumerate(x["points"])
                         for lw, arr in (("L", x["lp"]), ("W", x["wp"])) if np.isfinite(arr[row, k])), key=lambda v: v["pct"])
    comp = _components(uid, key)
    r["arrows"] = whatif.arrows(comp, row, j)
    r["arrow_path"] = {"layer_idx": [int(v) for v in x["z"]], "point": r["decisive"]["point"], "groups": whatif.path(comp, j)}
    r["datum_quality"] = whatif.datum_quality(x["z"], x["odd"], x["actual"][:, j], x["d"][:, j], x["params"], ax, r["decisive"]["design_um"])
    with warnings.catch_warnings():  # (RC8 A1: a camera off is an empty window in barshape.whatif.rebase — its NaN is handled there; no warning in the server window)
        warnings.simplefilter("ignore", RuntimeWarning)
        r["rebase"] = whatif.rebase(x["z"], x["odd"], x["d"], x["lp"], x["wp"], x["L"], x["W"], x["A"], x["B"], x["C"], x["variant"])
    r["cloud"] = whatif.cloud(x["z"], x["odd"], x["actual"][:, j], x["d"][:, j])
    return r


def _rows_of(df: pd.DataFrame, uid: str, json_cols: tuple) -> list[dict]:
    if df is None or not len(df) or "uid" not in df:
        return []
    out = []
    for r in df[df["uid"] == uid].drop(columns=["uid"]).to_dict("records"):
        for k in json_cols:
            if isinstance(r.get(k), str):
                r[k] = json.loads(r[k])
        out.append({k: (None if isinstance(v, float) and not np.isfinite(v) else v) for k, v in r.items()})
    return out


def bar_segments(uid: str, key: str, cams: bool = False) -> dict:
    """PLAN T1 · B1 · X4 (approval 1): the bar's stored trend segments and events (dataset tables bar_segments /
    bar_events, computed at load); cams = the per-camera segments (FP × dx, dy), computed here (cached)."""
    from barshape import dataset
    v = store.view
    out = {"segments": _rows_of(v.rows(uid, "bar_segments") if v is not None else None, uid, dataset.SEG_TABLE_JSON),
           "events": _rows_of(v.rows(uid, "bar_events") if v is not None else None, uid, dataset.EVT_TABLE_JSON)}
    if cams:
        out["cam_segments"] = _cam_segments(uid, key)
    return out


@lru_cache(maxsize=512)  # (② 진단 gathers an equipment's latest 150 bars, ③ a run chart's rolls)
def _cam_segments(uid: str, key: str) -> list[dict]:
    from barshape import segments_trend
    v = store.view
    g = v.rows(uid, "layer_disp") if v is not None else pd.DataFrame()
    if g.empty or "layer_idx" not in g:  # (RC7 묶음 7 B19: an equipment whose layer table is empty — few-layer bars — has no columns)
        return []
    g = g.sort_values("layer_idx")
    names = sorted({c[2:-2] for c in g.columns if c.startswith("d_") and c.endswith("_x")})
    if g.empty or not names:
        return []
    dc = np.stack([np.stack([g[f"d_{c}_x"].to_numpy(float), g[f"d_{c}_y"].to_numpy(float)], axis=1) for c in names], axis=1)
    return segments_trend.cam_segments(g["layer_idx"].to_numpy(float), dc, names)


def bar_whatif_cause(uid: str, drop: list[str], key: str) -> dict | None:
    """7-나 걸음 5 (§4-2 · U-162 · the assumed layer's first use): the factor waterfall after the dropped factors are taken out —
    the rates made again from the displacements without them (barshape.whatif.rates) and barshape.cause.analyze once more, on
    copies (nothing stored): the decisive layer · camera · factors after. None for file bars."""
    from barshape import cause, whatif
    x = cause_inputs(uid, key)
    if x is None:
        return None
    comp = _components(uid, key)
    keys = whatif.expand(drop)
    d = np.asarray(x["d"], float)
    dd = d - sum((comp[k] for k in keys), np.zeros_like(d))
    on = np.isfinite(x["lp"]) | np.isfinite(x["wp"])
    nlp, nwp = whatif.rates(dd, x["L"], x["W"], x["variant"], on)
    r = cause.analyze(x["z"], x["odd"], dd, nlp, nwp, x["L"], x["W"], x["A"], x["B"], x["C"], x["variant"], x["params"], x["xi"],
                      db_grade=None, points=x["points"])
    r["drop"] = sorted(keys)
    if r.get("status") == "ok":
        # (the split by factor from the components themselves — the same numbers as analyze's own split (checked to 1e-14 on the
        #  big copy), with the dropped ones at zero: analyze fits its split from the layer parameters of the original
        #  displacements, so a dropped factor would come back and the residual would take it away again)
        j, ax, row = r["decisive"]["index"], "xy".index(r["decisive"]["axis"]), r["row"]
        dv, design = float(dd[row, j, ax]), float(r["decisive"]["design_um"])
        sgn = 1.0 if dv >= 0 else -1.0
        for f in r["factors"]:
            c = 0.0 if f["key"] in keys else float(comp[f["key"]][row, j, ax])
            f.update(um=c, contrib_um=c * sgn, share=c * sgn / abs(dv) if dv else 0.0, pct_p=100.0 * c * sgn / design if design else None, dropped=f["key"] in keys)
        for g in r["groups"]:
            um = sum(f["um"] for f in r["factors"] if f["group"] == g["key"])
            g.update(um=um, contrib_um=um * sgn, share=um * sgn / abs(dv) if dv else 0.0, pct_p=100.0 * um * sgn / design if design else None)
        pos = [f for f in r["factors"] if f["contrib_um"] > 0]
        gpos = [g for g in r["groups"] if g["contrib_um"] > 0]
        r["main_factor"] = max(pos, key=lambda f: f["contrib_um"])["key"] if pos else None
        r["main_group"] = max(gpos, key=lambda g: g["contrib_um"])["key"] if gpos else None
        r["conclusion"] = cause.conclusion(r, r["factors"], r["groups"], r.get("datum_bias"))
        from . import layer_name
        r["conclusion"] = layer_name.rewrite(r.get("conclusion"), layer_name.bar_dummy(uid))
    return r


def bar_whatif(uid: str, drop: list[str], key: str) -> dict | None:
    """A8: the bar's margin without the dropped factors / groups (barshape.whatif.whatif). None for file bars."""
    from barshape import whatif
    x = cause_inputs(uid, key)
    if x is None:
        return None
    return whatif.whatif(x["z"], x["odd"], x["d"], x["lp"], x["wp"], x["L"], x["W"], x["A"], x["B"], x["C"], x["variant"],
                         x["params"], x["xi"], drop, comp=_components(uid, key))
