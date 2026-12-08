"""7-나 R3 (S7_rc6_걸음0_7나 §3-4 · 검토 S7-148 §2-2): the reference band of a roll window — per value the roll trend draws
(each mode row's and camera signal's growth g and start value d · ρ · jitter · parity), the other rolls of the same
equipment × model: the middle and 25 ~ 75 % · 5 ~ 95 % of their bars' values. Their series are the roll trend's own (the
kept roll files of this features version and these settings — a roll without one is left out, never made here). Pure:
the series are given."""
from __future__ import annotations

import numpy as np

MIN_ROLLS = 3  # (under it: no band — '같은 설비 × 모델의 롤이 모자람(n)')
QS = (("q05", 0.05), ("q25", 0.25), ("q50", 0.5), ("q75", 0.75), ("q95", 0.95))


def quant(vals: list) -> dict | None:
    """The five numbers (numpy linear — as lib/box) of the finite values, with their count; none: None."""
    x = np.asarray([v for v in vals if v is not None], float)
    x = x[np.isfinite(x)]
    if not len(x):
        return None
    return {**{k: round(float(np.quantile(x, q)), 4) for k, q in QS}, "n": int(len(x))}


def bands(series: list[dict]) -> dict:
    """The rolls' series (roll trend `series`) → {rows: {m: {g, d}}, cams: {name: {g, d}}, misc: {rho, jitter, parity}, rolls, bars}."""
    acc: dict = {"rows": {}, "cams": {}, "misc": {}}
    for s in series:
        for part in ("rows", "cams"):
            for name, r in (s.get(part) or {}).items():
                for k in ("g", "d"):
                    acc[part].setdefault(name, {}).setdefault(k, []).extend(r.get(k) or [])
        for k in ("rho", "jitter", "parity"):
            acc["misc"].setdefault(k, []).extend(s.get(k) or [])
    out = {part: {name: {k: quant(v) for k, v in kv.items()} for name, kv in acc[part].items()} for part in ("rows", "cams")}
    out["misc"] = {k: quant(v) for k, v in acc["misc"].items()}
    out["rolls"] = len(series)
    out["bars"] = sum(len(s.get("uids") or []) for s in series)
    return out
