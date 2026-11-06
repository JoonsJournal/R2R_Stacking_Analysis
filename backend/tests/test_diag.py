"""barshape.diag: one masked line per recent DB error (class · stage · elapsed · exception · code location
· error number · request ID); nothing identifying gets out even if it slipped into a field."""

from __future__ import annotations

import io
import json
import time
from contextlib import redirect_stdout

from barshape import diag
from barshape.dbsource import errors


def test_recent_errors_are_one_masked_line_each(tmp_path):
    err = errors.classify(TimeoutError("timed out"), "미리보기 · 행 수 집계", time.perf_counter() - 12.3)
    errors.record(err, "rid123", tmp_path)
    leak = {"at": "2026-11-09T09:01:02", "kind": "internal", "category": "내부 오류",
            "stage": "미리보기 · SEQ4 MODEL-Y2 2026-11-03 08:00:00 'sa' 10.1.2.3:1433 db.company.local 1234567",
            "elapsed_s": 0.4, "code": None, "exc": "KeyError", "where": "app/db.py:127", "request_id": "r2"}
    with (tmp_path / "errors.jsonl").open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(leak, ensure_ascii=False) + "\n" + "not json\n")
    lines = diag.recent(tmp_path, 10)
    assert len(lines) == 2
    assert lines[0].split(" · ")[1:5] == ["조회 시간 초과", "미리보기", "행 수 집계", f"{err.elapsed_s:.1f}s"]
    assert "TimeoutError" in lines[0] and "요청 rid123" in lines[0]
    out = lines[1]
    for secret in ("SEQ4", "MODEL-Y2", "2026-11-03", "'sa'", "10.1.2.3", "db.company.local", "1234567"):
        assert secret not in out, secret
    assert "app/db.py:127" in out and "KeyError" in out and "오류 번호 없음" in out


def test_cli_prints_header_and_lines(tmp_path):
    errors.record(errors.classify(PermissionError("denied"), "DB 연결", time.perf_counter()), "r9", tmp_path)
    buf = io.StringIO()
    with redirect_stdout(buf):
        diag.main(["-n", "5", "--log-dir", str(tmp_path)])
    text = buf.getvalue()
    assert "최근 오류 1건" in text and "권한" in text and "요청 r9" in text
    buf = io.StringIO()
    with redirect_stdout(buf):
        diag.main(["--log-dir", str(tmp_path / "none")])
    assert "기록된 오류 없음" in buf.getvalue()
