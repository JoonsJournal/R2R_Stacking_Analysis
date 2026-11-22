"""REVIEW_S1_2 S1-15: the engine's fingerprint — the files barshape.dataset.engine_key() reads (barshape/*.py · *.json ·
formats/*.py · formats/*.yaml), their text with line ends made LF. A change to any of them, a comment too, changes the
engine key, and every dataset on a production PC is computed again when it is next opened (PROPOSAL_1122).

The value below changes only after the reviewer accepted a PROPOSAL for that engine change. First value: the engine text
fix of 0-가 A-6 (U-93, 11/22) — numbers unchanged (S1-14 parity: every table of two datasets equal)."""

from __future__ import annotations

import hashlib
from pathlib import Path

ENGINE_FINGERPRINT = "e423fe6371c1ed5b76208bb63280089524dfc8f329979616dc2e8fe6153c93a5"
PKG = Path(__file__).resolve().parents[1] / "barshape"


def fingerprint() -> tuple[int, str]:
    files = sorted([*PKG.glob("*.py"), *PKG.glob("*.json"), *(PKG / "formats").glob("*.py"), *(PKG / "formats").glob("*.yaml")])
    h = hashlib.sha256()
    for f in files:
        h.update(f.relative_to(PKG).as_posix().encode() + b"\0" + f.read_bytes().replace(b"\r\n", b"\n") + b"\0")
    return len(files), h.hexdigest()


def test_engine_files_are_as_accepted():
    n, value = fingerprint()
    assert value == ENGINE_FINGERPRINT, (
        f"엔진 파일이 바뀌었다({n}개) — 현장의 데이터 세트가 다시 계산된다. 뜻한 것이면 제안(PROPOSAL)으로 받고 "
        f"ENGINE_FINGERPRINT 를 고친다(검토자가 받은 뒤에만). 지금 값: {value}")


def test_the_fingerprint_reads_the_engine_key_files():
    """The same file set as engine_key() — a new engine file is in both."""
    import inspect
    from barshape import dataset
    src = inspect.getsource(dataset.engine_key)
    for part in ('pkg.glob("*.py")', 'pkg.glob("*.json")', '(pkg / "formats").glob("*.py")', '(pkg / "formats").glob("*.yaml")'):
        assert part in src, part
