"""U-194 (검토 S7-127a · S7-134): the jitter σ's constant 0.6616 (a normal's σ of the middle 80 %) — a σ-6 normal reads 6 ± 3 % · every
absolute gate on σ moves by SIGMA_R (the outlier-bar jitter floor · B8's 0.1 µm · the camera relation's read_k) so marks · states ·
verdicts stay · the variance shares read σ as before unless SIGMA_SHARE = 'true' · the kept roll files' key moved (VERSION 3)."""
from __future__ import annotations

import numpy as np
import pytest

from app.rolltrend import features as F


def test_the_constant_reads_a_normal_sigma():
    rng = np.random.default_rng(1)
    vals = [F._jitter(rng.normal(0, 6.0, 400)) for _ in range(20)]
    assert float(np.median(vals)) == pytest.approx(6.0, rel=0.03)
    assert F.SIGMA_R == pytest.approx(0.7886 / 0.6616) and F.VERSION == 3


def test_the_shares_read_as_before_until_asked(monkeypatch):
    assert F.SIGMA_SHARE == "old" and F.share_sigma(F.SIGMA_R * 2.0) == pytest.approx(2.0)
    monkeypatch.setattr(F, "SIGMA_SHARE", "true")
    assert F.share_sigma(2.0) == 2.0


def test_the_gates_moved_with_the_constant():
    import inspect
    from app.causeanalysis import analyze
    from app.rolltrend import cases, margin
    assert '"jitter": 0.2 * SIGMA_R' in inspect.getsource(margin) and "cut / k * SIGMA_R" in inspect.getsource(margin)
    assert "max(noise, 0.1 * SIGMA_R)" in inspect.getsource(cases)
    assert 'read_k", 1.0) / SIGMA_R' in inspect.getsource(analyze)
