"""The heavy step (docs/RC6_DESIGN_ROLL_TREND.md 10 · RC6_MULTIWINDOW 5): one roll's layer values → its bars' features
(P1 · P2) and the repeat component's lines (P4), made once and kept per roll in <dataset>/rolltrend/ (key = the roll, its
content stamp (U-201 ⑤ — app.rollstamp: not the data set's 'updated', which changed every roll's key whenever the data set grew)
· the engine key · the settings' hash; deleting it only makes it again). The light step reads only this."""
from __future__ import annotations

import hashlib
import json
import os
import threading
import time

import numpy as np
import pandas as pd

from .. import camlead, rollstamp
from ..store import bar_cams, store
from .features import VERSION as FEATURES_VERSION
from .features import bar_features
from .repeat import repeat_component
from .settings import digest, settings

TRACE_BINS = 40


def _jsonable(x):
    if isinstance(x, dict):
        return {k: _jsonable(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_jsonable(v) for v in x]
    if isinstance(x, np.ndarray):
        return _jsonable(x.tolist())
    if isinstance(x, (np.floating, float)):
        return None if not np.isfinite(x) else round(float(x), 5)
    if isinstance(x, np.integer):
        return int(x)
    return x


def _dir():
    d = store.data
    if d is None:
        return None
    from ..store import DELETED
    if d.info["id"] in DELETED:  # (gate u204f: a data set deleted meanwhile must not come back as a folder with only rolltrend/)
        return None
    p = store.registry.path(d.info["id"]) / "rolltrend"
    p.mkdir(parents=True, exist_ok=True)
    return p


def roll_bars(eq: str, product: str, roll: str) -> pd.DataFrame:
    """The roll's bars in the order they ran — one row per bar (a restarted bar: its last segment, as the run chart)."""
    bf = store.frame(eq, product)
    bf = bf[(bf["roll_id"].astype(str) == str(roll)) & bf["status"].isin(["valid", "ng"])]
    return bf.sort_values(["start_time", "seg_no"]).groupby(["roll_id", "bar_id"], sort=False).tail(1).sort_values("start_time")


def make(eq: str, product: str, roll: str) -> dict:
    """The roll's heavy features (not stored)."""
    t0 = time.perf_counter()
    s = settings()
    rows = roll_bars(eq, product, roll)
    bars, rels, lays = [], [], []
    prev_end = None
    chans, xi, eta, lever = None, None, None, (None, None)
    no_disp = 0  # (검토 S7-165c 마: bars with no computed displacement values — the reason an empty file says)
    for r in rows.itertuples():
        st, en = pd.to_datetime(r.start_time), pd.to_datetime(r.end_time)
        gap = (st - prev_end).total_seconds() / 60 if prev_end is not None and pd.notna(st) and pd.notna(prev_end) else None
        prev_end = en if pd.notna(en) else prev_end
        c = bar_cams(r.uid, None, store.key, False)
        if c is None:
            no_disp += 1
            continue
        on = [i for i, off in enumerate(c["off"]) if not off]  # the four corner cameras (design 4.3; middle ones: rc6 leaves them out)
        use = [next((i for i in on if c["corner"][i] == k), None) for k in ("TL", "BL", "TR", "BR")]  # FP1 (−,+) · FP2 (−,−) · FP3 (+,+) · FP4 (+,−)
        use = [i for i in use if i is not None]
        if len(use) < 4:
            bars.append({"uid": r.uid, "label": str(r.label), "status": r.status, "skip": "카메라 OFF", "gap_before_min": gap})
            continue
        if chans is None:
            chans = [c["channels"][i] for i in use]
            xy = np.asarray([c["design_xy"][i] for i in use], float)
            xi, eta = np.sign(xy[:, 0]).tolist(), np.sign(xy[:, 1]).tolist()
            lever = (float(np.mean(np.abs(xy[:, 0]))), float(np.mean(np.abs(xy[:, 1]))))  # (a, b): the rotation test (4.3)
        d = np.asarray(c["d"], float)[:, use]
        f = bar_features(c["layer_idx"], c["odd"], d, np.asarray(c["datum_odd"])[use], np.asarray(c["datum_even"])[use], s["fit_max_points"])
        n = int(len(c["layer_idx"]))
        full = np.concatenate([d[:, :, 0], d[:, :, 1]], axis=1) + f["D"][None, :]  # start + Datum-relative, per signal
        edges = np.linspace(0, n, min(TRACE_BINS, n) + 1).round().astype(int)
        with np.errstate(all="ignore"):
            import warnings
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                oddv = np.asarray(c["odd"], bool)  # (odd and even weigh the same in every bin: the odd/even difference stays out)
                trace = np.array([(np.nanmean(full[a:b_][oddv[a:b_]], axis=0) + np.nanmean(full[a:b_][~oddv[a:b_]], axis=0)) / 2
                                  for a, b_ in zip(edges[:-1], edges[1:], strict=True)]).T  # [S × bins]
        mid = np.asarray(c["layer_idx"], float)[np.clip(((edges[:-1] + edges[1:]) // 2), 0, n - 1)]
        f["trace"], f["trace_k"] = trace, mid  # the roll's values along it, ~40 points a bar (P5's flow and periods)
        try:  # the bar's events (step · kink · spike) from the existing camera analysis (A13 · A14 · C3)
            ev = camlead.roll_cams([r.uid], store.key).get(r.uid, {}).get("events", [])
        except Exception:  # noqa: BLE001 — events are a support, not a must
            ev = []
        f["events"] = [[int(e["layer"]), str(e["kind"]), e["cam"]] for e in ev]
        bars.append({"uid": r.uid, "label": str(r.label), "status": r.status, "n_layers": n, "gap_before_min": gap,
                     "t0": st.isoformat() if pd.notna(st) else None, "t1": en.isoformat() if pd.notna(en) else None,
                     "skip": "층 수 부족" if n < s["min_layers"] else None, "f": f})
        rels.append(np.concatenate([d[:, :, 0], d[:, :, 1]], axis=1))
        lays.append(np.asarray(c["layer_idx"], int))
    k, R = repeat_component(rels, lays, [b.get("skip") is None for b in bars if "f" in b])
    out = {"roll": str(roll), "equip_id": eq, "product": product, "signals": [f"{c} X" for c in chans or []] + [f"{c} Y" for c in chans or []],
           "channels": chans or [], "xi": xi, "eta": eta, "a": lever[0], "b": lever[1], "bars": bars, "repeat": {"k": k, "R": R.T if R.size else []},
           "ms": round((time.perf_counter() - t0) * 1000)}
    if not bars:  # (검토 S7-165c 마: why it is empty — the windows say it · a file made for a passing reason is not kept)
        out["empty"] = "bar 없음" if not len(rows) else "층 값 없음" if no_disp == len(rows) else "볼 수 있는 bar 없음"
    return _jsonable(out)


# the settings make() reads — only these are in the key (검토 R1-1: a threshold of the light step changed in config made every
# roll's heavy step "not made" again; test_heavy_reads_only_its_keys fails when make() reads another one)
HEAVY_KEYS = ("fit_max_points", "min_layers")


_stamps: dict[tuple, str] = {}


def content(eq: str, product: str, roll: str) -> str:
    """The roll's content stamp (app.rollstamp) — remembered per data set state (a dict, dropped when it grows past 50,000)."""
    k = (store.key, eq, product, roll)
    got = _stamps.get(k)
    if got is None:
        if len(_stamps) > 50_000:
            _stamps.clear()
        bf = store.bf  # (no data set loaded · no bar table: the empty stamp)
        got = _stamps[k] = rollstamp.stamp(roll_bars(eq, product, roll) if len(bf) and "equip_id" in bf.columns else pd.DataFrame())
    return got


def key(eq: str, product: str, roll: str, version: int | None = None) -> str:
    """The roll's key for its content and the heavy step's settings (the kept file's name) · `version`: another features
    version's (U-194: an older file found — '다시 셈 필요'). U-201 ⑤: the roll's content stamp and the engine key — the data set's
    'updated' is not in it (a grown data set keeps the other rolls' files)."""
    s = settings()
    v = FEATURES_VERSION if version is None else version
    engine = (store.data.info.get("cache_key") or "") if store.data is not None else ""
    return hashlib.sha1(f"{eq}|{product}|{roll}|{content(eq, product, roll)}|{engine}|{digest({k: s[k] for k in HEAVY_KEYS})}|v{v}".encode()).hexdigest()[:16]


def old_key(eq: str, product: str, roll: str) -> str:
    """rc6's name of this roll's file — the data set state (store.key, its 'updated' in it) instead of the roll's content (검토 S7-164
    ⑤ ④: a file made under that name since the last pull is this state's — reused under the new name, not made again)."""
    s = settings()
    return hashlib.sha1(f"{eq}|{product}|{roll}|{store.key}|{digest({k: s[k] for k in HEAVY_KEYS})}|v{FEATURES_VERSION}".encode()).hexdigest()[:16]


def _adopt(eq: str, product: str, roll: str, p) -> bool:
    """The rc6-named file of this state, if there, renamed to the new name `p` (True: there now)."""
    d = _dir()
    if d is None or p is None:
        return False
    o = d / f"{old_key(eq, product, roll)}.json"
    try:
        if o.exists() and not p.exists():
            o.replace(p)
    except OSError:
        return False
    return p.exists()


def _path(eq: str, product: str, roll: str):
    d = _dir()
    return d / f"{key(eq, product, roll)}.json" if d is not None else None


def stale(eq: str, product: str, roll: str) -> bool:
    """U-194 (검토 S7-135): no kept file for this version but one of an older features version — the roll's σ is to be made again
    (the old numbers are never shown beside the new)."""
    d = _dir()
    if d is None or stored(eq, product, roll):
        return False
    return any((d / f"{key(eq, product, roll, v)}.json").exists() for v in range(1, FEATURES_VERSION))


def ensure_many(rolls: list[tuple[str, str, str]], stop=None, step=None) -> dict:
    """U-201 ⑥ ⑤ (검토 S7-165 §3): the rolls of a list with no roll file made first by worker processes (app.rolltrend.pool — the
    same make · the files written here) — the callers then read them (원인 분석 · 설비 분석 [계산]). Never fails the caller: a
    problem → nothing done here (the caller's own reading makes them as before)."""
    try:
        from . import pool  # noqa: PLC0415
        todo = [r for r in dict.fromkeys(rolls) if not stored(*r)]
        if len(todo) < 2 or store.data is None:
            return {"made": 0, "workers": 0}
        return pool.make_many(store.data.info["id"], todo, lambda r, out: keep(*r, out), stop=stop, step=step)
    except Exception as e:  # noqa: BLE001
        import logging  # noqa: PLC0415
        logging.getLogger("r2r.pool").warning("롤 파일을 일꾼으로 먼저 만들지 못함 — 하나씩: %s", e)
        return {"made": 0, "workers": 0}


def remake(eq: str, product: str, roll: str) -> None:
    """U-194: the roll's heavy step made again and kept (설비 분석 [계산] — the stale rolls)."""
    _make_keep(eq, product, roll, _path(eq, product, roll), False)


def stored(eq: str, product: str, roll: str) -> bool:
    """The roll's heavy step is made for this roll's content and these settings (rc6's name of this state counts — renamed)."""
    p = _path(eq, product, roll)
    return p is not None and (p.exists() or _adopt(eq, product, roll, p))


_making: dict[str, threading.Lock] = {}
_making_lock = threading.Lock()


def features(eq: str, product: str, roll: str, must_keep: bool = False) -> dict:
    """The roll's heavy features — read from <dataset>/rolltrend/ when made for this dataset state and these settings,
    else made and kept. must_keep: a failed save raises (the tuning summary counts kept rolls only — RC7 1-4).
    RC8 묶음 C: one roll is made by one thread at a time — ⑤ asks for the roll trend and the cause of the same rolls at
    once (two server jobs): the second waits and reads what the first kept."""
    p = _path(eq, product, roll)
    got = _read(p)
    if got is None and _adopt(eq, product, roll, p):  # (검토 S7-164 ⑤ ④: rc6's name of this state — kept, renamed)
        got = _read(p)
    if got is not None:
        return got
    with _making_lock:
        lk = _making.setdefault(f"{key(eq, product, roll)}", threading.Lock())
    with lk:
        got = _read(p)
        if got is not None:
            return got
        return _make_keep(eq, product, roll, p, must_keep)


def _read(p) -> dict | None:
    if p is not None and p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            pass
    return None


def keep(eq: str, product: str, roll: str, out: dict, must_keep: bool = False) -> None:
    """Write a roll file made elsewhere (U-201 ⑥: a worker process made it — the main process writes, one place)."""
    _write(_path(eq, product, roll), out, must_keep)


def _make_keep(eq: str, product: str, roll: str, p, must_keep: bool) -> dict:
    out = make(eq, product, roll)
    _write(p, out, must_keep)
    return out


def _write(p, out: dict, must_keep: bool) -> None:
    if os.environ.get("R2R_WORKER") == "1":  # (U-201 ⑥: a worker process never writes a roll file — the main process does)
        return
    if out.get("empty") == "층 값 없음":  # (검토 S7-165c 마: the data set's computed table is missing — not a fact of the roll; made again after [다시 셈])
        return
    if p is not None:
        try:
            tmp = p.with_suffix(".tmp")
            tmp.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
            tmp.replace(p)
        except OSError:
            if must_keep:
                raise
            # (a full disk: it is made again next time)
