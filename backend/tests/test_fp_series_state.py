"""A bar that is there but has no camera rows (seen on the big copy: EQ004 · CM31 · Bar17) — the FP chart's answer is its state
(409, as a bar too short), not 'not found' (404 stays for an unknown bar); the screen says '카메라 값이 없음'."""

import time
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import fpseries
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from stacker_fixtures import fname, stacker_csv

T0 = datetime(2026, 10, 23, 8, 0, 0)


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw_empty"), meta_dir=store.settings.meta_dir.__class__(__file__).parents[2] / "data" / "meta",
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    store.data = None
    with TestClient(app) as c:
        files = [fname(equip="EQA", product="P1", ts=T0 + timedelta(minutes=10 * b), bar=b) for b in (1, 2)]
        r = c.post("/load", files=[("files", (n, stacker_csv(runs=(60,), start=T0 + timedelta(minutes=10 * b), seed=b, dt_s=6), "application/octet-stream"))
                                   for n, b in zip(files, (1, 2))], data={})
        jid, t = r.json()["job_id"], time.time()
        while c.get(f"/load/{jid}").json()["status"] not in ("done", "failed", "cancelled") and time.time() - t < 60:
            time.sleep(0.05)
        yield DatasetClient(c)


def test_no_camera_rows_is_a_state_and_unknown_is_404(client, monkeypatch):
    uid = str(store.bf.uid.iloc[0])
    assert client.get(f"/bars/u/{uid}/fp-series").status_code == 200
    monkeypatch.setattr(fpseries, "fp_series", lambda *a, **k: None)
    r = client.get(f"/bars/u/{uid}/fp-series")
    assert r.status_code == 409 and "has no camera rows" in r.json()["detail"]
    assert client.get("/bars/u/no-such-bar/fp-series").status_code == 404
