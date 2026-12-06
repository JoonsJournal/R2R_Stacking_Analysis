"""U-175 (검토 S7-85c §4) — the cause ledger: one cause answer → the equipment's entry (verdict · leading side · the
families' keys · model · rolls · condition · when) · kept over a restart (a file) · dropped when the data set's stamp
changes · the same entry again is not written (the maps are not asked again for nothing) · a new one moves the version
the map's settings stamp carries (the map asks again while it is shown)."""
from __future__ import annotations

import json

from app import causeledger as led

RES = {"verdict": "설비 쪽 — 자리 잡기", "families": [
    {"key": "settle", "sides": {"equip": {"p": 0.71, "pct": "71 %"}, "roll": {"p": 0.2, "pct": "20 %"}}},
    {"key": "cam_step", "sides": {"camera": {"p": 0.9, "pct": "90 %"}}}]}


def test_summary_takes_the_first_familys_leading_side_and_all_keys():
    e = led.summary(RES, "M1", ["R1", "R2"], True)
    assert e["verdict"] == RES["verdict"] and e["side"] == "equip" and e["pct"] == "71 %"
    assert e["keys"] == ["settle", "cam_step"] and e["product"] == "M1" and e["rolls"] == ["R1", "R2"] and e["excluded"] is True
    none = led.summary({"verdict": "찾은 것 없음", "families": []}, "M1", ["R1"], False)
    assert none["side"] is None and none["keys"] == []


def test_write_read_same_again_new_stamp(tmp_path):
    v0 = led.version()
    e = led.summary(RES, "M1", ["R1", "R2"], False)
    assert led.write(tmp_path, "S1", "EQ01", e) is True and led.version() == v0 + 1
    assert led.read(tmp_path, "S1")["EQ01"]["keys"] == ["settle", "cam_step"]
    again = {**e, "at": "2099-01-01T00:00:00"}
    assert led.write(tmp_path, "S1", "EQ01", again) is False and led.version() == v0 + 1  # (the same words — not again)
    other = led.summary({**RES, "verdict": "롤 쪽"}, "M1", ["R1", "R2"], False)
    assert led.write(tmp_path, "S1", "EQ01", other) is True and led.version() == v0 + 2
    on_disk = json.loads((tmp_path / led.FILE).read_text(encoding="utf-8"))  # (a restart reads the file)
    assert on_disk["stamp"] == "S1" and on_disk["eqs"]["EQ01"]["verdict"] == "롤 쪽"
    assert led.read(tmp_path, "S2") == {}  # (the data set changed — dropped)
    led.write(tmp_path, "S2", "EQ02", e)
    assert set(led.read(tmp_path, "S2")) == {"EQ02"}  # (a new stamp starts a new ledger)
    assert led.read(None, "S2") == {} and led.write(None, "S2", "EQ02", e) is False


def test_the_maps_settings_stamp_moves_with_it(tmp_path):
    from app import main
    before = main._set_stamps()["eqview.map"]
    led.write(tmp_path, "S9", "EQ09", led.summary(RES, "M1", ["R9"], False))
    after = main._set_stamps()["eqview.map"]
    assert before != after and after.endswith(f"|{led.version()}")


def test_per_model_entries_beside_the_equipments_and_an_older_file(tmp_path):
    # (검토 S7-126 · 7-나 걸음 2: the latest per equipment × model, added beside — the equipment's latest as it was)
    import json
    from app import causeledger as cl
    e1 = {"verdict": "사행 문제", "product": "M1", "keys": ["sway"], "at": "t1"}
    e2 = {"verdict": "자리 잡기", "product": "M2", "keys": ["settle"], "at": "t2"}
    assert cl.write(tmp_path, "s1", "EQ1", e1) and cl.write(tmp_path, "s1", "EQ1", e2)
    assert cl.read(tmp_path, "s1")["EQ1"]["product"] == "M2"  # (the equipment's latest — as before)
    ms = cl.read_models(tmp_path, "s1")
    assert ms["EQ1|M1"]["verdict"] == "사행 문제" and ms["EQ1|M2"]["verdict"] == "자리 잡기"
    assert not cl.write(tmp_path, "s1", "EQ1", dict(e2, at="t3"))  # (the same again: not written)
    (tmp_path / cl.FILE).write_text(json.dumps({"stamp": "s1", "eqs": {"EQ1": e1}}), encoding="utf-8")  # (an older file)
    assert cl.read_models(tmp_path, "s1") == {} and cl.read(tmp_path, "s1")["EQ1"]["product"] == "M1"
