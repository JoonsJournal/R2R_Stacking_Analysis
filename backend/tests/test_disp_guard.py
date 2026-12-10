"""검토 S7-165c 다: a save that would leave equipments with layer values but no computed displacement table is refused — the old
folder kept as it was (the field: 137 of 168 equipments lost theirs in a full recompute whose segments had no active cameras)."""
from __future__ import annotations

import pandas as pd
import pytest

from app import store as S


def _folder(tmp_path, eqs):
    ds = tmp_path / "abc"
    for e, n in eqs.items():
        (ds / "parts" / e).mkdir(parents=True)
        pd.DataFrame({"uid": [f"{e}-{i}" for i in range(n)], "x": range(n)}).to_parquet(ds / "parts" / e / "layer_disp.parquet")
        pd.DataFrame({"uid": [f"{e}-0"], "layer_idx": [1]}).to_parquet(ds / "parts" / e / "layers.parquet")
    return ds


class D:
    def __init__(self, ld_eqs, bf_eqs):
        self.info = {"id": "abc"}
        self.layer_disp = pd.DataFrame({"equip_id": [e for e in ld_eqs for _ in range(3)], "uid": range(3 * len(ld_eqs))}) if ld_eqs else pd.DataFrame()
        self.bar_features = pd.DataFrame({"equip_id": bf_eqs, "status": ["valid"] * len(bf_eqs)})
        self.spill_dir = None


def test_a_save_that_drops_an_equipments_displacement_table_is_refused(tmp_path, monkeypatch):
    ds = _folder(tmp_path, {"EQ1": 5, "EQ2": 5, "EQ3": 5})
    saved = []
    monkeypatch.setattr(S.dataset, "save", lambda data, root, **kw: saved.append(1) or root / "abc")
    with pytest.raises(S.DispLoss) as e:
        S.save_keeping(D(["EQ1"], ["EQ1", "EQ2", "EQ3"]), tmp_path)
    assert "2" in str(e.value) and "EQ2" in str(e.value) and not saved
    assert (ds / "parts" / "EQ2" / "layer_disp.parquet").exists()
    S.save_keeping(D(["EQ1", "EQ2", "EQ3"], ["EQ1", "EQ2", "EQ3"]), tmp_path)  # (all kept: saved)
    S.save_keeping(D(["EQ1", "EQ2"], ["EQ1", "EQ2"]), tmp_path)  # (EQ3's bars removed too — a real removal: saved)
    assert len(saved) == 2
