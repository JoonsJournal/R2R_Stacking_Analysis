"""Recent DB errors for the field (FEEDBACK_1127 F9 ② · ③) — `barshape.diag`'s lines, from the server's own log folder.

    .venv\\Scripts\\python -m app.diag [-n 5] [--log-dir DIR]        (from backend/)

`barshape.diag` reads the program folder's data/logs; a PC whose data folder moved (r2r_home.txt · R2R_HOME) writes
errors.jsonl elsewhere (app.paths.logs_dir). This reads there, and adds under an internal error the project's
frames (file:line function — no values, paths or names). barshape.diag itself is not changed: every barshape/*.py
is in the engine key (a change there would make every data set 'needs computing').
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from barshape import diag as base

from . import paths

FRAME = re.compile(r"[\w./\\-]+\.py:\d+ [\w<>]+")


def recent(log_dir: Path, n: int) -> list[str]:
    f = log_dir / "errors.jsonl"
    if not f.exists():
        return []
    out = []
    for raw in f.read_text(encoding="utf-8").splitlines()[-max(1, n):]:
        try:
            r = json.loads(raw)
        except ValueError:
            continue
        out.append(base.line(r))
        fr = [x for x in (r.get("frames") or []) if isinstance(x, str) and FRAME.fullmatch(x)]
        if fr:
            out.append("    ↳ " + " → ".join(fr))
    return out


def main(argv: list[str] | None = None) -> None:
    for st in (sys.stdout, sys.stderr):
        if hasattr(st, "reconfigure"):
            st.reconfigure(errors="backslashreplace")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("-n", type=int, default=20, help="최근 몇 건 (기본 20)")
    ap.add_argument("--log-dir", default=None, help="기본: 서버의 기록 폴더(app.paths.logs_dir)")
    a = ap.parse_args(argv)
    d = Path(a.log_dir) if a.log_dir else paths.logs_dir()
    lines = recent(d, a.n)
    print(f"기록 폴더: {d.name}/ · {len(lines)} 줄" if lines else f"기록 없음 ({d.name}/errors.jsonl)")
    for ln in lines:
        print(ln)


if __name__ == "__main__":
    main()
