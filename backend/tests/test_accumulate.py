"""PLAN O6 자동 누적: the setting is checked (time, site and dataset to turn it on); off by default; the period runs
from the last success's end (else the set time − 24 h) to now − LAG, at most max_days back; a round is skipped while
a user load is queued; the submitted job's end becomes the last success (and the next period's start) or the error;
on the test SQL Server a round adds the next hours to the dataset like ① [추가]."""

from __future__ import annotations

import json
import time
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest

from app import accumulate as acc
from app.store import Settings, store
from dbtest import needs_db
from test_cancel_db import BASE, MORE, _wait, client  # noqa: F401 — the same server and sites.yaml


@pytest.fixture()
def where(tmp_path, monkeypatch):
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path / "cfg"))
    old = store.settings
    store.settings = Settings(raw_dir=tmp_path / "raw", meta_dir=old.meta_dir, datasets_dir=tmp_path / "data" / "datasets",
                              incoming_dir=tmp_path / "inc")
    yield tmp_path
    store.settings = old


def test_off_by_default_and_the_setting_is_checked(where):
    a = acc.Accumulator()
    assert acc.config()["enabled"] is False and a.public()["next"] is None
    with pytest.raises(ValueError, match="시:분"):
        acc.set_config({"at": "25:00"})
    with pytest.raises(ValueError, match="사이트와 데이터셋"):
        acc.set_config({"enabled": True, "site": "b"})
    v = acc.set_config({"enabled": False, "site": "b", "dataset": "d1", "at": "7:5", "equips": [" EQ01 ", ""], "max_days": 99})
    assert v["at"] == "07:05" and v["equips"] == ["EQ01"] and v["max_days"] == 14
    assert json.loads((where / "cfg" / "accumulate.json").read_text(encoding="utf-8"))["at"] == "07:05"


def test_the_period_and_a_round(where, monkeypatch):
    acc.set_config({"enabled": True, "site": "b", "dataset": "d1", "at": "07:30", "max_days": 2})
    a = acc.Accumulator()
    now = datetime(2026, 11, 14, 7, 31)
    s, e = a.window(acc.config(), now)
    assert s == datetime(2026, 11, 13, 7, 30) and e < now and now - e <= timedelta(minutes=40)  # LAG, whole slices
    sent = []
    fake = SimpleNamespace(queue=["busy"], jobs={},
                           create=lambda uploads, **kw: sent.append(kw) or SimpleNamespace(id="j1", **kw),
                           start=lambda job: None)
    import app.jobs as jobmod
    monkeypatch.setattr(jobmod, "jobs", fake)
    monkeypatch.setattr(jobmod, "merge_problems", lambda ds, site: ({}, []))
    st = a.run_once(now)
    assert "사용자 로드 중" in st["last_result"] and not sent and "last_day" not in st  # tried again on the next tick
    fake.queue.clear()
    st = a.run_once(now)
    assert st["job"] == "j1" and st["last_day"] == "2026-11-14" and sent[0]["dataset_id"] == "d1" and sent[0]["force_new"] is False
    assert sent[0]["db"]["filter"]["from"].startswith("2026-11-13T07:30") and sent[0]["db"]["auto"] == "accumulate"
    fake.jobs["j1"] = SimpleNamespace(status="done", error=None)
    st = a.follow()
    assert st["job_status"] == "done" and st["last_ok"] and st["last_to"] == st["job_to"]
    s2, _ = a.window(acc.config(), now + timedelta(days=1))
    assert s2.isoformat() == st["last_to"]  # the next day starts where this one ended
    fake.jobs["j2"] = SimpleNamespace(status="failed", error="DB 연결 끊김")
    a._set(job="j2", job_status="running")
    st = a.follow()
    assert st["job_status"] == "failed" and st["error"] == "DB 연결 끊김" and st["last_to"] == s2.isoformat()  # not moved
    monkeypatch.setattr(jobmod, "merge_problems", lambda ds, site: (None, ["다른 사이트의 데이터셋"]))
    a._set(job_status="failed", last_day=None)
    st = a.run_once(now)
    assert st["last_result"] == "추가할 수 없음" and "다른 사이트" in st["error"]


@needs_db
def test_a_round_adds_to_the_dataset_on_the_test_server(client):  # noqa: F811
    """A round on the real loader: the base hour loaded, the setting on, the last success at 09:00 → the round loads
    09:00 ~ now − LAG into the same dataset (more bars), and its end becomes the last success."""
    c, drv = client
    if drv != "pymssql":
        pytest.skip("one driver is enough")
    base = _wait(c, f"/load/{c.post('/sites/test/load', json={**BASE, 'new_dataset': True}).json()['job_id']}")
    assert base["status"] == "done"
    ds = store.default_id
    bars0 = sum(e["n_bars"] for e in c.get(f"/equipments?dataset={ds}").json())
    try:
        r = c.put("/accumulate", json={"enabled": True, "site": "test", "dataset": ds, "at": "00:00"}).json()
        assert r["config"]["enabled"] and r["next"]
        acc.accumulator._set(last_to=MORE["from"], job=None, job_status=None, last_day=None)
        acc.accumulator.run_once(datetime.fromisoformat(MORE["to"]) + acc.cache.LAG + timedelta(minutes=1))
        st = acc.accumulator.state()
        done = _wait(c, f"/load/{st['job']}")
        assert done["status"] == "done", done.get("error")
        st = acc.accumulator.follow() or acc.accumulator.state()
        assert st["job_status"] == "done" and st["last_to"] == st["job_to"]
        assert sum(e["n_bars"] for e in c.get(f"/equipments?dataset={ds}").json()) > bars0
    finally:
        c.put("/accumulate", json={"enabled": False})
