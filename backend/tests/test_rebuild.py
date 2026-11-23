"""v0.7 2판 S4-24 — opening a dataset that must be made again for this version is a job with progress: the open answers
at once (ready, or the rebuild job — stages · n of N · the time left); [기다리지 않기] (the last place leaves) does not
stop it and it cannot be stopped; it takes no turn of the 2판 limit; when it is done the tree is read with this
version's values (the engine key of now); an old frame asking meanwhile gets its answer when that work is done."""
from __future__ import annotations

import json
import multiprocessing
import threading
import time

import pytest
from fastapi.testclient import TestClient

from app import compjobs, rebuild, summary
from app.main import app
from app.store import Settings, store

from conftest import DatasetClient


@pytest.fixture(scope="module")
def client(synth, tmp_path_factory):
    store.settings = Settings(raw_dir=synth["raw"], meta_dir=synth["meta"], datasets_dir=tmp_path_factory.mktemp("datasets"),
                              incoming_dir=tmp_path_factory.mktemp("incoming"))
    store.data = None
    with TestClient(app) as c:
        yield DatasetClient(c)


def make_stale(ds: str) -> None:
    """As after a new version: the dataset's engine key is another one (and it is not in memory)."""
    p = store.registry.path(ds) / "dataset.json"
    info = json.loads(p.read_text(encoding="utf-8"))
    info["cache_key"] = "an-older-engine"
    p.write_text(json.dumps(info), encoding="utf-8")
    store.drop(ds)
    if store.data is not None and store.data.info.get("id") == ds:
        store.data = None


def watch(client, job_id: str, place: str, s: float = 600) -> tuple[list[dict], dict]:
    """Ask the job (as a place) until it ends — every answer seen."""
    seen, t0 = [], time.time()
    while time.time() - t0 < s:
        j = client.get(f"/q/jobs/{job_id}", params={"waiter": place}).json()
        seen.append(j)
        if j["status"] not in ("running", "queued"):
            return seen, j
        time.sleep(0.2)
    raise AssertionError("the rebuild did not end")


def test_a_ready_dataset_opens_at_once(client):
    ds = client.get("/datasets").json()[0]["id"]
    client.get(f"/explorer?dataset={ds}")
    t = time.perf_counter()
    assert client.get(f"/q/roots/{ds}/open", params={"waiter": "p1"}).json() == {"state": "ready"}
    assert time.perf_counter() - t < 1.0
    assert client.get("/q/roots/nosuch/open", params={"waiter": "p1"}).status_code == 404


def test_a_stale_dataset_is_a_job_with_progress_then_this_versions_tree(client):
    ds = client.get("/datasets").json()[0]["id"]
    before = client.get(f"/explorer?dataset={ds}").json()
    make_stale(ds)
    kids_before = {c.pid for c in multiprocessing.active_children()}
    t = time.perf_counter()
    r = client.get(f"/q/roots/{ds}/open", params={"waiter": "pA"}).json()
    assert time.perf_counter() - t < 1.0, "the open answers at once"
    assert r["state"] == "rebuilding" and r["job"]["kind"] == "rebuild" and r["job"]["root"] == ds and r["job"]["steady"]
    again = client.get(f"/q/roots/{ds}/open", params={"waiter": "pB"}).json()
    assert again["job"]["id"] == r["job"]["id"] and again["job"]["waiters"] == 2, "one job — a second place attaches"
    seen, end = watch(client, r["job"]["id"], "pA")
    assert end["status"] == "done", end
    stages = [s["stage"] for s in seen]
    assert "지수 계산" in stages, stages
    calc = [s for s in seen if s["stage"] == "지수 계산"]
    assert any(s["total"] > 0 and 0 < s["n"] <= s["total"] for s in calc), calc[-3:]
    assert any(s["etaS"] is not None for s in seen), "the time left is said"
    # this version's values: the key of now on disk, the same tree as before
    info = json.loads((store.registry.path(ds) / "dataset.json").read_text(encoding="utf-8"))
    assert info["cache_key"] != "an-older-engine"
    assert client.get(f"/q/roots/{ds}/open", params={"waiter": "pA"}).json() == {"state": "ready"}
    assert client.get(f"/explorer?dataset={ds}").json() == before
    assert summary.read_progress(store.registry.path(ds)) is None, "the progress file is gone"
    # the worker leaves when it is done — with the engine's pools it kept (else it and its four processes stay idle and
    # the server's exit waits for them: before the fix every run of this file hung at its exit)
    t0 = time.time()
    while time.time() - t0 < 15 and {c.pid for c in multiprocessing.active_children()} - kids_before:
        time.sleep(0.2)
    assert not {c.pid for c in multiprocessing.active_children()} - kids_before, "the preparation's worker is gone"


def test_nobody_waiting_and_stop_do_not_stop_it_and_it_takes_no_turn(client):
    ds = client.get("/datasets").json()[0]["id"]
    make_stale(ds)
    j = client.get(f"/q/roots/{ds}/open", params={"waiter": "pA"}).json()["job"]
    client.post(f"/q/jobs/{j['id']}/leave", params={"waiter": "pA"})  # [기다리지 않기] — the last place
    assert client.post(f"/q/jobs/{j['id']}/stop").status_code == 409
    time.sleep(0.5)
    assert compjobs.get(j["id"]).status == "running", "it goes on"
    assert compjobs.get(j["id"]).why is None and not compjobs.get(j["id"]).cancel_ev.is_set(), "not let go (no 'left')"
    # a 2판 job asked meanwhile runs (the rebuild takes no turn of LIMIT)
    gates = []
    for i in range(compjobs.LIMIT):
        g = threading.Event()
        gates.append(g)
        x = compjobs.start("test", f"turn-{i}-{time.time()}", [("a", "하나")], lambda job, g=g: g.wait(10), place=f"q{i}")
        assert x.status == "running", "not queued behind the rebuild"
    for g in gates:
        g.set()
    rebuild.wait_done(ds)
    assert compjobs.get(j["id"]).status == "done"


def test_an_old_frame_asking_meanwhile_gets_its_answer_when_the_work_is_done(client):
    ds = client.get("/datasets").json()[0]["id"]
    make_stale(ds)
    calls = []
    j = client.get(f"/q/roots/{ds}/open", params={"waiter": "pA"}).json()["job"]
    t = threading.Thread(target=lambda: calls.append(client.get(f"/explorer?dataset={ds}").status_code))
    t.start()
    t.join(600)
    _, end = watch(client, j["id"], "pA")
    assert calls == [200] and end["status"] == "done"
    info = json.loads((store.registry.path(ds) / "dataset.json").read_text(encoding="utf-8"))
    assert info["cache_key"] != "an-older-engine"
