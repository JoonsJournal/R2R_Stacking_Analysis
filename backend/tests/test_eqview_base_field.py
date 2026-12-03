"""rc6 '성분 바탕' 걸음 1 시험 ② (S7_rc6_걸음0_성분_바탕 §6 — the step's accepting condition): on the scratch data, the field
survey's I line (the agreement's median · the share under 60 % · the nearest real bar's correlation) and D line (the share
over 2 × the usual) are the base's own numbers to the second decimal. The same kept files feed both (the newest per roll —
field_similar.read_kept's rule). Skipped where the scratch copy or the survey's code is not on this machine."""
from __future__ import annotations

import importlib.util
import json
import os
from pathlib import Path

import numpy as np
import pytest

from app.eqview import base as B

DS = Path(os.environ.get("R2R_BASE_FIELD_DS", str(Path.home() / "r2r_v070/scratch_l1/l1data/0ccb9893d0")))
FS = Path(os.environ.get("R2R_FIELD_SIMILAR", str(Path.home() / "Developer/R2R_Stacking_Analysis/docs/v070_review/tools/field_similar.py")))
pytestmark = pytest.mark.skipif(not (DS / "rolltrend").is_dir() or not FS.is_file(), reason="scratch data or field_similar.py not here")


def kept() -> list[dict]:
    best: dict = {}
    for p in sorted((DS / "rolltrend").glob("*.json")):
        try:
            h = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if not isinstance(h, dict) or "bars" not in h or "repeat" not in h:
            continue
        k = (str(h.get("equip_id")), str(h.get("product")), str(h.get("roll")))
        m = p.stat().st_mtime
        if k not in best or m > best[k][0]:
            best[k] = (m, h)
    return [h for _, h in best.values()]


def survey():
    spec = importlib.util.spec_from_file_location("field_similar", FS)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)  # type: ignore[union-attr]
    return mod


def test_the_survey_and_the_base_say_the_same():
    hs = kept()
    fs = survey()
    lines = fs.analyze([fs.reduce_roll(h, np) for h in hs], np)
    I = next(x for x in lines if x.startswith("I "))
    D = next(x for x in lines if x.startswith("D "))
    groups: dict = {}
    for h in hs:
        groups.setdefault(f"{h.get('equip_id')}|{h.get('product')}", []).append(B.reduce(h))
    bases = [B.build(rs, 30.0) for rs in groups.values()]
    agree = [b["agree"] for b in bases if b.get("agree") is not None]
    near = [b["near"] for b in bases if b.get("near") is not None]
    s = np.array([x["s_roll"] for b in bases for x in b["bars"] if x.get("s_roll") is not None])
    mine_I = f"{float(np.median(agree)):.0f} %(가운데 값) · 그 비율이 60 % 아래인 설비 x 모델 {100.0 * float(np.mean(np.asarray(agree) < 60)):.0f} % · 가장 가까운 실제 bar 의 상관 가운데 {float(np.median(near)):.2f} · 본 설비 x 모델 {len(agree)}"
    assert mine_I in I, (I, mine_I)
    mine_D = f"2 배 넘게 떨어진 bar {100.0 * (s > 2).mean():.1f} %"
    assert mine_D in D, (D, mine_D)
