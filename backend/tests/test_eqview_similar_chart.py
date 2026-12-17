"""rc9 '비슷한 것 찾기 (시험)' §3 [모양의 관리도] and §2's common shapes on made-up shapes: a group whose shape changes from the
middle → the later rolls outside the limit (and the boundary before them read as '경계 뒤로 모양이 바뀜') · an unchanged group →
0 ~ 1 outside · fewer than five rolls → no limit · the days since the boundary · the shapes read with the chosen signals only;
the answers (GET /eqview/similar/chart · /shapes) on kept files never make a base."""
from __future__ import annotations

import numpy as np

from test_eqview_similar import OTHER, SHAPE, bar, group, roll
from test_partsbase import kept  # noqa: F401 — the fixture (kept roll files · the layers never read)

from app import main, partsbase
from app.eqview import similar as SM


def series(shapes: list[np.ndarray], n_bars=8, noise=0.3) -> tuple[dict, dict[str, str]]:
    rs = [roll(f"R{i:02d}", [bar(f"R{i:02d}B{k:02d}", sh, noise) for k in range(n_bars)]) for i, sh in enumerate(shapes)]
    return group(rs), {f"R{i:02d}": f"2026-11-{i + 1:02d}T08:00:00" for i in range(len(shapes))}


def test_changes_from_the_middle_later_rolls_outside_and_shift_read():
    changed = SHAPE + 1.5 * OTHER
    base, t0s = series([SHAPE] * 8 + [changed] * 4)
    eps = [{"at": "2026-11-08T20:00:00", "source": "record", "how": "maintenance"}, {"at": "2026-11-03T00:00:00", "source": "epoch", "how": "detected"}]
    c = SM.chart(base, eps, None, t0s)
    assert not c["few"] and c["limit"] is not None and c["mid"] > 0
    assert [x["roll"] for x in c["rolls"]] == [f"R{i:02d}" for i in range(12)]
    out = [x["roll"] for x in c["rolls"] if x["out"]]
    assert out == ["R08", "R09", "R10", "R11"] and c["n_out"] == 4 and c["last_out"] == "2026-11-12T08:00:00"
    assert [e["at"] for e in c["epochs"]] == ["2026-11-03T00:00:00", "2026-11-08T20:00:00"]  # (sorted)
    assert c["shift"] == [{"at": "2026-11-08T20:00:00", "n": 4}]
    r8 = next(x for x in c["rolls"] if x["roll"] == "R08")
    assert r8["since"] == 0.5 and r8["since_at"] == "2026-11-08T20:00:00"
    assert next(x for x in c["rolls"] if x["roll"] == "R00")["since"] is None  # (no boundary before it)
    assert abs(float(np.median([x["times"] for x in c["rolls"]])) - 1.0) < 1e-6


def test_unchanged_group_zero_or_one_outside():
    base, t0s = series([SHAPE] * 12)
    c = SM.chart(base, [], None, t0s)
    assert not c["few"] and c["n_out"] <= 1 and c["shift"] == []


def test_few_rolls_no_limit():
    base, t0s = series([SHAPE] * 4)
    c = SM.chart(base, None, None, t0s)
    assert c["few"] and c["limit"] is None and c["why"] == "few_rolls" and c["n_out"] == 0
    assert all(x["times"] is not None for x in c["rolls"])
    assert SM.chart(None)["why"] == "missing"


def test_one_camera_chart_and_shapes_follow_the_signals():
    sh = SHAPE.copy()
    sh[2] = sh[2] + 3 * OTHER[2]  # (only FP3 X changes in the later rolls)
    base, t0s = series([SHAPE] * 8 + [sh] * 4)
    fp3 = SM.chart(base, [], SM.signals("0010", "x"), t0s)
    fp1 = SM.chart(base, [], SM.signals("1000", "x"), t0s)
    assert [x["roll"] for x in fp3["rolls"] if x["out"]] == ["R08", "R09", "R10", "R11"]
    assert fp1["n_out"] <= 1
    s = SM.shapes(base, [2])
    assert s["P_ep"][2] is not None and len(s["P_ep"][2]) == 40 and all(s["P_ep"][k] is None for k in range(8) if k != 2)
    assert len(s["band"]) == 2 and s["band"][0][2] is not None
    assert SM.shapes(base, None, band=False).get("band") is None
    assert SM.shapes(group([roll("Z", [bar(f"ZB{k:02d}", SHAPE) for k in range(6)])])) is None  # (no common shape)


def test_chart_and_shapes_answers_read_the_kept_base_only(kept):  # noqa: F811
    v0 = partsbase.version()
    assert main.eqview_similar_chart("EQ1", "M1")["state"] == "missing" and partsbase.version() == v0
    assert main.eqview_similar_shapes("EQ1", "M1")["state"] == "missing"
    main._base_make("EQ1", "M1")
    c = main.eqview_similar_chart("EQ1", "M1")
    assert c["state"] == "ready" and [x["roll"] for x in c["rolls"]] == ["R0", "R1", "R2", "R3"]
    assert c["rolls"][0]["t0"] == "2026-11-01T00" and c["few"] and c["limit"] is None  # (four rolls — no limit)
    s = main.eqview_similar_shapes("EQ1", "M1", others="EQ2|M9")
    assert s["state"] == "ready" and len(s["me"]["P_ep"]) == 8 and s["others"] == [] and s["missing"] == [{"eq": "EQ2", "model": "M9"}]


def test_one_roll_is_few_not_flat_and_flat_only_when_the_rolls_equal_the_shape():
    # (S8-21 ⑤-a: one roll IS its group's common shape — distance 0 — 'few' with the count, not 'flat')
    base, t0s = series([SHAPE], n_bars=24)
    c = SM.chart(base, [], None, t0s)
    assert base.get("P_ep") is not None and len(c["rolls"]) == 1
    assert c["why"] == "few" and c["n_shaped"] == 1 and c["few"] and c["limit"] is None and c["mid"] is None
    flat, t0f = series([SHAPE] * 3, n_bars=8, noise=0.0)
    f = SM.chart(flat, [], None, t0f)
    assert f["why"] == "flat" and len(f["rolls"]) == 3
    assert SM.chart(series([SHAPE] * 2, n_bars=12)[0], [], None)["why"] == "few_rolls"  # (two rolls: drawn, no limit)


def test_likeness_of_a_flat_form_is_none_not_zero():
    # (S8-21 ⑤-b (3): a flat shape (zero variance about each signal's mean) — r cannot be told: None, shown '—')
    a = SHAPE.reshape(-1)
    flat = np.repeat(np.arange(8.0)[:, None], SHAPE.shape[1], axis=1).reshape(-1)  # (an offset per signal — no form)
    assert SM.likeness(a, flat) is None and SM.likeness(flat, a) is None and SM.likeness(flat, flat) is None
    assert SM.size_ratio(flat, a) is None and SM.size_ratio(a, flat) == 0.0
    assert abs(SM.likeness(a, 2 * a) - 1.0) < 1e-9
