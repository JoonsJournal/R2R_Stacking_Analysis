"""8단계 §3-2: the status line's one list — a load not finished is listed by /q/jobs with the computations (id 'load:<id>' · kind
'load' · its stage's title · the fraction · the stages), a finished one is not; [그만두기] through /q/jobs/load:<id>/stop is the
load's own cancel (refused while the data set is being written — 409)."""

from fastapi.testclient import TestClient

from app.jobs import jobs as loads
from app.main import app


class _Fake:
    def __init__(self, status="running", saving=False):
        self.id, self.status, self.source, self.saving = "L1", status, "db", saving

    def snapshot(self, since=0):
        return {"stage": "read", "stages": [{"key": "plan", "title": "조회 계획", "state": "done"}, {"key": "read", "title": "DB 읽기", "state": "running"}],
                "progress": 0.4, "n": 4, "total": 10, "eta_s": 12.0, "elapsed_s": 8.0}


def test_a_running_load_is_listed_and_a_finished_one_not(monkeypatch):
    monkeypatch.setitem(loads.jobs, "L1", _Fake())
    monkeypatch.setitem(loads.jobs, "L2", type("D", (_Fake,), {})("done"))
    rows = [j for j in TestClient(app).get("/q/jobs").json()["jobs"] if j.get("id") in ("load:L1", "load:L2")]  # (only this test's — an earlier test's load may still be listed)
    assert [r["id"] for r in rows] == ["load:L1"]
    r = rows[0]
    assert r["status"] == "running" and r["stage"] == "DB 읽기" and r["fraction"] == 0.4 and [s["label"] for s in r["stages"]] == ["조회 계획", "DB 읽기"]


def test_the_stop_is_the_load_s_own_cancel(monkeypatch):
    got = []
    monkeypatch.setitem(loads.jobs, "L1", _Fake())
    monkeypatch.setattr(loads, "cancel", lambda j: got.append(j.id) or None)
    c = TestClient(app)
    assert c.post("/q/jobs/load:L1/stop").status_code == 200 and got == ["L1"]
    monkeypatch.setattr(loads, "cancel", lambda j: "saving")
    assert c.post("/q/jobs/load:L1/stop").status_code == 409
    assert c.post("/q/jobs/load:nope/stop").status_code == 404
