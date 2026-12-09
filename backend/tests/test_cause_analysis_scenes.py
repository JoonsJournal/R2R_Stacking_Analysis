"""RC6 6-2 원인 단계 on the multi-roll scenes (docs/RC6_CAUSE_ANALYSIS.md 10, rolltrend_cases.SCENES; the full grid is
tests/cause_validate.py): one seed each — the verdict's side, the first candidate, the tests, the size's shares, one roll's
bound, nothing found, nothing in the dictionary."""
from __future__ import annotations

import sys
import warnings
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.causeanalysis.analyze import analyze, settings as csettings  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}  # (RC8 Q41: the scenes are at the rc6 scale — growth 5 µm, σ 1.5 µm, no design margin — with that scale's µm floor; the margin rule (U-12 ~ U-19) is test_rolltrend_margin.py)
C = {**csettings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}


def run(sid: str, n_rolls: int | None = None) -> dict:
    warnings.simplefilter("ignore")
    rolls = sy.scene_rolls(sid, size=10, seed=0, n_rolls=n_rolls)
    return analyze([{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in rolls], S, C)


def fam(a: dict, key: str) -> dict:
    return next(f for f in a["families"] if f["key"] == key)


@pytest.mark.parametrize("sid,key,verdict,top", [
    ("X1", "settle", "설비 쪽 가능성이 높음", "E14"), ("X2", "settle", "롤 쪽 가능성이 높음", "R13"),
    ("X7", "radius", "설비 쪽 가능성이 높음", "E5"), ("X8", "radius", "롤 쪽 가능성이 높음", "R11"),
    ("X9", "cam_flip", "측정(카메라)일 가능성 — 실제 변형이 아닐 수 있음", "M1"), ("X11", "cam_noise", "롤 쪽 가능성이 높음", "R10"),
])
def test_scene_side_and_first_candidate(sid, key, verdict, top):
    f = fam(run(sid), key)
    assert f["verdict"] == verdict and f["candidates"][0]["id"] == top, (f["verdict"], [c["id"] for c in f["candidates"]])


def test_settling_tests_and_the_shares():
    f = fam(run("X1"), "settle")
    assert f["tests"]["T4"] == "again" and f["tests"]["T5"] == "same" and f["tests"]["T13"] == "same" and f["tests"]["T14"] == "grows"
    assert abs(fam(run("X3"), "settle")["share"]["share"] - 0.80) <= 0.15  # (12.1 #11: common 8 · spread 4 → 80 % ± 10)


def test_one_roll_cannot_tell():
    a = run("X1", n_rolls=1)
    f = fam(a, "settle")
    assert a["level"] == 1 and f["verdict"].startswith("가를 수 없음") and all(c["p"] <= 0.60 + 1e-9 for c in f["candidates"])


def test_nothing_and_nothing_in_the_dictionary():
    assert run("X14")["none"]
    a = run("X15")
    assert a["unexplained"] and not a["families"] and a["verdict"] == "사전에 맞는 후보가 없음"


@pytest.mark.parametrize("sid", ["X3", "X9", "X10"])
def test_no_by_product_says_high_on_another_side(sid):
    """a phenomenon not put in never says "가능성이 높음" (X9 · X10: the meander base is no roll-position shape; X3: the
    settling's per-roll sizes are no camera step); the camera table reads 1 for the cameras that move with the others."""
    a = run(sid)
    keys = [f["key"] for f in a["families"]]
    assert "cam_step" not in keys or sid == "X12"
    assert all(f["key"] in ("settle", "cam_flip", "cam_noise") for f in a["families"]), keys
    if sid == "X9":
        rel = a["camera"]["relation"]
        assert rel[2][0] <= -0.6 and all(abs(rel[c][0] - 1) < 0.3 for c in (0, 1, 3))


def _rolls(sid: str, n_rolls: int | None = None):
    warnings.simplefilter("ignore")
    rolls = sy.scene_rolls(sid, size=10, seed=0, n_rolls=n_rolls)
    return [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in rolls], rolls


def test_three_rolls_give_a_tendency_only():
    """검토 R6-1: 3 rolls (rolls_compare … rolls_judge − 1) — "… 쪽으로 기움 — 롤 5개면 판정", nothing over 70 %."""
    rr, _ = _rolls("X1", n_rolls=3)
    a = analyze(rr, S, C)
    f = fam(a, "settle")
    assert a["trend"] and f["verdict"] == "설비 쪽으로 기움 — 롤 5개면 판정", f["verdict"]
    assert all(c["p"] <= 0.70 + 1e-9 for c in f["candidates"]) and f["sides"]["equip"]["p"] <= 0.70 + 1e-9
    assert fam(run("X1"), "settle")["verdict"] == "설비 쪽 가능성이 높음"  # (6 rolls: a verdict)


def test_roll_sizes_let_t17_be_judged():
    """검토 R6-2: without the rolls' sizes (D14) T17 cannot be judged; with them X7 follows the radius."""
    rr, _ = _rolls("X7")
    no = analyze(rr, S, {k: v for k, v in C.items() if k != "roll_dims"})
    assert fam(no, "radius")["tests"]["T17"] is None and "D14" in fam(no, "radius")["needs"]
    assert fam(analyze(rr, S, C), "radius")["tests"]["T17"] == "radius"


def test_a_record_between_the_step_rolls_supports_m7_and_raises_the_level():
    """검토 R6-2 · R6-5: X12 (FP2's start jumps between rolls 3 and 4) — a camera record between those rolls' starts is one more
    bundle for M7; any record makes the evidence level 4."""
    rr, raw = _rolls("X12")
    base = analyze(rr, S, C)
    at = fam(base, "cam_step")["tests"]["step"]["at_roll"]
    t0, t1 = raw[at - 1]["bars"][0]["t0"], raw[at]["bars"][0]["t0"]
    rec = [{"eq": "E", "at": t0[:11] + "23:59:00" if t0[:10] < t1[:10] else t0, "kind": "camera", "memo": ""}]
    with_rec = analyze(rr, S, C, records=rec)
    m7 = lambda a: next(c for c in fam(a, "cam_step")["candidates"] if c["id"] == "M7")  # noqa: E731
    assert with_rec["level"] == 4 and base["level"] == 2
    assert "기록" in m7(with_rec)["bundles"] and m7(with_rec)["p"] >= m7(base)["p"]


def test_a_camera_flipped_in_every_roll_is_a_candidate_one_roll_asks_for_more():
    """RC7 6-1 · U-196: FP3 turned 180° in all three rolls (X16) — the camera candidate; in one roll only (X9 with one
    roll) — still shown, with "같은 설비의 롤을 더" asked for (needs D1). X alone opposite (X20 — a mirror) is no candidate."""
    a = run("X16")
    f = fam(a, "cam_flip")
    # (U-196: X16 is FP3 turned 180° — both axes; the family names the turn and its stretch)
    assert f["candidates"][0]["id"] == "M1" and f["tests"]["relation"] == ["FP3 X", "FP3 Y"]
    assert all(x["flipped"] == ["FP3 X", "FP3 Y"] for x in f["tests"]["rolls"])
    assert [(t["camera"], t["turn"], len(t["rolls"])) for t in f["tests"]["turn"]] == [("FP3", 180, 3)] and not f["tests"]["mirror"]
    tr = next(a for a in f["arrows"] if a["corner"] == "TR")  # (RC7 6-4: the figure's arrows)
    assert tr["camera"] == "FP3" and tr["actual"][0] < 0 < tr["expected"][0]
    assert len(f["say"]) == 1 and f["say"][0].startswith("카메라 FP3 · 오른쪽 위 — 180° 돌아가 설치(")
    one = fam(run("X9", n_rolls=1), "cam_flip")
    assert one.get("needs") == ["D1"] and "롤을 더" in one["note"]
    m = run("X20")
    assert not any(f["key"] == "cam_flip" for f in m["families"])
    assert [x["state"] for x in m["camera"]["turns"]["mirror"]] == ["mirror_x"]


def test_one_noisy_roll_does_not_make_a_camera_candidate():
    """RC7 6-1 · 6-2 (현장 11/19: 롤 3개 가운데 1개에서만 "카메라 한 대가 반대로"): roll 2 moves 5× with FP3's X
    flipped in its large jitter — pooled, the rolls would say "flipped"; per roll only roll 2 does, so no camera candidate,
    and roll 2's FP3 X is "읽을 수 없음"."""
    from app.causeanalysis.analyze import _rel_matrix
    warnings.simplefilter("ignore")
    rolls = sy.scene_rolls("X17", size=10, seed=0)
    pooled = _rel_matrix([{"feat": f} for f in rolls], S)
    assert pooled[2, 0] <= C["camera"]["flip"]  # (the old way: one roll's large moves make it a "flip")
    a = run("X17")
    assert all(f["key"] != "cam_flip" for f in a["families"])
    un = a["camera"]["unreadable"]
    assert any(u["camera"] == "FP3" and u["axis"] == "X" and u["roll"] == rolls[1]["roll"] for u in un), un


def test_jitter_in_every_roll_is_the_camera_in_one_roll_the_roll():
    """RC7 6-3: FP4's jitter 3× in all rolls (X10) → M6 first with "모든 롤에서"; in one of three rolls (X18) → R10 first
    with "일부 롤에서만"."""
    a = fam(run("X10"), "cam_noise")
    assert a["facts"].get("noise_all_rolls") and a["candidates"][0]["id"] == "M6"
    b = fam(run("X18"), "cam_noise")
    assert b["facts"].get("noise_some_rolls") and len(b["tests"]["rolls"]) == 1, b["tests"]
    assert max(b["candidates"], key=lambda c: c["score"])["id"] == "R10", b["candidates"]


def test_one_roll_a_scattered_camera_is_no_flip():
    """검토 R4-1: one roll, FP3 scattered 8× and not flipped (X19) — no camera flip; a flip needs the relation plus
    flip_se × its standard error under the limit."""
    a = run("X19", n_rolls=1)
    assert all(f["key"] != "cam_flip" for f in a["families"])


def test_camera_bands_are_the_rolls_own_numbers_handed_out():
    """U-183 A (검토 S7-94a): the camera answer carries, per roll in time order, the same relation · readable · own jitter ratio
    the judgement reads (_rel_roll · _noise_ratio) — handed out, nothing judged anew: X16 — FP3 X opposite in every roll's band;
    X17 — only roll 2's FP3 X opposite (the rolls differ — the table's warning reads the band)."""
    from app.causeanalysis.analyze import _noise_ratio, _rel_roll
    warnings.simplefilter("ignore")
    a = run("X16")
    b = a["camera"]["bands"]
    assert len(b) == 3 and [x["t0"] for x in b] == sorted(x["t0"] for x in b)
    assert all(x["rel"][2][0] < 0 and x["ok"][2][0] for x in b)  # (FP3 X — every roll)
    rolls = sy.scene_rolls("X16", size=10, seed=0)
    for x in b:
        f = next(r for r in rolls if r["roll"] == x["roll"])
        rel, ok, _se = _rel_roll(f, S, C)
        assert x["rel"] == [[None if not np.isfinite(v) else round(float(v), 2) for v in row] for row in rel] and x["ok"] == ok.tolist()
        nz = _noise_ratio([{"feat": f}])
        assert x["noise"] == [round(float(v), 2) for v in nz]
    c = run("X17")["camera"]["bands"]  # (only roll 2 opposite — the rolls differ: the band shows it, the table's warning reads it)
    r2id = sy.scene_rolls("X17", size=10, seed=0)[1]["roll"]
    assert next(x for x in c if x["roll"] == r2id)["rel"][2][0] < 0
    assert all(x["rel"] is None or x["rel"][2][0] is None or x["rel"][2][0] >= 0 for x in c if x["roll"] != r2id)


def test_the_turn_switch_off_gives_the_old_per_axis_answer(monkeypatch):
    """U-196: CAM_TURN off — the camera relation as before (per axis): X alone opposite (X20) is 'cam_flip' again."""
    from app.causeanalysis import camturn
    monkeypatch.setattr(camturn, "CAM_TURN", False)
    f = fam(run("X20"), "cam_flip")
    assert f["tests"]["relation"] == ["FP3 X"] and "turn" not in f["tests"]


def test_a_camera_turned_90_and_one_that_cannot_be_told():
    """rc7 ② (검토 S7-160 §4-1 — the scene copy's two new equipments): FP3 turned 90° in all three rolls (X21) — the camera
    candidate named 90°; FP3 turned 180° while the sheet moves along X only (X22) — X alone opposite, Y not readable: no turn,
    no mirror, the camera said as 'one axis only' in every roll."""
    f = fam(run("X21"), "cam_flip")
    assert [(t["camera"], t["turn"], len(t["rolls"])) for t in f["tests"]["turn"]] == [("FP3", 90, 3)] and not f["tests"]["mirror"]
    u = run("X22")
    assert not any(x["key"] == "cam_flip" for x in u["families"])
    tu = u["camera"]["turns"]
    assert not tu["turn"] and not tu["mirror"] and [(x["camera"], x["state"], len(x["rolls"])) for x in tu["onlyAxis"]] == [("FP3", "axis:x_opp", 3)]
