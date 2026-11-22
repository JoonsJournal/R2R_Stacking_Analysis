"""Recent DB errors in one line each, safe to copy out of the production PC (2-10):

    uv run python -m barshape.diag [-n 20] [--log-dir DIR]        (from backend/)

Each line: when · 분류 · 단계 · 경과 · 예외 종류 · 코드 위치(파일:줄) · 오류 번호 · 요청 ID — from
data/logs/errors.jsonl (written by barshape.dbsource.errors for every classified DB error). Nothing
else is printed: no measured values, equipment or model names, times inside messages, SQL, hosts or
users — free-text fields are masked once more here in case one slipped in.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_MASKS = [
    (re.compile(r"'[^']*'|\"[^\"]*\""), "'…'"),                       # quoted values (names, users, objects)
    (re.compile(r"\b\d{4}-\d{2}-\d{2}[ T]?\d{0,2}:?\d{0,2}:?\d{0,2}(\.\d+)?\b"), "<시각>"),
    (re.compile(r"\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b"), "<호스트>"),     # IPv4[:port]
    (re.compile(r"\b[\w-]+(\.[\w-]+){2,}\b"), "<호스트>"),             # dns names a.b.c
    (re.compile(r"\b[A-Za-z0-9]+[-_][A-Za-z0-9_-]+\b"), "<이름>"),     # joined codes: MODEL-Y, R2R_01, EQ-12
    (re.compile(r"\b(?=\w*\d)(?=\w*[A-Za-z])\w+\b"), "<이름>"),          # letters + digits: SEQ4, CL05A405
    (re.compile(r"\b\d{5,}\b"), "<수>"),                              # long numbers (indices, values)
]


def mask(text: str | None) -> str:
    if not text:
        return ""
    out = str(text)
    for rx, rep in _MASKS:
        out = rx.sub(rep, out)
    return out


def _where(w: str | None) -> str:
    """file:line stays (code location), anything else in it is masked."""
    m = re.fullmatch(r"([\w./\\-]+\.py):(\d+)", w or "")
    return f"{m.group(1)}:{m.group(2)}" if m else mask(w)


def line(r: dict) -> str:
    code = f"오류 {int(r['code'])}" if isinstance(r.get("code"), int) else "오류 번호 없음"
    return " · ".join([str(r.get("at", "?"))[:19], mask(r.get("category")) or "?", mask(r.get("stage")) or "?",
                       f"{float(r.get('elapsed_s') or 0):.1f}s", mask(r.get("exc")) or "?", _where(r.get("where")) or "?",
                       code, f"요청 {r.get('request_id') or '-'}"])


def recent(log_dir: Path, n: int) -> list[str]:
    f = log_dir / "errors.jsonl"
    if not f.exists():
        return []
    rows = []
    for raw in f.read_text(encoding="utf-8").splitlines()[-max(1, n):]:
        try:
            rows.append(json.loads(raw))
        except ValueError:
            continue
    return [line(r) for r in rows]


def main(argv: list[str] | None = None) -> None:
    for st in (sys.stdout, sys.stderr):
        if hasattr(st, "reconfigure"):
            st.reconfigure(errors="backslashreplace")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("-n", type=int, default=20, help="최근 몇 건 (기본 20)")
    ap.add_argument("--log-dir", default=os.environ.get("R2R_LOG_DIR") or str(ROOT / "data" / "logs"))
    a = ap.parse_args(argv)
    lines = recent(Path(a.log_dir), a.n)
    print(f"R2R 진단 — 최근 오류 {len(lines)}건 ({Path(a.log_dir) / 'errors.jsonl'})")
    print("시각 · 분류 · 단계 · 경과 · 예외 종류 · 코드 위치 · 오류 번호 · 요청 ID")
    for x in lines:
        print(x)
    if not lines:
        print("(기록된 오류 없음)")


if __name__ == "__main__":
    main()
