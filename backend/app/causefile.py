"""rc9 B (S8_rc9_걸음0 §B · U-201 ④): the cause analysis' answer kept in the data set's folder — <data set>/cause/<key>.json —
so a server started again (or the data set opened again) reads it instead of '원인 분석부터'. The key is what the answer is OF:
the equipment · its rolls in order · the bars left out · the engine key · the roll-trend settings' digest · the cause settings ·
the confirmed cases' digest · each roll's content stamp (U-201 ⑤ — a data set grown with other rolls keeps the key) · this
file's version. One answer a file, written whole (a temporary file → renamed); over MAX files the ones read longest ago go."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

from fastapi.encoders import jsonable_encoder

DIR = "cause"
FILE_V = 1
MAX = 500  # (걸음 0 영향보기 ② ④ §1-3: the plane's answers must not push out the ones the user made · big copy: a file 5.6 KB (median) · 63 KB (largest) → 500 ≤ 32 MB)


def file_key(eq: str, rolls: list[str], left_out: frozenset | set | list, engine: str, rt_digest: str, cfg_json: str, cases_digest: str,
             stamps: list[str]) -> str:
    """The answer's file key (16 hex) — the same inputs, the same key; any of them changed, another key."""
    parts = {"eq": eq, "rolls": list(rolls), "ex": sorted(str(x) for x in left_out), "engine": engine, "rt": rt_digest, "cfg": cfg_json,
             "cases": cases_digest, "stamps": list(stamps), "v": FILE_V}
    return hashlib.sha1(json.dumps(parts, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()[:16]


def read(ds: Path | None, key: str, *, dir_: str = DIR) -> dict | None:
    """The kept answer, or None (no folder · no file · a file not read). A read marks it used (its time — the pruning's order)."""
    if ds is None:
        return None
    f = Path(ds) / dir_ / f"{key}.json"
    try:
        got = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(got, dict) or got.get("v") != FILE_V or not isinstance(got.get("answer"), dict):
        return None
    try:
        os.utime(f, None)
    except OSError:
        pass
    return got["answer"]


INDEX = "index.json"


def index(ds: Path | None, *, dir_: str = DIR) -> dict:
    """key → {eq, rolls, ex} of the kept answers (what each is OF — the windows that list an equipment's answers find them)."""
    if ds is None:
        return {}
    try:
        got = json.loads((Path(ds) / dir_ / INDEX).read_text(encoding="utf-8"))
        return got if isinstance(got, dict) else {}
    except (OSError, ValueError):
        return {}


def _put_index(d: Path, ix: dict) -> None:
    tmp = d / f".{INDEX}.tmp"
    tmp.write_text(json.dumps(ix, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, d / INDEX)


def write(ds: Path | None, key: str, answer: dict, of: dict | None = None, *, dir_: str = DIR, max_: int | None = None) -> Path | None:
    """Keep the answer (whole — a temporary file renamed, never half a file) and what it is of (the index) · prune past MAX (the
    least recently read first — the index with them)."""
    if ds is None:
        return None
    d = Path(ds) / dir_
    try:
        d.mkdir(parents=True, exist_ok=True)
        f, tmp = d / f"{key}.json", d / f".{key}.json.tmp"
        tmp.write_text(json.dumps({"v": FILE_V, "key": key, "of": of or {}, "answer": jsonable_encoder(answer)}, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, f)
        files = sorted((x for x in d.glob("*.json") if x.name != INDEX), key=lambda p: p.stat().st_mtime)
        gone = files[: max(0, len(files) - (MAX if max_ is None else max_))]
        for old in gone:
            old.unlink(missing_ok=True)
        ix = index(ds, dir_=dir_)
        ix[key] = of or {}
        for old in gone:
            ix.pop(old.stem, None)
        _put_index(d, ix)
        return f
    except OSError:
        return None


def has(ds: Path | None, key: str, *, dir_: str = DIR) -> bool:
    """A kept answer is there (a peek — read nothing, start nothing)."""
    return ds is not None and (Path(ds) / dir_ / f"{key}.json").is_file()


def clear(ds: Path | None, *, dir_: str = DIR) -> int:
    """[계산 파일 정리]: the kept answers go — their count."""
    if ds is None:
        return 0
    n = 0
    for f in (Path(ds) / dir_).glob("*.json"):  # (the index too)
        try:
            f.unlink()
            n += 1
        except OSError:
            pass
    return n
