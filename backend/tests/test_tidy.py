"""검토 S7-164 · 165 덧 ①: '안 쓰는 계산 파일 n 개 · m MB [정리]' — a roll file of no current key and the what-if results past the
latest KEEP_WHATIF are counted (nothing deleted) and deleted only on [정리]; today's roll files stay; only the data set being
asked for (each browser its own · unknown: 404)."""

import os
import time
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import tidy
from app.main import app
from app.rolltrend import heavy
from app.store import Settings, store
from conftest import DatasetClient
from stacker_fixtures import fname, stacker_csv

T0 = datetime(2026, 10, 23, 8, 0, 0)


def _csv(bar):
    start = T0 + timedelta(minutes=10 * bar)
    return fname(equip="EQA", product="P1", ts=start, bar=bar), stacker_csv(runs=(60,), start=start, seed=bar, dt_s=6)


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw_empty"), meta_dir=store.settings.meta_dir.__class__(__file__).parents[2] / "data" / "meta",
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    store.data = None
    with TestClient(app) as c:
        r = c.post("/load", files=[("files", (n, b, "application/octet-stream")) for n, b in (_csv(1), _csv(2))], data={})
        jid, t = r.json()["job_id"], time.time()
        while c.get(f"/load/{jid}").json()["status"] not in ("done", "failed", "cancelled") and time.time() - t < 60:
            time.sleep(0.05)
        yield DatasetClient(c)


def test_unused_counted_then_cleaned_only_on_press(client):
    ds = store.data.info["id"]
    p = store.registry.path(ds)
    b = store.bf
    e, pr, r = (str(x) for x in b[["equip_id", "product", "roll_id"]].iloc[0])
    heavy.features(e, pr, r)  # (today's roll file — kept)
    mine = p / "rolltrend" / f"{heavy.key(e, pr, r)}.json"
    assert mine.exists()
    (p / "rolltrend" / "deadbeefdeadbeef.json").write_text("{}", encoding="utf-8")  # (a roll file of no current key)
    wi = p / "whatif"
    wi.mkdir(exist_ok=True)
    for i in range(tidy.KEEP_WHATIF + 3):
        for ext in (".json", ".parquet"):
            f = wi / f"w{i:03d}{ext}"
            f.write_bytes(b"x" * 10)
            os.utime(f, (1_000_000 + i, 1_000_000 + i))  # (w000 the oldest)
    u = client.get(f"/datasets/{ds}/unused").json()
    assert u["by"] == {"rolltrend": 1, "whatif": 6, "cause": 0, "impact": 0}  # (rc9 B: + the kept cause answers)
    assert u["n"] == 7 and u["bytes"] > 0
    assert (p / "rolltrend" / "deadbeefdeadbeef.json").exists()  # (counting deletes nothing)
    r = client.post(f"/datasets/{ds}/unused/clean").json()
    assert r["n"] == 7 and r["failed"] == 0
    assert mine.exists() and not (p / "rolltrend" / "deadbeefdeadbeef.json").exists()
    assert sorted(f.stem for f in wi.iterdir())[:1] == ["w003"] and len(list(wi.iterdir())) == 2 * tidy.KEEP_WHATIF  # (the oldest three gone)
    assert client.get(f"/datasets/{ds}/unused").json()["n"] == 0


def test_an_unknown_data_set_is_404(client):
    assert client.get("/datasets/not-this-one/unused").status_code == 404


def test_another_data_set_than_the_last_opened(client):
    """Each browser picks its own data set (?dataset=): the line asks for that one — not the one the server opened last."""
    a = store.data.info["id"]
    pa = store.registry.path(a)
    (pa / "rolltrend" / "0123456789abcdef.json").write_text("{}", encoding="utf-8")
    r = client.post("/load", files=[("files", (n, b, "application/octet-stream")) for n, b in (_csv(5), _csv(6))], data={"mode": "new"})
    jid, t = r.json()["job_id"], time.time()
    while client.get(f"/load/{jid}").json()["status"] not in ("done", "failed", "cancelled") and time.time() - t < 60:
        time.sleep(0.05)
    assert store.registry.path(a).exists()
    u = client.get(f"/datasets/{a}/unused")
    assert u.status_code == 200 and u.json()["by"]["rolltrend"] == 1, u.text
    assert client.post(f"/datasets/{a}/unused/clean").json()["n"] == 1
    assert not (pa / "rolltrend" / "0123456789abcdef.json").exists()
