"""설명서 html (U-84 · U-203 — rc8): docs 의 해설 · 매뉴얼 · 분석 해설 → frontend/public/manual/ (the build copies it into dist —
the bundle ships it; docs/ itself is never shipped).

Run on the development machine (markdown · mammoth are not the app's packages — the bundle's wheels stay as they are):
    uv run --no-project --python 3.12 --with markdown --with mammoth python scripts/make_manual.py

Rules: scripts/manual_rules.json — the sources (file · group), the word table (from → to · why), the blocks and sections taken out
(a pattern · why) and the allow list (a pattern · why). After the rules a chapter is checked for the words kept out of a release
(V070_S0A §4): a chapter with one left is NOT written — the contents list it as '준비 중' (no empty link) and the run says where.
Writes: index.html (the contents · a search over the headings) · <slug>.html · img/<slug>/* · manual.css · sources.json (each
source's sha256 — backend/tests/test_manual.py says when a source changed and the manual must be made again)."""
from __future__ import annotations

import hashlib
import html
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
OUT = ROOT / "frontend" / "public" / "manual"
RULES = Path(__file__).resolve().parent / "manual_rules.json"
# (V070_S0A §4 — the words kept out of a release; 'decompose' is not 'compose')
KEPT_OUT = re.compile(r"claude|anthropic|co-authored|회사|집\s?PC|집에서|docker|(?<![a-z])compose|github", re.I)


class _Blocks(HTMLParser):
    """The top-level blocks of an html fragment (markdown · mammoth give a flat run of blocks) — their spans in the text."""

    VOID = {"br", "img", "hr", "input", "meta", "link", "col", "area", "base", "embed", "source", "track", "wbr"}

    def __init__(self, text: str):
        super().__init__(convert_charrefs=False)
        self.text, self.depth, self.spans, self.start, self.tag = text, 0, [], None, None
        self._lines = [0]
        for line in text.splitlines(keepends=True):
            self._lines.append(self._lines[-1] + len(line))
        self.feed(text)

    def _pos(self) -> int:
        ln, col = self.getpos()
        return self._lines[ln - 1] + col

    def handle_starttag(self, tag, attrs):
        if tag in self.VOID:
            if self.depth == 0:
                p = self._pos()
                self.spans.append((tag, p, p + len(self.get_starttag_text() or "")))
            return
        if self.depth == 0:
            self.start, self.tag = self._pos(), tag
        self.depth += 1

    def handle_endtag(self, tag):
        if tag in self.VOID:
            return
        self.depth -= 1
        if self.depth == 0 and self.start is not None:
            end = self.text.index(">", self._pos()) + 1
            self.spans.append((self.tag, self.start, end))
            self.start = None


def blocks(fragment: str) -> list[tuple[str, str]]:
    """[(tag, html)] — the fragment's top-level blocks in order."""
    return [(tag, fragment[a:b]) for tag, a, b in _Blocks(fragment).spans]


def text_of(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", " ", fragment))


def apply_rules(fragment: str, rules: dict) -> tuple[str, list[str]]:
    """The word table · the blocks and sections out → (html, what was taken out — for the run's report)."""
    for r in rules.get("replace", []):
        fragment = fragment.replace(r["from"], r["to"])
    drop_b = [re.compile(r["pattern"]) for r in rules.get("drop_block", [])]
    drop_s = [re.compile(r["pattern"]) for r in rules.get("drop_section", [])]
    out, gone, cut = [], [], None
    for tag, b in blocks(fragment):
        lvl = int(tag[1]) if re.fullmatch(r"h[1-6]", tag) else None
        if cut is not None:
            if lvl is not None and lvl <= cut:
                cut = None
            else:
                continue
        t = text_of(b)
        if lvl is not None and any(p.search(t) for p in drop_s):
            cut = lvl
            gone.append(f"절: {t.strip()[:60]}")
            continue
        if any(p.search(t) for p in drop_b):
            gone.append(f"덩어리: {t.strip()[:60]}")
            continue
        out.append(b)
    return "\n".join(out), gone


def kept_out(fragment: str, allow: list[re.Pattern]) -> list[str]:
    """The words kept out still in the text (each with a little around it) — none may be left."""
    t = text_of(fragment)
    for a in allow:
        t = a.sub(" ", t)
    hits = []
    for m in KEPT_OUT.finditer(t):
        hits.append(t[max(0, m.start() - 30):m.end() + 30].replace("\n", " ").strip())
    return hits


def slug_of(f: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "_", Path(f).stem).strip("_").lower()


def heading_ids(fragment: str, slug: str) -> tuple[str, list[dict]]:
    """Every heading an id (h-1, h-2 …) · the list for the contents' search."""
    heads, n = [], [0]

    def one(m):
        n[0] += 1
        hid = f"h-{n[0]}"
        heads.append({"id": hid, "level": int(m.group(1)), "text": text_of(m.group(3)).strip()})
        attrs = re.sub(r'\s+id="[^"]*"', "", m.group(2))
        return f"<h{m.group(1)} id=\"{hid}\"{attrs}>{m.group(3)}</h{m.group(1)}>"
    return re.sub(r"<h([1-6])([^>]*)>(.*?)</h\1>", one, fragment, flags=re.S), heads


def convert(src: Path, slug: str) -> str:
    if src.suffix == ".docx":
        import mammoth
        img_dir = OUT / "img" / slug
        n = [0]

        def save(image):
            n[0] += 1
            ext = (image.content_type or "image/png").split("/")[-1].replace("jpeg", "jpg")
            name = f"{n[0]:02d}.{ext}"
            img_dir.mkdir(parents=True, exist_ok=True)
            with image.open() as fh:
                (img_dir / name).write_bytes(fh.read())
            return {"src": f"img/{slug}/{name}"}
        with src.open("rb") as fh:
            return mammoth.convert_to_html(fh, convert_image=mammoth.images.img_element(save)).value
    import markdown
    return markdown.markdown(src.read_text(encoding="utf-8"), extensions=["tables", "fenced_code", "sane_lists"])


PAGE = """<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — 설명서</title><link rel="stylesheet" href="manual.css"></head><body><nav><a href="index.html">설명서 목차</a></nav><main>
{body}
</main></body></html>
"""


def main() -> int:
    rules = json.loads(RULES.read_text(encoding="utf-8"))
    allow = [re.compile(a["pattern"], re.I) for a in rules.get("allow", [])]
    if OUT.exists():
        for p in sorted(OUT.rglob("*"), reverse=True):
            p.unlink() if p.is_file() else p.rmdir()
    OUT.mkdir(parents=True, exist_ok=True)
    chapters, sources, failed = [], {}, 0
    for s in rules["sources"]:
        src = DOCS / s["file"]
        slug = slug_of(s["file"])
        sources[s["file"]] = hashlib.sha256(src.read_bytes()).hexdigest()
        body, gone = apply_rules(convert(src, slug), {**rules, **s.get("rules", {})})
        hits = kept_out(body, allow)
        heads = []
        if hits:
            failed += 1
            print(f"준비 중 — {s['file']}: 남은 흔적 낱말 {len(hits)} · 처음 셋: " + " | ".join(hits[:3]))
            for p in sorted((OUT / "img" / slug).glob("*")) if (OUT / "img" / slug).exists() else []:
                p.unlink()
            if (OUT / "img" / slug).exists():
                (OUT / "img" / slug).rmdir()
        else:
            body, heads = heading_ids(body, slug)
            title = s.get("title") or next((h["text"] for h in heads), slug)
            (OUT / f"{slug}.html").write_text(PAGE.format(title=html.escape(title), body=body), encoding="utf-8")
            print(f"씀 — {s['file']} → {slug}.html · 머리 {len(heads)} · 뺀 것 {len(gone)}")
        chapters.append({"slug": slug, "file": s["file"], "group": s["group"], "title": s.get("title") or next((h["text"] for h in heads), Path(s["file"]).stem),
                         "ready": not hits, "heads": [h for h in heads if h["level"] <= 3]})
    (OUT / "manual.css").write_text((Path(__file__).resolve().parent / "manual.css").read_text(encoding="utf-8"), encoding="utf-8")
    groups = []
    for g in rules["groups"]:
        items = "".join(f"<li><a href=\"{c['slug']}.html\">{html.escape(c['title'])}</a></li>" if c["ready"]
                        else f"<li class=\"later\">{html.escape(c['title'])} <span>준비 중</span></li>" for c in chapters if c["group"] == g["id"])
        groups.append(f"<section><h2>{html.escape(g['title'])}</h2><ul>{items}</ul></section>")
    found = json.dumps([{"s": c["slug"], "t": c["title"], "h": [[h["id"], h["text"]] for h in c["heads"]]} for c in chapters if c["ready"]], ensure_ascii=False)
    index = (PAGE.replace("<nav><a href=\"index.html\">설명서 목차</a></nav>", "")
             .format(title="목차", body=f"<h1>설명서</h1><p class=\"lead\">{html.escape(rules['lead'])}</p>"
                     f"<input id=\"find\" type=\"search\" placeholder=\"제목에서 찾기\" aria-label=\"제목에서 찾기\"><ul id=\"hits\"></ul>{''.join(groups)}"
                     f"<script>const H={found};const f=document.getElementById('find'),o=document.getElementById('hits');"
                     "f.addEventListener('input',()=>{const q=f.value.trim().toLowerCase();o.innerHTML='';if(!q)return;"
                     "for(const c of H){for(const [id,t] of c.h){if(t.toLowerCase().includes(q)){const li=document.createElement('li');const a=document.createElement('a');"
                     "a.href=c.s+'.html#'+id;a.textContent=c.t+' › '+t;li.appendChild(a);o.appendChild(li);}}}});</script>"))
    (OUT / "index.html").write_text(index, encoding="utf-8")
    (OUT / "sources.json").write_text(json.dumps({"sources": sources, "chapters": [{k: c[k] for k in ("slug", "file", "group", "title", "ready")} for c in chapters]},
                                                 ensure_ascii=False, indent=1), encoding="utf-8")
    left = kept_out((OUT / "index.html").read_text(encoding="utf-8"), allow)
    if left:
        print("목차에 흔적 낱말:", left[:3])
        return 1
    print(f"장 {len(chapters)} · 씀 {len(chapters) - failed} · 준비 중 {failed}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
