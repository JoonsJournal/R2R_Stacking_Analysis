"""v0.7 2판 4단계 차례 3 — the server adapter (docs/v070/arch/ARCH_04 6.5 · 6.6 · 6.7): a 2판 place's job runs while fewer
than LIMIT run, else queues first come first (`ahead`); the old frames' jobs run at once as in rc8 and count (S4-18); places attach by asking; [취소] = leave (the job stops only when nobody waits);
stop for everyone; a job nobody waits for gives way only while others queue; a silent place is let go; the old frames'
jobs keep their shape ("running" while queued) and are not stopped by these rules; every list and answer carries the
stamps (data · settings · boot)."""
from __future__ import annotations

import threading
import time

import pytest
from fastapi.testclient import TestClient

from app import compjobs
from app.main import app
from app.store import Settings, store

from conftest import DatasetClient


@pytest.fixture(autouse=True)
def _quiet_jobs():
    """Each test from no running job (the jobs of other tests are let go) and the rules' times as they were."""
    for j in list(compjobs._jobs.values()):
        if j.status in ("running", "queued"):
            j.cancel_ev.set()
    for j in list(compjobs._jobs.values()):
        compjobs.wait(j, 5)
    yield
    for j in list(compjobs._jobs.values()):
        if j.status in ("running", "queued"):
            j.cancel_ev.set()


def gated(stages: int = 1):
    """A job that runs until its gate opens (steps between — where a cancel or giving way lands)."""
    gate = threading.Event()

    def work(job):
        job.enter("a", stages)
        while not gate.is_set():
            time.sleep(0.01)
            job.check()
        job.step(stages)
    return gate, work


def until(cond, s: float = 5.0) -> bool:
    t0 = time.time()
    while time.time() - t0 < s:
        if cond():
            return True
        time.sleep(0.01)
    return False


def test_at_most_limit_at_once_the_rest_queue_first_come_first():
    gates, jobs = [], []
    for i in range(4):
        g, w = gated()
        gates.append(g)
        jobs.append(compjobs.start("test", f"q-{i}-{time.time()}", [("a", "하나")], w, place=f"p{i}"))
    assert until(lambda: sum(j.status == "running" for j in jobs) == 2)
    assert [j.status for j in jobs] == ["running", "running", "queued", "queued"]
    assert [compjobs.ahead(j) for j in jobs[2:]] == [0, 1]
    # the old frames' shape: a queued job still says running (their screens poll while it does) — and where it is
    old = jobs[2].snapshot()
    assert old["status"] == "running" and old["queued"] is True and old["ahead"] == 0
    assert jobs[2].public()["status"] == "queued" and jobs[2].public()["ahead"] == 0
    gates[0].set()
    assert until(lambda: jobs[2].status == "running")
    assert jobs[3].status == "queued" and compjobs.ahead(jobs[3]) == 0  # (first come first: 2 before 3)
    for g in gates:
        g.set()
    assert until(lambda: all(j.status == "done" for j in jobs))


def test_the_same_question_from_two_places_is_one_job():
    g, w = gated()
    key = f"same-{time.time()}"
    a = compjobs.start("test", key, [("a", "하나")], w)
    b = compjobs.start("test", key, [("a", "하나")], w)
    compjobs.attach(a, "p1")
    compjobs.attach(b, "p2")
    assert a is b and a.public()["waiters"] == 2
    g.set()


def test_leave_stops_only_when_nobody_waits():
    g, w = gated()
    j = compjobs.start("test", f"leave-{time.time()}", [("a", "하나")], w)
    compjobs.attach(j, "p1")
    compjobs.attach(j, "p2")
    compjobs.leave(j.id, "p1")
    time.sleep(0.1)
    assert j.status == "running" and j.public()["waiters"] == 1  # (another place still waits)
    compjobs.leave(j.id, "p2")
    assert until(lambda: j.status == "cancelled") and j.why == "left"


def test_stop_is_for_everyone():
    g, w = gated()
    j = compjobs.start("test", f"stop-{time.time()}", [("a", "하나")], w)
    compjobs.attach(j, "p1")
    compjobs.attach(j, "p2")
    compjobs.stop(j.id)
    assert until(lambda: j.status == "cancelled") and j.why == "stopped"


def test_a_job_nobody_waits_for_gives_way_only_while_others_queue(monkeypatch):
    monkeypatch.setattr(compjobs, "YIELD_S", 0.2)
    monkeypatch.setattr(compjobs, "WAITER_TTL", 0.1)  # (its place goes silent)
    g1, w1 = gated()
    alone = compjobs.start("test", f"alone-{time.time()}", [("a", "하나")], w1)
    compjobs.attach(alone, "p1")
    time.sleep(0.6)
    assert alone.status == "running"  # nobody queues: it runs to its end (현장 A2)
    g2, w2 = gated()
    other = compjobs.start("test", f"other-{time.time()}", [("a", "하나")], w2, place="p2")
    g3, w3 = gated()
    queued = compjobs.start("test", f"queued-{time.time()}", [("a", "하나")], w3, place="p3")
    assert queued.status == "queued"
    assert until(lambda: alone.status == "cancelled") and alone.why == "yielded"
    assert until(lambda: queued.status == "running")  # (its place went to the one waiting)
    for g in (g1, g2, g3):
        g.set()
    del other


def test_the_old_frames_jobs_run_at_once_as_in_rc8_and_count(monkeypatch):
    """S4-18: no queue for the old frames' jobs (rc8 had none) — three at once all run; they are counted, so a 2판 job
    after them queues; they never give way (no place)."""
    monkeypatch.setattr(compjobs, "YIELD_S", 0.05)
    gates, old = [], []
    for i in range(3):
        g, w = gated()
        gates.append(g)
        old.append(compjobs.start("test", f"old-{i}-{time.time()}", [("a", "하나")], w))
    assert until(lambda: all(j.status == "running" for j in old))
    g, w = gated()
    gates.append(g)
    new = compjobs.start("test", f"new-{time.time()}", [("a", "하나")], w, place="p1")
    assert new.status == "queued" and compjobs.ahead(new) == 0
    time.sleep(0.3)
    assert all(j.status == "running" for j in old)  # (never give way)
    assert all(j.snapshot()["queued"] is False for j in old)
    gates[0].set()
    gates[1].set()
    assert until(lambda: new.status == "running")
    for g in gates:
        g.set()


def test_the_limit_comes_from_the_settings_file():
    import json
    from pathlib import Path
    s = json.loads((Path(compjobs.__file__).parent / "jobs.json").read_text(encoding="utf-8"))
    assert (compjobs.LIMIT, compjobs.YIELD_S, compjobs.WAITER_TTL) == (s["limit"], s["yield_s"], s["waiter_ttl_s"])


def test_a_silent_place_is_let_go(monkeypatch):
    monkeypatch.setattr(compjobs, "WAITER_TTL", 0.1)
    g, w = gated()
    j = compjobs.start("test", f"ttl-{time.time()}", [("a", "하나")], w)
    compjobs.attach(j, "p1")
    assert compjobs.live(j) == 1
    time.sleep(0.2)
    assert compjobs.live(j) == 0
    g.set()


def test_a_queued_job_cancelled_leaves_the_queue():
    gates = []
    for i in range(2):
        g, w = gated()
        gates.append(g)
        compjobs.start("test", f"full-{i}-{time.time()}", [("a", "하나")], w)
    g3, w3 = gated()
    q = compjobs.start("test", f"qc-{time.time()}", [("a", "하나")], w3, place="p1")
    assert q.status == "queued"
    compjobs.leave(q.id, "p1")
    assert until(lambda: q.status == "cancelled") and q.id not in compjobs._queue
    for g in gates:
        g.set()


# ── the endpoints ──

@pytest.fixture(scope="module")
def client(synth, tmp_path_factory):
    store.settings = Settings(raw_dir=synth["raw"], meta_dir=synth["meta"], datasets_dir=tmp_path_factory.mktemp("datasets"),
                              incoming_dir=tmp_path_factory.mktemp("incoming"))
    store.data = None
    with TestClient(app) as c:
        yield DatasetClient(c)


def test_the_list_carries_every_job_and_the_stamps(client):
    ds = client.get("/datasets").json()
    assert ds, "a dataset to read"
    g, w = gated()
    j = compjobs.start("test", f"api-{time.time()}", [("a", "하나")], w, root=ds[0]["id"])
    r = client.get("/q/jobs").json()
    mine = next(x for x in r["jobs"] if x["id"] == j.id)
    assert mine["status"] == "running" and mine["root"] == ds[0]["id"] and mine["stage"] == "하나"
    assert set(r["stamp"]) >= {"data", "set", "boot"} and r["stamp"]["data"].get(ds[0]["id"])
    assert set(r["stamp"]["set"]) >= {"rolltrend", "diagnosis", "cause"}
    g.set()


def test_asking_a_job_attaches_leave_and_stop(client):
    g, w = gated()
    j = compjobs.start("test", f"api2-{time.time()}", [("a", "하나")], w)
    assert client.get(f"/q/jobs/{j.id}", params={"waiter": "pA"}).json()["waiters"] == 1
    assert client.get(f"/q/jobs/{j.id}", params={"waiter": "pB"}).json()["waiters"] == 2
    assert client.post(f"/q/jobs/{j.id}/leave", params={"waiter": "pA"}).json()["status"] == "running"
    client.post(f"/q/jobs/{j.id}/stop")
    assert until(lambda: j.status == "cancelled")
    assert client.get(f"/q/jobs/{j.id}", params={"waiter": "pB"}).json()["why"] == "stopped"
    assert client.get("/q/jobs/nosuchjob", params={"waiter": "pA"}).status_code == 404  # (gone — the browser says "restarted")
    assert client.get(f"/q/jobs/{j.id}").status_code == 422  # (a place must say who it is)


def test_every_answer_of_a_dataset_carries_its_stamp(client):
    ds = client.get("/datasets").json()[0]["id"]
    r = client.get(f"/explorer?dataset={ds}")
    stamps = client.get("/q/jobs").json()["stamp"]
    assert r.status_code == 200 and r.headers["X-Anda-Data"] == stamps["data"][ds] and r.headers["X-Anda-Boot"] == stamps["boot"]
    assert client.get("/datasets").headers["X-Anda-Boot"] == stamps["boot"]  # (the start, on every answer)
