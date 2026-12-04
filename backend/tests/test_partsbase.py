"""rc6 '성분 바탕' 걸음 1 시험 ④ and the keeping (S7_rc6_걸음0_성분_바탕 §3 · §6): the base is made from the kept roll files
only — the layers are never read (store.frame · bar_cams raise here) · kept in <data set>/partsbase/ with its stamp · made
again only when a kept file moves · the rep answer picks from it (GET never makes one: none → 'missing') · the version moves."""
from __future__ import annotations

import json

import pandas as pd
import pytest

from test_eqview_base import SHAPE, bar, roll

from app import main, partsbase, store as store_mod
from app.eqview import job
from app.rolltrend import heavy


@pytest.fixture()
def kept(tmp_path, monkeypatch):
    rolls = [roll(f"R{i}", [bar(f"R{i}B{k:02d}", SHAPE, noise=0.3 + 0.05 * k) for k in range(8)]) for i in range(4)]
    d = tmp_path / "rolltrend"
    d.mkdir()
    for r in rolls:
        (d / f"{r['roll']}.json").write_text(json.dumps(r), encoding="utf-8")
    table = pd.DataFrame([{"eq": "EQ1", "product": "M1", "roll": r["roll"], "t0": f"2026-11-0{i + 1}T00", "t1": f"2026-11-0{i + 1}T09", "n_bars": 8, "row_fp": "x"}
                          for i, r in enumerate(rolls)] + [{"eq": "EQ2", "product": "M9", "roll": "Z0", "t0": "2026-11-01T00", "t1": "2026-11-01T09", "n_bars": 8, "row_fp": "x"}])
    monkeypatch.setattr(job, "rolls", lambda: table)
    monkeypatch.setattr(job, "ds_path", lambda: tmp_path)
    monkeypatch.setattr(job, "stamp", lambda: "ST")
    monkeypatch.setattr(heavy, "_path", lambda eq, model, r: d / f"{r}.json")
    monkeypatch.setattr(heavy, "key", lambda eq, model, r: f"k-{r}-{(d / f'{r}.json').stat().st_mtime_ns if (d / f'{r}.json').exists() else 0}")
    def no(*a, **k):
        raise AssertionError("the layers were read")
    monkeypatch.setattr(store_mod.store, "frame", no)
    import app.store as st
    monkeypatch.setattr(st, "bar_cams", no, raising=False)
    monkeypatch.setattr(main.store, "memo", lambda key, make: make())
    monkeypatch.setattr(partsbase, "ON", True)  # (the feature on — rc5 merges it off: S7-87b §3; the off case is its own test)
    return tmp_path, d


def test_made_from_kept_files_only_kept_and_made_again_when_moved(kept):
    tmp, d = kept
    v0 = partsbase.version()
    assert main._base_make("EQ1", "M1") is True and partsbase.version() == v0 + 1
    rec = partsbase.read(tmp, "EQ1", "M1")
    assert rec["used"] == 4 and rec["total"] == 4 and (tmp / partsbase.DIR).is_dir()
    assert main._base_make("EQ1", "M1") is False  # (nothing moved — not again)
    import os
    import time
    time.sleep(0.01)
    os.utime(d / "R2.json")  # (a roll's kept file made again)
    assert main._base_make("EQ1", "M1") is True


def test_rep_answer_picks_and_says_missing(kept):
    main._base_make("EQ1", "M1")
    out = main.eqview_base_rep(None, None)["groups"]
    assert out["EQ1|M1"]["why"] is None and out["EQ1|M1"]["bar"]["uid"].startswith("R") and out["EQ1|M1"]["used"] == 4
    assert out["EQ2|M9"]["why"] == "missing" and out["EQ2|M9"]["n_rolls"] == 1  # (no kept file — GET does not make it)
    inside = main.eqview_base_rep("2026-11-03", None)["groups"]["EQ1|M1"]  # (the period: the candidates only)
    assert inside["bar"]["roll"] in {"R2", "R3"}


def test_refresh_at_the_l1_end(kept):
    tmp, _d = kept
    main._base_refresh()
    assert partsbase.read(tmp, "EQ1", "M1") is not None and partsbase.read(tmp, "EQ2", "M9") is None


def test_off_writes_nothing(kept, monkeypatch):
    """S7-87b §3-2: repOn off — the L1 end does not make bases · make is refused · nothing in <data set>/partsbase/."""
    from fastapi import HTTPException
    tmp, _d = kept
    monkeypatch.setattr(partsbase, "ON", False)
    main._hook_base()
    assert job.ON_END is None
    assert main._base_make("EQ1", "M1") is False
    try:
        main.eqview_base_make("EQ1|M1")
    except HTTPException as e:
        assert e.status_code == 409
    else:
        raise AssertionError("make was not refused")
    assert not (tmp / partsbase.DIR).exists()
    assert main.eqview_base_rep(None, None)["groups"]["EQ1|M1"]["why"] == "missing"  # (the read answers what is kept — none)
    monkeypatch.setattr(partsbase, "ON", True)
    main._hook_base()
    assert job.ON_END is not None



def test_labels_done_before_fill_once_as_a_job(kept, monkeypatch):
    """rc6 걸음 3b (검토 S7-94 §2): a data set whose L1 ended before (an rc4 one) — a window's ask finds 'done' → one job makes
    the bases (read only) · once a data set × stamp · off: nothing · the ask's answer is not held by it."""
    from app import compjobs
    tmp, _d = kept
    ran = []

    class J:
        def enter(self, *a): pass
        def step(self, *a): pass
        def check(self): pass
    monkeypatch.setattr(compjobs, "start", lambda kind, key, stages, fn, *a, **k: (ran.append(kind), fn(J()))[0])
    monkeypatch.setattr(job, "ds_id", lambda: "T")
    monkeypatch.setattr(main, "_base_seen", set())
    monkeypatch.setattr(job, "status", lambda: {"state": "done", "done": 4, "total": 4})
    main._hook_base()
    assert job.ON_DONE is not None
    out = job.ensure(lambda *a: None, lambda *a: None, lambda: None)
    assert out["ready"] is True and ran == ["basefill"]
    assert partsbase.read(tmp, "EQ1", "M1") is not None
    job.ensure(lambda *a: None, lambda *a: None, lambda: None)
    assert ran == ["basefill"]  # (once a data set × stamp)
    monkeypatch.setattr(partsbase, "ON", False)
    main._hook_base()
    assert job.ON_DONE is None
    monkeypatch.setattr(partsbase, "ON", True)
    main._hook_base()
