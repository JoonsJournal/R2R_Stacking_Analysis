"""만약 보기 걸음 1 (§1): the results as files — <data set>/whatif/<key>.parquet (the bar rows) + <key>.json (the definition ·
the stamp · the sums · when). On a write, files of another data-set stamp are dropped (the key holds the stamp — they are old)."""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import pandas as pd

DIR = "whatif"


def write(ds: Path, k: str, stamp: str, defn: dict, rows: list[dict], sums: dict) -> Path:
    d = ds / DIR
    d.mkdir(parents=True, exist_ok=True)
    for meta in d.glob("*.json"):  # (another stamp: the data set changed — the old results go)
        try:
            if json.loads(meta.read_text(encoding="utf-8")).get("stamp") != stamp:
                meta.unlink(missing_ok=True)
                (d / f"{meta.stem}.parquet").unlink(missing_ok=True)
        except (OSError, ValueError):
            pass
    cols = ["uid", "roll", "eq", "product", "grade0", "grade1", "margin0", "margin1", "drop0", "drop1", "changed"]
    if any("twist0" in r for r in rows):  # (걸음 0 판 8 §3: an M1 result keeps its twist · tilt columns)
        cols += ["twist0", "twist1", "tilt0", "tilt1"]
    pd.DataFrame(rows, columns=cols).to_parquet(d / f"{k}.parquet", index=False)
    (d / f"{k}.json").write_text(json.dumps({"key": k, "stamp": stamp, "defn": defn, "sums": sums, "at": datetime.now().isoformat(timespec="seconds")}, ensure_ascii=False), encoding="utf-8")
    return d / f"{k}.parquet"


def read(ds: Path, k: str, stamp: str) -> tuple[dict, pd.DataFrame] | None:
    d = ds / DIR
    try:
        meta = json.loads((d / f"{k}.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if meta.get("stamp") != stamp:
        return None
    return meta, pd.read_parquet(d / f"{k}.parquet")
