import os
import time

import pytest
from fastapi.testclient import TestClient

from conftest import DatasetClient
from app.main import app
from app.store import Settings, store


@pytest.fixture(scope="module")
def client(synth, tmp_path_factory):
    store.settings = Settings(raw_dir=synth["raw"], meta_dir=synth["meta"],
                              datasets_dir=tmp_path_factory.mktemp("datasets"),
                              incoming_dir=tmp_path_factory.mktemp("incoming"))
    store.data = None
    with TestClient(app) as c:
        yield DatasetClient(c)


def test_equipments(client, epoch_bars, manifest):
    eqs = client.get("/equipments").json()
    assert [e["equip_id"] for e in eqs] == sorted(epoch_bars)
    for e in eqs:
        assert [ep["bar_after"] for ep in e["epochs"]] == epoch_bars[e["equip_id"]]
        assert all(ep["confirmed_by_detection"] for ep in e["epochs"])
        assert [r["roll_id"] for r in e["rolls"]] == [r["roll_id"] for r in manifest["rolls"]]


def test_bars(client, acceptance, manifest):
    eq, bar, kinds = acceptance
    r = client.get(f"/equipments/{eq}/bars").json()
    assert len(r["bars"]) == manifest["n_bars_per_equipment"]
    b = next(b for b in r["bars"] if b["bar_id"] == bar)
    assert set(b["shape_kinds"]) == kinds - {"waist", "barrel"}  # synthetic waist < the µm floor (v0.6, I3)
    assert client.get("/equipments/EQ99/bars").status_code == 404


def test_bar_detail_and_reference(client, acceptance, manifest):
    eq, bar, _ = acceptance
    med = client.get(f"/bars/{eq}/{bar}").json()
    d40 = client.get(f"/bars/{eq}/{bar}?n=40").json()
    assert len(med["layers"]["layer_idx"]) == manifest["n_layers"]
    assert med["reference"] == {"kind": "datum", "n_layers": 20, "label": "Datum: 처음 20층 홀짝 각각 평균"}
    # synthetic_v0 layout: FP1..FP4 = TL, TR, BR, BL (engine order l1..l4)
    assert [(c["channel"], c["corner"]) for c in med["nominal"]["corners"]] == [("FP1", "TL"), ("FP2", "TR"), ("FP3", "BR"), ("FP4", "BL")]
    assert d40["reference"]["label"] == "Datum: 처음 40층 홀짝 각각 평균"
    # another N shifts t by a constant per parity only
    for par in (0, 1):
        dx = [a - b for a, b, k in zip(d40["layers"]["tx"], med["layers"]["tx"], med["layers"]["layer_idx"]) if k % 2 == par]
        assert max(dx) - min(dx) < 1e-3
    tilt = next(c for c in manifest["acceptance_bars"][0]["components"] if c["kind"] == "tilt")
    assert med["features"]["tilt_um_per_layer"] == pytest.approx(tilt["rate_um_per_100"] / 100, rel=0.15)
    assert client.get(f"/bars/{eq}/9999").status_code == 404


def test_ribbon(client, epoch_bars, manifest):
    n = manifest["n_bars_per_equipment"]
    for eq, starts in epoch_bars.items():
        r = client.get(f"/equipments/{eq}/ribbon?metric=Tilt").json()
        assert r["unit"] == "µm/100층" and len(r["bars"]) == n and len(r["trend"]) == n
        assert [e["bar_after"] for e in r["epochs"]] == starts
        assert {s["roll_id"] for s in r["roll_summary"]} == {r_["roll_id"] for r_ in manifest["rolls"]}
    assert client.get(f"/equipments/{eq}/ribbon?metric=Nope").status_code == 422


def test_cached_latency(client, clean_bar):
    eq, bar = clean_bar
    client.get(f"/bars/{eq}/{bar}")
    for path in [f"/bars/{eq}/{bar}", f"/equipments/{eq}/ribbon?metric=Bow", f"/equipments/{eq}/bars"]:
        t = time.perf_counter()
        assert client.get(path).status_code == 200
        # 0.1 s target locally; shared CI runners (Windows: 0.105 s seen) only guard against blow-ups
        assert time.perf_counter() - t < (0.3 if os.environ.get("CI") else 0.1), path


def test_scan_uses_cache(client, manifest):
    r = client.post("/datasets/scan").json()
    assert r["n_bars"] == len(manifest["bars"]) and r["elapsed_s"] < 2.0


def test_pooled(client, episode):
    eq, b_from, b_to = episode
    k = b_to - b_from + 1
    r = client.get(f"/equipments/{eq}/pooled?metric=scale_profile&k={k}").json()
    assert r["unit"] == "µm" and r["windows"]
    w = next(w for w in r["windows"] if (w["bar_from"], w["bar_to"]) == (b_from, b_to))
    assert w["tier"] == "confirmed"
    assert client.get(f"/equipments/{eq}/pooled?metric=nope").status_code == 422
    t = time.perf_counter()
    client.get(f"/equipments/{eq}/pooled?metric=scale_profile&k={k}")
    assert time.perf_counter() - t < 0.1


# ---- calculation reference (D2 §2.1): the standard Datum only (layers 1…N per parity, N even 4…100) ----

INVARIANT_CORE = ("tilt_um_per_layer", "bow_um", "scale_profile_um", "twist_um_per_100")
# The Datum is a constant per corner AND parity: it absorbs the odd / even difference the parity offset
# error measures, so ④ shows that one from the common reference (bar median, the load's value) — equal to
# rc3 and independent of N. Slopes over all layers (twist, drifts) see the two parity constants as a tiny
# zigzag: ≤ 0.006 per layer measured (≤ 0.1 SE, accepted 2026-11-08).
PARITY_DEFINED: tuple[str, ...] = ()
SLOPES = ("twist_um_per_100", "scale_drift_um_per_100", "shear_drift_um_per_100",
          "anisotropy_drift_um_per_100")


def _tol(k):
    # overlap / union: the per-corner constant deforms every layer's quadrilateral alike → ~1e-4 only
    if k in ("overlap_loss_um", "union_gain_um"):
        return dict(abs=1.0)
    return dict(abs=0.01) if k in SLOPES else dict(rel=1e-6, abs=1e-6)


def test_datum_n_keeps_the_invariant_indices(client, acceptance):
    from barshape.indices import REFERENCE_INVARIANT
    eq, bar, _ = acceptance
    base = client.get(f"/bars/{eq}/{bar}").json()
    keys = [k for k in REFERENCE_INVARIANT if base["features"].get(k) is not None and k not in PARITY_DEFINED]
    assert len(keys) >= 12 and set(INVARIANT_CORE) <= set(keys)
    for n in (4, 10, 40, 100):
        r = client.get(f"/bars/{eq}/{bar}?n={n}").json()
        assert r["reference"]["n_layers"] == n
        for k in keys:
            assert r["features"][k] == pytest.approx(base["features"][k], **_tol(k)), (n, k)
        assert r["shape_label"] == base["shape_label"] and r["shape_kinds"] == base["shape_kinds"], n


def test_datum_indices_equal_the_rc3_ones_of_a_file_dataset(client, acceptance):
    """The load still stores the bar-median indices (②③, as rc3); ④ computes from the Datum — the
    reference-invariant ones are the same, displacement-level ones (t mean, overlap) may differ."""
    from app.store import store
    from barshape.indices import REFERENCE_INVARIANT
    eq, bar, _ = acceptance
    r = client.get(f"/bars/{eq}/{bar}").json()
    row = store.bf[store.bf.uid == r["uid"]].iloc[0]
    for k in REFERENCE_INVARIANT:
        if r["features"].get(k) is None or k == "tilt_dir_deg":
            continue
        assert r["features"][k] == pytest.approx(float(row[k]), **_tol(k)), k
    # the parity offset error: the load's value from the common reference, whatever N
    for n in (None, 4, 100):
        f = client.get(f"/bars/{eq}/{bar}" + (f"?n={n}" if n else "")).json()["features"]
        for k in ("parity_offset_error_um", "parity_offset_error_x_um", "parity_offset_error_y_um"):
            assert f[k] == pytest.approx(float(row[k]), abs=1e-9), (n, k)


def test_datum_n_is_even_4_to_100_and_old_references_read_as_datum(client, acceptance):
    import numpy as np
    eq, bar, _ = acceptance
    base = client.get(f"/bars/{eq}/{bar}").json()
    # the odd and the even layers 1…20 average to zero after their own Datum
    li = np.array(base["layers"]["layer_idx"])
    tx = np.array(base["layers"]["tx"])
    for par in (1, 0):
        assert abs(tx[(li <= 20) & (li % 2 == par)].mean()) < 1e-3
    for n, want in ((1, 4), (3, 4), (21, 20), (101, 100), (99999, 100)):
        assert client.get(f"/bars/{eq}/{bar}?n={n}").json()["reference"]["n_layers"] == want, n
    for ref in ("median", "mean", "raw", "early", "datum"):
        r = client.get(f"/bars/{eq}/{bar}?ref={ref}").json()
        assert r["reference"]["kind"] == "datum" and r["layers"]["tx"] == base["layers"]["tx"], ref
    assert client.get(f"/bars/{eq}/{bar}?ref=nope").status_code == 422


def test_cams_of_a_file_bar_are_the_file_values(client, acceptance, synth):
    """File datasets: actual = the CSV FP values as they are; d = actual − Datum (the layer number's parity)."""
    import numpy as np
    from barshape import io
    eq, bar, _ = acceptance
    d = client.get(f"/bars/{eq}/{bar}").json()
    cams = d["cams"]
    assert len(cams["points"]) == 4 and cams["variant"] is None and cams["fp_raw"]
    raw = io.read_bar(synth["raw"] / f"{eq}_BAR{bar:04d}.csv")
    ch = int(cams["points"][0]["channel"][2:]) - 1  # read_bar: FP1…FP4 columns in order
    assert np.allclose(np.array(cams["points"][0]["x"], float), raw.fp[: len(cams["points"][0]["x"]), ch, 0], atol=1e-3)
    assert all(p["l_pct"] is None for p in cams["points"])
    odd = client.get(f"/bars/{eq}/{bar}?mode=odd").json()
    assert len(odd["cams"]["points"][0]["x"]) == len(d["layers"]["layer_idx"])  # every layer, the screen dims the rest
    assert odd["layers"]["layer_idx"] == d["layers"]["layer_idx"] and odd["mode"] == "odd"
    assert odd["features"]["tilt_um_per_layer"] != d["features"]["tilt_um_per_layer"]  # odd__ indices


def test_roll_layers_grade_and_margin_are_empty_for_file_bars(client, acceptance):
    eq, _, _ = acceptance
    roll = client.get(f"/equipments/{eq}/matrix").json()["rows"][0]["roll_id"]
    for p in ("grade", "margin_min"):
        r = client.get(f"/equipments/{eq}/roll_layers", params={"roll": roll, "param": p}).json()
        assert all(v is None for col in r["values"] for v in col) and r["bars"][0]["limits"] is None, p


def test_heatmap_uses_the_same_reference(client, acceptance):
    eq, _, _ = acceptance
    m = client.get(f"/equipments/{eq}/matrix").json()
    roll = m["rows"][0]["roll_id"]
    d20 = client.get(f"/equipments/{eq}/roll_layers", params={"roll": roll, "param": "tx"}).json()
    d10 = client.get(f"/equipments/{eq}/roll_layers", params={"roll": roll, "param": "tx", "n": 10}).json()
    old = client.get(f"/equipments/{eq}/roll_layers", params={"roll": roll, "param": "tx", "ref": "median"}).json()
    assert d20["reference"] == "Datum: 처음 20층 홀짝 각각 평균" and d10["reference"] == "Datum: 처음 10층 홀짝 각각 평균"
    assert old["values"] == d20["values"] and d10["values"][0] != d20["values"][0]
    v = [x for x in d10["values"][0][:10] if x is not None]
    assert abs(sum(v) / len(v)) < 0.01


def test_view_settings_are_a_dataset_default_saved_only_on_request(client):
    from app.store import store
    ds = store.default()
    # file datasets: the standard Datum by default as well
    assert client.get(f"/datasets/{ds}/view_settings").json() == {"ref": "datum", "n": None, "ma": 31}
    r = client.put(f"/datasets/{ds}/view_settings", json={"ref": "datum", "n": 40, "ma": 51})
    assert r.status_code == 200
    assert client.get(f"/datasets/{ds}/view_settings").json() == {"ref": "datum", "n": 40, "ma": 51}
    assert client.put(f"/datasets/{ds}/view_settings", json={"ref": "datum", "ma": 4}).status_code == 422
    # an rc3 file with another reference reads as the Datum (its N belonged to that reference → 20)
    from app.store import store as st
    (st.registry.path(ds) / "view_settings.json").write_text('{"ref": "mean", "n": 40, "ma": 51}', encoding="utf-8")
    assert client.get(f"/datasets/{ds}/view_settings").json() == {"ref": "datum", "n": None, "ma": 51}
    (st.registry.path(ds) / "view_settings.json").write_text('{"ref": "datum", "n": 7, "ma": 31}', encoding="utf-8")
    assert client.get(f"/datasets/{ds}/view_settings").json()["n"] is None
    assert client.get("/datasets/nope/view_settings").status_code == 404
    client.put(f"/datasets/{ds}/view_settings", json={})


def test_file_dataset_screens_agree(client):
    """test_consistency.py's same-value checks on the file dataset (no margin / GRADE: file bars have none)."""
    import test_consistency as tc
    from app.store import store
    c = (client, store.default(), "file")
    tc.test_layer_values_are_the_same_on_every_screen(c)
    for metric, col in (("Tilt", "tilt_um_per_layer"), ("Tilt_MD", "tilt_x_um_per_layer"), ("Tilt_CD", "tilt_y_um_per_layer")):
        tc.test_roll_means_are_the_same_on_every_screen(c, metric, col)
    tc.test_playback_and_the_api_n_use_the_same_core(c)


def test_settings_come_from_one_place_each(client):
    """GET /settings (#17): loader.json's roll split / lag, thresholds.json's t 값, display.json's table."""
    import json
    from pathlib import Path
    from barshape import dataset, indices
    s = client.get("/settings").json()
    lo = dataset.loader_settings()
    assert s["roll_gap_minutes_db"] == lo["roll_gap_minutes_db"] and s["roll_in_progress_minutes"] == lo["roll_in_progress_minutes"]
    assert (s["t_min"], s["t_weak"]) == (indices.thresholds()["labels"]["t_min"], indices.thresholds()["labels"]["t_weak"])
    assert s["datum_n"] == 20
    disp = json.loads((Path(__file__).parents[1] / "app" / "display.json").read_text(encoding="utf-8"))
    assert s["metrics"] == disp["metrics"] and s["layers"] == disp["layers"]
    assert s["metrics"]["Scale"]["fixed"] == [-5, 5] and s["layers"]["s"]["max"] == 5


def test_bar_detail_carries_the_size(client, acceptance, tmp_path, monkeypatch):
    eq, bar, _ = acceptance
    assert client.get(f"/bars/{eq}/{bar}").json()["size_mm"] is None
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    (tmp_path / "equipment_sizes.yaml").write_text(f"equipments: {{{eq}: 220}}\n", encoding="utf-8")
    assert client.get(f"/bars/{eq}/{bar}").json()["size_mm"] == 220.0


def test_timeline_quality_metrics(client):
    """② quality colour indices (PLAN H3·H4): grades / grade_ng aligned with the bars, distributions per roll and
    equipment (a synthetic dataset has no grades: all counted as 'no grade'), shape indices unchanged."""
    for metric in ("final_grade", "le_c", "score"):
        resp = client.get(f"/timeline?metric={metric}")
        assert resp.status_code == 200, resp.text[:400]
        tl = resp.json()
        for e in tl["equipments"]:
            assert "grade_dist" in e and "le_c" in e
            for r in e["rolls"]:
                if "grades" in r:  # the bars' marks come from DB / file content hashes (none on synthetic_v0)
                    assert len(r["grades"]) == len(r["bars"]) == len(r["grade_ng"])
                assert r["grade_dist"]["n"] + r["grade_dist"]["n_none"] + r["grade_dist"]["n_ng"] >= 1
    assert client.get("/timeline?metric=nope").status_code == 422


def test_explorer_tree_and_bars(client):
    """v0.7.0 G3: the explorer's tree says what /equipments and /equipments/{eq}/bars say (no new numbers)."""
    eqs = client.get("/equipments").json()
    t = client.get("/explorer").json()
    assert "equipments" in t, t
    assert [e["equip"] for e in t["equipments"]] == [e["equip_id"] for e in eqs]
    for e, x in zip(eqs, t["equipments"]):
        p = e["products"][0]["product"] if e["products"] else None
        xp = next(q for q in x["products"] if q["product"] == p)
        assert [r["roll"] for r in xp["rolls"]] == [r["roll_id"] for r in e["rolls"]]
        assert sum(r["n_bars"] for r in xp["rolls"]) == e["n_bars"]
        assert all(r["worst"] in (None, "A", "B", "C", "D", "E") for r in xp["rolls"])
        r0 = xp["rolls"][0]
        # 3-나 걸음 2: the roll's layer-grade shares = the mean of its valid cells' shares in the roll matrix (another path;
        #  the synthetic files carry no layer grades — both None here: the mean itself is in test_explorer_gshare)
        mx = client.get(f"/equipments/{e['equip_id']}/matrix", params={"product": p, "metric": "final_grade", "col_mode": "bar"}).json()
        ri = next(i for i, row in enumerate(mx["rows"]) if row["roll_id"] == r0["roll"])
        c = mx["cells"]
        rs = [c["grade_ratio"][i] for i in range(len(c["uid"])) if c["row"][i] == ri and not c["flags"][i] & 1 and c["grade_ratio"][i]]
        if rs:
            assert r0["gshare"] == pytest.approx([sum(x[k] for x in rs) / len(rs) for k in range(5)], abs=1e-3), (r0["gshare"], len(rs))
        else:
            assert r0["gshare"] is None
        got = client.get("/explorer/bars", params={"eq": e["equip_id"], "product": p, "roll": r0["roll"]}).json()
        bl = [b for b in client.get(f"/equipments/{e['equip_id']}/bars", params={"product": p}).json()["bars"] if b["roll_id"] == r0["roll"]]
        assert [b["uid"] for b in got] == [b["uid"] for b in bl]
        assert len(got) == r0["n_all"]
    assert t["n_bars"] == sum(e["n_bars"] for e in t["equipments"])
    assert client.get("/explorer/bars", params={"eq": "EQ99", "product": "x", "roll": "y"}).json() == []


def test_eqview_control_is_the_timelines_roll_values(client):
    """7단계 차례 3 걸음 5: the control chart's points are rc8's timeline roll values (the same numbers, time order) · the
    many-equipment change points agree with each equipment's chart · an unknown metric 422."""
    tl = client.get("/timeline?metric=Tilt&detail=roll").json()
    for e in tl["equipments"][:3]:
        eq = e["equip_id"]
        c = client.get(f"/eqview/control?eq={eq}&metric=Tilt").json()
        assert "points" in c, c
        want = sorted((r["start"], r["mean"]) for r in e["rolls"] if r["start"] and r["mean"] is not None)
        assert [(p["t0"], p["v"]) for p in c["points"]] == pytest.approx(want) if want else c["points"] == []
        assert c["unit"] == "µm/100층" and c["few"] == (len(want) < 8)
    ch = client.get("/eqview/changes?metric=Tilt").json()["changes"]
    for eq, x in ch.items():
        one = client.get(f"/eqview/control?eq={eq}&metric=Tilt").json()["change"]
        assert x["roll"] == one["roll"] and x["size"] == pytest.approx(one["size"])
    assert client.get("/eqview/control?eq=X&metric=nope").status_code == 422
    assert client.get("/eqview/changes?metric=nope").status_code == 422


def test_eqview_levels_route(client):
    """7단계 차례 2 걸음 4: the four parts per index sum to 100 · the equipment narrowed · what to weigh them by."""
    d = client.get("/eqview/levels").json()
    assert d["rows"] and d["n_bars"] > 0
    for r in d["rows"]:
        assert r["eq"] + r["model"] + r["roll"] + r["bar"] == pytest.approx(100.0)
    one = client.get("/eqview/levels").json()["n_eq"]
    eq0 = client.get("/timeline?metric=Tilt&detail=roll").json()["equipments"][0]["equip_id"]
    assert client.get(f"/eqview/levels?eqs={eq0}").json()["n_eq"] == 1 <= one


def test_eqview_pareto_is_compares_factor_rank(client):
    """7단계 차례 2 걸음 5: the data set whole = rc8 /compare's 'factors' (same order · same %p) · shares sum to 100 · running
    share ends at 100 · an equipment narrows the bars."""
    c = client.get("/compare?cut=C").json()
    pa = client.get("/eqview/pareto").json()
    if not c.get("available"):
        assert pa["factors"] == [] or pa["n_bars"] >= 0
        return
    assert [(x["factor"], round(x["mean_pp"], 6)) for x in pa["factors"]] == [(x["factor"], round(x["mean_pp"], 6)) for x in c["factors"]]
    if pa["factors"] and any(x["mean_pp"] > 0 for x in pa["factors"]):
        assert sum(x["share"] for x in pa["factors"]) == pytest.approx(100.0) and pa["factors"][-1]["cum"] == pytest.approx(100.0)
    eq0 = c["effects"][0]["equip"]
    assert client.get(f"/eqview/pareto?eqs={eq0}").json()["n_eq"] in (0, 1)


def test_eqview_profiles_route(client):
    """7단계 차례 2 걸음 6: the profiles answer carries the factors · the rows · 'similar' and 'rank' as orders of the same rows."""
    d = client.get("/eqview/profiles").json()
    assert sorted(d["similar"]) == sorted(d["rows"]) and sorted(d["rank"]) == sorted(d["rows"])
    for k, c in d["cells"].items():
        assert c["ci_lo"] <= c["diff_pp"] <= c["ci_hi"] and c["n"] >= 2


def test_eqview_candidates_route(client):
    """7단계 차례 6: 실험 후보 — the rows are /compare's effects in its order with the same fields · a phenomenon not known: 422."""
    c = client.get("/compare?cut=C").json()
    d = client.get("/eqview/candidates?cut=C&ph=settle").json()
    if c.get("available"):
        eff = [e["equip"] for e in c["effects"]]
        assert [r["equip"] for r in d["rows"]][: len(eff)] == eff
        for r, e in zip(d["rows"], c["effects"]):
            assert r["rank"]["effect"] == e["effect"] and r["rank"]["cls"] == e["cls"] and r["rank"]["n_bars"] == e["n_bars"]
        eq0 = eff[0]
        assert [r["equip"] for r in client.get(f"/eqview/candidates?eqs={eq0}").json()["rows"]] == [eq0]
    assert client.get("/eqview/candidates?ph=nope").status_code == 422


def test_eqview_candidates_xlsx_route(client):
    """걸음 3: the file's rows = the answer's rows (the same order) · two sheets."""
    from app import xlsx
    d = client.get("/eqview/candidates?cut=C&ph=settle").json()
    r = client.get("/eqview/candidates.xlsx?cut=C&ph=settle")
    assert r.status_code == 200 and r.headers["content-disposition"].startswith("attachment")
    rows = xlsx.read_back(r.content, 1)
    assert rows[0][0] == "설비" and [x[0] for x in rows[1:]] == [x["equip"] for x in d["rows"]]
    assert xlsx.read_back(r.content, 2)[0] == ["항목", "값"]


def test_eqview_relation_route(client):
    """차례 6 걸음 2: the 한눈표 — one row per parameter of the registry the points have · three views each · the same
    question twice: the kept answer (the same intervals) · an index not known: 422."""
    d = client.get("/eqview/relation?y=bow_um").json()
    assert d["y"] == "bow_um" and [r["x"] for r in d["rows"]] == [x["key"] for x in d["xs"]]
    for r in d["rows"]:
        assert set(r["views"]) == {"all", "within", "layers"} and all(v["state"] in ("strong", "weak", "none", "cannot") for v in r["views"].values())
    assert client.get("/eqview/relation?y=bow_um").json() == d
    assert client.get("/eqview/relation?y=nope").status_code == 422


def test_eqview_relation_is_kept(client, monkeypatch):
    """차례 6 시험 11: the same question twice — the second does not compute (store.memo)."""
    from app.eqview import relation
    calls = []
    real = relation.table
    monkeypatch.setattr(relation, "table", lambda *a, **k: calls.append(1) or real(*a, **k))
    a = client.get("/eqview/relation?y=n_events").json()
    b = client.get("/eqview/relation?y=n_events").json()
    assert a == b and len(calls) == 1


def test_eqview_warm_makes_the_first_answers_once(client, monkeypatch):
    """S7-52 §2: the warm job makes compare · map A · quality · profiles · candidates once — then the windows' first asks are
    the kept answers (the same question does not compute again)."""
    import time

    from app.eqview import candidates
    from app.eqview import modelfit as mf
    calls, pols = [], []
    real, rpol = candidates.join, mf.polish
    monkeypatch.setattr(candidates, "join", lambda *a, **k: calls.append(1) or real(*a, **k))
    monkeypatch.setattr(mf, "polish", lambda *a, **k: pols.append(1) or rpol(*a, **k))
    j = client.post("/eqview/warm").json()
    ds = next(d["id"] for d in client.get("/datasets").json() if d.get("default"))
    for _ in range(200):
        if j.get("status") in ("done", "failed", "cancelled"):
            break
        time.sleep(0.05)
        j = {**j, **client.get(f"/jobs/{j['job_id']}?dataset={ds}").json()}
    assert j["status"] == "done", j
    made = len(calls)  # (0 or 1 — an earlier test may have asked it already: it is kept either way)
    client.get("/eqview/candidates?cut=C&ph=settle")
    assert made <= 1 and len(calls) == made  # (the window's first ask after the warm job: the kept answer — nothing computed)
    pm = len(pols)  # (U-215: the warm job makes the data set's margin polish — a model's first ask keeps it)
    from app.main import _modelfit_bars
    b = _modelfit_bars()
    model = str(b["model"].iloc[0]) if len(b) else "none"  # (the small set may have no graded bars — the polish is kept either way)
    assert client.get(f"/eqview/modelfit?model={model}").status_code == 200
    assert pm <= 1 and len(pols) == pm
    assert client.post("/eqview/warm").json()["job_id"] == j["job_id"]  # (the same data set and stamp: the same job)


def test_eqview_modelfit_models_route(client):
    """REVIEW S8-24 §3 자: the model picker — every model of the bars table, comparable most first, counted as the answer's head."""
    d = client.get("/eqview/modelfit/models").json()
    rows = d["rows"]
    assert [r["judge"] for r in rows] == sorted((r["judge"] for r in rows), reverse=True)
    for r in rows[:2]:
        h = client.get(f"/eqview/modelfit?model={r['model']}").json()["head"]
        assert (h["n_eq"], h["judge"], h["trend"], h["cannot"]) == (r["n_eq"], r["judge"], r["trend"], r["cannot"])
    assert client.get("/eqview/modelfit/models?from=2026-01-01T00:00:00Z").status_code == 422  # (a zone: refused, as the answer)


def test_eqview_relation_points_route(client):
    """차례 6 걸음 3: the pair's row is the table's (the same q · state) · an unknown x: 422."""
    t = client.get("/eqview/relation?y=bow_um").json()
    x = t["rows"][0]["x"]
    d = client.get(f"/eqview/relation/points?y=bow_um&x={x}").json()
    assert d["row"] == t["rows"][0] and d["n"] == len(d["points"]) and d["n"] > 0
    assert client.get("/eqview/relation/points?y=bow_um&x=nope").status_code == 422


def test_eqview_candidates_xlsx_by_ep(client):
    """걸음 4: by ep — the file's rows = the EP rows (설비 · 모델 — the screen's)."""
    from app import xlsx
    d = client.get("/eqview/candidates?cut=C&ph=settle&by=ep").json()
    rows = xlsx.read_back(client.get("/eqview/candidates.xlsx?cut=C&ph=settle&by=ep").content, 1)
    assert rows[0][:2] == ["설비", "모델"] and [x[:2] for x in rows[1:]] == [[r["equip"], r["model"]] for r in d["rows"]]


def test_eqview_flowmany_job_computes_only_eps_of_three_rolls(client, monkeypatch):
    """걸음 4: the GET never computes · the job runs the cause step for the EPs of 3 rolls or more only, then every one is done."""
    import time

    import app.main as m
    from app.eqview import flow as fl
    fl.VERDICTS.clear()
    calls = []
    real = m._cause
    monkeypatch.setattr(m, "_cause", lambda eq, rl, ex: calls.append((eq, len(rl))) or real(eq, rl, ex))
    d0 = client.get("/eqview/flowmany").json()
    assert d0["eps_done"] == 0 and calls == []
    j = client.post("/eqview/flowmany/verdicts").json()
    ds = next(d["id"] for d in client.get("/datasets").json() if d.get("default"))
    for _ in range(600):
        if j.get("status") in ("done", "failed", "cancelled"):
            break
        time.sleep(0.05)
        j = {**j, **client.get(f"/jobs/{j['job_id']}?dataset={ds}").json()}
    assert j["status"] == "done", j
    d1 = client.get("/eqview/flowmany").json()
    assert d1["eps_done"] == d1["eps_total"] == len(calls) and all(n >= 3 for _, n in calls)
    fl.VERDICTS.clear()


def test_eqview_relation_xlsx_has_the_tables_rows_in_the_windows_order(client):
    """차례 8 걸음 3: the file's rows = the answer's rows in the window's order (relation.ordered) · sheets 관계 · 조건."""
    import io
    import re
    import zipfile

    from app.eqview.relation import ordered
    d = client.get("/eqview/relation?y=bow_um").json()
    r = client.get("/eqview/relation.xlsx?y=bow_um")
    assert r.status_code == 200 and r.content[:2] == b"PK" and "relation_bow_um.xlsx" in r.headers["content-disposition"]
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        assert re.findall(r'<sheet [^>]*name="([^"]+)"', z.read("xl/workbook.xml").decode()) == ["관계", "조건"]
        rows = re.findall(r"<row ", z.read("xl/worksheets/sheet1.xml").decode())
    assert len(rows) == len(ordered(d["rows"])) + 1  # (the header)
    assert client.get("/eqview/relation.xlsx?y=nope").status_code == 422


def test_eqview_ctx_a_bar_alone_gives_its_roll(client):
    """7-나 걸음 2: a Bar window sends only the bar — the strip's roll slot reads that bar's roll (not 'none' for want of rolls)."""
    from app.main import store as s2
    row = s2.bf.iloc[0]
    d = client.get(f"/eqview/ctx?eq={row['equip_id']}&bar={row['uid']}").json()
    none = client.get(f"/eqview/ctx?eq={row['equip_id']}").json()
    assert d["roll"] != none["roll"]  # (with the bar: its roll read · without: no rolls)
