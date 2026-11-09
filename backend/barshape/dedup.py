"""Duplicate / conflict detection before any index computation (D1 §9).

content_hash: normalised data rows (formats.content_hash) — same hash = same data, keep one.
identity: equipment + product + file-name time + bar number — same identity with a different
hash = conflict; default keeps the version with more rows (the user can override per identity).
Hashes already in the active dataset are skipped ("이미 로드됨"); hashes found in other datasets
are loaded but reported ("다른 데이터셋에도 있음").
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .formats import RawFile


def identity_key(identity: tuple) -> str:
    return "|".join(str(x) for x in identity)


@dataclass
class ExistingFile:
    content_hash: str
    identity: str
    n_rows: int
    source: str


@dataclass
class DedupResult:
    accepted: list[RawFile] = field(default_factory=list)
    duplicates: list[dict] = field(default_factory=list)
    already_loaded: list[dict] = field(default_factory=list)
    also_in_other: list[dict] = field(default_factory=list)
    conflicts: list[dict] = field(default_factory=list)
    replace_hashes: set = field(default_factory=set)  # existing files superseded by a conflict choice


def dedup(cands: list[RawFile], existing: list[ExistingFile] | None = None,
          other: dict[str, list[str]] | None = None, overrides: dict[str, str] | None = None) -> DedupResult:
    """cands in upload order. other: content_hash -> names of other datasets holding it.
    overrides: identity_key -> chosen content_hash."""
    existing = existing or []
    other = other or {}
    overrides = overrides or {}
    res = DedupResult()
    by_hash: dict[str, RawFile] = {}
    ex_hash = {e.content_hash: e for e in existing}
    for r in cands:
        if r.content_hash in by_hash:
            res.duplicates.append({"source": r.source, "same_as": by_hash[r.content_hash].source,
                                   "content_hash": r.content_hash})
            continue
        if r.content_hash in ex_hash:
            res.already_loaded.append({"source": r.source, "existing": ex_hash[r.content_hash].source,
                                       "content_hash": r.content_hash})
            by_hash[r.content_hash] = r
            continue
        by_hash[r.content_hash] = r
    fresh = [r for h, r in by_hash.items() if h not in ex_hash]
    ex_ident = {e.identity: e for e in existing}
    groups: dict[str, list[RawFile]] = {}
    for r in fresh:
        groups.setdefault(identity_key(r.identity), []).append(r)
    for ident, rs in groups.items():
        ex = ex_ident.get(ident)
        if len(rs) == 1 and ex is None:
            res.accepted.append(rs[0])
            continue
        options = ([{"source": ex.source, "content_hash": ex.content_hash, "n_rows": ex.n_rows, "in_dataset": True}]
                   if ex else [])
        options += [{"source": r.source, "content_hash": r.content_hash, "n_rows": int(len(r.layer)),
                     "in_dataset": False} for r in rs]
        chosen = overrides.get(ident)
        if chosen not in {o["content_hash"] for o in options}:
            chosen = max(options, key=lambda o: o["n_rows"])["content_hash"]  # ties: first listed (existing)
        res.conflicts.append({"identity": ident, "options": options, "chosen": chosen,
                              "default": max(options, key=lambda o: o["n_rows"])["content_hash"]})
        for r in rs:
            if r.content_hash == chosen:
                res.accepted.append(r)
        if ex and ex.content_hash != chosen:
            res.replace_hashes.add(ex.content_hash)
    for r in res.accepted:
        if r.content_hash in other:
            res.also_in_other.append({"source": r.source, "datasets": other[r.content_hash]})
    return res
