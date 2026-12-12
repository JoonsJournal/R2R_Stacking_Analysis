"""RC6 3-1 롤 경향 분석기 — the heavy step (P1 · P2 · P4; docs/RC6_DESIGN_ROLL_TREND.md 4.2 · 4.4 · 10): bar features on
synthetic bars recover what was put in (also on whole-µm values), the reset ratio of a sawtooth and of a flow, the repeat
component, and a roll's features kept per roll in the dataset folder."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_cases as rc  # noqa: E402

from app.rolltrend.features import bar_features  # noqa: E402
from app.rolltrend.modes import describe, modes  # noqa: E402
from app.rolltrend.repeat import repeat_component, reset_ratio  # noqa: E402


def _bar(case, b, L=300, scale=5.0, sigma=1.5, seed=0, integer=False):
    layers = np.arange(1, L + 1)
    u = (layers - 1) / (L - 1)
    dx, dy = zip(*[rc.value(case, b, x) for x in u])
    v = np.stack([np.array(dx), np.array(dy)], axis=2) * scale + np.random.default_rng(seed + b).normal(0, sigma, (L, 4, 2))
    if integer:
        v = np.round(v)
    odd = layers % 2 == 1
    do, de = v[:20][odd[:20]].mean(0), v[:20][~odd[:20]].mean(0)
    rel = v - np.where(odd[:, None, None], do[None], de[None])
    return layers, odd, rel, do, de


@pytest.mark.parametrize("integer", [False, True])
def test_features_recover_the_growth(integer):
    rc.set_nb(20)
    c = next(x for x in rc.CASES if x["id"] == "A1")  # every DX grows, DY still
    f = bar_features(*_bar(c, 5, integer=integer))
    g, se = f["g"], f["se_g"]
    assert np.all(g[:4] > 3 * se[:4]) and np.all(np.abs(g[4:]) < 3 * se[4:] + 0.5)
    assert np.allclose(f["E"], f["g"] * 300 / 100)
    assert np.all(np.abs(f["sigma"] - 1.5) < 0.4)  # σ as put in


def test_modes_match_the_corner_formulas():
    u, v = np.array([1.0, 2.0, 3.0, 4.0]), np.array([0.5, -0.5, 1.5, -1.5])
    m = modes(u, v)
    assert m["Tx"] == pytest.approx(2.5) and m["Sx"] == pytest.approx((-1 - 2 + 3 + 4) / 4)
    assert m["Sy"] == pytest.approx((0.5 + 0.5 + 1.5 + 1.5) / 4) and m["Ax"] == pytest.approx((1 - 2 + 3 - 4) / 4)
    assert m["By"] == pytest.approx((-0.5 + 0.5 + 1.5 - 1.5) / 4) and m["Kx"] == pytest.approx((-1 + 2 + 3 - 4) / 4)


def test_wording_of_the_design_example():
    """4.3: DX slopes FP1 > FP2 > FP3 > 0 > FP4 → "뒤쪽 변 X" (not "FP4 differs")."""
    r = describe([3.0, 2.6, 0.5, -0.4], [0, 0, 0, 0])
    assert r["kind"] == "edge" and r["words"] == ["back_X"] and r["share"] >= 0.8


@pytest.mark.parametrize("cid,kind,word", [("A1", "global", "Tx"), ("A3", "global", "Sx"), ("A5", "global", "iso"), ("A6", "global", "pull"),
                                           ("A7", "global", "rot"), ("A8", "global", "shear_md"), ("A10", "corner", "FP4"), ("A17", "edge", "back_X")])
def test_wording_of_the_cases(cid, kind, word):
    c = next(x for x in rc.CASES if x["id"] == cid)
    u = np.array(rc.value(c, 0, 1.0)[0]) - np.array(rc.value(c, 0, 0.0)[0])
    v = np.array(rc.value(c, 0, 1.0)[1]) - np.array(rc.value(c, 0, 0.0)[1])
    r = describe(u, v)
    assert (r["kind"], r["words"][0]) == (kind, word)


def test_reset_ratio_sawtooth_and_flow():
    rng = np.random.default_rng(3)
    E = 5 + rng.normal(0, 0.3, 20)
    saw = reset_ratio(np.cumsum(np.r_[0, np.zeros(19)]) + rng.normal(0, 0.2, 20), E)  # every bar starts where the first did
    flow = reset_ratio(np.cumsum(np.r_[0, E[:-1]]), E)  # every bar starts where the last ended
    assert saw["rho"] == pytest.approx(1.0, abs=0.1) and flow["rho"] == pytest.approx(0.0, abs=0.1)
    gaps = np.r_[np.nan, np.full(19, 1.0)]
    gaps[5:15] = 60  # long stops: those pairs left out
    assert reset_ratio(np.cumsum(np.r_[0, E[:-1]]), E, gaps, 5)["n"] == 9


def test_repeat_component_is_the_median_shape():
    z = np.arange(1, 101)
    shape = np.sin(np.pi * z / 100)[:, None] * np.ones((1, 8))
    bars = [shape + 0.01 * i for i in range(9)] + [shape * 0 + 50]  # one outlier bar
    k, R = repeat_component(bars, [z] * 10, [True] * 9 + [False])
    assert len(k) == 100 and np.allclose(R, shape + 0.04)


def test_a_roll_heavy_step_is_kept(client_heavy):
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    out = heavy.make("EQA", prod, roll)
    assert out["signals"] and len(out["xi"]) == 4 and out["ms"] < 1000
    a = heavy.features("EQA", prod, roll)
    files = list((store_.registry.path(store_.data.info["id"]) / "rolltrend").glob("*.json"))
    assert files and heavy.features("EQA", prod, roll) == a


@pytest.fixture(scope="module")
def client_heavy(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    gen = fx.__wrapped__(tmp_path_factory)
    c, ds = next(gen)
    from app import store as store_mod
    from app.rolltrend import heavy
    from app.store import store
    token = store_mod._current.set(store.get(ds))  # (this module only — the next modules keep their own dataset)
    yield c, ds, heavy, store
    store_mod._current.reset(token)
    try:
        next(gen)
    except StopIteration:
        pass


def test_the_kept_features_stay_out_of_the_diagnosis_bundle(client_heavy):
    """D17 · D31: <dataset>/rolltrend/ (layer-derived numbers of a roll) is never in the diagnosis bundle nor its stats."""
    import io
    import zipfile
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    heavy.features("EQA", bars[0]["product"], bars[0]["roll_id"])
    z = zipfile.ZipFile(io.BytesIO(c.get("/ops/diagnostic.zip").content))
    assert not [n for n in z.namelist() if "rolltrend" in n]
    assert all(b"rolltrend" not in z.read(n) for n in z.namelist() if n.endswith((".json", ".txt", ".jsonl", ".log")))


def test_modes_equal_the_engines_layer_decomposition(client_heavy):
    """Design 12: the analyzer's modes per layer equal the engine's layer decomposition (4 cameras): tx = Tx, ty = Ty,
    dx = 2·Sx, dy = 2·Sy, rot = By − Ax, shear = Ax + By — within 1e-9."""
    from app.rolltrend.modes import modes
    from app.store import bar_cams, bar_layers
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    checked = 0
    for b in bars[:4]:
        cc = bar_cams(b["uid"], None, store_.key, False)
        if cc is None or sum(not o for o in cc["off"]) != 4:
            continue
        p = bar_layers(b["uid"], "datum", None, store_.key)["params"]
        d = np.asarray(cc["d"], float)
        xy = np.asarray(cc["design_xy"], float)
        xi, eta = np.sign(xy[:, 0]), np.sign(xy[:, 1])
        M = [modes(d[k, :, 0], d[k, :, 1], xi, eta) for k in range(len(d))]
        get = lambda key: np.array([m[key] for m in M])  # noqa: E731
        for eng, ours in (("tx", get("Tx")), ("ty", get("Ty")), ("dx", 2 * get("Sx")), ("dy", 2 * get("Sy")),
                          ("rot", get("By") - get("Ax")), ("shear", get("Ax") + get("By"))):
            e = np.asarray(p[eng], float)
            ok = np.isfinite(e) & np.isfinite(ours)
            assert np.max(np.abs(e[ok] - ours[ok])) < 1e-9, eng
        checked += 1
    assert checked >= 1


def test_light_part1_is_quick_and_words_the_growth():
    """A synthetic roll of A17 (the back edge moves +MD): the wording "뒤쪽 변 X", ρ of the shift ≈ 1 (a sawtooth);
    20 bars in well under 0.15 s."""
    import time

    from app.rolltrend.features import bar_features
    from app.rolltrend.light import light_part1
    from app.rolltrend.settings import settings
    rc.set_nb(20)
    c = next(x for x in rc.CASES if x["id"] == "A17")
    bars = []
    for b in range(20):
        layers, odd, rel, do, de = _bar(c, b, scale=5.0, sigma=0.5)
        bars.append({"uid": f"b{b}", "n_layers": 300, "gap_before_min": 1.0, "f": bar_features(layers, odd, rel, do, de)})
    feat = {"xi": [-1, -1, 1, 1], "eta": [1, -1, 1, -1], "a": 1.0, "b": 0.5, "bars": bars}
    t = time.perf_counter()
    r = light_part1(feat, {**settings(), "min_effect_um": 1.0})  # (RC8 Q41: a scene at the rc6 scale, no design margin)
    assert time.perf_counter() - t < 0.15
    assert r["enough"] and r["wording"]["kind"] == "edge" and r["wording"]["words"] == ["back_X"]


def test_roll_trend_api_and_its_mark(client_heavy):
    """D16 /equipments/{eq}/roll-trend: per roll the analysis (enough · findings · tests · bars); the same question again
    with the answer's mark → 304; a bar left out changes the answer; a bad part → 422."""
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    url = f"/equipments/EQA/roll-trend?rolls={roll}&product={prod}&dataset={ds}"
    r = c.get(url)
    assert r.status_code == 200
    d = r.json()["rolls"][0]
    assert d["roll"] == roll and "enough" in d and d["bars"]
    assert c.get(url, headers={"If-None-Match": r.headers["etag"]}).status_code == 304
    assert c.get(url + f"&exclude={d['bars'][0]['uid']}").headers["etag"] != r.headers["etag"]
    assert c.get(url + "&part=x").status_code == 422


def test_the_tuning_summary_has_no_names(client_heavy):
    """12.1 [롤 경향 조정 요약]: twelve kinds of aggregate, no equipment / model / roll name; [더 계산] makes more rolls."""
    import json
    c, ds, heavy, store_ = client_heavy
    more = c.post(f"/ops/rolltrend-summary/more?max_new=5&dataset={ds}").json()
    assert more["made"] >= 0 and more["left"] >= 0
    s = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()
    assert {"rolls", "growth_um", "jitter_um", "reset", "wording", "cases_top", "outlier_bar_share", "near_threshold", "periodic", "recommend", "effect_levels", "margin_used_um_p50", "no_margin_bar_share", "reset_why"} <= set(s)  # (RC8 U-18 · R9-1)
    assert sum(s["reset_why"].values()) == round(s["reset"].get("계산 못 함", 0) * s["rolls"]["analysed"])  # (every "계산 못 함" has its why)
    txt = json.dumps(s, ensure_ascii=False)
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    for name in {"EQA", bars[0]["product"], str(bars[0]["roll_id"])}:
        assert f'"{name}"' not in txt
    assert c.post(f"/ops/rolltrend-summary/more?max_new=0&dataset={ds}").status_code == 422


def test_more_goes_past_a_failing_roll_and_counts_it(client_heavy, monkeypatch):
    """RC7 1-4: a roll that fails does not stop the rest; it is counted by the kind of reason (no name) and not tried
    again; a failed save counts too (it is not "made"); the rolls left = all − made − failed."""
    import json
    from pathlib import Path
    from app.rolltrend import summary
    c, ds, heavy, store_ = client_heavy
    d = heavy._dir()
    for p in d.glob("*.json"):
        p.unlink()
    real_make, real_replace = heavy.make, Path.replace
    (eq0, prod0, roll0), = summary._rolls()  # (the small dataset has one roll: two more names stand in for it)
    rolls = [(eq0, prod0, roll0), (eq0, prod0, "RX"), (eq0, prod0, "RY")]
    bad, nosave = rolls[1], rolls[2]
    monkeypatch.setattr(summary, "_rolls", lambda: rolls)

    def make(eq, prod, roll):
        if (eq, prod, roll) == bad:
            raise ValueError("boom")
        return real_make(eq, prod, roll0)

    def replace(self, target):
        if Path(target).name == f"{heavy.key(*nosave)}.json":
            raise OSError("locked")
        return real_replace(self, target)
    monkeypatch.setattr(heavy, "make", make)
    monkeypatch.setattr(Path, "replace", replace)
    try:
        r = c.post(f"/ops/rolltrend-summary/more?max_new=200&dataset={ds}").json()
        assert r == {"made": len(rolls) - 2, "failed": 2, "left": 0}
        assert c.post(f"/ops/rolltrend-summary/more?max_new=200&dataset={ds}").json() == {"made": 0, "failed": 0, "left": 0}
        s = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()
        assert s["rolls"]["failed"] == 2 and s["rolls"]["failed_kinds"] == {"계산 오류 (ValueError)": 1, "저장 못 함": 1}
        assert s["rolls"]["all"] - s["rolls"]["made"] - s["rolls"]["failed"] == 0 and s["rolls"]["made"] == len(rolls) - 2
        txt = json.dumps(s, ensure_ascii=False)
        assert "boom" not in txt and "locked" not in txt and f'"{bad[2]}"' not in txt
    finally:
        for p in d.glob("*.json"):
            p.unlink()


def test_more_one_at_a_time_counts_down(client_heavy, monkeypatch):
    """RC7 1-4: the screen asks one roll per call — each call makes one and the rolls left go down by one; the summary
    read twice is the same (its per-roll rows are kept)."""
    from app.rolltrend import summary
    c, ds, heavy, store_ = client_heavy
    d = heavy._dir()
    for p in d.glob("*.json"):
        p.unlink()
    real_make = heavy.make
    (eq0, prod0, roll0), = summary._rolls()
    monkeypatch.setattr(summary, "_rolls", lambda: [(eq0, prod0, r) for r in (roll0, "RX", "RY", "RZ")])
    monkeypatch.setattr(heavy, "make", lambda eq, prod, roll: real_make(eq, prod, roll0))
    n = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()["rolls"]["all"]
    lefts = [c.post(f"/ops/rolltrend-summary/more?max_new=1&dataset={ds}").json()["left"] for _ in range(n)]
    assert lefts == list(range(n - 1, -1, -1))
    a = c.get(f"/ops/rolltrend-summary?dataset={ds}").json()
    assert a["rolls"]["made"] == n and list(d.glob("*.row*.json"))
    assert c.get(f"/ops/rolltrend-summary?dataset={ds}").json() == a


def test_roll_trend_api_carries_the_tab_series(client_heavy):
    """4-1: each roll's answer has the series the roll-trend tab draws, one value per bar of the roll."""
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    d = c.get(f"/equipments/EQA/roll-trend?rolls={roll}&product={prod}&dataset={ds}").json()["rolls"][0]
    s = d["series"]
    n = len(s["uids"])
    assert n and len(s["rows"]["Tx"]["g"]) == n and len(s["cell"]) == n and set(s["uids"]) <= {b["uid"] for b in d["bars"]}


def test_roll_diagnosis_api(client_heavy):
    """4-5: the diagnosis per chosen rolls — level, verdict, evidence, candidates (each with a probability and range),
    the requests; the same question again with its mark → 304."""
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    url = f"/equipments/EQA/roll-diagnosis?rolls={roll}&product={prod}&dataset={ds}"
    r = c.get(url)
    assert r.status_code == 200
    d = r.json()
    assert d["level"] == 1 and d["verdict"] and d["evidence"] and "limits" in d["trust"]
    for k in d["candidates"]:
        assert k["pct"] and len(k["range"]) == 2
    assert c.get(url, headers={"If-None-Match": r.headers["etag"]}).status_code == 304


def test_diagnosis_concludes_as_the_cause_page(client_heavy):
    """RC7 N1 ~ N3: for the same rolls and condition the panel's verdict, sides and candidates are ⑤'s (its first
    finding); ⑤ finding nothing → the panel judges nothing. N4: with five rolls or more no "다른 롤 3개 이상" request."""
    from app.rolltrend import diagnose
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    d = c.get(f"/equipments/EQA/roll-diagnosis?rolls={roll}&product={prod}&dataset={ds}").json()
    k = c.get(f"/equipments/EQA/cause?rolls={roll}&dataset={ds}").json()
    if k["families"]:
        f = k["families"][0]
        assert d["verdict"].startswith(f["verdict"]) and d["sides"] == f["sides"]
        assert [(x["id"], x["pct"], x["range"]) for x in d["candidates"]] == [(x["id"], x["pct"], x["range"]) for x in f["candidates"]]
    else:
        assert d["candidates"] == [] and d["verdict"].startswith("찾은 것이 없어 판정하지 않음")
    base = {"trust": {"rolls": 6}, "requests": [{"id": "D1"}, {"id": "D7"}], "factors": [], "facts": {}, "level": 2}
    fam = {"key": "settle", "title": "t", "verdict": "v", "sides": {}, "other": "5 %", "undecided": None,
           "candidates": [{"id": "E14", "side": "equip", "support": ["a"], "oppose": [], "strength": "보통", "pct": "55 %", "range": ["25 %", "55 %"]}]}
    out = diagnose.with_cause(base, {"families": [fam], "level": 2}, [])
    assert all(r["id"] != "D1" for r in out["requests"]) and out["candidates"][0]["support"] == [{"text": "a"}]
    assert all(r["id"] != "D1" for r in diagnose.with_cause(base, {"families": [], "level": 2}, [])["requests"])


def test_cause_api(client_heavy):
    """RC6 6 원인 분석 API: the chosen rolls → level, per roll its medians, a verdict; 304 on the same mark; rolls= required."""
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    rolls = sorted({b["roll_id"] for b in bars})
    url = f"/equipments/EQA/cause?rolls={','.join(rolls)}&dataset={ds}"
    r = c.get(url)
    assert r.status_code == 200
    d = r.json()
    assert d["level"] == (1 if len(rolls) < 3 else 2) and d["verdict"] and len(d["rolls"]) == len(rolls)
    assert all("E" in x and "jitter" in x for x in d["rolls"] if x["n_bars"])
    for f in d["families"]:
        assert f["verdict"] and all(k["pct"] and len(k["range"]) == 2 for k in f["candidates"])
    assert c.get(url, headers={"If-None-Match": r.headers["etag"]}).status_code == 304
    assert c.get(f"/equipments/EQA/cause?rolls=&dataset={ds}").status_code == 422
    twice = c.get(f"/equipments/EQA/cause?rolls={rolls[0]},{','.join(rolls)}&dataset={ds}").json()  # (RC7 묶음 7: a roll named twice counts once)
    assert twice["level"] == d["level"] and [x["roll"] for x in twice["rolls"]] == [x["roll"] for x in d["rolls"]]


def test_cause_cases_are_kept_per_dataset(client_heavy):
    """RC6 6.11 확정 사례: kept in the dataset folder, read back per equipment; a wrong answer is 422."""
    c, ds, heavy, store_ = client_heavy
    url = f"/equipments/EQA/cause/cases?dataset={ds}"
    before = len(c.get(url).json()["cases"])
    r = c.post(url, json={"family": "settle", "candidate": "E14", "answer": "맞음", "memo": "예열 절차 바꾼 뒤 사라짐", "rolls": ["R1"]})
    assert r.status_code == 200 and r.json()["answer"] == "맞음"
    got = c.get(url).json()["cases"]
    assert len(got) == before + 1 and got[-1]["candidate"] == "E14" and got[-1]["memo"].startswith("예열")
    assert c.post(url, json={"candidate": "E14", "answer": "그럴걸"}).status_code == 422
    assert c.get(f"/equipments/OTHER/cause/cases?dataset={ds}").json()["cases"] == []


def test_cause_cases_quick_answers_all_kept_and_taken_back(client_heavy):
    """RC7 N10: answers sent together are all kept (none lost), each has its own id and can be taken back; another
    equipment's id or an unknown one is 404; a row kept before ids has one from its content."""
    import json
    from concurrent.futures import ThreadPoolExecutor
    from app.causeanalysis import cases
    c, ds, heavy, store_ = client_heavy
    url = f"/equipments/EQA/cause/cases?dataset={ds}"
    before = len(c.get(url).json()["cases"])
    with ThreadPoolExecutor(6) as ex:
        rs = list(ex.map(lambda a: c.post(url, json={"family": "settle", "candidate": "E14", "answer": a, "memo": ""}).json(), ["맞음", "아님", "모름"] * 2))
    got = c.get(url).json()["cases"]
    assert len(got) == before + 6 and len({x["id"] for x in got}) == len(got)
    for r in rs:
        assert c.delete(f"/equipments/EQA/cause/cases/{r['id']}?dataset={ds}").status_code == 200
    assert len(c.get(url).json()["cases"]) == before
    assert c.delete(f"/equipments/EQA/cause/cases/{rs[0]['id']}?dataset={ds}").status_code == 404
    other = c.post(f"/equipments/EQB/cause/cases?dataset={ds}", json={"candidate": "E14", "answer": "모름"}).json()
    assert c.delete(f"/equipments/EQA/cause/cases/{other['id']}?dataset={ds}").status_code == 404
    p = cases._path()
    rows = json.loads(p.read_text(encoding="utf-8"))
    old = {k: v for k, v in rows[-1].items() if k != "id"}
    p.write_text(json.dumps(rows[:-1] + [old], ensure_ascii=False), encoding="utf-8")
    oid = cases.load("EQB")[-1]["id"]
    assert oid == cases.load("EQB")[-1]["id"] and c.delete(f"/equipments/EQB/cause/cases/{oid}?dataset={ds}").status_code == 200


def test_cause_api_leaves_the_excluded_bars_out(client_heavy):
    """the analysis condition reaches the cause step's own measurements (a roll's bar count drops with exclude=)."""
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll = bars[0]["roll_id"]
    mine = [b["uid"] for b in bars if b["roll_id"] == roll]
    base = c.get(f"/equipments/EQA/cause?rolls={roll}&dataset={ds}").json()["rolls"][0]["n_bars"]
    less = c.get(f"/equipments/EQA/cause?rolls={roll}&exclude={','.join(mine[:2])}&dataset={ds}").json()["rolls"][0]["n_bars"]
    assert less <= base - 1


def test_cause_cases_of_other_equipments_are_the_similar_ones(client_heavy):
    """6.10 비슷한 사례: another equipment's confirmed cases come back as "others", never as this one's."""
    c, ds, heavy, store_ = client_heavy
    c.post(f"/equipments/EQB/cause/cases?dataset={ds}", json={"family": "settle", "candidate": "E14", "answer": "아님", "memo": "다른 설비"})
    got = c.get(f"/equipments/EQA/cause/cases?dataset={ds}").json()
    assert any(x["eq"] == "EQB" for x in got["others"]) and all(x["eq"] == "EQA" for x in got["cases"])


def test_roll_history_and_equipment_records(client_heavy):
    """RC6 7-5' D7 · D14 · D8: the roll history table (a wrong value is 422, the sizes reach the cause step's T17) and the
    equipment record table (added, listed in time order, deleted) — per dataset, by hand."""
    c, ds, heavy, store_ = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll = bars[0]["roll_id"]
    u = f"/equipments/EQA/roll-history/{roll}?dataset={ds}"
    assert c.put(u, json={"wound": "sideways"}).status_code == 422
    assert c.put(u, json={"core_mm": 300, "outer_mm": 200}).status_code == 422
    for bad in ({"core_mm": 1e308}, {"outer_mm": 9000}, {"stored_days": -1}, {"made": "2026-13-45"}):  # (RC7 묶음 7: typos are said)
        assert c.put(u, json=bad).status_code == 422, bad
    r = c.put(u, json={"made": "2026-10-01", "stored_days": 30, "wound": "outer_first", "core_mm": 152.4, "outer_mm": 450})
    assert r.status_code == 200 and r.json()["row"]["core_mm"] == 152.4
    assert c.get(f"/equipments/EQA/roll-history?rolls={roll}&dataset={ds}").json()["history"][roll]["outer_mm"] == 450
    d = c.get(f"/equipments/EQA/cause?rolls={roll}&dataset={ds}").json()
    assert d["roll_dims"]["core_mm"] == 152.4
    rr = f"/equipments/EQA/equip-records?dataset={ds}"
    assert c.post(rr, json={"at": "2026-11-05T09:00", "kind": "wizard"}).status_code == 422
    assert c.post(rr, json={"at": "2026-99-99T25:61", "kind": "camera"}).status_code == 422  # (RC7 묶음 7)
    a = c.post(rr, json={"at": "2026-11-05T09:00", "kind": "camera", "memo": "FP2 조정"}).json()
    c.post(rr, json={"at": "2026-11-04", "kind": "maintenance"})
    got = c.get(rr).json()["records"]
    assert [x["kind"] for x in got] == ["maintenance", "camera"]
    many = c.get(f"/eqview/records?eqs=EQA,EQZ&dataset={ds}").json()["records"]  # (7단계 차례 3 걸음 3: many equipment at once)
    assert list(many) == ["EQA"] and [x["kind"] for x in many["EQA"]] == ["maintenance", "camera"]
    assert c.get(f"/equipments/EQA/cause?rolls={roll}&dataset={ds}").json()["records"][-1]["memo"] == "FP2 조정"
    assert c.delete(f"/equipments/EQA/equip-records/{a['id']}?dataset={ds}").status_code == 200
    assert len(c.get(rr).json()["records"]) == 1


def test_heavy_reads_only_its_keys(client_heavy, monkeypatch):
    """검토 R1-1: the heavy step's key holds only the settings make() reads — a light-step threshold changed in config keeps
    every made roll made; make() reading another setting fails here (then add it to HEAVY_KEYS)."""
    from app.rolltrend import summary
    c, ds, heavy, store_ = client_heavy
    (eq0, prod0, roll0), = summary._rolls()
    seen: set[str] = set()
    base = heavy.settings()

    class Rec(dict):
        def __getitem__(self, k):
            seen.add(k)
            return super().__getitem__(k)

        def get(self, k, default=None):
            seen.add(k)
            return super().get(k, default)
    monkeypatch.setattr(heavy, "settings", lambda: Rec(base))
    heavy.make(eq0, prod0, roll0)
    assert seen <= set(heavy.HEAVY_KEYS), seen - set(heavy.HEAVY_KEYS)
    k0 = heavy.key(eq0, prod0, roll0)
    monkeypatch.setattr(heavy, "settings", lambda: {**base, "min_effect_um": base["min_effect_um"] + 1, "reset_high": 0.5})
    assert heavy.key(eq0, prod0, roll0) == k0
    monkeypatch.setattr(heavy, "settings", lambda: {**base, "min_layers": base["min_layers"] + 1})
    assert heavy.key(eq0, prod0, roll0) != k0


def test_cause_case_pressed_again_is_one_line(client_heavy):
    """RC8 F · I5: the same answer to the same candidate and rolls again within a minute, said by the screen (again), renews
    that line's time — no second line; a different answer, a memo or no "again" is a new line (RC7 N10 stays)."""
    c, ds, heavy, store_ = client_heavy
    url = f"/equipments/EQA/cause/cases?dataset={ds}"
    before = len(c.get(url).json()["cases"])
    a = c.post(url, json={"family": "settle", "candidate": "E15", "answer": "맞음", "memo": "", "rolls": ["R1"]}).json()
    b = c.post(url, json={"family": "settle", "candidate": "E15", "answer": "맞음", "memo": "", "rolls": ["R1"], "again": True}).json()
    assert b["id"] == a["id"] and len(c.get(url).json()["cases"]) == before + 1
    c.post(url, json={"family": "settle", "candidate": "E15", "answer": "아님", "memo": "", "rolls": ["R1"], "again": True})
    c.post(url, json={"family": "settle", "candidate": "E15", "answer": "아님", "memo": "", "rolls": ["R1"]})
    assert len(c.get(url).json()["cases"]) == before + 3


def test_record_before_after_route(client_heavy):
    """7단계 차례 4 걸음 3: a record's before / after over the 관리도's rolls — too few rolls here → not judged, said why ·
    the metric's direction · n=all accepted · a bad n 422."""
    c, ds, *_ = client_heavy
    rr = f"/equipments/EQA/equip-records?dataset={ds}"
    a = c.post(rr, json={"at": "2026-11-05T09:00", "kind": "maintenance"}).json()
    d = c.get(f"/eqview/beforeafter?eq=EQA&at=2026-11-05T09:00&metric=Tilt&dataset={ds}").json()
    assert d["eq"] == "EQA" and d["better"] == "lower" and "judged" in d and (d["judged"] or d["why"] in ("few", "near"))
    assert c.get(f"/eqview/beforeafter?eq=EQA&at=2026-11-05T09:00&metric=score&n=all&dataset={ds}").json()["better"] == "higher"
    assert c.get(f"/eqview/beforeafter?eq=EQA&at=2026-11-05T09:00&n=5&dataset={ds}").status_code == 422
    c.delete(f"/equipments/EQA/equip-records/{a['id']}?dataset={ds}")


def test_the_roll_file_key_is_the_rolls_content_not_the_data_sets_time(client_heavy, monkeypatch):
    """U-201 ⑤ (검토 S7-163b): the data set's 'updated' (a DB pull · a reload) no longer renames every roll file — the key is the
    roll's content stamp · the engine key · the heavy settings; after 'updated' changes the kept file is read (make not called)."""
    c, ds, heavy, st = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    a = heavy.features("EQA", prod, roll)
    k0, info = heavy.key("EQA", prod, roll), st.data.info
    old_u, old_ck = info.get("updated"), info.get("cache_key")
    try:
        info["updated"] = "2099-01-01T00:00:00"
        assert heavy.key("EQA", prod, roll) == k0
        monkeypatch.setattr(heavy, "make", lambda *x, **k: (_ for _ in ()).throw(AssertionError("made again")))
        assert heavy.features("EQA", prod, roll) == a  # (read — not made)
        info["cache_key"] = (old_ck or "") + "-another-engine"
        assert heavy.key("EQA", prod, roll) != k0  # (another engine: made again — the rule kept)
    finally:
        info["updated"], info["cache_key"] = old_u, old_ck


def test_the_content_stamp_moves_with_the_rolls_own_bars_only():
    """U-201 ⑤: one function for the roll file and the label row (app.rollstamp) — a bar added · its status · its layers'
    content changed → another stamp; another roll's bars · the row order → the same stamp; a restarted bar: its last segment."""
    import pandas as pd
    from app.eqview.phenom import row_fp
    from app.rollstamp import stamp
    b = pd.DataFrame({"roll_id": ["R1"] * 3, "bar_id": [1, 2, 3], "uid": ["u1", "u2", "u3"], "status": ["valid"] * 3, "usable": [True] * 3,
                      "src": ["db"] * 3, "seg_no": [1, 1, 1], "n_layers": [600] * 3, "start_time": ["2026-11-02 06:00:00", "2026-11-02 06:40:00", "2026-11-02 07:20:00"],
                      "end_time": ["2026-11-02 06:15:00", "2026-11-02 06:55:00", "2026-11-02 07:35:00"],
                      "content_hash": ["h1", "h2", "h3"]})
    s0 = stamp(b)
    assert stamp(b.iloc[::-1]) == s0 and row_fp(b) == s0
    assert stamp(pd.concat([b, b.assign(roll_id="R2", uid=["x1", "x2", "x3"])]).query("roll_id == 'R1'")) == s0
    for col, v in (("content_hash", "h9"), ("status", "ng"), ("n_layers", 598), ("usable", False)):
        assert stamp(b.assign(**{col: [b[col][0], b[col][1], v]})) != s0, col
    assert stamp(pd.concat([b, b.iloc[[0]].assign(bar_id=4, uid="u4", start_time="2026-11-02 08:00:00")])) != s0
    assert stamp(b.assign(status=["valid", "valid", "invalid"])) == stamp(b.iloc[:2])  # (an invalid bar is not read)
    restarted = pd.concat([b.iloc[[0]].assign(seg_no=1, content_hash="old", start_time="2026-11-02 05:50:00"), b])  # (bar 1 restarted — its last segment counts)
    assert stamp(restarted) == s0


def test_the_content_stamp_does_not_move_with_the_columns_dtype():
    """검토 S7-164 ⑤ ②: appending to a data set turns int into float · bool into nullable bool · times into Timestamps — the
    same bars give the same stamp whatever the dtypes."""
    import numpy as np
    import pandas as pd
    from app.rollstamp import stamp
    b = pd.DataFrame({"roll_id": ["R1"] * 2, "bar_id": [1, 2], "uid": ["u1", "u2"], "status": ["valid", "ng"], "usable": [True, False], "src": ["db", "db"],
                      "seg_no": [1, 1], "n_layers": [600, 598], "start_time": ["2026-11-02 06:00:00", "2026-11-02 06:40:00"],
                      "end_time": ["2026-11-02 06:15:00", None], "content_hash": ["h1", "h2"]})
    s0 = stamp(b)
    as_float = b.assign(n_layers=b["n_layers"].astype(float), seg_no=b["seg_no"].astype(float), bar_id=b["bar_id"].astype(float))
    nullable = b.assign(usable=b["usable"].astype("boolean"), n_layers=b["n_layers"].astype("Int64"))
    times = b.assign(start_time=pd.to_datetime(b["start_time"]), end_time=pd.to_datetime(b["end_time"]))
    as_text = b.assign(usable=b["usable"].astype(str), n_layers=b["n_layers"].astype(str))
    obj = b.astype(object).assign(end_time=[b["end_time"][0], np.nan])
    for x in (as_float, nullable, times, as_text, obj):
        assert stamp(x) == s0
    assert stamp(b.assign(n_layers=[600, 597])) != s0 and stamp(b.assign(usable=[True, True])) != s0


def test_a_save_carries_the_derived_files_into_the_new_folder(tmp_path, monkeypatch):
    """검토 S7-164 ⑤ ①: the engine's dataset.save writes a new folder (only loads.json carried) — save_keeping puts the files keyed
    by content (rolltrend/ · phenom.parquet · whatif/ · partsbase/) back; what the save wrote itself stays; a failed save leaves
    them where they were; a keep folder left by a stopped server goes back at start."""
    from app import store as S
    ds = tmp_path / "abc"
    (ds / "rolltrend").mkdir(parents=True)
    (ds / "rolltrend" / "k.json").write_text("{}", encoding="utf-8")
    (ds / "phenom.parquet").write_text("p", encoding="utf-8")
    (ds / "bar_features.parquet").write_text("old", encoding="utf-8")

    class D:
        info = {"id": "abc"}

    def fake_save(data, root, **kw):  # (as the engine: a new folder, swapped in · the old one removed)
        new = root / ".abc.tmp-000000"
        new.mkdir()
        (new / "bar_features.parquet").write_text("new", encoding="utf-8")
        import shutil
        shutil.rmtree(root / "abc")
        new.rename(root / "abc")
        return root / "abc"
    monkeypatch.setattr(S.dataset, "save", fake_save)
    out = S.save_keeping(D(), tmp_path)
    assert (out / "rolltrend" / "k.json").exists() and (out / "phenom.parquet").read_text(encoding="utf-8") == "p" and (out / "bar_features.parquet").read_text(encoding="utf-8") == "new"
    assert not [p for p in tmp_path.iterdir() if ".keep-" in p.name]

    def broken(data, root, **kw):
        raise OSError("disk full")
    monkeypatch.setattr(S.dataset, "save", broken)
    try:
        S.save_keeping(D(), tmp_path)
    except OSError:
        pass
    assert (ds / "rolltrend" / "k.json").exists() and (ds / "phenom.parquet").exists()
    keep = tmp_path / ".abc.keep-a1b2c3"
    keep.mkdir()
    (ds / "phenom.parquet").rename(keep / "phenom.parquet")
    lines = S.recover_leftovers(tmp_path)
    assert (ds / "phenom.parquet").exists() and not keep.exists() and any("되돌림" in x for x in lines)


def test_a_file_under_rc6s_name_is_renamed_not_made_again(client_heavy, monkeypatch):
    """검토 S7-164 ⑤ ④: after the change of name, a roll file rc6 made for this data set state (store.key in its name) is taken
    under the new name — make not called · the old name gone · stored() says made."""
    c, ds, heavy, st = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[-1]["roll_id"], bars[-1]["product"]
    a = heavy.features("EQA", prod, roll)
    d = heavy._dir()
    new, old = d / f"{heavy.key('EQA', prod, roll)}.json", d / f"{heavy.old_key('EQA', prod, roll)}.json"
    new.replace(old)  # (as rc6 left it)
    monkeypatch.setattr(heavy, "make", lambda *x, **k: (_ for _ in ()).throw(AssertionError("made again")))
    assert heavy.stored("EQA", prod, roll) and new.exists() and not old.exists()
    new.replace(old)
    assert heavy.features("EQA", prod, roll) == a and new.exists() and not old.exists()


def test_worker_processes_make_the_same_roll_files(client_heavy, monkeypatch):
    """U-201 ⑥ ⓐ: two worker processes (spawn) make the same JSON as heavy.make (ms aside) · the main process writes them."""
    import json
    from app.rolltrend import pool
    c, ds, heavy, st = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    rolls = sorted({("EQA", b["product"], b["roll_id"]) for b in bars})[:1] * 3  # (one roll in the fixture — three times, so the workers take part)
    monkeypatch.setenv("R2R_DATASETS_DIR", str(st.registry.root))
    got = {}
    try:
        r = pool.make_many(ds, rolls, lambda roll, out: got.__setitem__(roll, out), n=2)
    finally:
        pool.shutdown()
    strip = lambda d: json.dumps({k: v for k, v in d.items() if k != "ms"}, sort_keys=True)  # noqa: E731
    assert r["made"] == len(rolls) and r["failed"] == 0 and r["workers"] == 2, r
    assert all(strip(got[x]) == strip(heavy.make(*x)) for x in rolls)


def test_an_empty_roll_file_says_why_and_a_missing_table_is_not_kept(client_heavy, monkeypatch):
    """검토 S7-165c 마: a roll whose bars have no computed displacement values → 'empty': '층 값 없음' · not kept as a file (made
    again after the data set's [다시 셈]) — an empty file used to be read back as a fact of the roll."""
    c, ds, heavy, st = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    p = heavy._path("EQA", prod, roll)
    if p.exists():
        p.unlink()
    monkeypatch.setattr(heavy, "bar_cams", lambda *a, **k: None)
    out = heavy.features("EQA", prod, roll)
    assert out["bars"] == [] and out["empty"] == "층 값 없음" and not p.exists()


def test_a_worker_only_reads_and_starts_with_one_blas_thread(client_heavy, monkeypatch, tmp_path):
    """검토 S7-165 ⑥ ② ④: a worker refuses a data set it cannot only read (its rolls are made in the main process — the same
    answer) · nothing in the data set's folder but roll files changes · the worker's numeric threads are 1."""
    import json
    from app.rolltrend import pool
    c, ds, heavy, st = client_heavy
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    rolls = sorted({("EQA", b["product"], b["roll_id"]) for b in bars})[:1] * 2  # (the fixture has one roll — twice, so two workers take part)
    monkeypatch.setenv("R2R_DATASETS_DIR", str(st.registry.root))
    folder = st.registry.path(ds)
    before = {p.relative_to(folder).as_posix(): p.stat().st_mtime_ns for p in folder.rglob("*") if p.is_file() and "rolltrend" not in p.parts}
    got = {}
    try:
        r = pool.make_many("no-such-data-set", rolls, lambda roll, out: got.__setitem__(roll, out), n=2)  # (refused → the main process)
        assert r["made"] == 2 and r["failed"] == 0 and r["workers"] == 2, (r, rolls)
        probe = pool._get(2).submit(pool._probe).result()
        got2 = {}
        pool.make_many(ds, rolls, lambda roll, out: got2.__setitem__(roll, out), n=2)
    finally:
        pool.shutdown()
    strip = lambda d: json.dumps({k: v for k, v in d.items() if k != "ms"}, sort_keys=True)  # noqa: E731
    assert all(strip(got[x]) == strip(heavy.make(*x)) == strip(got2[x]) for x in rolls)
    after = {p.relative_to(folder).as_posix(): p.stat().st_mtime_ns for p in folder.rglob("*") if p.is_file() and "rolltrend" not in p.parts}
    assert after == before
    assert probe["OPENBLAS_NUM_THREADS"] == "1"


def test_workers_that_died_leave_the_rolls_to_the_main_process(monkeypatch):
    """시험표 L (걸음 0-b §1-4 '일꾼이 꺼지면 하나로'): the label workers killed (as Windows ends a process · memory) — the pool
    kept from before is broken; every roll still comes back, made by the main process (`one`), and the next ask gets new workers."""
    from app.rolltrend import pool as P
    P.shutdown()
    pl = P._get(2)
    assert pl is not None
    pl.submit(int, 1).result(timeout=60)  # (the workers are up)
    for pr in list(pl._processes.values()):
        pr.kill()  # (SIGKILL here · TerminateProcess on Windows — the release CI's Windows has no signal.SIGKILL)
    import time
    time.sleep(0.5)
    items = [("EQ1", "M1", f"R{i}") for i in range(4)]
    got = list(P.labels_iter("no-such", items, lambda it: (it, "one", 0.0), n=2))
    assert [g[0] for g in got] == items and all(g[1] == "one" for g in got), got
    assert P._get(2) is not pl  # (a new pool — the broken one let go)
    P.shutdown()


def test_the_workers_fit_half_the_free_memory(monkeypatch):
    """S7-186a §2-3: the precompute's workers = half of the free memory ÷ a worker's estimate (a base + the bar rows' share —
    the peaks measured: 1,460 MB at 4,788 rows · 2,560 MB at 30,362); a tight PC goes on with one, slower — never refused."""
    from app.rolltrend import pool as P
    monkeypatch.delenv("R2R_CALC_WORKERS", raising=False)
    monkeypatch.setattr(P.os, "cpu_count", lambda: 12)
    assert abs(P.worker_mb(4788) - 1460) < 5 and abs(P.worker_mb(30362) - 2560) < 1
    real = P.worker_mb
    for free, rows, n in ((8192, 30362, 1), (8192, 4788, 2), (1000, 30362, 1), (64_000, 4788, 10)):
        monkeypatch.setattr(P, "_free_mb", lambda f=free: f)
        monkeypatch.setattr(P, "worker_mb", lambda r=None, rr=rows: real(rr))
        assert P.workers()[0] == n, (free, rows, P.workers())
