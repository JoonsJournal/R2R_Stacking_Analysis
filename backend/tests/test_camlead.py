"""카메라별 구간의 롤·설비 활용 (FLOW_TRACE 연결 1): the camera that moves first in a bar, the run chart's overlay and
the equipment's "먼저 움직이는 카메라" (file fixture: the endpoints answer; the rule on given segments)."""

from __future__ import annotations

import pytest

from app import camlead


def _seg(cam, k0, cls="up"):
    return {"cam": cam, "axis": "dx", "k_start": k0, "k_end": k0 + 30, "class": cls, "slope_um_per_100": 1.0}


@pytest.mark.parametrize("segs, lead", [
    ([_seg("FP1", 1, "flat"), _seg("FP1", 40), _seg("FP2", 1, "flat"), _seg("FP2", 60)], "FP1"),  # 20 layers ahead
    ([_seg("FP1", 40), _seg("FP2", 42)], None),  # within LEAD_LAYERS: together
    ([_seg("FP1", 1, "flat"), _seg("FP2", 1, "flat")], None),  # nobody moved
    ([_seg("FP3", 80), _seg("FP1", 1, "flat"), {"cam": "FP1", "axis": "dy", "event": "step", "layer": 50, "size": 2.0}], "FP1"),  # an event counts
    ([_seg("FP1", 40, "weak_up"), _seg("FP2", 60)], "FP2"),  # a weak segment is not a movement
])
def test_the_first_camera(monkeypatch, segs, lead):
    monkeypatch.setattr(camlead, "_cam_segments", lambda uid, key: segs)
    assert camlead.bar_lead("u", "k")["lead"] == lead


def test_endpoints_answer(client_fx):
    c, ds = client_fx
    r = c.get(f"/equipments/EQA/cam-lead?dataset={ds}").json()
    assert r["n_bars"] > 0 and r["few"] is True and {x["cam"] for x in r["cams"]} >= {"FP1", "FP2", "FP3", "FP4"}
    rolls = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"][0]["roll_id"]
    o = c.get(f"/equipments/EQA/fp-run-cams?rolls={rolls}&dataset={ds}").json()
    assert o["bars"] and all(set(v) == {"segments", "events"} for v in o["bars"].values())
    assert c.get(f"/equipments/NOPE/cam-lead?dataset={ds}").status_code == 404


@pytest.fixture(scope="module")
def client_fx(tmp_path_factory):
    from test_decisive import client as fx
    yield from fx.__wrapped__(tmp_path_factory)


def test_a_bar_without_layer_rows_has_no_segments(monkeypatch):
    """RC7 묶음 7 B19 (T-5): an equipment whose layer table is empty (no columns at all) — no camera segments, not a
    KeyError that made ③'s bar-results answer 500 (롤 경향 · 층 히트맵 · 품질 사슬 on few-layer rolls)."""
    import pandas as pd

    from app import store as st

    class V:
        def rows(self, uid, name):
            return pd.DataFrame()
    monkeypatch.setattr(type(st.store), "view", property(lambda self: V()))
    assert st._cam_segments.__wrapped__("EDGE|P|t|Bar1|S1", "k-b19") == []
