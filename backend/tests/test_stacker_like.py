"""End to end: every file of scripts/gen_stacker_like.py through POST /load → summary = manifest."""

import importlib.util
import json
import os
import time
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from conftest import DatasetClient
from app.store import Settings, store

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def stk(tmp_path_factory):
    spec = importlib.util.spec_from_file_location("gen_stacker_like", ROOT / "scripts" / "gen_stacker_like.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    out = tmp_path_factory.mktemp("stk")
    manifest = mod.generate(out)
    return out, manifest


@pytest.fixture(scope="module")
def loaded(stk, tmp_path_factory):
    out, manifest = stk
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=ROOT / "data" / "meta",
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"))
    store.data = None
    up = out / "upload"
    files = [("files", (str(p.relative_to(up)), p.read_bytes(), "application/octet-stream"))
             for p in sorted(up.rglob("*")) if p.is_file()]
    with TestClient(app) as c0:
        c = DatasetClient(c0)
        t0 = time.perf_counter()
        job = c.post("/load", files=files).json()["job_id"]
        while (s := c.get(f"/load/{job}").json())["status"] not in ("done", "failed", "cancelled"):
            time.sleep(0.1)
        elapsed = time.perf_counter() - t0
        print(f"\n합성 실형식 전체 로드: 파일 {len(files)}개 · 유효 bar {s['summary'] and s['summary']['n_valid_bars']} · "
              f"{elapsed:.1f} s (목표 30 s)")
        yield c, s, manifest, elapsed


def test_summary_matches_manifest(loaded):
    c, s, manifest, elapsed = loaded
    assert s["status"] == "done", s["error"]
    e, sm = manifest["expected"], s["summary"]
    for k in ("n_valid_bars", "n_ng_segments", "n_layer_mismatch", "n_duplicates", "n_conflicts", "n_quarantined"):
        assert sm[k] == e[k], k
    assert len(sm["ignored"]) == e["n_ignored"]
    got = {f"{t['equip_id']}|{t['product']}": t for t in sm["equip_products"]}
    assert {k: v["n_bars"] for k, v in got.items()} == e["equip_products"]
    assert all(t["active_fp"] == e["active_fp"] and not t["active_fp_varies"] for t in got.values())
    assert {k: v["n_rolls"] for k, v in got.items()} == e["rolls_per_equip_product"]
    assert all(t["nominal_default"] for t in got.values())
    # 30 s target on a work PC; shared 2-core CI runners (Windows: 48 s) only guard against blow-ups
    assert elapsed < (120 if os.environ.get("CI") else 30)


def test_epoch_detected_in_one_product_and_propagated(loaded):
    c, s, manifest, _ = loaded
    ex = manifest["expected"]["epochs"][0]
    eqs = {e["equip_id"]: e for e in c.get("/equipments").json()}
    for eq in eqs:
        for p in [x["product"] for x in eqs[eq]["products"]]:
            r = c.get(f"/equipments/{eq}/ribbon?metric=Tilt&product={p}").json()
            if eq != ex["equip"]:
                assert r["epochs"] == [], (eq, p)
                continue
            ep, = r["epochs"]
            assert ep["detected_in"] == ex["detected_in"] and ep["source"] == "auto"
            assert ep["propagated"] == (p in ex["propagated_to"]) and ep["interval"]
            assert ep["evidence"] == ("propagated" if p in ex["propagated_to"] else "detected")
            unc = [b for b in r["bars"] if b["epoch_uncertain"]]
            if p in ex["propagated_to"]:
                # product 2 stacked between product 1's last old and first new bar (its day-2 block)
                lo, hi = (pd.Timestamp(x) for x in ep["interval"])
                inside = [b for b in r["bars"] if lo < pd.Timestamp(b["start_time"]) < hi]
                assert unc and {b["uid"] for b in unc} == {b["uid"] for b in inside}
            else:
                assert not unc
            truth = {b["file"]: b["epoch"] for b in manifest["bars"] if b["equip"] == eq and b["product"] == p}
            bf = _bf()
            rows = bf[(bf.equip_id == eq) & (bf["product"] == p) & (bf.status == "valid")]
            assert len(rows) == len(truth)
            for r in rows.itertuples():
                if not r.epoch_uncertain:
                    assert int(r.epoch_id.endswith("E1")) == truth[Path(r.source).name], (p, r.label)


def _bf():
    return store.data.bar_features


def test_parity_error_recovered(loaded):
    _, _, manifest, _ = loaded
    bf = _bf().set_index("source")
    by_file = {Path(src).name: r for src, r in bf.iterrows() if r.status == "valid"}
    err = [b for b in manifest["bars"] if np.any(np.abs(b["parity_error_um"]) > 0.1)]
    assert len(err) >= 4
    for b in err:
        r = by_file[b["file"]]
        for i, ax in enumerate("xy"):
            assert r[f"parity_offset_error_{ax}_um"] == pytest.approx(b["parity_error_um"][i], abs=0.35), (b["file"], ax)
        assert "parity" not in r.shape_kinds.split(",")  # a number in the detail indices, never a kind
    clean = [b for b in manifest["bars"] if not np.any(np.abs(b["parity_error_um"]) > 0.1) and b["case"] == "normal"]
    assert all(by_file[b["file"]].shape_label == "normal" for b in clean)


def test_even_only_tilt_and_layer_mismatch_and_reset(loaded):
    _, _, manifest, _ = loaded
    bf = _bf()
    by_file = {Path(r.source).name: r for r in bf.itertuples() if r.status == "valid"}
    b = next(b for b in manifest["bars"] if b["case"] == "even_tilt")
    r = bf[bf.source.str.endswith(b["file"]) & (bf.status == "valid")].iloc[0]
    assert "tilt" in r["even__shape_kinds"].split(",") and "tilt" not in r["odd__shape_kinds"].split(",")
    assert "tilt" in r["diff__kinds"].split(",")
    mm = bf[bf.layer_mismatch]
    assert len(mm) == 1 and int(mm.n_layers.iloc[0]) == 598 and not mm.in_pooling.iloc[0]
    # a decrease to bar 3 (not 1) on one day: flagged, and that day stays in the previous roll
    reset = manifest["expected"]["bar_reset"]
    rs = bf[bf.bar_reset]
    assert len(rs) >= 1 and set(rs.equip_id) == {reset["equip"]}
    assert all(pd.Timestamp(t).date().isoformat() == reset["day"] for t in rs.start_time)
    assert all(not bf[(bf.equip_id == r.equip_id) & (bf["product"] == r["product"]) & (bf.roll_id == r.roll_id)
                      & (bf.start_time.dt.date.astype(str) < reset["day"])].empty for _, r in rs.iterrows())
    ng = bf[bf.status == "ng"]
    assert sorted(ng.label.str.extract(r"(NG\d)")[0]) == ["NG1", "NG1", "NG2"]
    assert not ng.in_stats.any()


def test_queries_are_cache_lookups(loaded):
    c, _, _, _ = loaded
    eq = c.get("/equipments").json()[0]
    p = eq["products"][0]["product"]
    uid = c.get(f"/equipments/{eq['equip_id']}/bars?product={p}").json()["bars"][5]["uid"]
    c.get("/bar", params={"uid": uid})
    for path, params in [("/bar", {"uid": uid}), ("/bar", {"uid": uid, "mode": "even"}),
                         (f"/equipments/{eq['equip_id']}/ribbon", {"metric": "Zigzag", "product": p}),
                         (f"/equipments/{eq['equip_id']}/pooled", {"metric": "scale_profile", "product": p})]:
        c.get(path, params=params)  # (the first ask computes — the CI machines took 0.32 s for /pooled; the lookup is the second)
        t = time.perf_counter()
        r = c.get(path, params=params)
        assert r.status_code == 200, (path, r.text)
        assert time.perf_counter() - t < 0.2, path
    d = c.get("/bar", params={"uid": uid, "mode": "odd"}).json()
    # parity view (#10): every layer, that parity's indices
    assert d["mode"] == "odd" and any(k % 2 == 0 for k in d["layers"]["layer_idx"]) and d["nominal"]["is_default"]


def test_pooled_windows_stay_in_roll(loaded):
    c, _, _, _ = loaded
    eq = c.get("/equipments").json()[0]
    p = eq["products"][0]["product"]
    rb = c.get(f"/equipments/{eq['equip_id']}/ribbon", params={"metric": "Tilt", "product": p}).json()
    wins = c.get(f"/equipments/{eq['equip_id']}/pooled", params={"metric": "tilt", "product": p}).json()["windows"]
    rolls = {r["roll_id"] for r in rb["rolls"]}
    for w in wins:
        a, b = rb["bars"][w["index_from"]], rb["bars"][w["index_to"]]
        assert w["roll_id"] in rolls and a["roll_id"] == b["roll_id"] == w["roll_id"]
        assert w["epoch_id"] == a["epoch_id"]


def test_generator_covers_the_company_format_variants(stk):
    """The stacker-like set mixes legacy and company formats; the load above must still match the manifest."""
    import zipfile
    out, manifest = stk
    v = [b["variant"] for b in manifest["bars"]]
    assert {x["header"] for x in v} == {"legacy", "company", "spaced"}
    assert {x["bom"] for x in v} == {0, 1, 2} and any(x.get("shuffle") for x in v)
    assert any(x.get("trailing_comma") for x in v) and any(x.get("space_after_underscore") for x in v)
    names = [n for z in (out / "upload").rglob("*.zip") for n in zipfile.ZipFile(z).namelist()]
    assert any(":" in n for n in names) and any("_ CL" in n for n in names)
    assert any(p.name.count("_2026") == 2 for p in (out / "upload").rglob("*.zip"))  # one-day period names
    assert not any(":" in p.name for p in (out / "upload").rglob("*"))  # nothing on disk with a colon
