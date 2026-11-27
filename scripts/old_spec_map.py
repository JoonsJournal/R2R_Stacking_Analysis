"""U-137 (review S5-15b §2): the old frame's e2e specs a change touches — for the daytime runs (the full run is once a night).

A spec is tied to a source file when it names one of the file's test ids (`data-testid="…"` · `testid="…"`) or the file's
own component name. Given changed files (default: what `git diff --name-only <base>` lists under frontend/src), prints
the specs to run, then the command. A file with no test id and no spec naming it is said so — run its screen's folder.

Usage: python scripts/old_spec_map.py [--base <ref>] [--run] [file …]
  --run: run the specs here (as a list — review S5-21: a shell may pass a pasted list as ONE filter) and fail when the
  files Playwright ran are not the files mapped.
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FE = ROOT / "frontend"
SPECS = sorted((FE / "e2e").glob("*.spec.ts"))
TID = re.compile(r"""(?:data-testid|testid)\s*=\s*\{?\s*["'`]([A-Za-z0-9_\-:.]+)["'`]""")


def ids_of(src: Path) -> set[str]:
    try:
        text = src.read_text(encoding="utf-8")
    except OSError:
        return set()
    return {m.group(1) for m in TID.finditer(text) if "${" not in m.group(1)}


def specs_for(src: Path, spec_text: dict[Path, str]) -> list[Path]:
    ids = ids_of(src)
    name = src.stem
    out = []
    for sp, text in spec_text.items():
        if any(f"'{i}'" in text or f'"{i}"' in text or f"={i}]" in text or f"={i}\"" in text for i in ids) or re.search(rf"\b{re.escape(name)}\b", text):
            out.append(sp)
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--base", default="HEAD~1")
    ap.add_argument("--run", action="store_true")
    ap.add_argument("files", nargs="*")
    a = ap.parse_args()
    files = a.files or subprocess.run(["git", "diff", "--name-only", a.base, "--", "frontend/src"], cwd=ROOT,
                                      capture_output=True, text=True, check=True).stdout.split()
    old = [ROOT / f for f in files if re.match(r"frontend/src/(views|components|shell|lib|hooks)/", f) and not f.endswith((".test.ts", ".test.tsx"))]
    if not old:
        print("옛 틀 파일의 바뀜 없음 — 걸린 spec 없음")
        return 0
    spec_text = {sp: sp.read_text(encoding="utf-8") for sp in SPECS}
    hit: set[Path] = set()
    for f in old:
        s = specs_for(f, spec_text)
        print(f"{f.relative_to(ROOT)}: {len(s)} spec{'' if s else ' — 이 파일의 화면 폴더 전부를 돌릴 것'}")
        hit.update(s)
    if hit:
        names = " ".join(sorted(str(p.relative_to(FE)) for p in hit))
        print(f"\n돌릴 것({len(hit)}): cd frontend && npx playwright test --workers=1 {names}")
    if a.run and hit:
        specs = sorted(str(p.relative_to(FE)) for p in hit)
        r = subprocess.run(["npx", "playwright", "test", "--workers=1", "--reporter=list", *specs], cwd=FE, capture_output=True, text=True)
        out = re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", r.stdout + r.stderr)
        ran = {m.group(1) for m in re.finditer(r"›\s+(\S+\.spec\.ts):\d+", out)}
        tail = [ln.strip() for ln in out.splitlines() if re.match(r"\s*\d+ (passed|failed|flaky|skipped)", ln)]
        print(f"돈 spec 파일 {len(ran)} / 표 {len(specs)} · " + " · ".join(tail))
        bad = sorted({re.sub(r"\s+\(\d+(\.\d+)?m?s\)$", "", ln.strip().lstrip("✘x").strip()) for ln in out.splitlines() if ln.strip().startswith(("✘", "x "))})
        for ln in bad:  # (a failed try — kept or retried: flaky — named, so a flaky one is followed)
            print("짐(다시 해 본 것 포함): " + ln[:200])
        missing = sorted({s.split('/')[-1] for s in specs} - ran)
        if missing:
            print("돌지 않은 것: " + " ".join(missing))
        return 0 if r.returncode == 0 and not missing else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
