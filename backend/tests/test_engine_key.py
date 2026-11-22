"""RC5 5.4: the engine key stays the accepted one, so the datasets made before open without a recompute (a site-scale
day takes 3–4 min). rc4 … rc8 kept the rc4 key; v0.7 2판 (11/22, PROPOSAL_1122 (가) · REVIEW_S1_2): the engine's
words only (U-93 — comments, docstrings, four dbcheck console lines; numbers unchanged, S1-14 parity) → the keys below. The key hashes every barshape/*.py · *.json (labels.json too) —
names for the screens go to app/labels_ui.json instead. A change here is a deliberate engine change: update the
values together with D2 and the design appendix D."""

from __future__ import annotations

from pathlib import Path

import pytest

from barshape import dataset, io

META = Path(__file__).resolve().parents[2] / "data" / "meta"
RC4 = {"mssql_barsdata_v1": "29ccf96688729e3f", "stacker_fpvalue_v1": "b16213a5aedde745", "synthetic_v0": "a6d5af79cf5fff1d"}  # rc4 … rc8
V070 = {"mssql_barsdata_v1": "79944dc423721b3c", "stacker_fpvalue_v1": "511ea7ada3a7b25d", "synthetic_v0": "de81e94b61e5ef0c"}


def test_engine_key_is_the_accepted_one():
    pkg = Path(dataset.__file__).parent
    if any(b"\r\n" in f.read_bytes() for f in pkg.glob("*.py")):  # a CRLF checkout (Windows CI) hashes other bytes; the bundles are LF
        pytest.skip("barshape checked out with CRLF")
    meta = io.load_meta(META)
    assert {f: dataset.engine_key(meta, f) for f in V070} == V070
