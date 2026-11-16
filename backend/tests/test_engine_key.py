"""RC5 5.4: the engine key stays the one v0.6.0-rc4 wrote, so the datasets made by rc4 open in rc5 without a
recompute (a company-scale day takes 3–4 min). The key hashes every barshape/*.py · *.json (labels.json too) —
names for the screens go to app/labels_ui.json instead. A change here is a deliberate engine change: update the
values together with D2 and the design appendix D."""

from __future__ import annotations

from pathlib import Path

import pytest

from barshape import dataset, io

META = Path(__file__).resolve().parents[2] / "data" / "meta"
RC4 = {"mssql_barsdata_v1": "29ccf96688729e3f", "stacker_fpvalue_v1": "b16213a5aedde745", "synthetic_v0": "a6d5af79cf5fff1d"}


def test_engine_key_is_rc4():
    pkg = Path(dataset.__file__).parent
    if any(b"\r\n" in f.read_bytes() for f in pkg.glob("*.py")):  # a CRLF checkout (Windows CI) hashes other bytes; the bundles are LF
        pytest.skip("barshape checked out with CRLF")
    meta = io.load_meta(META)
    assert {f: dataset.engine_key(meta, f) for f in RC4} == RC4
