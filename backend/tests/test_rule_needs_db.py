"""K-2 (lesson 31): a test file that takes fixtures from a DB test file must carry the DB mark itself.

A DB test file = one whose module-level `pytestmark` names `needs_db`. A file that imports from it must either
carry `pytestmark = needs_db` too, or put `@needs_db` on every test that takes an imported name as an argument —
otherwise CI (no test SQL Server) runs that test and fails (rc2: the tag had to be made again).
docs/v070/arch/ARCH_시험.md 8장.
"""

from __future__ import annotations

import ast
from pathlib import Path

HERE = Path(__file__).resolve().parent


def _mentions_needs_db(node: ast.AST) -> bool:
    return any(isinstance(n, ast.Name) and n.id == "needs_db" for n in ast.walk(node))


def _file_marked(tree: ast.Module) -> bool:
    for n in tree.body:
        if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "pytestmark" for t in n.targets):
            if _mentions_needs_db(n.value):
                return True
    return False


def _tests(tree: ast.Module):
    for n in tree.body:
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name.startswith("test"):
            yield n
        elif isinstance(n, ast.ClassDef) and n.name.startswith("Test"):
            for m in n.body:
                if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef)) and m.name.startswith("test"):
                    yield m


def violations(sources: dict[str, str]) -> list[str]:
    """sources: module name → text. Returns 'file:test (names)' for each unmarked test taking a DB file's fixture."""
    trees = {name: ast.parse(text) for name, text in sources.items()}
    db_modules = {name for name, t in trees.items() if _file_marked(t)}
    out: list[str] = []
    for name, tree in trees.items():
        if _file_marked(tree):
            continue
        imported: set[str] = set()
        for n in tree.body:
            if isinstance(n, ast.ImportFrom) and n.module in db_modules:
                imported |= {a.asname or a.name for a in n.names}
        if not imported:
            continue
        for fn in _tests(tree):
            args = {a.arg for a in fn.args.args + fn.args.kwonlyargs}
            used = args & imported
            if used and not any(_mentions_needs_db(d) for d in fn.decorator_list):
                out.append(f"{name}:{fn.name} ({', '.join(sorted(used))})")
    return out


def test_the_checker_catches_and_passes():
    db = "pytestmark = needs_db\nimport pytest\n@pytest.fixture\ndef client():\n    return 1\n"
    bad = "from test_dbfile import client\ndef test_a(client):\n    pass\n"
    marked_file = "from dbtest import needs_db\nfrom test_dbfile import client\npytestmark = needs_db\ndef test_a(client):\n    pass\n"
    marked_test = "from dbtest import needs_db\nfrom test_dbfile import client\n@needs_db\ndef test_a(client):\n    pass\n"
    list_mark = "from dbtest import needs_db\nimport pytest\nfrom test_dbfile import client\npytestmark = [pytest.mark.slow, needs_db]\ndef test_a(client):\n    pass\n"
    not_taken = "from test_dbfile import client\ndef test_a():\n    pass\n"
    in_class = "from test_dbfile import client\nclass TestX:\n    def test_a(self, client):\n        pass\n"
    assert violations({"test_dbfile": db, "test_bad": bad}) == ["test_bad:test_a (client)"]
    assert violations({"test_dbfile": db, "test_x": marked_file}) == []
    assert violations({"test_dbfile": db, "test_x": marked_test}) == []
    assert violations({"test_dbfile": db, "test_x": list_mark}) == []
    assert violations({"test_dbfile": db, "test_x": not_taken}) == []
    assert violations({"test_dbfile": db, "test_x": in_class}) == ["test_x:test_a (client)"]


def test_every_test_file_follows_the_rule():
    sources = {p.stem: p.read_text(encoding="utf-8") for p in sorted(HERE.glob("*.py"))}
    assert violations(sources) == []
