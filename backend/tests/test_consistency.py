"""Screen consistency (rc5, 불일치 #1–#9): the same value is the same number on every screen.

One analysis core (pipeline.analyze_fp / datum_view, official Datum N = 20) feeds the stored indices and
every view, so for a bar / roll / layer:
  (a) layer k t_x · t_y:      ③ layer heatmap = ④ chart / layer detail = the stored value
  (b) roll mean Tilt:         ② timeline = ③ right-hand bar = ③ summary (mean of the cells) = mean of the ④ cards
  (c) margin rate · GRADE:    ④ layer detail (ours) = ④ camera table = ③ heatmap (margin_min / grade) and the badge
  (d) playback:               the last prefix of /bar/prefix = the static cards
  (e) final grade · C 이하:   ② timeline roll / equipment distribution = ③ matrix row = the ④ final grades (v0.6)
Internal values agree to 1e-9; API values to their display rounding. Run on the seeded DB (all 3 days:
4 / 5 / 6 cameras, FP2 OFF for a whole bar, FP4 OFF for 10 layers, Y and X stacking) and, when it is
seeded (make db-seed-scale), on half an hour of the company-scale table (bars without stacking too) —
the file dataset is checked in test_api.py (test_file_dataset_screens_agree).
"""

from __future__ import annotations

import json
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db
SOURCES = {
    "seed": ({"from": "2026-11-02T00:00:00", "to": "2026-11-04T23:59:59"}, None),
    "scale": ({"from": "2026-11-05T09:00:00", "to": "2026-11-05T09:29:59", "boundary": "time"}, "log.BarsData_scale"),
}
LIMIT = {"seed": 10_000, "scale": 4, "file": 8}  # bars per stacking kind (scale: 4 × Y / X / none)


@pytest.fixture(scope="module", params=list(SOURCES))
def client(request, tmp_path_factory):
    seeded()
    window, table = SOURCES[request.param]
    cfg = tmp_path_factory.mktemp("cfg")
    site_yaml(cfg)
    if table:
        y = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
        y["sites"]["test"].update(table=table, query_timeout=600)
        (cfg / "sites.yaml").write_text(json.dumps(y), encoding="utf-8")
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    mp.setenv("R2R_CACHE_DIR", str(tmp_path_factory.mktemp("cache")))
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        c = DatasetClient(c)
        job = c.post("/sites/test/load", json={**window, "new_dataset": True}).json()["job_id"]
        for _ in range(6000):
            s = c.get(f"/load/{job}").json()
            if s["status"] not in ("running", "queued"):
                break
            time.sleep(0.1)
        if table and s["status"] != "done":
            mp.undo()
            pytest.skip(f"{table} not seeded ({s.get('error')})")
        assert s["status"] == "done", s.get("error")
        yield c, s["summary"]["dataset_id"], request.param
    mp.undo()


def _bars(c, ds, src):
    """(equipment, bar, stacking) of the valid bars, at most LIMIT[src] per stacking kind."""
    out, kinds = [], {}
    for e in c.get(f"/equipments?dataset={ds}").json():
        for b in c.get(f"/equipments/{e['equip_id']}/bars?dataset={ds}").json()["bars"]:
            if b["status"] != "valid" or not b["usable"]:
                continue
            st = (c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()["nominal"].get("cameras") or {}).get("stacking")
            if kinds.get(st, 0) < LIMIT[src]:
                kinds[st] = kinds.get(st, 0) + 1
                out.append((e["equip_id"], b))
    if src == "scale":
        assert set(kinds) >= {"Y", "X", "none"}, kinds
    return out


def test_layer_values_are_the_same_on_every_screen(client):
    """(a) ③ heatmap = ④ chart = ④ layer detail (the same LayerSeries) = the stored layer value."""
    from app import matrix as mx
    from app.store import bar_layers
    c, ds, src = client
    n = 0
    for eq, b in _bars(c, ds, src):
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        li = d["layers"]["layer_idx"]
        for k in (0, len(li) // 2, len(li) - 1):
            heat = {p: c.get(f"/equipments/{eq}/roll_layers", params={"dataset": ds, "roll": b["roll_id"], "param": p}).json()
                    for p in ("tx", "ty")}
            pos = next(i for i, x in enumerate(heat["tx"]["bars"]) if x["uid"] == b["uid"])
            for p in ("tx", "ty"):
                assert heat[p]["values"][pos][li[k] - 1] == pytest.approx(d["layers"][p][k], abs=1e-3), (b["uid"], p, k)
        with store.using(store.get(ds)):
            lay = store.layers[b["uid"]]
            base = bar_layers(b["uid"], "datum", None, store.key)
            for p in ("tx", "ty", "dx", "dy", "rot"):
                assert np.abs(np.asarray(base["params"][p], float) - np.asarray(lay[p], float)).max() < 1e-9, p
            v = mx.roll_layers(eq, b.get("product") or d["product"], b["roll_id"], "tx")
            pos = next(i for i, x in enumerate(v["bars"]) if x["uid"] == b["uid"])
            got = np.array([x for x in v["values"][pos] if x is not None], float)
            assert np.abs(got - np.asarray(lay["tx"], float)).max() <= 5e-4 + 1e-9  # the heatmap's 3-decimal rounding
        n += 1
    assert n >= 6


@pytest.mark.parametrize("metric,col", [("Tilt", "tilt_um_per_layer"), ("Tilt_MD", "tilt_x_um_per_layer"), ("Tilt_CD", "tilt_y_um_per_layer")])
def test_roll_means_are_the_same_on_every_screen(client, metric, col):
    """(b) ② timeline roll mean = ③ matrix right-hand bar = ③ roll summary (mean of the cells) = mean of the ④ cards;
    H15: also the signed Tilt MD / CD components (the roll value = the mean of its bars' components)."""
    c, ds, src = client
    tl = c.get(f"/timeline?dataset={ds}&metric={metric}").json()
    checked = 0
    for e in tl["equipments"]:
        eq = e["equip_id"]
        if checked >= LIMIT[src] * 3:
            break
        m = c.get(f"/equipments/{eq}/matrix?dataset={ds}&metric={metric}").json()
        for r in e["rolls"]:
            if r.get("mean") is None or checked >= LIMIT[src] * 3:
                continue
            ri = next(i for i, x in enumerate(m["rows"]) if str(x["roll_id"]) == str(r["roll_id"]))
            row = m["rows"][ri]
            cells = [m["cells"]["value"][i] for i in range(len(m["cells"]["uid"])) if m["cells"]["row"][i] == ri and m["cells"]["value"][i] is not None]
            uids = [m["cells"]["uid"][i] for i in range(len(m["cells"]["uid"])) if m["cells"]["row"][i] == ri and m["cells"]["value"][i] is not None]
            cards = [c.get(f"/bar?dataset={ds}&uid={u}").json()["features"][col] * 100 for u in uids]
            assert row["mean"] == pytest.approx(r["mean"], abs=1e-9), (eq, r["roll_id"])
            assert float(np.mean(cells)) == pytest.approx(r["mean"], abs=1e-9)
            assert float(np.mean(cards)) == pytest.approx(r["mean"], abs=1e-9)
            checked += 1
    assert checked >= 4


def test_final_grade_and_c_share_are_the_same_on_every_screen(client):
    """(e) PLAN H1·H2: ② timeline roll grade distribution = ③ matrix roll distribution = the ④ final grades of its
    bars; ③ cell final grade = ④; C-or-worse share alike; the equipment distribution = the sum of its rolls."""
    c, ds, src = client
    tl = c.get(f"/timeline?dataset={ds}&metric=final_grade").json()
    checked = 0
    for e in tl["equipments"]:
        if checked >= LIMIT[src] * 3:
            break
        eq = e["equip_id"]
        tot = {g: sum(r["grade_dist"]["counts"][g] for r in e["rolls"]) for g in "ABCDE"}
        assert e["grade_dist"]["counts"] == tot, eq
        m = c.get(f"/equipments/{eq}/matrix?dataset={ds}&metric=final_grade").json()
        for r in e["rolls"]:
            if checked >= LIMIT[src] * 3 or not r["grade_dist"]["n"]:
                continue
            ri = next((i for i, x in enumerate(m["rows"]) if str(x["roll_id"]) == str(r["roll_id"])), None)
            if ri is None:  # another model's roll on this equipment (the matrix shows one model)
                continue
            row = m["rows"][ri]
            assert row["grade_dist"]["counts"] == r["grade_dist"]["counts"], (eq, r["roll_id"])
            assert row["grade_dist"]["p_le_c"] == r["grade_dist"]["p_le_c"]
            idx = [i for i in range(len(m["cells"]["uid"])) if m["cells"]["row"][i] == ri and not m["cells"]["flags"][i] & 1]
            finals = []
            for i in idx:
                resp = c.get("/bar", params={"dataset": ds, "uid": m["cells"]["uid"][i]})
                if resp.status_code == 409:  # ④ cannot open a bar without indices (e.g. no layers 1…): its grade still counts
                    q = {"final_grade": m["cells"]["final_grade"][i]}
                else:
                    q = resp.json()["grade_quality"]
                assert m["cells"]["final_grade"][i] == q.get("final_grade"), m["cells"]["uid"][i]
                if q.get("final_grade"):
                    finals.append(q["final_grade"])
                    assert m["cells"]["value"][i] == "ABCDE".index(q["final_grade"]) + 1
            assert {g: finals.count(g) for g in "ABCDE"} == r["grade_dist"]["counts"]
            if finals:
                le_c = sum(f in "CDE" for f in finals) / len(finals)
                assert r["mean"] == pytest.approx(100 * le_c, abs=0.01)  # the roll colour of ② = C-or-worse share
            checked += 1
    assert checked >= 3


def test_margin_and_grade_are_the_same_on_every_screen(client):
    """(c) ④ layer detail (ours) = ④ camera table = ③ heatmap margin_min / grade; GRADE A–D (D3), E only from the DB."""
    c, ds, src = client
    n = 0
    for eq, b in _bars(c, ds, src):
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        mg, cams = d["margin"], d["cams"]
        if not mg:
            continue
        li = d["layers"]["layer_idx"]
        qm = c.get(f"/equipments/{eq}/roll_layers", params={"dataset": ds, "roll": b["roll_id"], "param": "margin_min"}).json()
        qg = c.get(f"/equipments/{eq}/roll_layers", params={"dataset": ds, "roll": b["roll_id"], "param": "grade"}).json()
        pos = next(i for i, x in enumerate(qm["bars"]) if x["uid"] == b["uid"])
        for k in range(0, len(li), 7):
            # the camera table's ours = the layer detail's ours (one store, official N = 20)
            for p in cams["points"]:
                if p["channel"] in mg["points"] and not p["off"]:
                    j = mg["points"].index(p["channel"])
                    assert p["l_pct"][k] == mg["l_calc"][k][j] and p["w_pct"][k] == mg["w_calc"][k][j], (b["uid"], k)
            db = [v for v in mg["l_db"][k] + mg["w_db"][k] if v is not None]
            ours = [v for v in mg["l_calc"][k] + mg["w_calc"][k] if v is not None]
            want = min(db) if db else (min(ours) if ours else None)
            got = qm["values"][pos][li[k] - 1]
            assert (got is None and want is None) or got == pytest.approx(want, abs=1e-3), (b["uid"], k)
            g_db = d["layers"]["grade"][k] if d["layers"]["grade"] else ""
            want_g = float(g_db) if g_db not in ("", None) else mg["grade_calc"][k]
            got_g = qg["values"][pos][li[k] - 1]
            assert (got_g is None and want_g is None) or got_g == pytest.approx(want_g), (b["uid"], k)
            if mg["grade_calc"][k] is not None:
                assert mg["grade_calc"][k] in (1, 2, 3, 4)  # ours: A–D, never E
        n += 1
    assert n >= 6


def test_playback_and_the_api_n_use_the_same_core(client):
    """(d) the last playback prefix = the static cards; N = 20 explicitly = the stored values; the API's n (tests /
    development only — the screens are N = 20) moves the Datum but keeps Tilt / Bow; the parity offset error is
    the common reference's whatever n."""
    c, ds, src = client
    for eq, b in _bars(c, ds, src)[:6]:
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        d20 = c.get(f"/bar?dataset={ds}&uid={b['uid']}&n=20").json()
        d40 = c.get(f"/bar?dataset={ds}&uid={b['uid']}&n=40").json()
        assert d20["layers"]["tx"] == d["layers"]["tx"] and d20["features"] == d["features"]
        pre = c.get(f"/bar/prefix?dataset={ds}&uid={b['uid']}").json()
        assert pre["k"][-1] == len(d["layers"]["layer_idx"])
        for k in ("tilt_um_per_layer", "bow_um", "scale_profile_um", "overlap_loss_um"):
            assert pre[k][-1] == pytest.approx(d["features"][k], abs=1e-9), (b["uid"], k)
        for k in ("tilt_um_per_layer", "bow_um"):
            assert d40["features"][k] == pytest.approx(d["features"][k], abs=1e-6), (b["uid"], k)
        assert d40["features"]["parity_offset_error_um"] == d["features"]["parity_offset_error_um"]


def test_the_load_reproduces_the_company_margin(client):
    """① 마진율 재현 of the load (segment by segment, D2 2.2) on both sources — the company-scale window has bars
    cut at its start (no layers 1…20): they get no rate of ours and stay out of the comparison (rc5 regression
    found on the home company-scale seed: p95 286 %p, GRADE 72 % before the fix)."""
    from barshape import dataset
    c, ds, src = client
    s = dataset.margin_summary(dataset.load(store.registry.path(ds)))  # every table (the server keeps the bar tables)
    assert s is not None and s["n_points"] > 0
    assert s["p95_pp"] <= 0.001 and s["grade_match"] >= 0.99, s


def test_the_cause_panel_matches_the_stored_margin(client):
    """(f) PLAN A3–A6: the cause panel's MARGIN and rate at its layer = our stored margin (the ④ margin table) =
    the DB's MARGIN (reproduction error), its drops = where our GRADE changes, the factors close on the decisive
    point's displacement; 4 · 5 · 6 cameras, Y / X / none stacking; within 0.3 s; a bar without layers 1…20
    says no_margin while ④ still shows the DB's GRADE."""
    c, ds, src = client
    seen_cams, seen_st, n_ok = set(), set(), 0
    for _, b in _bars(c, ds, src):
        d = c.get("/bar", params={"dataset": ds, "uid": b["uid"]}).json()
        r = c.get(f"/bars/u/{b['uid']}/margin-cause", params={"dataset": ds}).json()
        assert r["elapsed_ms"] < 300, r["elapsed_ms"]
        if r["status"] != "ok":
            continue
        n_ok += 1
        mg = d["margin"]
        k = d["layers"]["layer_idx"].index(r["layer"])
        assert r["margin"] == pytest.approx(mg["margin_calc"][k], abs=5e-4)  # ④ sends 3 decimals
        if mg["margin_db"][k] is not None:
            assert abs(r["margin"] - mg["margin_db"][k]) <= 1.0  # the DB's MARGIN is an int (reproduction)
        ours = [x for x in (mg["l_calc"][k] + mg["w_calc"][k]) if x is not None]
        assert r["rate"] == pytest.approx(min(ours), abs=5e-4)
        # (7-나 걸음 5 · §4-1: the eight rates at that layer — the panel's own numbers, smallest first = the decisive point)
        assert len(r["rates"]) == len(ours) and [x["pct"] for x in r["rates"]] == sorted(x["pct"] for x in r["rates"])
        assert r["rates"][0]["pct"] == pytest.approx(r["rate"], abs=1e-9) and sorted(x["pct"] for x in r["rates"]) == pytest.approx(sorted(ours), abs=1e-3)  # (the panel sends 3 decimals — 97.8125 is 97.812)
        # (7-나 걸음 5 · §4-2: '개선 뒤' — nothing dropped = the panel · every factor dropped = 100 % · the margin after = the what-if's)
        u = b["uid"]
        w0 = c.get(f"/bars/u/{u}/whatif-cause", params={"dataset": ds}).json()
        assert w0["layer"] == r["layer"] and w0["rate"] == pytest.approx(r["rate"], abs=1e-9)
        grp = ",".join(g["key"] for g in r["groups"])
        wa = c.get(f"/bars/u/{u}/whatif-cause", params={"dataset": ds, "drop": grp}).json()
        if wa["status"] == "ok":
            assert wa["rate"] == pytest.approx(100.0, abs=1e-6)
        w1 = c.get(f"/bars/u/{u}/whatif-cause", params={"dataset": ds, "drop": r["groups"][0]["key"]}).json()
        wm = c.get(f"/bars/u/{u}/whatif", params={"dataset": ds, "drop": r["groups"][0]["key"]}).json()
        if w1["status"] == "ok":
            assert w1["margin"] == pytest.approx(wm["margin"][wm["layer_idx"].index(w1["layer"])], abs=1e-5)
            gone = set(w1["drop"])
            assert all(f["um"] == 0 for f in w1["factors"] if f["key"] in gone)  # (a factor taken out is not in the waterfall after)
            assert 100 - sum(f["pct_p"] for f in w1["factors"]) == pytest.approx(w1["rate"], abs=1e-6)
        assert sum(f["um"] for f in r["factors"]) == pytest.approx(r["decisive"]["d_um"], abs=1e-9)
        assert 100 - sum(f["pct_p"] for f in r["factors"]) == pytest.approx(r["rate"], abs=1e-6)
        g = [x for x in mg["grade_calc"]]
        want = [d["layers"]["layer_idx"][i] for i in range(1, len(g)) if g[i] is not None and g[i - 1] is not None and g[i] > g[i - 1]]
        assert [x["layer"] for x in r["drops"]] == want
        with store.using(store.get(ds)):  # the bar table (rc3 ③ 품질 사슬) = the panel
            row = store.bf[store.bf.uid == b["uid"]].iloc[0]
        assert row["margin_cause_status"] == "ok" and int(row["margin_cause_layer"]) == r["layer"]
        assert row["margin_main_factor"] == r["main_factor"] and row["margin_decisive"] == f"{r['decisive']['point']}·{r['decisive']['lw']}"
        assert row["margin_main_group"] == r["main_group"]
        # rc3 A7: the decisive point's arrows add up to its displacement; A8: what-if without anything = the stored
        # margin, without everything = 100 %, within 0.5 s; F4: the company reference = the stored final grade
        ax = "xy".index(r["decisive"]["axis"])
        assert [r["arrows"]["x"], r["arrows"]["y"]][ax] == pytest.approx(r["decisive"]["d_um"], abs=1e-9)
        w0 = c.get(f"/bars/u/{b['uid']}/whatif", params={"dataset": ds}).json()
        assert w0["elapsed_ms"] < 500 and w0["margin"][k] == pytest.approx(mg["margin_calc"][k], abs=5e-4)
        wa = c.get(f"/bars/u/{b['uid']}/whatif", params={"dataset": ds, "drop": "group_trend,group_jitter,group_datum"}).json()
        assert all(v is None or abs(v - 100) < 1e-6 for v in wa["margin"]) and wa["drops"] == []
        assert r["rebase"]["company"]["final_grade"] == w0["final_grade_orig"]
        cams = d["nominal"].get("cameras") or {}
        seen_cams.add(cams.get("layout"))
        seen_st.add(cams.get("stacking"))
    assert n_ok >= (3 if src == "seed" else 1)  # the half hour: most bars started before it (no layers 1…20)
    if src == "seed":
        assert {4, 5, 6} <= seen_cams and {"Y", "X"} <= seen_st, (seen_cams, seen_st)
    if src == "scale":
        assert "none" in seen_st, seen_st  # no stacking information: the variant closer to the DB (자동 판정)
        # a bar whose layers 1…20 are before the period: no split, the DB grade is still on ④
        bf = c.get(f"/equipments?dataset={ds}").json()
        for e in bf:
            for b in c.get(f"/equipments/{e['equip_id']}/bars?dataset={ds}").json()["bars"]:
                r = c.get(f"/bars/u/{b['uid']}/margin-cause", params={"dataset": ds}).json()
                if r["status"] == "no_margin":
                    # fix 21: ④ still has the DB's MARGIN · GRADE (the card), flagged "no cause split"
                    mg = c.get("/bar", params={"dataset": ds, "uid": b["uid"]}).json()["margin"]
                    assert mg is not None and mg["no_datum"] is True and any(v is not None for v in mg["margin_db"])
                    return
        pytest.fail("no bar without layers 1…20 in the company-scale half hour")


def test_quality_chain_matches_the_bar_table_and_the_panel(client):
    """(g) PLAN H9 · H8 · C1: the ③ quality chain of every roll = the bar table = the ④ cause panel (groups' %p,
    main factor and group), its bars in the matrix order with the matrix's final grades and main groups; the
    conclusion names the first B-or-worse bar."""
    c, ds, src = client
    n = 0
    for e in c.get(f"/equipments?dataset={ds}").json()[:3]:
        eq = e["equip_id"]
        m = c.get(f"/equipments/{eq}/matrix", params={"dataset": ds, "metric": "final_grade"}).json()
        mc = c.get(f"/equipments/{eq}/matrix", params={"dataset": ds, "metric": "main_factor"}).json()
        assert mc["kind"] == "categorical" and mc["cells"]["shape"] == [g or "none" for g in m["cells"]["main_group"]]
        for ri, row in enumerate(m["rows"][:2]):
            ch = c.get(f"/equipments/{eq}/quality-chain", params={"dataset": ds, "roll": row["roll_id"], "product": m["product"]}).json()
            cells = [i for i in range(len(m["cells"]["uid"])) if m["cells"]["row"][i] == ri and not m["cells"]["flags"][i] & 1]
            assert [b["uid"] for b in ch["bars"]] == [m["cells"]["uid"][i] for i in cells]
            assert [b["final_grade"] for b in ch["bars"]] == [m["cells"]["final_grade"][i] for i in cells]
            assert [b["main_group"] for b in ch["bars"]] == [m["cells"]["main_group"][i] for i in cells]
            for b in ch["bars"][:4]:
                r = c.get(f"/bars/u/{b['uid']}/margin-cause", params={"dataset": ds}).json()
                if r["status"] != "ok":
                    assert not b["groups"]
                    continue
                assert b["main_factor"] == r["main_factor"] and b["main_group"] == r["main_group"]
                for g in r["groups"]:
                    assert b["groups"][g["key"]] == pytest.approx(g["pct_p"], abs=1e-3)
                n += 1
            if ch["first_b"] is not None:
                first = "C" if ch["first_c"] == ch["first_b"] else "B"  # fix 20: the same first bar is said once (C)
                assert f"bar {ch['first_b']}부터 {first} 이하" in ch["conclusion"]
                assert "ABCDE".index(ch["bars"][ch["first_b"] - 1]["final_grade"]) >= 1
    assert n >= (3 if src == "seed" else 1)


def test_margin_grade_tab_counts_and_scope(client):
    """(h) PLAN C3 · H11 (+ 승인 보완 3): the ranking counts the B-or-worse bars once each (group counts = factor
    counts = n_worse), the box counts = the bars with a grade and an index, the scope follows the chosen rolls, ≤ 1 s;
    C4: the layer heatmap's drops = the bar table's."""
    c, ds, src = client
    for e in c.get(f"/equipments?dataset={ds}").json()[:2]:
        eq = e["equip_id"]
        m = c.get(f"/equipments/{eq}/matrix", params={"dataset": ds, "metric": "final_grade"}).json()
        r = c.get(f"/equipments/{eq}/margin-grade", params={"dataset": ds, "product": m["product"], "metric": "Tilt"}).json()
        assert r["elapsed_ms"] < 1000
        assert sum(g["n"] for g in r["ranking"]) == r["n_worse"] == sum(sum(f["n"] for f in g["factors"]) for g in r["ranking"])
        n_box = sum(b["n"] for b in r["by_grade"].values())
        assert n_box <= r["n_bars"] and (r["test"] is None or r["test"]["n"] <= n_box)
        one = m["rows"][0]["roll_id"]
        r1 = c.get(f"/equipments/{eq}/margin-grade", params={"dataset": ds, "product": m["product"], "metric": "Tilt", "rolls": one}).json()
        assert r1["rolls"] == [one] and r1["n_bars"] <= r["n_bars"]
        cb = (r["line"] or {}).get("cuts", {}).get("B")
        if cb and cb["value"] is not None:
            assert r["line"]["intercept"] + r["line"]["slope"] * cb["value"] == pytest.approx(100 - r["line"]["limits"]["A"], abs=1e-6)
        elif cb:  # fix 19: the intercept already uses the B limit — no value, "이미 B 이하"
            assert cb["already"] and r["line"]["intercept"] >= 100 - r["line"]["limits"]["A"] and "이미 B 이하" in cb["text"]
        assert c.get(f"/equipments/{eq}/margin-grade", params={"dataset": ds, "metric": "final_grade"}).status_code == 422
        rl = c.get(f"/equipments/{eq}/roll_layers", params={"dataset": ds, "roll": one, "product": m["product"], "param": "grade"}).json()
        with store.using(store.get(ds)):
            for b in rl["bars"][:5]:
                raw = store.bf.loc[store.bf.uid == b["uid"], "margin_drops"].iloc[0]
                assert b["drops"] == (json.loads(raw) if isinstance(raw, str) and raw else [])


def test_trend_segments_are_stored_and_served(client):
    """(i) PLAN T1 · B1 (approval 1): the trend segments and events are dataset tables written at load (bar_segments /
    bar_events), served as stored; every usable bar has the six metrics; the bar table's summary counts match;
    cams=true adds the per-camera segments."""
    c, ds, src = client
    path = store.registry.path(ds)
    # storage 3 (rc4 P2): per equipment
    assert any(path.glob("parts/*/bar_segments.parquet")) and any(path.glob("parts/*/bar_events.parquet"))
    n = 0
    for _, b in _bars(c, ds, src)[:6]:
        r = c.get(f"/bars/u/{b['uid']}/segments", params={"dataset": ds}).json()
        assert r["elapsed_ms"] < 300
        assert {s["metric"] for s in r["segments"]} == {"tilt_md", "tilt_cd", "scale", "twist", "zigzag", "jitter"}
        for s in r["segments"]:
            assert s["k_start"] <= s["k_end"] and s["class"] in ("flat", "up", "down", "weak_up", "weak_down", "jitter_up")
            assert s["pattern"] in ("translation", "scale", "rotation", "shear", "single_cam", "mixed")
        with store.using(store.get(ds)):
            row = store.bf[store.bf.uid == b["uid"]].iloc[0]
        assert int(row["n_events"]) == sum(1 for e in r["events"] if e["kind"] in ("step", "kink"))
        n += 1
    rc = c.get(f"/bars/u/{_bars(c, ds, src)[0][1]['uid']}/segments", params={"dataset": ds, "cams": "true"}).json()
    assert "cam_segments" in rc and rc["cam_segments"]
    assert n >= 1


def _same(a, b, path="", tol=1e-9):
    """Recursive equality of two answers; floats within tol (the quality score: its 2-decimal rounding)."""
    if isinstance(a, dict):
        assert isinstance(b, dict) and set(a) == set(b), (path, set(a) ^ set(b) if isinstance(b, dict) else b)
        for k in a:
            _same(a[k], b[k], f"{path}.{k}", 0.011 if k == "score" else tol)
    elif isinstance(a, (list, tuple)):
        assert isinstance(b, (list, tuple)) and len(a) == len(b), (path, len(a), b)
        for i, (x, y) in enumerate(zip(a, b)):
            _same(x, y, f"{path}[{i}]", tol)
    elif isinstance(a, float) and isinstance(b, (int, float)):
        assert (np.isnan(a) and np.isnan(b)) or abs(a - b) <= tol, (path, a, b)
    else:
        assert a == b, (path, a, b)


def test_summary_tables_answer_the_same_as_the_layers(client):
    """PLAN P1 (16차, 5.12): ② and ③ read the summary tables made at load ("화면 준비"); every ② colour index, the
    bar quality table (③ matrix · roll summary · quality chain · margin-grade) and the layer-grade bands are the
    same as computed from every layer (1e-9; the quality score to its 2-decimal rounding)."""
    from app import aggregate, quality
    from app.store import View
    from barshape import dataset
    c, ds, _ = client
    v = store.get(ds)
    assert v.summary is not None and len(v.summary["bar"])
    plain = View.of(dataset.load(store.registry.path(ds)))  # every table, no summary: the layer path of rc3

    def answers(view):
        with store.using(view):
            q = quality.bar_quality().sort_index()
            tl = {m: aggregate._timeline(m) for m in [*aggregate.METRICS, *aggregate.QUALITY_METRICS]}
            return q, quality.bar_bands(), tl
    qs, bs, ts = answers(v)
    ql, bl, tl = answers(plain)
    assert list(qs.index) == list(ql.index)
    for col in [*qs.columns]:
        a, b = qs[col].to_numpy(float), ql[col].reindex(qs.index).to_numpy(float)
        assert np.allclose(a, b, equal_nan=True, atol=1e-9), col
    assert bs == bl
    for m in ts:
        _same(ts[m], tl[m], m)


def test_result_bundle_matches_the_stored_values(client):
    """PLAN K1 on the DB sources: the bundle's grade, final MARGIN and cause are the bar table's / summary's values."""
    from app import quality
    c, ds, src = client
    v = store.get(ds)
    n = 0
    for _, b in _bars(c, ds, src)[:4]:
        r = c.get(f"/bars/u/{b['uid']}/results", params={"dataset": ds}).json()
        with store.using(v):
            q = quality.bar_quality()
            row = store.bf[store.bf.uid == b["uid"]].iloc[0]
        if b["uid"] in q.index:
            assert r["grade"]["final"] == quality.grade_letter(q.at[b["uid"], "final"])
            fm = q.at[b["uid"], "final_margin"]
            assert (r["grade"]["final_margin"] is None and not np.isfinite(fm)) or r["grade"]["final_margin"] == pytest.approx(fm, abs=1e-9)
        mg = row.get("margin_main_group")
        assert r["cause"]["main_group"] == (mg if isinstance(mg, str) else None)
        n += 1
    assert n >= 1


def test_fp_series_limits_and_raw_on_db_bars(client):
    """PLAN W on the DB sources: the window's limits are the margin formula (design margin × (1 − limit %)), on the
    axis of its stacking; raw = the FP as stored (the analysis core's cameras); the rates computed from rel with those
    margins are ours (L% / W%)."""
    c, ds, src = client
    for _, b in _bars(c, ds, src)[:3]:
        s = c.get(f"/bars/u/{b['uid']}/fp-series", params={"dataset": ds, "value": "raw"}).json()
        rel = c.get(f"/bars/u/{b['uid']}/fp-series", params={"dataset": ds, "value": "rel"}).json()
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        mg, cams = d.get("margin"), d.get("cams")
        if not mg or not cams:
            continue
        L = np.nanmedian(np.asarray(mg["L_um"], float)); W = np.nanmedian(np.asarray(mg["W_um"], float))
        A = np.nanmedian(np.asarray(mg["A"], float))
        lx = s["cams"][0]["limits"]["x"]["A"]
        want = (W if s["variant"] == "Y" else L) * (1 - A / 100)
        assert lx == pytest.approx(want, abs=1e-3)
        p0 = next(p for p in cams["points"] if p["channel"] == s["cams"][0]["cam"])
        xs = [v for v in p0["x"] if v is not None]
        assert [v for v in s["cams"][0]["raw_dx"] if v is not None][:5] == pytest.approx(xs[:5], abs=1e-3)
        assert rel["cams"][0]["dx"][:3] == pytest.approx(p0["dx"][:3], abs=1e-3)


def test_explanation_chain_matches_the_cause_panel(client):
    """PLAN X1 on the DB sources: a grade change explained in five steps names the cause panel's layer and decisive
    point, its shape step the panel's largest factors; every camera's components close its change (1e-9)."""
    c, ds, src = client
    n = 0
    for _, b in _bars(c, ds, src):
        r = c.get(f"/bars/u/{b['uid']}/margin-cause", params={"dataset": ds}).json()
        if r.get("status") != "ok":
            continue
        ch = c.get(f"/bars/u/{b['uid']}/chain", params={"dataset": ds, "of": "grade", "layer": r["layer"]}).json()
        assert ch["focus"] == [r["layer"], r["layer"]]
        shape, margin, grade = ch["steps"][2], ch["steps"][3], ch["steps"][4]
        assert shape["decisive"]["point"] == r["decisive"]["point"] and margin["available"] and grade["available"]
        top = sorted(r["factors"], key=lambda f: -f["contrib_um"])[:3]
        assert [f["key"] for f in shape["factors"]] == [f["key"] for f in top]
        for cam in ch["steps"][0]["cams"]:
            if cam["dx_um"] is not None:
                assert sum(v[0] for v in cam["components"].values()) == pytest.approx(cam["dx_um"], abs=1e-9)
        n += 1
        if n >= 3:
            break
    assert n > 0


def test_equipment_compare_matches_the_bars(client):
    """PLAN G (DB sources): the comparison counts the valid bars with a final MARGIN; an equipment's mean = the mean of
    its bars' final MARGIN in the summary; the grid's counts add up; the diagnosis of the first equipment answers."""
    c, ds, src = client
    r = c.get("/compare", params={"dataset": ds}).json()
    if not r["available"]:
        pytest.skip(r["note"])
    assert sum(x["n_bars"] for x in r["effects"]) == r["n_bars"] == sum(x["n"] for x in r["grid"]["cells"])
    assert sum(r["variance"].values()) == pytest.approx(1.0, abs=1e-6)
    e = r["effects"][0]
    bars = [b for b in c.get(f"/equipments/{e['equip']}/bars", params={"dataset": ds}).json()["bars"] if b["status"] == "valid"]
    assert e["n_bars"] <= len(bars)
    d = c.get(f"/compare/equip/{e['equip']}", params={"dataset": ds}).json()
    assert d["available"] and d["n_bars"] == e["n_bars"] and d["conclusion"]


def test_roll_whatif_gathers_the_bars(client):
    """PLAN K7 on the DB sources: a roll's share now = its bars' final grades (B / C-or-worse); each group's share =
    the bars' what-if final grades without that group (the same as asking each bar)."""
    c, ds, src = client
    eqs = c.get(f"/equipments?dataset={ds}").json()
    eq = max(eqs, key=lambda e: e["n_bars"])["equip_id"]
    bars = [b for b in c.get(f"/equipments/{eq}/bars?dataset={ds}").json()["bars"] if b["status"] == "valid"]
    roll = bars[0]["roll_id"]
    r = c.get(f"/equipments/{eq}/whatif-rolls", params={"dataset": ds, "rolls": roll}).json()["rolls"][0]
    if not r["n"]:
        pytest.skip("no bar with our margin in the roll")
    uids = [b["uid"] for b in bars if b["roll_id"] == roll]
    g = r["groups"][0]
    want_now = want_g = n = 0
    for u in uids:
        w = c.get(f"/bars/u/{u}/whatif", params={"dataset": ds, "drop": g["key"]}).json()
        if not w or w.get("final_grade_orig") is None:
            continue
        n += 1
        want_now += w["final_grade_orig"] in "CDE"
        want_g += (w.get("final_grade") or "") in "CDE"
    assert n == r["n"] and r["now"] == pytest.approx(want_now / n) and g["share"] == pytest.approx(want_g / n)
    assert c.get(f"/equipments/{eq}/whatif-rolls", params={"dataset": ds, "rolls": roll, "cut": "X"}).status_code == 422
    # the top factors: at most 5, best first, each = the bars' what-if without that factor
    fs = r["factors"]
    assert len(fs) <= 5 and [f["gain_pp"] for f in fs] == sorted((f["gain_pp"] for f in fs), reverse=True)
    if fs:
        f = fs[0]
        got = [c.get(f"/bars/u/{u}/whatif", params={"dataset": ds, "drop": f["key"]}).json() for u in uids]
        got = [w for w in got if w and w.get("final_grade_orig") is not None]
        assert f["share"] == pytest.approx(sum((w.get("final_grade") or "") in "CDE" for w in got) / n)
    e = c.get(f"/equipments/{eq}/whatif-equip", params={"dataset": ds}).json()
    assert e["n"] >= r["n"] and e["cap"] == 150 and len(e.get("factors", [])) <= 5


def test_fp_run_and_datum_trend_join_two_rolls(client):
    """Fix 8: two rolls chosen → both rolls' bars, joined in the order the rolls ran (bar numbers start again in
    every roll — one row per roll and bar, not per bar number); the Datum trend has the same bars."""
    c, ds, src = client
    eqs = c.get(f"/equipments?dataset={ds}").json()
    for e in sorted(eqs, key=lambda e: -e["n_bars"]):
        bars = [b for b in c.get(f"/equipments/{e['equip_id']}/bars?dataset={ds}").json()["bars"] if b["status"] in ("valid", "ng")]
        rolls: dict[str, list] = {}
        for b in bars:
            rolls.setdefault(b["roll_id"], []).append(b)
        if len(rolls) >= 2:
            break
    else:
        pytest.skip("no equipment with two rolls")
    two = sorted(rolls, key=lambda r: min(b["start_time"] for b in rolls[r]))[:2]
    prod = rolls[two[0]][0]["product"]
    q = {"dataset": ds, "rolls": ",".join(reversed(two)), "product": prod, "ng": "true"}  # asked in the other order
    run = c.get(f"/equipments/{e['equip_id']}/fp-run", params=q).json()
    got = [b["roll_id"] for b in run["bars"]]
    want = {r: len({b["bar_id"] for b in rolls[r] if b["product"] == prod}) for r in two}
    assert set(got) == set(two) and got == sorted(got, key=two.index)  # the earlier roll first
    assert {r: got.count(r) for r in two} == want
    dt = c.get(f"/equipments/{e['equip_id']}/datum-trend", params={k: v for k, v in q.items() if k != "ng"}).json()
    assert [b["roll_id"] for b in dt["bars"]] == got
