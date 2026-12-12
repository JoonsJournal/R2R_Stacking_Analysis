"""U-194 (검토 S7-127a · S7-134): the jitter σ's constant 0.6616 (a normal's σ of the middle 80 %) — a σ-6 normal reads 6 ± 3 % · every
absolute gate on σ moves by SIGMA_R (the outlier-bar jitter floor · B8's 0.1 µm · the camera relation's read_k) so marks · states ·
verdicts stay · the variance shares read the true σ (SIGMA_SHARE 'true' — the user 12/7; 'old' behind the switch) · the kept roll
files' key moved (VERSION 3) · an older file says '다시 셈 필요' and 설비 분석 [계산] makes it again (검토 S7-135)."""
from __future__ import annotations

import numpy as np
import pytest

from app.rolltrend import features as F


def test_the_constant_reads_a_normal_sigma():
    rng = np.random.default_rng(1)
    vals = [F._jitter(rng.normal(0, 6.0, 400)) for _ in range(20)]
    assert float(np.median(vals)) == pytest.approx(6.0, rel=0.03)
    assert F.SIGMA_R == pytest.approx(0.7886 / 0.6616) and F.VERSION == 3


def test_the_shares_read_the_true_sigma_the_old_behind_the_switch(monkeypatch):
    # (검토 S7-135a: the user's answer 12/7 — the true σ; 'old' kept behind the switch)
    assert F.SIGMA_SHARE == "true" and F.share_sigma(2.0) == 2.0
    monkeypatch.setattr(F, "SIGMA_SHARE", "old")
    assert F.share_sigma(F.SIGMA_R * 2.0) == pytest.approx(2.0)


def test_the_gates_moved_with_the_constant():
    import inspect
    from app.causeanalysis import analyze
    from app.rolltrend import cases, margin
    assert '"jitter": 0.2 * SIGMA_R' in inspect.getsource(margin) and "cut / k * SIGMA_R" in inspect.getsource(margin)
    assert "max(noise, 0.1 * SIGMA_R)" in inspect.getsource(cases)
    assert 'read_k", 1.0) / SIGMA_R' in inspect.getsource(analyze)


def test_an_older_file_is_stale_and_remade(tmp_path, monkeypatch):
    from app.rolltrend import heavy
    monkeypatch.setattr(heavy, "_dir", lambda: tmp_path)
    monkeypatch.setattr(heavy, "settings", lambda: {k: 1 for k in heavy.HEAVY_KEYS})
    assert not heavy.stale("EQ1", "M1", "R1")  # (no file at all: missing, not stale)
    (tmp_path / f"{heavy.key('EQ1', 'M1', 'R1', 2)}.json").write_text("{}", encoding="utf-8")
    assert heavy.stale("EQ1", "M1", "R1")
    monkeypatch.setattr(heavy, "make", lambda e, m, r: {"roll": r, "bars": []})
    heavy.remake("EQ1", "M1", "R1")
    assert heavy.stored("EQ1", "M1", "R1") and not heavy.stale("EQ1", "M1", "R1")


def test_the_table_says_stale_with_no_number():
    import pandas as pd
    from app.eqview import camsigma
    t = pd.DataFrame({"eq": ["EQ1", "EQ1"], "product": ["M1", "M1"], "roll": ["R1", "R2"], "t0": ["a", "b"]})
    got, missing, old = camsigma.rows(t, lambda e, m, r: None, is_stale=lambda e, m, r: r == "R1")
    assert got == [] and missing == 1 and old == [{"eq": "EQ1", "roll": "R1", "t0": "a"}]
    out = camsigma.with_stale(camsigma.summarise(got), old)
    assert out["stale"] == 1 and out["eqs"]["EQ1"]["stale"] == [{"roll": "R1", "t0": "a"}] and out["eqs"]["EQ1"]["cams"] == []


def test_the_remake_stage_runs_on_calc_only_and_stops_between_rolls(monkeypatch):
    import pandas as pd
    from app.eqview import job
    made, n = [], {"c": 0}

    class J:
        note = ""
        def enter(self, *a): pass
        def step(self, *a): pass
        def check(self):
            n["c"] += 1
            if n["c"] > 2:
                raise RuntimeError("stopped")
    monkeypatch.setattr(job, "REMAKE", (lambda e, m, r: r != "R0", lambda e, m, r: made.append(r)))
    r = pd.DataFrame({"eq": ["E"] * 4, "product": ["M"] * 4, "roll": ["R0", "R1", "R2", "R3"]})
    with pytest.raises(RuntimeError):
        job._remake(J(), r)
    assert made == ["R1", "R2"]  # (R0 not stale · stopped before R3 — the made stay; [계산] again goes on)
    import inspect
    src = inspect.getsource(job)
    assert "_start(labels_of, eq_pass, ctx, None, waiter, all_, remake=True)" in src  # (start = [계산])
    assert "_start(labels_of, eq_pass, ctx, front, waiter, False)}" in src  # (ensure — a window's question: no remake)
