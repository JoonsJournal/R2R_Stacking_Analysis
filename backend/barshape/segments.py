"""Restart splitting and NG labelling of one raw file (D1 §4).

Rows are put in stacking order (StackTime ascending; equal times keep reverse file order, i.e. the
original stacking order of a newest-first export). A new segment starts wherever LayerNum drops to
≤ the previous row. Policy `last_valid`: the last segment is the bar, earlier ones are aborted
NG segments; `all_ng`: every segment of a restarted file is NG.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime

import numpy as np

from .formats import RawFile

POLICIES = ("last_valid", "all_ng")


@dataclass
class Segment:
    uid: str
    label: str  # "Bar8" / "Bar8-NG1"
    status: str  # valid | ng
    equip: str
    product: str
    bar_no: int
    file_ts: datetime | None
    seg_no: int  # 1-based, chronological
    n_segments: int
    layer_idx: np.ndarray  # (N,) ascending
    fp: np.ndarray  # (N, n_ch, 2), channels as RawFile.channels
    grade: np.ndarray | None
    time: np.ndarray | None
    start_time: datetime | None
    source: str
    content_hash: str
    flags: dict = field(default_factory=dict)
    roll: str | None = None  # roll id from the source (DB); None = estimated
    src: dict = field(default_factory=dict)  # source facts of the bar (RawFile.src)
    extra: dict = field(default_factory=dict)  # per-layer arrays beside fp (RawFile.extra), layer order

    @property
    def n_layers(self) -> int:
        return len(self.layer_idx)


def make_uid(equip: str, product: str, file_ts: datetime | None, bar_no: int, seg_no: int) -> str:
    ts = file_ts.strftime("%Y%m%dT%H%M%S") if file_ts else "-"
    return f"{equip}|{product}|{ts}|Bar{bar_no}|S{seg_no}"


def stacking_order(raw: RawFile) -> np.ndarray:
    """Row permutation into stacking order."""
    pos = np.arange(len(raw.layer))
    if raw.time is not None:
        t = raw.time.astype("datetime64[us]").astype(np.int64)
        return np.lexsort((-pos, t))  # time ascending, ties: later file row first
    return pos[::-1] if raw.row_order == "desc" else pos


def split(raw: RawFile, policy: str = "last_valid", min_layers: int = 20) -> list[Segment]:
    if policy not in POLICIES:
        raise ValueError(f"restart_policy must be one of {POLICIES}")
    order = stacking_order(raw)
    lay = raw.layer[order]
    cuts = np.nonzero(lay[1:] <= lay[:-1])[0] + 1
    bounds = [0, *cuts.tolist(), len(lay)]
    n = len(bounds) - 1
    out: list[Segment] = []
    for s in range(n):
        idx = order[bounds[s]:bounds[s + 1]]
        idx = idx[np.argsort(raw.layer[idx], kind="stable")]  # ascending LayerNum for storage
        li = raw.layer[idx]
        ng = policy == "all_ng" and n > 1 or (policy == "last_valid" and s < n - 1)
        flags: dict = {}
        expected = np.arange(1, li.max() + 1) if len(li) else np.array([], int)
        missing = np.setdiff1d(expected, li)
        if len(missing):
            flags["missing_layers"] = missing.tolist()
        dup = li[1:][np.diff(li) == 0]
        if len(dup):
            flags["duplicate_layers"] = dup.tolist()
        if len(li) and li[0] != 1:
            flags["first_layer"] = int(li[0])
        if len(li) < min_layers:
            flags["too_short"] = True
        if not ng and n > 1:
            flags["restarts"] = n - 1
        if ng:
            flags["aborted_at_layer"] = int(li.max()) if len(li) else 0
        total = raw.src.get("total_layer")
        # DB: NG when the last LAYER_NO ≠ TOTAL_LAYER (ended or still stacking short, or overran) — kept for diagnosis
        short = not ng and total and len(li) and int(li[-1]) != int(total)
        if short:
            flags["short_of_total"] = [int(li[-1]), int(total)]
        seg_no = s + 1
        ng_no = s + 1  # NG numbering is chronological
        label = f"Bar{raw.bar_no}-NG{ng_no}" if ng else f"Bar{raw.bar_no}-미완" if short else f"Bar{raw.bar_no}"
        t = raw.time[idx] if raw.time is not None else None
        start = None
        if raw.time is not None and len(idx):
            start = t.min().astype("datetime64[us]").item()
        elif raw.file_ts is not None:
            start = raw.file_ts
        out.append(Segment(
            uid=make_uid(raw.equip, raw.product, raw.file_ts, raw.bar_no, seg_no), label=label,
            status="ng" if ng or short else "valid", equip=raw.equip, product=raw.product, bar_no=raw.bar_no,
            file_ts=raw.file_ts, seg_no=seg_no, n_segments=n, layer_idx=li, fp=raw.fp[idx],
            grade=raw.grade[idx] if raw.grade is not None else None, time=t, start_time=start,
            source=raw.source, content_hash=raw.content_hash, flags=flags,
            roll=raw.roll, src=dict(raw.src), extra={k: np.asarray(v)[idx] for k, v in raw.extra.items()},
        ))
    return out
