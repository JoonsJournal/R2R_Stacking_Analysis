"""설명서 html (U-84 · U-203 — rc8): the made manual (frontend/public/manual — scripts/make_manual.py) is up to date with its docs
sources (each source's sha256 kept in sources.json — a source changed: make it again) · no page holds a word kept out of a release
(V070_S0A §4) · the contents link only pages that are there, and a chapter not ready is listed '준비 중' without a link."""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "manual"
KEPT_OUT = re.compile(r"claude|anthropic|co-authored|회사|집\s?PC|집의\s?PC|집에서|집\s(?:기준|측정)|docker|(?<![a-z])compose|github", re.I)

pytestmark = pytest.mark.skipif(not (OUT / "sources.json").exists(), reason="no manual made yet")


def _rules():
    return json.loads((ROOT / "scripts" / "manual_rules.json").read_text(encoding="utf-8"))


def test_made_from_these_sources():
    made = json.loads((OUT / "sources.json").read_text(encoding="utf-8"))
    r = _rules()
    want = {s["file"] for s in r["sources"] if not (s["file"].endswith(".docx") and r.get("docx") == "off")}  # (검토 S8-8a: docx off — '준비 중')
    assert set(made["sources"]) == want, "manual_rules.json 의 원본이 바뀜 — scripts/make_manual.py 를 다시"
    # (S8-7 §6-2: the docx are the user's files, not in the repository — in a tree without them their line is skipped)
    stale = [f for f, h in made["sources"].items() if (ROOT / "docs" / f).exists() and hashlib.sha256((ROOT / "docs" / f).read_bytes()).hexdigest() != h]
    assert not stale, f"원본이 바뀜 — 설명서를 다시 만들 것(scripts/make_manual.py): {stale}"


def test_no_word_kept_out():
    allow = [re.compile(a["pattern"], re.I) for a in _rules().get("allow", [])]
    bad = {}
    for p in OUT.rglob("*"):
        if p.suffix not in (".html", ".css", ".json"):
            continue
        t = p.read_text(encoding="utf-8")
        t = re.sub(r"<[^>]+>", " ", t) if p.suffix == ".html" else t
        for a in allow:
            t = a.sub(" ", t)
        if KEPT_OUT.search(t):
            bad[p.name] = KEPT_OUT.findall(t)[:5]
    assert not bad, bad


def test_contents_link_only_pages_there():
    made = json.loads((OUT / "sources.json").read_text(encoding="utf-8"))
    index = (OUT / "index.html").read_text(encoding="utf-8")
    links = set(re.findall(r'href="([a-z0-9_]+)\.html"', index))
    ready = {c["slug"] for c in made["chapters"] if c["ready"]}
    assert links == ready and all((OUT / f"{s}.html").exists() for s in ready)
    for c in made["chapters"]:
        if not c["ready"]:
            assert not (OUT / f"{c['slug']}.html").exists() and c["title"] in index  # ('준비 중' — listed, no page, no link)
    assert index.count("준비 중") >= sum(1 for c in made["chapters"] if not c["ready"])


def test_the_rules_file_is_not_shipped():
    """검토 S8-9 §4-④: the rules file (its replace table holds the words kept out — '회사' as a `from`) never goes into a
    release ZIP; the made manual goes, through the frontend build (dist) — only the made pages are traced."""
    import importlib.util

    spec = importlib.util.spec_from_file_location("make_bundle", ROOT / "scripts" / "make_bundle.py")
    mb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mb)
    m = mb.manifest()
    for rel in ("scripts/manual_rules.json", "scripts/make_manual.py", "scripts/manual.css", "frontend/public/manual/index.html"):
        assert not mb.included(rel, m), rel
        assert rel not in m.get("map", {}), rel
    assert mb.included("frontend/dist/manual/index.html", m, made=True)
