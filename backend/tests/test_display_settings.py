"""PLAN O8 · D3: the display table edited on screen — overrides in the config folder, checked (numbers, caution vs
warning, sample levels), every change in the history with old → new, undo to before a change or to the built-in
values; the comparison / quality weights / GET /settings use them at once; the floors tool reads, never writes."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app import compare as appcmp
from app import display_settings as ds
from app import quality
from app.main import app


@pytest.fixture()
def cfg(tmp_path, monkeypatch):
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    return tmp_path


def test_save_check_history_and_undo(cfg):
    key = next(iter(ds.base()["metrics"]))
    m0 = ds.base()["metrics"][key]
    with TestClient(app) as c:
        bad = c.put("/settings/display", json={"overrides": {"metrics": {key: {"caution": "x"}}}})
        assert bad.status_code == 422 and "숫자가 아님" in bad.json()["detail"]
        assert c.put("/settings/display", json={"overrides": {"labels": {"t_min": 1}}}).status_code == 422  # engine floors: no
        assert c.put("/settings/display", json={"overrides": "x"}).status_code == 422  # (RC7 묶음 7: a wrong shape, not 500)
        assert c.put("/settings/display", json={"overrides": {"interaction": 3}}).status_code == 422
        r = c.put("/settings/display", json={"overrides": {"quality_weights": {"B": 60}, "compare_levels": {"judge_min_bars": 40}}}).json()
        assert {x["path"]: (x["old"], x["new"]) for x in r["changes"]} == {"quality_weights.B": (75, 60), "compare_levels.judge_min_bars": (50, 40)}
        assert quality.weights()["B"] == 60 and appcmp.levels()["judge_min_bars"] == 40
        assert c.get("/settings").json()["metrics"][key] == m0  # untouched entries stay
        h = c.get("/settings/display").json()["history"]
        assert h[0]["changes"][0]["path"] in ("compare_levels.judge_min_bars", "quality_weights.B")
        c.put("/settings/display", json={"overrides": {"quality_weights": {"B": 60}, "compare_levels": {"judge_min_bars": 40, "show_min_bars": 45}}})
        assert c.put("/settings/display", json={"overrides": {"compare_levels": {"show_min_bars": 60}}}).status_code == 422  # show > judge
        last = c.get("/settings/display").json()["history"][0]["at"]
        u = c.post("/settings/display/revert", json={"at": last}).json()
        assert u["display"]["compare_levels"].get("show_min_bars") == ds.base()["compare_levels"]["show_min_bars"]
        z = c.post("/settings/display/revert", json={"at": None}).json()
        assert z["display"]["quality_weights"]["B"] == 75 and ds.overrides() == {}


def test_floors_tool_reads_only(cfg):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    import tempfile
    from pathlib import Path
    gen = fx.__wrapped__(type("F", (), {"mktemp": staticmethod(lambda n: Path(tempfile.mkdtemp(prefix=n)))})())
    c, dsid = next(gen)
    try:
        from barshape import indices
        before = dict(indices.thresholds()["labels"])
        r = c.get(f"/settings/floors?dataset={dsid}").json()
        keys = {f["key"] for f in r["floors"]}
        assert {"tilt_um_per_100", "bow_um"} <= keys and all(f["n"] > 0 for f in r["floors"]) and "바꾸지 않습니다" in r["note"]
        t = next(f for f in r["floors"] if f["key"] == "tilt_um_per_100")
        assert t["floor"] == before["tilt_um_per_100"] and 0 <= t["over"] <= 1 and t["p50"] <= t["p90"] <= t["p95"]
        assert indices.thresholds()["labels"] == before
    finally:
        gen.close()
