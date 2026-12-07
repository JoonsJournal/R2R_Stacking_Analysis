"""7-나 걸음 3 (R2): an equipment-wide factor → 'eq' · one roll's factor → 'roll' · the bar's alone → 'bar' · small → none ·
under 20 bars the equipment's own · under 6 bars of the roll: never 'roll'."""
import json

import pandas as pd

from app import factorlevels as F


def _bf():
    rows = []
    for r in range(4):
        for b in range(8):
            f = {"tilt": 3.0, "bow": 5.0 if r == 1 else 0.5, "twist": 0.2}
            if r == 2 and b == 3:
                f["twist"] = 4.0
            rows.append({"uid": f"u{r}{b}", "equip_id": "EQ1", "product": "M1", "roll_id": f"R{r}", "status": "valid", "margin_factors": json.dumps(f)})
    return pd.DataFrame(rows)


def test_the_chips():
    bf = _bf()
    a = {x["key"]: x for x in F.levels(bf, "u10")["factors"]}
    assert a["tilt"]["chip"] == "eq" and a["bow"]["chip"] == "roll" and a["twist"]["chip"] is None
    b = {x["key"]: x for x in F.levels(bf, "u23")["factors"]}
    assert b["twist"]["chip"] == "bar" and b["twist"]["n_roll"] == 8
    assert F.levels(bf, "u10")["scope"] == "eqm" and F.levels(bf, "nope") is None


def test_few_bars():
    bf = _bf()
    small = bf[bf["roll_id"].isin(["R0", "R1"])].copy()
    small.loc[small["roll_id"] == "R1", "uid"] = [f"v{i}" for i in range(8)]
    out = F.levels(small, "v0")
    assert out["scope"] == "eq"  # (16 bars < 20: the equipment's)
    few = bf[~((bf["roll_id"] == "R1") & (bf["uid"] > "u13"))]
    c = {x["key"]: x for x in F.levels(few, "u10")["factors"]}
    assert c["bow"]["roll"] is None and c["bow"]["chip"] == "bar"  # (4 bars of the roll: not told)
