"""0-가 A-3 · A-9 (U-83): the trace check of a release ZIP — what goes out, as it goes out.

    python scripts/trace_check.py <bundle.zip>      (exit 1 and the places on a hit)

The ZIP is read as it is (nothing rebuilt): every member's name, and the text of every member that decodes as UTF-8
(binary members — wheels, fonts, images — by name only). Words and the allowed places: config/trace_words.json (an allowed place: its files, its text and, for a data key, the
text around it).
Also: no source map (*.map, nor a sourceMappingURL line), one time for every member (S1-22), the ZIP's comment and
members carry no user name or local path (A-9가 · S1-20 · S1-21: path and e-mail shapes are word groups).
"""

from __future__ import annotations

import fnmatch
import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORDS = ROOT / "config" / "trace_words.json"
BINARY = (".whl", ".woff", ".woff2", ".ttf", ".otf", ".png", ".jpg", ".jpeg", ".gif", ".avif", ".ico", ".webp", ".pyd", ".dll", ".so",
          ".exe", ".zip", ".gz", ".parquet", ".xlsx")


def load(path: Path = WORDS) -> tuple[dict[str, list[re.Pattern]], list[dict], list[str]]:
    """The groups (compiled), the allow lines and the problems of the word file itself (an allow line without a reason …)."""
    cfg = json.loads(path.read_text(encoding="utf-8"))
    groups = {g: [re.compile(x, re.I) for x in xs] for g, xs in cfg.get("groups", {}).items()}
    problems = []
    allow = []
    for i, a in enumerate(cfg.get("allow", [])):
        if not str(a.get("why", "")).strip():
            problems.append(f"허락 목록 {i + 1}번째 줄에 까닭(why)이 없음: {a}")
        elif not a.get("path") or not a.get("text"):
            problems.append(f"허락 목록 {i + 1}번째 줄에 path · text 가 없음: {a}")
        else:
            allow.append(a)
    return groups, allow, problems


def _allowed(rel: str, hit: str, allow: list[dict], around: str = "") -> bool:
    """An allow line takes a hit of its text in its files — and, when it names `around` (a regular expression), only where
    the text around the hit (20 characters each side) matches it: a data key, not the same word in a comment beside it."""
    return any(fnmatch.fnmatch(rel, a["path"]) and hit.lower() == str(a["text"]).lower()
               and (not a.get("around") or re.search(a["around"], around)) for a in allow)


def scan_text(rel: str, text: str, groups: dict[str, list[re.Pattern]], allow: list[dict]) -> list[str]:
    out = []
    for no, line in enumerate(text.splitlines(), 1):
        for g, pats in groups.items():
            for p in pats:
                for m in p.finditer(line):
                    near = line[max(0, m.start() - 20):m.end() + 20]
                    if not _allowed(rel, m.group(0), allow, near):
                        s = max(0, m.start() - 30)
                        out.append(f"{rel}:{no} [{g}] …{line[s:m.end() + 30].strip()}…" + _moved(rel, m.group(0), allow, near))
    return out


def _moved(rel: str, hit: str, allow: list[dict], near: str) -> str:
    """(검토 S7-79 §1) A hit an allow line would take in another file — the chunk it moved to, said (the line is not widened)."""
    for a in allow:
        if hit.lower() == str(a["text"]).lower() and a.get("around") and re.search(a["around"], near) and not fnmatch.fnmatch(rel, a["path"]):
            return f" — 허락 줄 '{a['path']}' 의 글과 같음: 조각이 '{rel}' 로 옮겼음"
    return ""


def check_zip(zip_path: Path, words: Path = WORDS, home_hints: tuple[str, ...] = ()) -> list[str]:
    """Problems of a release ZIP (empty = clean). home_hints: strings that must not appear (the builder's user name, home folder)."""
    groups, allow, problems = load(words)
    with zipfile.ZipFile(zip_path) as z:
        if z.comment:
            problems.append(f"ZIP 의 설명(comment)이 비어 있지 않음: {z.comment[:80]!r}")
        names = z.namelist()
        tops = {n.split("/", 1)[0] for n in names}
        top = next(iter(tops)) if len(tops) == 1 else ""
        if len(tops) != 1:
            problems.append(f"맨 위 폴더가 하나가 아님: {sorted(tops)[:5]}")
        for info in z.infolist():
            n = info.filename
            rel = n[len(top) + 1:] if top and n.startswith(top + "/") else n
            if info.is_dir():
                continue
            if rel.endswith(".map"):
                problems.append(f"소스 지도가 들어 있음: {rel}")
            if info.date_time != z.infolist()[0].date_time:  # (REVIEW_S1_2 S1-22: one time for every member)
                problems.append(f"{rel}: 파일의 시각이 다른 파일과 다름 {info.date_time} — 만든 때가 드러남")
            for g, pats in groups.items():  # names too (a file or folder named after a word)
                for p in pats:
                    for m in p.finditer(n):
                        if not _allowed(rel, m.group(0), allow):
                            problems.append(f"{rel} [이름 · {g}] {m.group(0)}")
            if info.extra:
                problems.append(f"{rel}: 압축 도구의 덧붙인 정보(extra)가 있음 — {len(info.extra)} 바이트")
            if rel.lower().endswith(BINARY):
                continue
            try:
                text = z.read(n).decode("utf-8")
            except UnicodeDecodeError:
                continue
            problems += scan_text(rel, text, groups, allow)
            if rel.endswith((".js", ".css", ".mjs")) and "sourceMappingURL=" in text:  # (S1-24: a pointer without the .map)
                problems.append(f"{rel}: 소스 지도를 가리키는 줄(sourceMappingURL)이 남음")
            for h in home_hints:
                if h and h in text:
                    problems.append(f"{rel}: 만든 PC 의 흔적({h!r})")
    return problems


def main() -> None:
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(errors="backslashreplace")
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    p = check_zip(Path(sys.argv[1]), home_hints=(str(Path.home()),))
    for x in p[:200]:
        print(x)
    print("흔적 검사: 깨끗함" if not p else f"흔적 검사: {len(p)}곳 걸림")
    raise SystemExit(1 if p else 0)


if __name__ == "__main__":
    main()
