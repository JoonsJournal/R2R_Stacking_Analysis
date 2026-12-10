"""검토 S7-164 ⑤ ③: a roll file now lives as long as its roll's content (U-201 ⑤) — before, every data set change dropped every
roll file, which hid a calculation changed without its version raised. The app's code that decides a roll file's numbers
(the heavy step · bar features · the repeat component · the camera segments' events · the bar's cameras and Datum) has a
fingerprint here, held to FEATURES_VERSION: the code changed and the version not → this test fails ('raise the version
— rolltrend.features.VERSION — and set the fingerprint'). The engine (barshape) is in the key already (cache_key) · the two
settings the heavy step reads are in its key (HEAVY_KEYS)."""
from __future__ import annotations

import hashlib
import inspect
from pathlib import Path

ACCEPTED = {3: "d2736bdaad5f1fd0"}  # (12/10 · 검토 S7-164 ⑤ ③ — FEATURES_VERSION 3 · 165c 마: an empty file says why · the numbers unchanged — the same version)


def fingerprint() -> str:
    from app import camlead, store
    from app.rolltrend import heavy
    app = Path(__file__).resolve().parents[1] / "app"
    parts = [inspect.getsource(f) for f in (heavy.make, heavy.roll_bars, heavy._jsonable, camlead.roll_cams, store._cam_segments,
                                            store.bar_cams, store.bar_layers, store.bar_geometry)]
    parts += [f"TRACE_BINS={heavy.TRACE_BINS}", f"HEAVY_KEYS={heavy.HEAVY_KEYS}"]
    parts += [(app / "rolltrend" / n).read_text(encoding="utf-8").replace("\r\n", "\n") for n in ("features.py", "repeat.py")]
    return hashlib.sha256("\0".join(parts).encode()).hexdigest()[:16]


def test_the_roll_files_code_is_held_to_its_version():
    from app.rolltrend.features import VERSION
    got = fingerprint()
    assert ACCEPTED.get(VERSION) == got, (
        f"롤 파일의 값을 정하는 코드가 바뀌었다(지문 {got}) — 셈이 바뀐 것이면 rolltrend.features.VERSION 을 올리고 ACCEPTED 에 "
        f"{{새 판: '{got}'}} 을 적는다(옛 롤 파일은 '다시 셈 필요'). 주석 · 이름만 바뀐 것이면 같은 판에 새 지문을 적는다(검토자에게 한 줄).")


def test_the_heavy_step_reads_only_its_keys():
    """The settings make() reads are the key's (HEAVY_KEYS) — a new one read without being in the key fails here."""
    import re
    from app.rolltrend import heavy
    read = set(re.findall(r's\["([a-z_]+)"\]', inspect.getsource(heavy.make)))
    assert read <= set(heavy.HEAVY_KEYS), read - set(heavy.HEAVY_KEYS)
