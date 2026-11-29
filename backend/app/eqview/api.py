"""The map's answer (S7_차례1_걸음0 §4): one question → its name (analysis · the target's key · the stamp) · the L1
progress inside the target (a / b — not the data set's) · the map. Pure given the tables; main.py's route gives them."""
from __future__ import annotations

import pandas as pd

from . import maps, target
from .measure import FAMILIES
from .split import split


def split_cells(rolls: pd.DataFrame, rows: pd.DataFrame, ph: str) -> dict[tuple[str, str], list[int]]:
    """The target's rows of one phenomenon → (eq, model) → each READ roll's 0 / 1 (current row_fp only)."""
    if rows.empty:
        return {}
    r = rows.merge(rolls[["roll", "row_fp"]], on=["roll", "row_fp"])
    r = r[r[f"{ph}_seen"].astype(bool)]
    out: dict[tuple[str, str], list[int]] = {}
    for (e, m), g in r.groupby(["eq", "product"]):
        out[(str(e), str(m))] = [int(x) for x in g[f"{ph}_hit"].astype(bool)]
    return out


def l1_of(rolls: pd.DataFrame, rows: pd.DataFrame, state: str) -> dict:
    """a / b inside the target: the rolls in reach with a current row / all in reach (capped: some cell past CAP)."""
    reach = maps._reach(rolls)
    have = set() if rows.empty else set(rows.merge(rolls[["roll", "row_fp"]], on=["roll", "row_fp"])["roll"])
    return {"done": int(reach["roll"].isin(have).sum()), "total": len(reach), "state": state,
            "capped": bool((rolls.groupby(["eq", "product"]).size() > maps.CAP).any()) if len(rolls) else False}


def answer(rolls_all: pd.DataFrame, rows: pd.DataFrame, kind: str, ph: str | None, eqs: list[str] | None, models: list[str] | None,
           frm: str | None, to: str | None, file_stamp: str, set_stamp: str, state: str, piece: str = "grid") -> dict:
    t = target.select(rolls_all, eqs, models, frm, to)
    if kind == "A":
        m = maps.map_a(t, rows)
    else:
        if ph not in FAMILIES:
            raise ValueError(f"unknown phenomenon {ph!r}")
        m = maps.map_b(t, rows, ph)
    l1 = l1_of(t, rows, state)
    name = {"analysis": "eqview.map", "kind": kind, "ph": ph, "piece": piece, "target": target.key(eqs, models, frm, to),
            "stamp": {"l1": f"{file_stamp}#{l1['done']}", "set": set_stamp}}
    out = {"name": name, "l1": l1, "map": m}
    if piece == "split":  # (map B's strips — the split's words; its draws seeded by the answer's own stamp: the same answer, the same intervals)
        if kind != "B":
            raise ValueError("piece=split is map B's")
        out["split"] = split(split_cells(t, rows, ph), f"{name['target']}|{ph}|{name['stamp']['l1']}")
    return out
