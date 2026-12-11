"""U-201 ② (검토 S7-163a): a load ended → the phenomena labels of the new · changed rolls in the background (and the older
roll files) — once per load · only when the setting allows (calc.precompute_phenom, on at first) · not when the user
stopped it (held) · not while one runs. The setting's check: a true / false only."""

import time
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import display_settings
from app import jobs as jobmod
from app import main as M
from app.eqview import job as l1
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from stacker_fixtures import fname, stacker_csv

T0 = datetime(2026, 10, 23, 8, 0, 0)


def _csv(bar, equip="EQA"):
    start = T0 + timedelta(minutes=10 * bar)
    return fname(equip=equip, product="P1", ts=start, bar=bar), stacker_csv(runs=(60,), start=start, seed=bar, dt_s=6)


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw_empty"), meta_dir=store.settings.meta_dir.__class__(__file__).parents[2] / "data" / "meta",
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    store.data = None
    with TestClient(app) as c:
        yield DatasetClient(c)


def _load(client, files, **form):
    r = client.post("/load", files=[("files", (n, b, "application/octet-stream")) for n, b in files], data=form)
    assert r.status_code == 200, r.text
    jid, t = r.json()["job_id"], time.time()
    while time.time() - t < 60:
        s = client.get(f"/load/{jid}").json()
        if s["status"] in ("done", "failed", "cancelled"):
            return s
        time.sleep(0.05)
    raise TimeoutError


def test_a_load_calls_the_hook_once_with_its_data_set(client, monkeypatch):
    got = []
    monkeypatch.setattr(jobmod, "ON_LOADED", got.append)
    s = _load(client, [_csv(1), _csv(2)])
    assert s["status"] == "done", s.get("error")
    assert got == [store.data.info["id"]]


def test_the_hook_starts_the_labels_and_the_setting_stops_it(client, monkeypatch):
    starts = []
    monkeypatch.setattr(l1, "_start", lambda *a, **k: starts.append(k.get("remake")) or {"state": "running"})
    monkeypatch.setattr(l1, "_job", lambda: None)
    have = client.get("/datasets").json()  # (its own data when run alone — it leaned on the test above: a selection without it failed, 12/11)
    if not have:
        monkeypatch.setattr(jobmod, "ON_LOADED", lambda _ds: None)
        assert _load(client, [_csv(1)])["status"] == "done"
        have = client.get("/datasets").json()
    ds = have[0]["id"]
    M._after_load(ds)
    assert starts == [True]  # (remake: the older version's roll files too — ③-4)
    monkeypatch.setattr(display_settings, "display", lambda: {"calc": {"precompute_phenom": False}})
    M._after_load(ds)
    assert starts == [True]  # (off: not started)
    monkeypatch.undo()


def test_not_when_held_or_running(monkeypatch):
    starts = []
    monkeypatch.setattr(l1, "_start", lambda *a, **k: starts.append(1) or {})
    monkeypatch.setattr(l1, "ds_id", lambda: "D")
    monkeypatch.setattr(l1, "_hold", {"D"})
    monkeypatch.setattr(l1, "_job", lambda: None)
    assert l1.after_load(None, None, None) is None
    monkeypatch.setattr(l1, "_hold", set())
    monkeypatch.setattr(l1, "_job", lambda: type("J", (), {"status": "running"})())
    assert l1.after_load(None, None, None) is None
    monkeypatch.setattr(l1, "_job", lambda: None)
    l1.after_load(None, None, None)
    assert starts == [1]


def test_the_setting_is_an_on_off():
    assert display_settings.validate({"calc": {"precompute_phenom": False}}) == []
    assert display_settings.validate({"calc": {"precompute_phenom": 0}})
    assert display_settings.validate({"calc": {"other": True}})
    assert display_settings.base()["calc"]["precompute_phenom"] is True


def test_only_stale_families_are_asked_first_not_started(monkeypatch):
    """U-201 ③-3: nothing new — only families made stale by the settings or a version → 'stale': a window's question and the
    end of a load do not start it ([지금] does — /eqview/phenom/start)."""
    starts = []
    monkeypatch.setattr(l1, "_start", lambda *a, **k: starts.append(1) or {})
    monkeypatch.setattr(l1, "ds_id", lambda: "D")
    monkeypatch.setattr(l1, "_hold", set())
    monkeypatch.setattr(l1, "_job", lambda: None)
    monkeypatch.setattr(l1, "status", lambda: {"state": "stale", "stale": 12})
    assert l1.after_load(None, None, None) is None
    assert l1.ensure(None, None, None)["state"] == "stale"
    assert starts == []
    l1.start(None, None, None)
    assert starts == [1]
