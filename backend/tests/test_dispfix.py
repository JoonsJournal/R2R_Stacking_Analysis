"""rc9 A (S8_rc9_걸음0 §A-3): the lost displacement tables back — a synthetic data set whose one equipment lost its active-camera
record and its displacement rows (as the field's 0.6 set did in a 0.7 recompute) → the cameras found again by each way ① ② ③
→ the displacement rows = the first reckoning's (to the float) · the other equipment's rows untouched · the report's numbers."""
from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from app import dispfix
from barshape import io
from test_dataset import _ingest, _series

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def meta():
    return io.load_meta(ROOT / "data" / "meta")


def _lost(d, eq: str, keep_files: bool = False):
    """The equipment's segments with no active cameras and no displacement rows (the field's loss)."""
    from barshape import dataset
    sg = d.segments.copy()
    ix = sg["equip_id"] == eq
    sg.loc[ix, "active_fp"] = ""
    gone = set(sg.loc[ix, "uid"])
    info = {**d.info, "files": d.info["files"] if keep_files else [{**f, "active_fp": ""} for f in d.info.get("files", [])]}
    return dataset.Data(info, sg, d.layers, d.bar_features, d.layer_disp[~d.layer_disp["uid"].isin(gone)], d.epoch_table,
                        rolls_override=dict(d.rolls_override), db_rows=d.db_rows, bar_segments=d.bar_segments, bar_events=d.bar_events)


def _rows(ld: pd.DataFrame, uids) -> pd.DataFrame:
    x = ld[ld["uid"].isin(uids)].sort_values(["uid", *[c for c in ("layer_idx",) if c in ld]]).reset_index(drop=True)
    return x[sorted(x.columns)]


def test_found_again_and_reckoned_the_same(meta):
    d = _ingest(_series("EQA", "P1", 5) + _series("EQB", "P1", 4), meta)
    ua = set(d.segments.loc[d.segments["equip_id"] == "EQA", "uid"])
    lost = _lost(d, "EQA")
    assert set(dispfix.blank_segments(lost)["uid"]) == ua and not len(lost.layer_disp[lost.layer_disp["uid"].isin(ua)])
    found = dispfix.recover(lost, ["EQA"])
    assert set(found) == ua and all(a for a, _ in found.values())
    new, rep = dispfix.recompute(lost, meta, ["EQA"], n_workers=None)  # (None — the server's setting unset: the loader's own, as ingest)
    pd.testing.assert_frame_equal(_rows(new.layer_disp, ua), _rows(d.layer_disp, ua), check_dtype=False)  # (as the first reckoning)
    ub = set(d.segments.loc[d.segments["equip_id"] == "EQB", "uid"])
    pd.testing.assert_frame_equal(_rows(new.layer_disp, ub), _rows(d.layer_disp, ub), check_dtype=False)  # (the other untouched)
    assert rep["segments"] == len(ua) and rep["not_found"] == 0 and rep["bars_back"] == len(ua)
    assert set(new.segments.loc[new.segments["equip_id"] == "EQA", "active_fp"]) == set(d.segments.loc[d.segments["equip_id"] == "EQA", "active_fp"])
    assert lost.segments.loc[lost.segments["equip_id"] == "EQA", "active_fp"].eq("").all()  # (the input not changed)


def test_each_way(meta):
    d = _ingest(_series("EQA", "P1", 5), meta)
    # ① the data set's file record
    w1 = {w for _, w in dispfix.recover(_lost(d, "EQA", keep_files=True), ["EQA"]).values()}
    assert w1 == {"①"}
    # ② the same equipment · channels: most of its other segments
    l2 = _lost(d, "EQA")
    first = l2.segments.index[l2.segments["equip_id"] == "EQA"][0]
    others = l2.segments.index[(l2.segments["equip_id"] == "EQA") & (l2.segments.index != first)]
    l2.segments.loc[others, "active_fp"] = d.segments.loc[others, "active_fp"]
    got = dispfix.recover(l2, ["EQA"])
    assert len(got) == 1 and next(iter(got.values()))[1] == "②"
    # ③ the layer values (no file record · no other segment)
    w3 = {w for _, w in dispfix.recover(_lost(d, "EQA"), ["EQA"]).values()}
    assert w3 == {"③"}


def test_not_found_when_every_camera_is_empty(meta):
    d = _ingest(_series("EQA", "P1", 3), meta)
    lost = _lost(d, "EQA")
    lay = lost.layers.copy()
    for c in [c for c in lay.columns if c.endswith("_x") or c.endswith("_y")]:
        lay[c] = 0.0
    lost.layers = lay
    new, rep = dispfix.recompute(lost, meta, ["EQA"], n_workers=1)
    assert rep["not_found"] == 3 and rep["bars_back"] == 0 and new is lost


@pytest.fixture()
def lost_client(tmp_path, meta):
    """A data set on disk whose EQA lost its active cameras and displacement rows (EQB as it was) · the app on it."""
    from fastapi.testclient import TestClient

    from app.main import app
    from app.store import Settings, store
    from barshape import dataset
    d = _ingest(_series("EQA", "P1", 5) + _series("EQB", "P1", 4), meta)
    lost = _lost(d, "EQA")
    root = tmp_path / "ds"
    store.settings = Settings(raw_dir=tmp_path / "raw", meta_dir=ROOT / "data" / "meta", datasets_dir=root, incoming_dir=tmp_path / "inc", n_workers=1)
    dataset.save(lost, root)
    store.data = None
    with TestClient(app) as c:
        yield c, lost.info["id"], d
    store.data = None


def test_the_plan_the_job_and_the_folder(lost_client):
    import time

    from app.store import disp_missing, store
    from barshape import dataset
    c, ds, d = lost_client
    plan = c.get(f"/datasets/{ds}/dispfix/plan?dataset={ds}").json()
    assert plan["n"] == 1 and plan["eqs"] == ["EQA"] and plan["rows"] is False
    jid = c.post(f"/datasets/{ds}/dispfix?dataset={ds}").json()["job_id"]
    t0 = time.time()
    while time.time() - t0 < 60:
        snap = c.get(f"/jobs/{jid}?dataset={ds}").json()
        if snap["status"] not in ("running", "queued"):
            break
        time.sleep(0.05)
    assert snap["status"] == "done", snap
    assert snap["result"]["bars_back"] == 5 and snap["result"]["not_found"] == 0
    p = store.registry.path(ds)
    assert disp_missing(p)["n"] == 0
    back = dataset.load(p)
    ua = set(d.segments.loc[d.segments["equip_id"] == "EQA", "uid"])
    pd.testing.assert_frame_equal(_rows(back.layer_disp, ua), _rows(d.layer_disp, ua), check_dtype=False)
    import json as _json
    rec = _json.loads((p / "loads.json").read_text(encoding="utf-8"))[-1]
    assert rec["source"] == "dispfix" and rec["dispfix"]["bars_back"] == 5  # (§A-2 ⑤: the report in the record of loads)
    assert c.post(f"/datasets/{ds}/dispfix?dataset={ds}").status_code == 409  # (nothing left to do)


def test_an_equipment_with_no_usable_bar_is_not_lost(tmp_path, meta):
    """검토 S8-13b §2: an equipment none of whose bars is usable gets no displacement table — told apart from a loss (no
    [다시 셈] · the why from the engine's flags) · a lost one beside it stays 'lost'."""
    import json as _json

    from app.store import disp_missing
    from barshape import dataset
    d = _ingest(_series("EQA", "P1", 4) + _series("EQB", "P1", 3) + _series("EQC", "P1", 3), meta)
    ub = set(d.segments.loc[d.segments["equip_id"] == "EQB", "uid"])
    bf = d.bar_features.copy()
    ix = bf["uid"].isin(ub)
    bf.loc[ix, "usable"] = False
    bf.loc[ix, "flags"] = _json.dumps({"too_short": True, "short_of_total": [15, 600]})
    lost = _lost(d, "EQC")  # (EQC: lost as the field's 0.6 set)
    nd = dataset.Data(lost.info, lost.segments, lost.layers, bf, lost.layer_disp[~lost.layer_disp["uid"].isin(ub)], lost.epoch_table,
                      rolls_override=dict(lost.rolls_override), db_rows=lost.db_rows, bar_segments=lost.bar_segments, bar_events=lost.bar_events)
    root = tmp_path / "ds"
    dataset.save(nd, root)
    m = disp_missing(next(x.parent for x in root.rglob('dataset.json')))  # (the folder save made)
    assert m["eqs"] == ["EQC"] and m["n"] == 1, m
    assert m["nousable"] == [{"eq": "EQB", "bars": len(ub), "why": {"short": len(ub), "cams": 0, "other": 0}}]
