"""U-204 (검토 S7-181a · 181b · 181e · 걸음 0-b §9): [이 판에 맞추기] — the check of one data set (§9-1 ① · §9-2), read only.

`check(path)` → the health table: the stored form · engine key · a refused recompute / the rows the DB holds twice, by kind
(`app.dbrows.drop_repeated` — the one rule the loads use; counted here, nothing dropped) / NG pieces · usable bars / the dummy
and pre-rc5 marks / equipments whose displacement table is empty / no rows kept / disk — and the one thing to do:
  rebuild    the kept DB rows made into bars again (duplicates · dummies · cameras by today's rules) — needs db_rows.parquet
  recompute  the indices only (another engine key, no rows to rebuild from)
  none       nothing to fix (the precomputation may still be due — `prep`)
Kept in the data set's folder as `health.json` (store.REMADE) — not read again while the rows file (size · time), the rule's
version and the engine key are the same.
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Callable

from . import dbrows

FILE = "health.json"


def _stamp(path: Path, key: str | None) -> dict:
    f = path / "db_rows.parquet"
    st = f.stat() if f.exists() else None
    return {"rows_size": st.st_size if st else None, "rows_mtime": int(st.st_mtime) if st else None, "rule": dbrows.RULE, "key": key}


def duplicates(path: Path, progress: Callable[[int, int], None] | None = None) -> dict | None:
    """The kept DB rows' duplicates by kind, one equipment at a time (a duplicate never crosses equipments). None: no rows kept."""
    import pyarrow.parquet as pq
    f = path / "db_rows.parquet"
    if not f.exists():
        return None
    eqs = sorted({str(x) for x in pq.read_table(f, columns=["equip_name"]).column("equip_name").to_pylist() if x is not None})
    out = {"rows": pq.ParquetFile(f).metadata.num_rows, "dup_a": 0, "dup_b": 0, "dup_b_rounded": 0, "dup_b_dummy_diff": 0, "dup_c": 0, "other_values": 0, "bars": 0}
    for i, eq in enumerate(eqs):
        df = pq.read_table(f, filters=[("equip_name", "=", eq)]).to_pandas()
        _, rep = dbrows.drop_repeated(df)
        for k, r in (("dup_a", "dup_a"), ("dup_b", "dup_b"), ("dup_b_rounded", "dup_b_rounded"), ("dup_b_dummy_diff", "dup_b_dummy_diff"), ("dup_c", "dup_c"),
                     ("other_values", "same_place_other_values"), ("bars", "duplicate_bars")):
            out[k] += int(rep.get(r) or 0)
        if progress:
            progress(i + 1, len(eqs))
    return out


def _roll_fixes(path: Path) -> int:
    """The user's roll split corrections (rolls_override.json: split · merge) — carried by a rebuild (S7-188 §2-1)."""
    from barshape.dataset import ROLLS_OVERRIDE  # (the engine's own file — its name from the engine)
    f = path / ROLLS_OVERRIDE
    try:
        ov = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    except (OSError, ValueError):
        return 0
    return len(ov.get("split_before") or ()) + len(ov.get("merge_before") or ())


def check(path: Path, key: str | None = None, progress: Callable[[int, int], None] | None = None, again: bool = False) -> dict:
    """The health table of one data set folder (§9-2) and what to do (§9-1 ②). `key`: this version's engine key of its format."""
    import pandas as pd

    from .jobs import dummy_reload
    from .store import disp_missing
    path = Path(path)
    d = json.loads((path / "dataset.json").read_text(encoding="utf-8"))
    stamp = _stamp(path, key)
    kept = path / FILE
    if kept.exists() and not again:
        try:
            h = json.loads(kept.read_text(encoding="utf-8"))
            if h.get("stamp") == stamp:
                return h
        except (OSError, ValueError):
            pass
    bf = path / "bar_features.parquet"
    bft = pd.read_parquet(bf, columns=["status", "roll_id"]) if bf.exists() else None
    st = bft["status"].value_counts().to_dict() if bft is not None else {}
    ng_rolls = int(bft.loc[bft["status"] != "valid", "roll_id"].astype(str).nunique()) if bft is not None else 0
    import time as _t
    t0 = _t.time()
    dup = duplicates(path, progress)
    if dup:
        from . import eta
        eta.record("check", dup["rows"], _t.time() - t0)
    dm = disp_missing(path)
    h = {"stamp": stamp, "format": d.get("format"), "storage": d.get("storage"), "schema_version": d.get("schema_version"),
         "engine_current": (d.get("cache_key") == key) if key else None, "refused": (path / "engine_refused.json").exists(),
         "needs_reload": bool(d.get("needs_reload")), "dummy_reload": dummy_reload(d),
         "bars": {"valid": int(st.get("valid", 0)), "ng": int(sum(v for k, v in st.items() if k != "valid")), "ng_rolls": ng_rolls},
         "dup": dup, "disp_missing": dm, "rows_kept": dup is not None,
         "roll_fixes": _roll_fixes(path),
         "disk_free": shutil.disk_usage(path).free, "size": sum(p.stat().st_size for p in path.rglob("*") if p.is_file())}
    # the kept rows file is the rows as received (duplicates and all); the bars are what counts — duplicates are to fix only
    # when a load since the last rebuild went through an older rule (or said none)
    ups = d.get("uploads") or []
    last = max((i for i, u in enumerate(ups) if u.get("rebuild")), default=0)
    since = [u for u in ups[last:] if u.get("source") == "db"]
    h["rule_applied"] = bool(since) and all((u.get("rule") or 0) >= dbrows.RULE for u in since)
    dup_bad = bool(dup and (dup["dup_a"] or dup["dup_b"])) and not h["rule_applied"]
    rows_bad = dup_bad or h["dummy_reload"] or h["needs_reload"]  # (what only the rows can fix)
    # (S7-188 §2-3: without rows kept those cannot be fixed here — 'reload' (the same range loaded anew), never 'indices only' that
    #  would leave them as they are; an empty displacement table or another engine's indices are fixed by the recompute)
    h["todo"] = ("rebuild" if h["rows_kept"] else "reload") if rows_bad else "recompute" if (dm["n"] > 0 or h["engine_current"] is False) else "none"
    h["why"] = [w for w, on in (("dup", dup_bad), ("dummy", h["dummy_reload"]), ("pre_rc5", h["needs_reload"]),
                                ("disp", dm["n"] > 0), ("engine", h["engine_current"] is False)) if on]
    h["room"] = h["disk_free"] >= 2 * h["size"]
    try:
        kept.write_text(json.dumps(h, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass
    return h
