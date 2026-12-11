"""검토 S7-178 ①: the load's lines go to the screen (조정 요약 · the load window's 자세히 · the status line) — no server folder or
file name and no whole exception text in them (those go to the server's own log); a roll as the screen names it (no '@start')."""
import re
from pathlib import Path

SRC = (Path(__file__).resolve().parents[1] / "app" / "jobs" / "__init__.py").read_text(encoding="utf-8")
LINES = [m.group(0) for m in re.finditer(r'job\.log\(\s*"(?:warn|warning|info|error|dup)",[^\n]*(?:\n\s+f?"[^\n]*)?', SRC)]


def test_there_are_lines_to_check():
    assert len(LINES) > 20


def test_no_server_file_names_or_whole_errors_on_the_screen():
    # (격리: formats.QuarantineError's own sentence about the user's file — '파일명 규칙 불일치' … — with the user's own file name)
    bad = [x for x in LINES if "격리:" not in x and re.search(r"\.json|\.parquet|pattern_nominal|/data/|\{e\}|\{e!r\}|\{exc\}|\{err!r\}", x)]
    assert bad == []


def test_rolls_are_named_as_on_screen():
    head = [x for x in LINES if "앞 잘림" in x or "{msg} {len(rep[k])}" in x]
    assert head and all("split('@')[0]" in x for x in head)
