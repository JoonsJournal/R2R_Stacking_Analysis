"""Large-data speed limits (PLAN 16차 P8, common 5.11) — a company-scale seed day (155 equipments, ≈ 1.34 M layers)
loaded from the test DB, then a freshly started server (nothing in memory): the screens' API answers within half of
the screen limits at home (approval #4: the company PC is 2–3× slower), and a 7-day scale ② from the summary
tables ×7.

Slow (the day load ≈ 3 min): runs with R2R_PERF=1 (and the test DB); the regular run and CI skip it. The e2e side
is frontend/e2e/perf.spec.ts (PERF_WEB=…).

  screen (company limit)       API budget here
  ② first draw (1 s)           rows (detail=roll) ≤ 0.5 s
  ② filled (2 s)               rows + every equipment's bar marks (8 requests) ≤ 1.0 s
  ③ 2 rolls (1.5 s)            equipments · matrix · bars · 2 × roll_layers ≤ 0.75 s
  ③ tab (1 s)                  quality chain / margin-grade ≤ 0.5 s
  ④ bar (1 s)                  bar · prefix · neighbors · margin-cause · segments ≤ 0.5 s
  ② 7 days (3 s)               rows + marks from ×7 summary tables ≤ 1.5 s
  memory                       opening the day + ② ③ ④ above: the server grows ≤ 400 MB (the layer tables of
                               a few equipments, not the dataset: storage 3)
"""

from __future__ import annotations

import json
import os
import subprocess
import time

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import aggregate
from app import db as dbapi
from app.main import app
from app.store import Settings, store
from dbtest import needs_db, seeded, site_yaml
from test_consistency import _password

pytestmark = [needs_db, pytest.mark.skipif(os.environ.get("R2R_PERF") != "1", reason="R2R_PERF=1 (slow: a company-scale day)")]
DAY = {"from": "2026-11-05T08:00:00", "to": "2026-11-06T07:59:59", "boundary": "time"}


@pytest.fixture(scope="module")
def day(tmp_path_factory):
    seeded()
    cfg = tmp_path_factory.mktemp("cfg")
    site_yaml(cfg)
    y = json.loads((cfg / "sites.yaml").read_text(encoding="utf-8"))
    y["sites"]["test"].update(table="log.BarsData_scale", query_timeout=900)
    (cfg / "sites.yaml").write_text(json.dumps(y), encoding="utf-8")
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    mp.setenv("R2R_CACHE_DIR", str(tmp_path_factory.mktemp("cache")))
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"))
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        job = c.post("/sites/test/load", json={**DAY, "new_dataset": True}).json()["job_id"]
        for _ in range(9000):
            s = c.get(f"/load/{job}").json()
            if s["status"] not in ("running", "queued"):
                break
            time.sleep(0.2)
        if s["status"] != "done":
            mp.undo()
            pytest.skip(f"log.BarsData_scale not loadable ({s.get('error')})")
        ds = s["summary"]["dataset_id"]
    yield ds
    mp.undo()


def _rss_mb() -> float:
    out = subprocess.run(["ps", "-o", "rss=", "-p", str(os.getpid())], capture_output=True, text=True, encoding="utf-8").stdout.strip()
    return int(out or 0) / 1024


def _fresh():
    """A server just started: nothing of any dataset in memory."""
    store.data = None
    return TestClient(app)


def _t(c, url):
    t = time.perf_counter()
    r = c.get(url)
    assert r.status_code == 200, (url, r.status_code, r.text[:200])
    return time.perf_counter() - t, r.json()


def test_timeline_first_draw_and_filled(day):
    with _fresh() as c:
        t_rows, rows = _t(c, f"/timeline?metric=final_grade&detail=roll&dataset={day}")
        eqs = [e["equip_id"] for e in rows["equipments"]]
        t_marks = 0.0
        for i in range(0, len(eqs), 20):
            dt, _ = _t(c, f"/timeline?metric=final_grade&eqs={','.join(eqs[i:i + 20])}&dataset={day}")
            t_marks += dt
    print(f"\n② rows {t_rows:.3f} s · marks {t_marks:.3f} s ({len(eqs)} equipments)")
    assert len(eqs) >= 150
    assert t_rows <= 0.5 and t_rows + t_marks <= 1.0


def _two_rolls(c, day):
    eqs = c.get(f"/equipments?dataset={day}").json()
    eq = max(eqs, key=lambda e: e["n_bars"])
    prod = eq["products"][0]["product"]
    m = c.get(f"/equipments/{eq['equip_id']}/matrix?product={prod}&metric=final_grade&col_mode=bar&dataset={day}").json()
    rolls = [r["roll_id"] for r in sorted(m["rows"], key=lambda r: -r["n_valid"])[:2]]
    return eq["equip_id"], prod, rolls


def test_roll_view_with_two_rolls_tabs_and_a_bar(day):
    from urllib.parse import quote
    with _fresh() as c:
        m0 = _rss_mb()
        t0 = time.perf_counter()
        eq, prod, rolls = _two_rolls(c, day)
        _t(c, f"/equipments/{eq}/bars?product={prod}&dataset={day}")
        for r in rolls:
            _t(c, f"/equipments/{eq}/roll_layers?roll={quote(r)}&product={prod}&param=tx&mode=all&dataset={day}")
        t_roll = time.perf_counter() - t0
        t_chain, _ = _t(c, f"/equipments/{eq}/quality-chain?roll={quote(rolls[0])}&product={prod}&metric=final_grade&dataset={day}")
        t_mg, _ = _t(c, f"/equipments/{eq}/margin-grade?product={prod}&metric=Tilt&rolls={quote(','.join(rolls))}&dataset={day}")
        bars = c.get(f"/equipments/{eq}/bars?product={prod}&dataset={day}").json()["bars"]
        uid = next(b["uid"] for b in bars if b["status"] == "valid" and b["roll_id"] == rolls[0])
        t0 = time.perf_counter()
        for u in (f"/bar?uid={quote(uid)}", f"/bar/prefix?uid={quote(uid)}", f"/bar/neighbors?uid={quote(uid)}",
                  f"/bars/u/{quote(uid, safe='')}/margin-cause?", f"/bars/u/{quote(uid, safe='')}/segments?"):
            _t(c, f"{u}{'&' if '?' in u else '?'}dataset={day}".replace("?&", "?"))
        t_bar = time.perf_counter() - t0
        _t(c, f"/timeline?metric=final_grade&detail=roll&dataset={day}")
        grew = _rss_mb() - m0
    print(f"\n③ 2 rolls {t_roll:.3f} s · chain {t_chain:.3f} s · margin-grade {t_mg:.3f} s · ④ bar {t_bar:.3f} s · "
          f"memory +{grew:.0f} MB")
    assert t_roll <= 0.75 and t_chain <= 0.5 and t_mg <= 0.5 and t_bar <= 0.5
    assert grew <= 400


def test_seven_days_of_timeline_from_the_summary_tables(day):
    """7-day scale: the summary tables of the day ×7 (each copy a day later) — ② rows and marks of every row."""
    with _fresh() as c:
        c.get(f"/equipments?dataset={day}")
        v = store.views[day]
        s = v.summary
        rolls, equips = [s["roll"]], s["equip"]
        for d in range(1, 7):
            r = s["roll"].copy()
            r["roll_id"] = r["roll_id"] + f"~{d}"
            rec = []
            for x in r["rec"]:
                o = json.loads(x)
                o["roll_id"] += f"~{d}"
                for k in ("start", "end"):
                    o[k] = (pd.Timestamp(o[k]) + pd.Timedelta(days=d)).isoformat() if o[k] else None
                rec.append(json.dumps(o))
            r["rec"] = rec
            rolls.append(r)
        v.summary = {**s, "roll": pd.concat(rolls, ignore_index=True), "equip": equips}
        v.agg = {}
        t0 = time.perf_counter()
        _, rows = _t(c, f"/timeline?metric=final_grade&detail=roll&dataset={day}")
        eqs = [e["equip_id"] for e in rows["equipments"]]
        for i in range(0, len(eqs), 20):
            _t(c, f"/timeline?metric=final_grade&eqs={','.join(eqs[i:i + 20])}&dataset={day}")
        took = time.perf_counter() - t0
        n = sum(len(e["rolls"]) for e in rows["equipments"])
    print(f"\n② 7 days: {n} rolls, rows + marks {took:.3f} s")
    assert n >= 7 * 280 and took <= 1.5
    assert aggregate  # (module kept imported for the summary path)


def test_screens_of_another_dataset_stay_fast_while_a_day_loads(day):
    """P9: while a company-scale day loads (download · normalise · compute · save · 화면 준비), the screens of
    another dataset answer within 1 s (median and maximum reported)."""
    import threading
    from urllib.parse import quote
    with _fresh() as c:
        eq, prod, rolls = _two_rolls(c, day)
        bars = c.get(f"/equipments/{eq}/bars?product={prod}&dataset={day}").json()["bars"]
        uid = next(b["uid"] for b in bars if b["status"] == "valid")
        urls = [f"/timeline?metric=final_grade&dataset={day}", f"/equipments/{eq}/matrix?product={prod}&metric=final_grade&dataset={day}",
                f"/equipments/{eq}/roll_layers?roll={quote(rolls[0])}&product={prod}&param=tx&mode=all&dataset={day}",
                f"/bar?uid={quote(uid)}&dataset={day}"]
        for u in urls:
            c.get(u)
        job = c.post("/sites/test/load", json={**DAY, "new_dataset": True}).json()["job_id"]
        done = threading.Event()

        stage = ["?"]

        def watch():
            while (j := c.get(f"/load/{job}").json())["status"] in ("running", "queued"):
                stage[0] = str(j.get("stage") or j.get("phase") or "?")
                time.sleep(0.2)
            done.set()
        threading.Thread(target=watch, daemon=True).start()
        took = []
        while not done.is_set():
            for u in urls:
                st = stage[0]
                took.append((_t(c, u)[0], f'{u.split("?")[0]}@{st}'))
            time.sleep(0.5)
    took.sort()
    print(f"\nduring a day load: {len(took)} requests, median {took[len(took) // 2][0]:.3f} s, max {took[-1][0]:.3f} s"
          f" (slowest: {', '.join(f'{u} {t:.2f}' for t, u in took[-3:])})")
    assert took and took[-1][0] <= 0.3  # rc4 A: the DB load runs in its own process


def test_rc4_screens_stay_within_half_of_the_limits(day):
    """rc4 bundles 4 ~ 15 on the company-scale day, a fresh server: ③ FP 연속 차트 (2 rolls) · Datum 추세 · 반복 층,
    ② 설비 비교 and one equipment's diagnosis, ④ the result bundle · context · conclusion · an index chain — each
    within half of its screen limit (③ 1.5 s, ② 2 s, ④ 1 s; approval #4)."""
    from urllib.parse import quote
    with _fresh() as c:
        eq, prod, rolls = _two_rolls(c, day)
        rq = f"product={prod}&rolls={quote(','.join(rolls))}&dataset={day}"
        t_run, run = _t(c, f"/equipments/{eq}/fp-run?{rq}&max_points=3200")
        t_dt, _ = _t(c, f"/equipments/{eq}/datum-trend?{rq}")
        t_rec, _ = _t(c, f"/equipments/{eq}/recurring?{rq}")
        t_cmp, cmp = _t(c, f"/compare?dataset={day}")
        t_diag, _ = _t(c, f"/compare/equip/{eq}?dataset={day}")
        uid = run["bars"][0]["uid"]
        u = quote(uid, safe="")
        t0 = time.perf_counter()
        for p in (f"/bars/u/{u}/results", f"/bars/u/{u}/context", f"/bars/u/{u}/conclusion", f"/bars/u/{u}/chain?of=index&index=tilt"):
            _t(c, f"{p}{'&' if '?' in p else '?'}dataset={day}")
        t_bar = time.perf_counter() - t0
    print(f"\nrc4 ③ fp-run {t_run:.3f} s ({len(run['bars'])} bars, {run['x']} columns) · datum-trend {t_dt:.3f} s · recurring {t_rec:.3f} s · "
          f"② compare {t_cmp:.3f} s ({cmp.get('n_equipments')} equipments) · diagnosis {t_diag:.3f} s · ④ results+context+conclusion+chain {t_bar:.3f} s")
    assert t_run <= 0.75 and t_dt <= 0.75 and t_rec <= 0.5
    assert t_cmp <= 1.0 and t_diag <= 0.5
    assert t_bar <= 0.5
