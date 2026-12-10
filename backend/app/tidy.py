"""검토 S7-164 · 165 덧 ①: the calculation files no key of today uses — counted (n · MB) and deleted only when the user presses
[정리]. Since U-201 ⑤ (the roll file's key = the roll's content) the files are kept over a load, so a growing roll leaves one
file a load behind it; what-if results pile up too.

  rolltrend/<key>.json   a roll file whose key is no current roll's key (content · settings · version) — unused
  whatif/<key>.*         all but the latest KEEP_WHATIF results (by time) — the recent what-ifs are kept

Kept: the files of today's keys · the phenomena label file (its own stamp drops it) · everything else in the folder. Only the
data set asked for (the request selects it — each browser its own; the keys are read from its bar table)."""

from __future__ import annotations

from pathlib import Path

KEEP_WHATIF = 20


def _roll_keys() -> set[str]:
    from .rolltrend import heavy
    from .store import store
    b = store.bf
    if b is None or b.empty:
        return set()
    g = b[["equip_id", "product", "roll_id"]].astype(str).drop_duplicates()
    return {f"{heavy.key(e, p, r)}.json" for e, p, r in g.itertuples(index=False)}


def unused(ds: Path) -> dict:
    """{n, bytes, by: {rolltrend, whatif}, files} — the files [정리] would delete (nothing deleted here)."""
    out: list[Path] = []
    by = {"rolltrend": 0, "whatif": 0}
    rt = ds / "rolltrend"
    if rt.is_dir():
        keep = _roll_keys()
        for f in rt.glob("*.json"):
            if f.name not in keep:
                out.append(f)
                by["rolltrend"] += 1
    wi = ds / "whatif"
    if wi.is_dir():
        stems: dict[str, list[Path]] = {}
        for f in wi.iterdir():
            if f.is_file():
                stems.setdefault(f.stem, []).append(f)
        order = sorted(stems, key=lambda s: max(x.stat().st_mtime for x in stems[s]), reverse=True)
        for s in order[KEEP_WHATIF:]:
            out.extend(stems[s])
            by["whatif"] += len(stems[s])
    size = 0
    for f in out:
        try:
            size += f.stat().st_size
        except OSError:
            pass
    return {"n": len(out), "bytes": size, "by": by, "files": out}


def clean(ds: Path) -> dict:
    """Delete what unused() names now (asked again here — a file made a moment ago is not taken) → {n, bytes, failed}."""
    u = unused(ds)
    n = size = failed = 0
    for f in u["files"]:
        try:
            s = f.stat().st_size
            f.unlink()
            n += 1
            size += s
        except OSError:
            failed += 1
    return {"n": n, "bytes": size, "failed": failed, "by": u["by"]}
