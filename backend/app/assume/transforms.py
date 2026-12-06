"""만약 보기 걸음 1: the assumptions applied to a COPY of a bar's arrays (§2). Step 1 has the empty assumption only — the others
(M2 camera shake · M4 Datum again · P1 meander · P2 factors by how much) come in step 2."""
from __future__ import annotations

import numpy as np

KINDS = ("none",)  # (step 2: "M2", "M4", "P1", "P2" — the order of applying: M2 → M4 → P1 → P2)


def apply(x: dict, scenario: dict) -> np.ndarray:
    """The changed `actual` (a new array — x is never changed)."""
    actual = np.array(x["actual"], dtype=float, copy=True)
    for a in scenario.get("steps") or []:
        k = a.get("kind")
        if k == "none":
            continue
        raise ValueError(f"가정 '{k}' 는 아직 없음(만약 보기 걸음 2)")
    return actual
