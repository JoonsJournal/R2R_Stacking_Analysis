"""Bars and rolls do not depend on how a period is cut into loads (boundary 'time', the default):
three 1-hour loads merged in any order = one 3-hour load (rolls, bars, uids, roll ids, every index);
the same hour again changes nothing; idle gaps > 180 min split rolls (and bars of one key); a roll
code shared by two equipments stays two rolls."""

from __future__ import annotations

import time
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from app.store import Settings, store
from barshape import dataset, io
from barshape.dbsource import normalize
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

ROOT = Path(__file__).resolve().parents[2]
T0 = datetime(2026, 11, 2, 8, 34)  # the hour edges 09:34 and 10:34 cut bar 4 of SEQ5 (R-011) and of SEQ6 (21)
HOURS = [(T0 + timedelta(hours=h), T0 + timedelta(hours=h + 1) - timedelta(milliseconds=1)) for h in range(3)]


def _w(a, b):
    return {"from": a.isoformat(timespec="milliseconds"), "to": b.isoformat(timespec="milliseconds")}


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    seeded()
    cfg = tmp_path_factory.mktemp("cfg")
    site_yaml(cfg)
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    old = store.settings
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=old.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        yield DatasetClient(c)
    mp.undo()
    store.settings = old
    store.data = None


def _load(c, w, **kw) -> dict:
    job = c.post("/sites/test/load", json={**w, **kw}).json()["job_id"]
    for _ in range(1200):
        s = c.get(f"/load/{job}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            assert s["status"] == "done", s["error"]
            return s
        time.sleep(0.05)
    raise TimeoutError


def _bf(ds_id: str) -> pd.DataFrame:
    d = dataset.load(store.registry.path(ds_id))
    return d.bar_features.set_index("uid").sort_index()


def _compare(a: pd.DataFrame, b: pd.DataFrame) -> float:
    """max |a − b| over every numeric column (NaN = NaN); index (uid) and roll ids must match."""
    assert list(a.index) == list(b.index)
    assert (a["roll_id"] == b["roll_id"]).all() and (a["status"] == b["status"]).all()
    num = [c for c in a.columns if pd.api.types.is_numeric_dtype(a[c]) and c in b]
    x, y = a[num].to_numpy(float), b[num].to_numpy(float)
    both_nan = np.isnan(x) & np.isnan(y)
    assert not (np.isnan(x) ^ np.isnan(y)).any()
    return float(np.nanmax(np.where(both_nan, 0, np.abs(x - y)))) if x.size else 0.0


@needs_db
def test_three_hours_merged_in_any_order_equal_one_load(client):
    c = client
    one = _load(c, _w(HOURS[0][0], HOURS[2][1]), new_dataset=True)["summary"]["dataset_id"]
    ref = _bf(one)
    assert ref["roll_id"].nunique() >= 3 and len(ref) >= 10
    report = []
    for order in ((0, 1, 2), (1, 0, 2), (2, 1, 0)):
        ds, updated = None, 0
        for k, h in enumerate(order):
            s = _load(c, _w(*HOURS[h]), **({"new_dataset": True} if k == 0 else {"dataset": ds}))
            ds = s["summary"]["dataset_id"]
            updated += s["summary"]["merge"]["updated"] if k else 0
        assert updated > 0, order  # bars cut at an hour edge were joined (not just added side by side)
        for e in c.get(f"/equipments?dataset={ds}").json():  # every bar list of the merged dataset answers (pd.NA → null)
            for p in e["products"]:
                r = c.get(f"/equipments/{e['equip_id']}/bars?dataset={ds}&product={p['product']}")
                assert r.status_code == 200, (order, e["equip_id"], r.text[:200])
        recs = [x for x in c.get("/loads").json() if x["dataset_id"] == ds]  # ① 최근 로드: each load, kept across saves
        assert len(recs) == 3 and recs[0]["finished_at"] >= recs[-1]["finished_at"]
        assert all(x["merge"] is not None and x["split"]["download_s"] >= 0 and "n_warnings" in x for x in recs)
        got = _bf(ds)
        diff = _compare(ref, got)
        report.append((order, got["roll_id"].nunique(), len(got), diff))
        assert diff <= 1e-9, (order, diff)
        tl_ref = c.get(f"/timeline?dataset={one}").json()["equipments"]
        tl_got = c.get(f"/timeline?dataset={ds}").json()["equipments"]
        strip = lambda tl: [(e["equip_id"], e["n_rolls"], [(r["roll_id"], r["start"], r["end"], r["n_bars"], r["n_ng"], r["bars"], r["gaps"])  # noqa: E731
                                                          for r in e["rolls"]]) for e in tl]
        assert strip(tl_got) == strip(tl_ref)  # one bar per roll, same start / end, same bar ticks and gaps
        for e in tl_got:
            for r in e["rolls"]:
                assert len({b[0] for b in r["bars"]}) == len(r["bars"]) > 0  # a joined bar is one tick, not two
    print("\n1h×3 = 3h×1:", report)


@needs_db
def test_the_same_hour_again_changes_nothing(client):
    c = client
    ds = _load(c, _w(*HOURS[1]), new_dataset=True)["summary"]["dataset_id"]
    before = _bf(ds)
    s = _load(c, _w(*HOURS[1]), dataset=ds)
    m = s["summary"]["merge"] or {"new": 0, "updated": 0}  # held whole: nothing read (E6, app/plans.held)
    assert m["new"] == 0 and m["updated"] == 0 and not (s["transfer"] or {}).get("rows")
    assert _compare(before, _bf(ds)) == 0


# ---------------------------------------------------------------- synthetic rows (no DB)

def _rows(spec) -> pd.DataFrame:
    """spec: (equip, roll, bar_no, start, n_layers) → one row per layer, 4 cameras, 10 s per layer."""
    out, idx = [], 0
    rng = np.random.default_rng(1)
    for equip, roll, bar_no, start, n in spec:
        for k in range(n):
            idx += 1
            row = {"index": idx, "equip_id": 1, "equip_name": equip, "model": "M", "time": start + timedelta(seconds=10 * k),
                   "roll": roll, "bar_no": bar_no, "layer_no": k + 1, "layer_name": "true" if (k + 1) % 2 else "false",
                   "first_layer": 0, "total_layer": n, "ab_stack_x": 0, "ab_stack_y": 0}
            for i in range(1, 7):
                on = i <= 4
                row[f"fp{i}_dx"] = int(rng.normal(0, 2)) + 100 * i if on else 0
                row[f"fp{i}_dy"] = int(rng.normal(0, 2)) - 50 * i if on else 0
                row[f"fp{i}_enable"] = 1 if on else 0
            out.append(row)
    return pd.DataFrame(out)


def _roll_ids(df: pd.DataFrame) -> dict:
    raws, _ = normalize.normalize(list(df.columns), df, "s")
    meta = io.load_meta(ROOT / "data" / "meta")
    bf = dataset.ingest(dataset.empty("x", normalize.FMT), raws, meta, n_workers=1).bar_features
    return {(r.equip_id, int(r.bar_id), str(r.start_time)[:16]): r.roll_id for r in bf.itertuples()}


def test_idle_gap_over_180_minutes_starts_a_new_roll():
    t = datetime(2026, 11, 2, 8)
    for gap, n_rolls in ((179, 1), (181, 2)):
        bar1_end = t + timedelta(seconds=10 * 29)
        ids = _roll_ids(_rows([("E1", "R", 1, t, 30), ("E1", "R", 2, bar1_end + timedelta(minutes=gap), 30)]))
        assert len(set(ids.values())) == n_rolls, (gap, ids)


def test_a_roll_code_on_two_equipments_is_two_rolls_and_a_reused_key_two_bars():
    t = datetime(2026, 11, 2, 8)
    ids = _roll_ids(_rows([("E1", "R", 1, t, 30), ("E2", "R", 1, t, 30)]))
    assert len(ids) == 2 and len(set(ids.values())) == 1  # same code and start: same id text, but per equipment
    assert {k[0] for k in ids} == {"E1", "E2"}
    two = _rows([("E1", "R", 1, t, 30), ("E1", "R", 1, t + timedelta(hours=5), 30)])
    raws, rep = normalize.normalize(list(two.columns), two, "s")
    assert len(raws) == 2 and rep["rolls"] == 2  # BAR_NO 1 of the same code 5 h later: another bar of another roll
