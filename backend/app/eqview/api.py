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


def cell_rolls(rolls_all: pd.DataFrame, rows: pd.DataFrame, eq: str, model: str | None, ph: str, frm: str | None, to: str | None) -> dict:
    """걸음 6 (S7_차례1_걸음0 §8 — the cell's rolls): one cell of a map (map A: equipment × phenomenon · map B: equipment ×
    model × phenomenon) → its rolls inside the target's period, newest first, each with whether its labels are read and
    whether the phenomenon could be seen · came out · its size. The same rolls and counts as the map's cell (the current
    row_fp only — a roll whose bars changed is 'not read' until the job reads it again)."""
    if ph not in FAMILIES:
        raise ValueError(f"unknown phenomenon {ph!r}")
    t = target.select(rolls_all, [eq], [model] if model else None, frm, to)
    r = rows.merge(t[["roll", "row_fp"]], on=["roll", "row_fp"], how="inner") if len(rows) and len(t) else pd.DataFrame()
    have = {x["roll"]: x for x in r.to_dict("records")} if len(r) else {}
    out = []
    for x in t.sort_values("t0", ascending=False).to_dict("records"):
        h = have.get(x["roll"])
        v = h.get(f"{ph}_v") if h else None
        out.append({"roll": x["roll"], "product": x["product"], "t0": x["t0"], "n_bars": int(x["n_bars"]), "read": h is not None,
                    "seen": bool(h[f"{ph}_seen"]) if h else False, "hit": bool(h[f"{ph}_seen"] and h[f"{ph}_hit"]) if h else False,
                    "v": None if v is None or (isinstance(v, float) and v != v) else float(v)})
    seen = sum(1 for x in out if x["seen"])
    hit = sum(1 for x in out if x["hit"])
    return {"eq": eq, "model": model, "ph": ph, "rolls": out, "n": len(out), "seen": seen, "hit": hit}


def roll_marks(rolls_all: pd.DataFrame, rows: pd.DataFrame, ph: str, eqs: list[str] | None, models: list[str] | None,
               frm: str | None, to: str | None) -> dict:
    """차례 3 걸음 3 (검토 S7-37 §2 — the timeline's phenomenon marks): every roll of the target with its state for one
    phenomenon — 'hit' (seen and came out) · 'none' (seen, did not) · 'unseen' (read, could not be seen) · 'pending' (its
    labels not read yet — the current row_fp only, as the map's cell) — and per equipment n · read · seen · hit (the row's
    'k / n' and, while L1 runs, 'a / b'). The same rule as cell_rolls (the map's cell)."""
    if ph not in FAMILIES:
        raise ValueError(f"unknown phenomenon {ph!r}")
    t = target.select(rolls_all, eqs, models, frm, to)
    r = rows.merge(t[["roll", "row_fp"]], on=["roll", "row_fp"], how="inner") if len(rows) and len(t) else pd.DataFrame()
    have = {x["roll"]: x for x in r.to_dict("records")} if len(r) else {}
    out, per = [], {}
    for x in t.to_dict("records"):
        h = have.get(x["roll"])
        state = "pending" if h is None else "unseen" if not h[f"{ph}_seen"] else "hit" if h[f"{ph}_hit"] else "none"
        out.append({"eq": x["eq"], "product": x["product"], "roll": x["roll"], "state": state})
        e = per.setdefault(str(x["eq"]), {"n": 0, "read": 0, "seen": 0, "hit": 0})
        e["n"] += 1
        e["read"] += state != "pending"
        e["seen"] += state in ("hit", "none")
        e["hit"] += state == "hit"
    return {"ph": ph, "rolls": out, "eqs": per}


def roll_states(rolls_all: pd.DataFrame, rows: pd.DataFrame, eq: str, rolls: list[str]) -> dict:
    """U-180 (검토 S7-93a §2-1): the cause window's rolls of one equipment — every phenomenon's state per roll, read from the
    map's L1 labels by name (nothing reckoned again): 'hit' · 'none' · 'unseen' · 'pending' — the same rule as roll_marks
    (the current row_fp only). The window says, for a phenomenon not raised to a family, how many of its rolls showed it."""
    t = rolls_all[(rolls_all["eq"].astype(str) == str(eq)) & (rolls_all["roll"].astype(str).isin([str(r) for r in rolls]))] if len(rolls_all) else rolls_all
    r = rows.merge(t[["roll", "row_fp"]], on=["roll", "row_fp"], how="inner") if len(rows) and len(t) else pd.DataFrame()
    have = {x["roll"]: x for x in r.to_dict("records")} if len(r) else {}
    out: dict[str, dict[str, str]] = {}
    for x in t.to_dict("records"):
        h = have.get(x["roll"])
        out[str(x["roll"])] = {ph: ("pending" if h is None else "unseen" if not h[f"{ph}_seen"] else "hit" if h[f"{ph}_hit"] else "none") for ph in FAMILIES}
    return {"eq": eq, "phenomena": list(FAMILIES), "rolls": out, "missing": [r for r in rolls if str(r) not in out]}

