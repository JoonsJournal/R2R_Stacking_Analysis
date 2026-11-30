"""U-140 (6단계 걸음 2): app/barnorm against numbers counted apart — the usual is the median and the MAD of the clean bars of
the equipment x model (dummy-unknown · NG · unusable bars out) · widened under 20 · z signed · the percentile among the
clean bars of the data set · the table kept with the data set's stamp."""
from __future__ import annotations

import json

import numpy as np
import pandas as pd

from app import barnorm


def frame() -> pd.DataFrame:
    rng = np.random.default_rng(7)
    rows = []
    for eq, prod, n, mu in (("E1", "M1", 40, 2.0), ("E1", "M2", 8, -5.0), ("E2", "M1", 30, 0.0)):
        for i in range(n):
            rows.append({"uid": f"{eq}|{prod}|{i}", "equip_id": eq, "product": prod, "status": "valid", "usable": True,
                         "src": json.dumps({}), "tilt_x_um_per_layer": mu + rng.normal(0, 1), "bow_um": abs(rng.normal(3, 1))})
    rows.append({"uid": "E1|M1|ng", "equip_id": "E1", "product": "M1", "status": "ng", "usable": True, "src": "{}", "tilt_x_um_per_layer": 99.0, "bow_um": 99.0})
    rows.append({"uid": "E1|M1|du", "equip_id": "E1", "product": "M1", "status": "valid", "usable": True, "src": json.dumps({"dummy_unknown": True}), "tilt_x_um_per_layer": 99.0, "bow_um": 99.0})
    return pd.DataFrame(rows)


def test_the_usual_is_the_clean_median_and_mad_of_the_model():
    bf = frame()
    tab = barnorm.table(bf)
    m = tab[(tab.level == "model") & (tab.equip_id == "E1") & (tab["product"] == "M1") & (tab["index"] == "tilt_x_um_per_layer")].iloc[0]
    x = bf[(bf.equip_id == "E1") & (bf["product"] == "M1") & (bf.status == "valid") & ~bf.uid.str.endswith("du")]["tilt_x_um_per_layer"].to_numpy()
    assert int(m.n) == 40  # (the NG bar and the dummy-unknown bar left out)
    assert np.isclose(m["median"], np.median(x)) and np.isclose(m["mad"], np.median(np.abs(x - np.median(x))))
    one = barnorm.bar_norm(bf, tab, "E1|M1|0")
    t = next(i for i in one["indices"] if i["key"] == "tilt_x_um_per_layer")
    v = bf.set_index("uid").loc["E1|M1|0", "tilt_x_um_per_layer"]
    assert t["level"] == "model" and np.isclose(t["z_mad"], (v - np.median(x)) / np.median(np.abs(x - np.median(x))))  # (plain MADs — review S6-2 §2a ①)
    assert t["signed"] is True  # (tilt X takes both signs in the data)
    allc = barnorm.clean(bf)["tilt_x_um_per_layer"].to_numpy()
    assert np.isclose(t["pct"], (allc < v).mean() * 100 + (allc == v).mean() * 50)


def test_a_small_group_widens_and_says_so():
    bf = frame()
    tab = barnorm.table(bf)
    t = next(i for i in barnorm.bar_norm(bf, tab, "E1|M2|0")["indices"] if i["key"] == "tilt_x_um_per_layer")
    assert t["level"] == "equip" and t["n"] == 48  # (8 bars of E1 x M2 — under 20: the equipment's 48 clean bars)
    bow = next(i for i in barnorm.bar_norm(bf, tab, "E1|M1|0")["indices"] if i["key"] == "bow_um")
    assert bow["signed"] is False  # (a size: never negative)


def test_the_table_is_kept_with_the_stamp(tmp_path):
    bf = frame()
    (tmp_path / "dataset.json").write_text(json.dumps({"updated": "a", "n_bars": len(bf)}), encoding="utf-8")
    t1 = barnorm.cached_table(tmp_path, bf)
    assert (tmp_path / barnorm.CACHE).exists()
    t2 = barnorm.cached_table(tmp_path, bf.iloc[:10])  # (the same stamp: read back — not counted from these 10 bars)
    assert len(t2) == len(t1)
    (tmp_path / "dataset.json").write_text(json.dumps({"updated": "b", "n_bars": 10}), encoding="utf-8")
    t3 = barnorm.cached_table(tmp_path, bf.iloc[:10])
    assert len(t3) < len(t1)  # (changed: counted again)
    (tmp_path / "dataset.json").write_text(json.dumps({"updated": "b", "n_bars": 10, "cache_key": "engine-2"}), encoding="utf-8")
    t4 = barnorm.cached_table(tmp_path, bf)  # (only the engine's fingerprint changed — computed again: counted again)
    assert len(t4) == len(t1)


def test_many_bars_at_once_are_each_bars_own_answer():
    bf = frame()
    tab = barnorm.table(bf)
    uids = ["E1|M1|0", "E1|M2|3", "E2|M1|5", "nope"]
    many = barnorm.bars_norm(bf, tab, uids)
    assert [b["uid"] for b in many["bars"]] == uids[:3] and many["missing"] == ["nope"]
    for b in many["bars"]:
        assert b == barnorm.bar_norm(bf, tab, b["uid"])  # (counted once — the same answer as one by one)


def test_the_endpoints_answer_through_the_api(synth, tmp_path_factory):
    """/bars/u/{uid}/norm and POST /bars/norm on the synthetic data set — the module loads (main imports) and the batch is
    each bar's own answer."""
    from fastapi.testclient import TestClient

    from app.main import app
    from app.store import Settings, store
    from conftest import DatasetClient
    store.settings = Settings(raw_dir=synth["raw"], meta_dir=synth["meta"], datasets_dir=tmp_path_factory.mktemp("datasets"),
                              incoming_dir=tmp_path_factory.mktemp("incoming"))
    store.data = None
    with TestClient(app) as c:
        cl = DatasetClient(c)
        cl.get("/equipments")
        uids = store.bf["uid"].astype(str).tolist()[:3]
        one = cl.get(f"/bars/u/{uids[0]}/norm")
        assert one.status_code == 200 and one.json()["indices"]
        many = cl.post("/bars/norm", json={"uids": uids}).json()
        assert [b["uid"] for b in many["bars"]] == uids
        assert many["bars"][0]["indices"] == one.json()["indices"]
        assert cl.get("/bars/u/nope/norm").status_code == 404
        got = cl.get("/bars/norm", params={"uids": ",".join(uids)}).json()
        assert got == many  # (the frame's GET form — the same answer)


def test_z_is_in_plain_mads_and_the_bar_says_whether_it_is_clean():
    """review S6-2 §2a: a group whose MAD is known — z comes out a whole number of MADs (not σ) · a bar that is not clean
    says so (clean · why) — NG · dummy unknown."""
    vals = [0.0] * 10 + [1.0] * 10 + [-1.0] * 10  # (median 0 · MAD 0 — no; spread instead:)
    vals = list(range(-10, 11)) * 2  # (median 0 · |x| median 5 → MAD 5)
    rows = [{"uid": f"E|M|{i}", "equip_id": "E", "product": "M", "status": "valid", "usable": True, "src": "{}", "bow_um": float(v)} for i, v in enumerate(vals)]
    rows.append({"uid": "E|M|x", "equip_id": "E", "product": "M", "status": "valid", "usable": True, "src": "{}", "bow_um": 15.0})
    rows.append({"uid": "E|M|du", "equip_id": "E", "product": "M", "status": "valid", "usable": True, "src": json.dumps({"dummy_unknown": True}), "bow_um": 15.0})
    rows.append({"uid": "E|M|ng", "equip_id": "E", "product": "M", "status": "ng", "usable": True, "src": "{}", "bow_um": 15.0})
    bf = pd.DataFrame(rows)
    tab = barnorm.table(bf)
    x = barnorm.bar_norm(bf, tab, "E|M|x")
    b = next(i for i in x["indices"] if i["key"] == "bow_um")
    assert b["mad"] == 5.0 and b["z_mad"] == 3.0  # ((15 − 0) / 5 — three MADs, not 15 / (1.4826 × 5))
    assert (x["clean"], x["why"]) == (True, None)
    assert {u: (barnorm.bar_norm(bf, tab, u)["clean"], barnorm.bar_norm(bf, tab, u)["why"]) for u in ("E|M|du", "E|M|ng")} == {"E|M|du": (False, "dummy_unknown"), "E|M|ng": (False, "ng")}


def test_a_data_set_loaded_before_the_dummy_split_says_every_bar_may_carry_dummies():
    """review S6-9 §4: a data set loaded before U-133's split (dummy_reload) — every bar 'dummy_mixed' (its own answer), an NG
    bar still 'ng' first · the usual is still counted (else this data set has none)."""
    vals = list(range(-10, 11)) * 2
    rows = [{"uid": f"E|M|{i}", "equip_id": "E", "product": "M", "status": "valid", "usable": True, "src": "{}", "bow_um": float(v)} for i, v in enumerate(vals)]
    rows.append({"uid": "E|M|ng", "equip_id": "E", "product": "M", "status": "ng", "usable": True, "src": "{}", "bow_um": 1.0})
    bf = pd.DataFrame(rows)
    tab = barnorm.table(bf)
    a = barnorm.bar_norm(bf, tab, "E|M|3", mixed=True)
    assert (a["clean"], a["why"]) == (False, "dummy_mixed") and next(i for i in a["indices"] if i["key"] == "bow_um")["z_mad"] is not None
    assert barnorm.bar_norm(bf, tab, "E|M|ng", mixed=True)["why"] == "ng"
    assert barnorm.bar_norm(bf, tab, "E|M|3")["clean"] is True  # (not mixed: as before)
    many = barnorm.bars_norm(bf, tab, ["E|M|1", "E|M|2"], mixed=True)
    assert [b["why"] for b in many["bars"]] == ["dummy_mixed", "dummy_mixed"]


def test_u140_off_by_k3_the_percentiles_and_the_labels():
    """검토 S7-41a §2-1 · S7-41b: off = |z| ≥ 3 · p50 · p90 · p95 of the data set's clean bars · the labels = the off indices
    with the largest |z|, one per family (tilt X is tilt's), the stagger as '엇갈림 변동' · none off → no label."""
    bf = frame()
    bf["parity_offset_error_um"] = 180.0 + np.random.default_rng(1).normal(0, 2, len(bf))
    far = bf.index[bf.uid == "E1|M1|5"][0]
    bf.loc[far, "tilt_x_um_per_layer"] = 40.0   # (far out: tilt X)
    bf.loc[far, "parity_offset_error_um"] = 260.0  # (the stagger far out of its usual — not of the recipe)
    tab = barnorm.table(bf)
    one = barnorm.bar_norm(bf, tab, "E1|M1|5")
    by = {i["key"]: i for i in one["indices"]}
    assert one["k"] == 3.0 and one["k_mad"] == 4.45 and by["tilt_x_um_per_layer"]["out"] and by["parity_offset_error_um"]["out"] and not by["bow_um"]["out"]
    allc = barnorm.clean(bf)["bow_um"].to_numpy()
    assert np.allclose([by["bow_um"]["p50"], by["bow_um"]["p90"], by["bow_um"]["p95"]], np.percentile(np.sort(allc), (50, 90, 95)))
    tx = np.abs(barnorm.clean(bf)["tilt_x_um_per_layer"].to_numpy())  # (a signed index: the percentiles of its size — 검토 S7-43 §2-2)
    assert by["tilt_x_um_per_layer"]["pct_abs"] and np.allclose(by["tilt_x_um_per_layer"]["p50"], np.percentile(tx, 50))
    assert [x["words"] for x in one["labels"]][:2] and len(one["labels"]) <= 2
    assert {x["key"] for x in one["labels"]} == {"tilt_x_um_per_layer", "parity_offset_error_um"}
    assert next(x for x in one["labels"] if x["key"] == "parity_offset_error_um")["words"] == "엇갈림 변동"
    calm = barnorm.bar_norm(bf, tab, "E2|M1|3")
    assert calm["labels"] == [] or all(abs(x["z_mad"]) >= 3 for x in calm["labels"])


def test_one_label_per_family():
    ind = [{"key": "tilt_um_per_layer", "words": "기울기", "z_mad": 5.0, "out": True},
           {"key": "tilt_x_um_per_layer", "words": "기울기 X", "z_mad": -9.0, "out": True},
           {"key": "bow_um", "words": "휨", "z_mad": 4.0, "out": True},
           {"key": "twist_um_per_100", "words": "비틀림", "z_mad": 2.0, "out": False}]
    assert [x["key"] for x in barnorm.labels(ind)] == ["tilt_x_um_per_layer", "bow_um"]


def test_k_is_in_sigma_units_and_an_unclean_bar_is_not_judged():
    """검토 S7-43 §2: off = |z_mad| ≥ 3 × 1.4826 (4.45 MADs) — 4.0 is not off, 4.5 is · a bar not clean has no off and no label."""
    bf = frame()
    tab = barnorm.table(bf)
    one = barnorm.bar_norm(bf, tab, "E1|M1|1")
    t = next(i for i in one["indices"] if i["key"] == "tilt_x_um_per_layer")
    med, mad = t["median"], t["mad"]
    for zz, want in ((4.0, False), (4.5, True)):
        b2 = bf.copy()
        b2.loc[b2.uid == "E1|M1|1", "tilt_x_um_per_layer"] = med + zz * mad
        x = next(i for i in barnorm.bar_norm(b2, tab, "E1|M1|1")["indices"] if i["key"] == "tilt_x_um_per_layer")
        assert x["out"] is want, (zz, x["z_mad"])
    mixed = barnorm.bar_norm(bf, tab, "E1|M1|5", mixed=True)
    assert not mixed["clean"] and mixed["labels"] == [] and not any(i["out"] for i in mixed["indices"])
