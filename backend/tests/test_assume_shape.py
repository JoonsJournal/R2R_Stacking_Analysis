"""만약 보기 M1 ⑦ (걸음 0 M1 §2-3): one bar now and under M1 — 'now' is the bar's stored shape (the load's own steps), 180° keeps
the grade and margin while the shape moves, 90° may move the grade; the answer's errors (404 · 422 · the switch).
A file bar has no margin of ours, so its judge inputs are made here from its own camera values (only cause_inputs is stood in)."""

import time
from datetime import datetime, timedelta

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import assume
from app import store as S
from app.assume import shape
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from stacker_fixtures import fname, stacker_csv

T0 = datetime(2026, 10, 23, 8, 0, 0)


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw_empty"), meta_dir=store.settings.meta_dir.__class__(__file__).parents[2] / "data" / "meta",
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    store.data = None
    with TestClient(app) as c:
        files = [(fname(equip="EQA", product="P1", ts=T0 + timedelta(minutes=10 * b), bar=b), stacker_csv(runs=(120,), start=T0 + timedelta(minutes=10 * b), seed=b, dt_s=6))
                 for b in (1, 2)]
        r = c.post("/load", files=[("files", (n, x, "application/octet-stream")) for n, x in files], data={})
        jid, t = r.json()["job_id"], time.time()
        while c.get(f"/load/{jid}").json()["status"] not in ("done", "failed", "cancelled") and time.time() - t < 60:
            time.sleep(0.05)
        yield DatasetClient(c)


def _inputs(uid, key):
    """The judge's inputs from the bar's own camera values — every camera on, rates made finite, a narrow design (so 90° can move)."""
    c = S.bar_cams(uid, None, key, False)
    if c is None:
        return None
    on = [i for i, off in enumerate(c["off"]) if not off]
    a = np.asarray(c["actual"], float)[:, on]
    n = a.shape[0]
    from barshape import decompose
    g = S.bar_geometry(uid)
    P = np.asarray(g["P"], float)
    ax, by = decompose.half_extent(P)
    xi = np.array([(P[g["chans"].index(c["channels"][i])] / [ax, by]) if c["channels"][i] in g["chans"] else [np.nan, np.nan] for i in on])
    return {"xi": xi, "params": S.bar_layers(uid, "datum", None, key)["params"],"z": np.asarray(c["layer_idx"]), "odd": np.asarray(c["odd"], bool), "actual": a, "lp": np.ones((n, len(on))), "wp": np.ones((n, len(on))),
            "L": np.full(n, 30.0), "W": np.full(n, 45.0), "A": np.full(n, 80.0), "B": np.full(n, 60.0), "C": np.full(n, 40.0), "variant": "Y", "points": [c["channels"][i] for i in on]}


@pytest.fixture()
def wired(client, monkeypatch):
    monkeypatch.setattr(S, "cause_inputs", _inputs)
    monkeypatch.setattr(assume, "ON", True)
    return str(store.bf.uid.iloc[0])


def test_now_is_the_stored_shape(wired):
    r = shape.bar_m1(wired, 2, 180, store.key)
    row = store.bf[store.bf.uid == wired].iloc[0]
    for k, v in r["now"]["shape"].items():
        if v is not None and k in row and np.isfinite(row[k]):
            assert v == pytest.approx(float(row[k]), rel=1e-6, abs=1e-9), k


def test_180_keeps_the_grade_and_margin_and_moves_the_shape(wired):
    r = shape.bar_m1(wired, 2, 180, store.key)
    assert r["cam"] == "FP3" and r["now"]["grade"] == r["after"]["grade"] and not r["grade_changed"]
    assert r["after"]["margin"] == pytest.approx(r["now"]["margin"], abs=1e-9)
    assert r["changed"], r  # (the shape is what 180° changes)
    assert r["after"]["modes"]["D"] == r["now"]["modes"]["D"]  # (the turn's centre is the Datum — the start stays)
    assert r["after"]["modes"]["g"] != r["now"]["modes"]["g"]


def test_the_answer_and_its_errors(client, wired):
    ok = client.get("/assume/bar-m1", params={"uid": wired, "cam": 2, "turn": 90, "dataset": store.data.info["id"]}).json()
    assert ok["turn"] == 90 and set(ok["now"]) == {"shape", "modes", "cause", "grade", "margin", "drop", "deciding", "deciding_rates", "pct"}
    assert client.get("/assume/bar-m1", params={"uid": "no-such-bar", "cam": 2, "turn": 90, "dataset": store.data.info["id"]}).status_code == 404
    assert client.get("/assume/bar-m1", params={"uid": wired, "cam": 2, "turn": 45, "dataset": store.data.info["id"]}).status_code == 422
    assert client.get("/assume/bar-m1", params={"uid": wired, "cam": 9, "turn": 90, "dataset": store.data.info["id"]}).status_code == 422


def test_the_switch_off_is_409(client, wired, monkeypatch):
    monkeypatch.setattr(assume, "ON", False)
    r = client.get("/assume/bar-m1", params={"uid": wired, "cam": 2, "turn": 90, "dataset": store.data.info["id"]})
    assert r.status_code == 409, r.text


def test_the_camera_is_found_by_its_name(wired):
    """The bar's cameras stand in the corners' order (FP1 · FP3 · FP4 · FP2) — FP3 (2) is the third by name, not the third place."""
    from app.assume.transforms import col
    x = _inputs(wired, store.key)
    assert x["points"][:4] == ["FP1", "FP3", "FP4", "FP2"]
    assert [x["points"][col(x, c)] for c in range(4)] == ["FP1", "FP2", "FP3", "FP4"]
    r = shape.bar_m1(wired, 2, 90, store.key)
    a1 = shape.m1_apply(x, np.asarray(x["actual"], float), col(x, 2), 90)
    moved = [x["points"][j] for j in range(len(x["points"])) if not np.allclose(a1[:, j], np.asarray(x["actual"], float)[:, j], equal_nan=True)]
    assert r["cam"] == "FP3" and moved == ["FP3"]


@pytest.mark.parametrize("cam,name", [(1, "FP2"), (2, "FP3"), (3, "FP4")])
def test_a_camera_turned_in_the_field_is_put_back_by_its_name(wired, cam, name):
    """검토 S7-173 §1: only that camera turned 90° (about its Datum) — M1 (that camera · 90°) gives the true values back and the
    true margin; FP2 stands last in the bar's order (FP1 · FP3 · FP4 · FP2), so the old place rule turned another camera."""
    from app.assume.transforms import _datum, apply, turn_back
    x = _inputs(wired, store.key)
    true = np.asarray(x["actual"], float)
    j = x["points"].index(name)
    dat, _ = _datum(x, true)
    odd = np.asarray(x["odd"], bool)
    c = np.where(odd[:, None], dat[0, j][None], dat[1, j][None])
    field = true.copy()
    field[:, j, :] = c + turn_back(true[:, j, :] - c, 270)  # (turned 90° in the field — 270° is 90°'s way back)
    xf = {**x, "actual": field}
    put = apply(xf, {"steps": [{"kind": "M1", "cam": cam, "turn": 90}]})
    assert np.allclose(put, true, atol=1e-9, equal_nan=True)
    from app.assume.judge import judge
    assert judge(xf, put)["margin1"] == pytest.approx(judge(x)["margin0"], abs=1e-6)


def test_the_waterfall_now_and_after(wired):
    """The factor waterfall at the deciding layer for both sides — barshape.cause.analyze on each side's displacements and rates."""
    r = shape.bar_m1(wired, 2, 180, store.key)
    for side in ("now", "after"):
        c = r[side]["cause"]
        assert c is not None and c["status"] == "ok" and c["factors"] and c["camera"], c
    assert [f["key"] for f in r["now"]["cause"]["factors"]] != [] and r["after"]["cause"]["layer"] is not None


def test_3d_after_moves_only_the_turned_cameras_corner(client, wired):
    """3D [지금 | 가정]: the corner displacements with FP3 turned back 180° — that camera's corner moves (its sign), the other
    corners stay as the 3D's own (now); 422 · 404 as bar-m1."""
    ds = store.data.info["id"]
    now = client.get("/bar", params={"uid": wired, "dataset": ds}).json()["layers"]["d"]
    r = client.get("/assume/bar-m1/d", params={"uid": wired, "cam": 2, "turn": 180, "dataset": ds}).json()
    after = r["after"]
    assert set(after) == set(now) and r["cam"] == "FP3"
    moved = {c for c in now if not np.allclose(np.asarray(now[c], float), np.asarray(after[c], float), equal_nan=True, atol=1e-3)}
    corners = {c.rsplit("_", 1)[0] for c in moved}
    assert len(corners) == 1, moved  # (one corner — the turned camera's)
    c = next(iter(corners))
    for ax in ("x", "y"):  # (180°: the Datum-relative displacement's sign)
        assert np.allclose(np.asarray(after[f"{c}_{ax}"], float), -np.asarray(now[f"{c}_{ax}"], float), atol=1e-3, equal_nan=True)
    assert client.get("/assume/bar-m1/d", params={"uid": wired, "cam": 2, "turn": 45, "dataset": ds}).status_code == 422
    assert client.get("/assume/bar-m1/d", params={"uid": "no-such-bar", "cam": 2, "turn": 90, "dataset": ds}).status_code == 404


def test_the_glyph_places_are_barnorms_own(wired):
    """S7-190b ① (판 8 'bar 의 형상'): each side's percentile per shape index — the now side equals barnorm's answer for this bar
    (the same clean bars · the same formula); the after side is placed among the same bars."""
    from app import barnorm
    r = shape.bar_m1(wired, 2, 180, store.key)
    bf = store.bf
    norm = barnorm.bar_norm(bf, barnorm.cached_table(store.registry.path(store.data.info["id"]), bf), wired)
    by = {x["key"]: x["pct"] for x in norm["indices"]}
    now = r["now"]["pct"]
    assert now and all(now[k] == pytest.approx(by[k], abs=0.06) for k in now if k in by), (now, by)
    assert set(r["after"]["pct"]) and all(0 <= v <= 100 for v in r["after"]["pct"].values())


@pytest.mark.parametrize("turn", [180, 90])
def test_the_margin_line(wired, turn):
    """걸음 0 판 8 §2: the margin line per layer — its last value = the answer's margin (now · assumed) · 180° one line (the same)."""
    r = shape.bar_m1(wired, 2, turn, store.key)
    ml = r["margin_line"]
    assert len(ml["z"]) == len(ml["now"]) == len(ml["after"]) and set(ml["limits"]) == {"A", "B", "C"}
    assert all(isinstance(v, float) for v in ml["limits"].values()), ml["limits"]  # (the limits are columns per layer — one value each)
    last = lambda xs: [v for v in xs if v is not None][-1]  # noqa: E731
    assert abs(last(ml["now"]) - r["now"]["margin"]) < 0.01 and abs(last(ml["after"]) - r["after"]["margin"]) < 0.01
    if turn == 180:
        assert ml["now"] == ml["after"]


def test_m1_twist_now_is_stored_and_a_turn_moves_it(wired):
    """걸음 0 판 8 §3: twist0 = the stored twist · a 90° turn of a camera changes the assumed twist or tilt · a span that leaves the
    bar's roll out changes nothing."""
    from app.assume import shape as shp
    row = store.bf[store.bf["uid"] == wired].iloc[-1]
    got = shp.m1_twist(wired, [{"kind": "M1", "cam": 2, "turn": 90}], None, store.key)
    assert set(got) == {"twist0", "twist1", "tilt0", "tilt1"}
    assert got["twist0"] == pytest.approx(float(row["twist_um_per_100"]), abs=1e-3)
    assert got["twist1"] != got["twist0"] or got["tilt1"] != got["tilt0"]
    out = shp.m1_twist(wired, [{"kind": "M1", "cam": 2, "turn": 90, "rolls": ["no-such-roll"]}], "R-other", store.key)
    assert out["twist1"] == pytest.approx(out["twist0"], abs=1e-3) and out["tilt1"] == pytest.approx(out["tilt0"], abs=1e-3)


def test_the_cause_carries_the_deciding_line_length(wired):
    """걸음 0 판 8 §4: the cause gives the deciding line's design length (µm) for %p = 100 × µm ÷ L."""
    r = shape.bar_m1(wired, 2, 90, store.key)
    for side in ("now", "after"):
        c = r[side]["cause"]
        if c and c.get("status") == "ok":
            assert c["len_um"] is not None and c["len_um"] > 0, c
            got = sum(f["um"] or 0.0 for f in c["factors"]) * 100 / c["len_um"]  # (S8-20 G8-1: every factor — the giving-back ones too)
            assert got <= 100 - (r[side]["margin"] or 0) + 0.5  # (the net of the factors is part of the margin taken — '나머지' ≥ 0)


def test_the_deciding_rates_are_what_the_deciding_camera_was_chosen_from():
    """rc10 S8-27d ①: the cameras' rates at the last layer with a margin — the deciding camera is the smallest; a tie shows as two equal."""
    j = {"lp": [[90.0, 95.0, 88.0], [89.0, 87.5, 87.5]], "wp": [[92.0, 96.0, 90.0], [91.0, 88.0, 88.0]]}
    r = shape._deciding_rates(j, ["FP1", "FP2", "FP3"])
    assert r == {"FP1": 89.0, "FP2": 87.5, "FP3": 87.5}
    assert shape._deciding(j, ["FP1", "FP2", "FP3"]) in ("FP2", "FP3")

