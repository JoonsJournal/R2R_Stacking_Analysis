"""검토 S7-181a §1-1 · 걸음 0-b §1-2: a save (더 받기 · 다시 계산 · 롤 나눔 · 판이 바뀌어 다시 만듦) replaces the data set's folder —
what the user put there by hand (확정 사례 · 설비 기록 · 롤 이력 · 보기 기본값) must come across, and every name the app writes
into a data set's folder must be on one of the kept lists (or be the engine's own)."""
from __future__ import annotations

import json
import re
from pathlib import Path

from barshape import dataset

from app import store as S

USER = {"cause_cases.json": [{"id": "c1", "memo": "확정"}], "equip_records.json": [{"id": "r1", "kind": "stop"}],
        "roll_history.json": {"E|R1": {"memo": "보관 3일"}}, "view_settings.json": {"metric": "Bow"}}


def test_the_users_own_files_survive_a_save(tmp_path):
    d = dataset.empty("t", "stacker_fpvalue_v1", ds_id="abc")
    S.save_keeping(d, tmp_path)
    for n, v in USER.items():
        (tmp_path / "abc" / n).write_text(json.dumps(v, ensure_ascii=False), encoding="utf-8")
    S.save_keeping(dataset.load(tmp_path / "abc"), tmp_path)  # (the save every 더 받기 · 다시 계산 ends in)
    for n, v in USER.items():
        assert json.loads((tmp_path / "abc" / n).read_text(encoding="utf-8")) == v, n


# Every file name the app joins onto a path, classified — a new name fails here until it is put in one place (S7-181a §1-2 ③).
ENGINE = {"dataset.json", "loads.json", "layers.parquet", "layer_disp.parquet", "segments.parquet", "bar_features.parquet", "db_rows.parquet"}
ELSEWHERE = {"thresholds.json", "rolltrend_overrides.json", "ports.json", "loader.json", "jobs.json", "display.json", "accumulate.json",
             "usage_counts.json", "terms.json", "site_stats.json", "rolltrend.json", "roll_matrix.json", "display_overrides.json", "cause.json",
             "cause_overrides.json", "accumulate_state.json", "eta_records.json"}  # (config · logs · the app's own folder — not a data set's)


def test_every_name_the_app_writes_into_a_path_is_classified():
    app = Path(S.__file__).resolve().parent
    found = set()
    for p in app.rglob("*.py"):
        found |= set(re.findall(r'(?:/ ?|_read\(|_write\(|n\()"([a-z_]+\.(?:json|parquet))"', p.read_text(encoding="utf-8")))
    assert len(found) > 20
    known = ENGINE | ELSEWHERE | set(S.USER_FILES) | set(S.DERIVED) | set(S.REMADE)
    assert found <= known, sorted(found - known)


def test_a_held_file_is_tried_again_then_said_and_nothing_lost(tmp_path, monkeypatch):
    """시험표 L (걸음 0-b §1-4): Windows refuses a rename while another program holds a file — save_keeping's own renames are tried
    again (0.5 s apart, 3 times) and go through; one never let go is said in words, and the user's files stay in the folder."""
    import pytest
    monkeypatch.setattr(S, "RENAME_WAIT_S", 0.01)
    d = dataset.empty("t", "stacker_fpvalue_v1", ds_id="abc")
    S.save_keeping(d, tmp_path)
    for n, v in USER.items():
        (tmp_path / "abc" / n).write_text(json.dumps(v, ensure_ascii=False), encoding="utf-8")
    real, fails = Path.rename, {"n": 0, "left": 2}

    def held(self, target):
        if self.name in USER and fails["left"] > 0:
            fails["left"] -= 1
            fails["n"] += 1
            raise PermissionError(13, "The process cannot access the file because it is being used by another process")
        return real(self, target)
    monkeypatch.setattr(Path, "rename", held)
    S.save_keeping(dataset.load(tmp_path / "abc"), tmp_path)  # (two refusals — then it goes through)
    assert fails["n"] == 2
    for n, v in USER.items():
        assert json.loads((tmp_path / "abc" / n).read_text(encoding="utf-8")) == v, n
    fails["left"] = 10 ** 6  # (never let go)
    with pytest.raises(PermissionError, match="다른 프로그램이 파일을 잡고 있음"):
        S.save_keeping(dataset.load(tmp_path / "abc"), tmp_path)
    monkeypatch.setattr(Path, "rename", real)
    for n, v in USER.items():
        assert json.loads((tmp_path / "abc" / n).read_text(encoding="utf-8")) == v, n
    assert not [p for p in tmp_path.iterdir() if ".keep-" in p.name]
