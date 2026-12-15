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
import os
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
OUT = ROOT / "frontend" / "public" / "manual"
RULES = Path(__file__).resolve().parent / "manual_rules.json"
# (V070_S0A §4 — the words kept out of a release; 'decompose' is not 'compose')
KEPT_OUT = re.compile(r"claude|anthropic|co-authored|회사|집\s?PC|집의\s?PC|집에서|집\s(?:기준|측정)|docker|(?<![a-z])compose|github", re.I)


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


REPLACED: list[str] = []  # (the lines of '그 밖의 회사 → 현장' — for the reviewer, never shipped · S8-7 §6-1)


def apply_rules(fragment: str, rules: dict, where: str = "") -> tuple[str, list[str]]:
    """The blocks and sections out · the word table → (html, what was taken out — for the run's report). Blocks first (a code
    place goes whole), then the words (a 'log' line notes each place it changed, with 20 characters around)."""
    drop_b = [re.compile(r["pattern"]) for r in rules.get("drop_block", [])]
    drop_s = [re.compile(r["pattern"]) for r in rules.get("drop_section", [])]
    drop_f = [re.compile(r["pattern"]) for r in rules.get("drop_from", [])]
    out, gone, cut, until_head = [], [], None, False
    for tag, b in blocks(fragment):
        lvl = int(tag[1]) if re.fullmatch(r"h[1-6]", tag) else None
        if until_head:
            if lvl is None:
                continue
            until_head = False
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
        if lvl is None and any(p.search(t) for p in drop_f):
            until_head = True
            gone.append(f"다음 머리까지: {t.strip()[:60]}")
            continue
        if any(p.search(t) for p in drop_b):
            gone.append(f"덩어리: {t.strip()[:60]}")
            continue
        out.append(b)
    fragment = "\n".join(out)
    for r in rules.get("replace_re", []):
        fragment = re.sub(r["pattern"], r["to"], fragment)
    for r in rules.get("replace", []):
        if r.get("log"):
            for m in re.finditer(re.escape(r["from"]), fragment):
                ctx = text_of(fragment[max(0, m.start() - 120):m.end() + 120])
                k = ctx.find(r["from"])
                REPLACED.append(f"{where} · …{ctx[max(0, k - 20):k + len(r['from']) + 20].strip()}… → {r['to']}")
        fragment = fragment.replace(r["from"], r["to"])
    return fragment, gone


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


M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def _lin(e) -> str:
    """One Office-math element → linear text (subscript _ · superscript ^ · fraction (a)/(b) · root √ · n-ary with its limits ·
    accents · delimiters) — mammoth drops equations, and the indicator docx hold ~800 of them."""
    tag = e.tag.split("}")[-1]
    ch = {c.tag.split("}")[-1]: c for c in e}
    kids = lambda: "".join(_lin(c) for c in e if not c.tag.endswith("Pr"))  # noqa: E731
    wrap = lambda x: x if len(x) <= 1 or re.fullmatch(r"[\w.]+", x) else f"({x})"  # noqa: E731
    val = lambda pr, k, d: next((c.get(f"{{{M_NS}}}val") for c in (pr if pr is not None else []) if c.tag.endswith(k)), d)  # noqa: E731
    if tag == "t":
        return e.text or ""
    if tag == "r":
        return "".join(_lin(c) for c in e if c.tag.endswith("}t"))
    if tag == "sSub":
        return f"{_lin(ch['e'])}_{wrap(_lin(ch['sub']))}"
    if tag == "sSup":
        return f"{_lin(ch['e'])}^{wrap(_lin(ch['sup']))}"
    if tag == "sSubSup":
        return f"{_lin(ch['e'])}_{wrap(_lin(ch['sub']))}^{wrap(_lin(ch['sup']))}"
    if tag == "sPre":
        return f"{{}}_{wrap(_lin(ch['sub']))}^{wrap(_lin(ch['sup']))}{_lin(ch['e'])}"
    if tag == "f":
        return f"{wrap(_lin(ch['num']))}/{wrap(_lin(ch['den']))}"
    if tag == "rad":
        deg = _lin(ch["deg"]) if "deg" in ch else ""
        return f"{deg and '^' + deg}√{wrap(_lin(ch['e']))}"
    if tag == "d":
        pr = ch.get("dPr")
        b, en, sep = val(pr, "begChr", "("), val(pr, "endChr", ")"), val(pr, "sepChr", ",")
        return b + sep.join(_lin(c) for c in e if c.tag.endswith("}e")) + en
    if tag == "nary":
        pr = ch.get("naryPr")
        lim = (f"_{wrap(_lin(ch['sub']))}" if "sub" in ch and _lin(ch["sub"]) else "") + (f"^{wrap(_lin(ch['sup']))}" if "sup" in ch and _lin(ch["sup"]) else "")
        return f"{val(pr, 'chr', '∫')}{lim} {_lin(ch['e'])}"
    if tag in ("acc", "bar"):
        mark = val(ch.get("accPr"), "chr", "\u0302") if tag == "acc" else "\u0305"
        return _lin(ch["e"]) + mark
    if tag == "func":
        return f"{_lin(ch['fName'])} {_lin(ch['e'])}"
    if tag in ("limLow", "limUpp"):
        return f"{_lin(ch['e'])}{'_' if tag == 'limLow' else '^'}{wrap(_lin(ch['lim']))}"
    if tag == "eqArr":
        return "; ".join(_lin(c) for c in e if c.tag.endswith("}e"))
    if tag == "m":
        return "[" + "; ".join(", ".join(_lin(c) for c in mr if c.tag.endswith("}e")) for mr in e if mr.tag.endswith("}mr")) + "]"
    return kids()


def docx_math_as_text(src: Path):
    """The docx with each equation (m:oMathPara · m:oMath) put back as a plain run of its linear text — the rest of the file as
    it is (a string edit of word/document.xml; the user's file is only read)."""
    import io
    import zipfile
    import xml.etree.ElementTree as ET
    zin = zipfile.ZipFile(src)
    xml = zin.read("word/document.xml").decode("utf-8")

    def one(m):
        frag = re.sub(r"^<(m:oMath(?:Para)?)", rf'<\1 xmlns:m="{M_NS}" xmlns:w="{W_NS}"', m.group(0), count=1)
        try:
            txt = _lin(ET.fromstring(frag))
        except ET.ParseError:
            return m.group(0)
        return f'<w:r><w:t xml:space="preserve">{html.escape(txt, quote=False)}</w:t></w:r>'
    xml = re.sub(r"<m:oMathPara\b.*?</m:oMathPara>", one, xml, flags=re.S)
    xml = re.sub(r"<m:oMath\b.*?</m:oMath>", one, xml, flags=re.S)
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for i in zin.infolist():
            z.writestr(i, xml.encode("utf-8") if i.filename == "word/document.xml" else zin.read(i))
    out.seek(0)
    return out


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
        return mammoth.convert_to_html(docx_math_as_text(src), convert_image=mammoth.images.img_element(save)).value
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
    extra = Path(os.environ["MANUAL_EXTRA_DOCS"]) if os.environ.get("MANUAL_EXTRA_DOCS") else None
    for s in rules["sources"]:
        src = (extra if s.get("extra") and extra else DOCS) / s["file"]
        if src.suffix == ".docx" and rules.get("docx") == "off":  # (검토 S8-8a: the user's docx stay off GitHub until the user says — '준비 중')
            print(f"준비 중 — {s['file']}: docx off (규칙 파일)")
            chapters.append({"slug": slug_of(s["file"]), "file": s["file"], "group": s["group"], "title": s.get("title") or Path(s["file"]).stem, "ready": False, "heads": []})
            failed += 1
            continue
        if not src.exists():  # (an 'extra' source — the user's file kept out of the repository: read from MANUAL_EXTRA_DOCS only)
            print(f"준비 중 — {s['file']}: 원본 없음" + (" (MANUAL_EXTRA_DOCS)" if s.get("extra") else ""))
            chapters.append({"slug": slug_of(s["file"]), "file": s["file"], "group": s["group"], "title": s.get("title") or Path(s["file"]).stem, "ready": False, "heads": []})
            failed += 1
            continue
        slug = slug_of(s["file"])
        sources[s["file"]] = hashlib.sha256(src.read_bytes()).hexdigest()
        body, gone = apply_rules(convert(src, slug), {**rules, **s.get("rules", {})}, s["file"])
        for h in rules.get("hold_images", []):  # (S8-7 §6-2: a picture with an equipment's name and values — held until the reviewer says it may go)
            if h["path"].startswith(f"img/{slug}/"):
                body = re.sub(r'<img[^>]*src="' + re.escape(h["path"]) + r'"[^>]*>', '<span class="later-fig">그림 준비 중</span>', body)
                (OUT / h["path"]).unlink(missing_ok=True)
                gone.append(f"그림 보류: {h['path']}")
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
    rep_file = ROOT / "docs" / "v070_reports" / "manual_replaced.txt"
    rep_file.write_text("설명서 — '그 밖의 회사 → 현장' 으로 바뀐 곳(장 · 앞뒤 20 자) · 묶음에 싣지 않음 · 검토자가 읽고 말이 안 되면 바꿈표에 줄을 더함\n" + "\n".join(REPLACED) + "\n", encoding="utf-8")
    left = kept_out((OUT / "index.html").read_text(encoding="utf-8"), allow)
    if left:
        print("목차에 흔적 낱말:", left[:3])
        return 1
    print(f"장 {len(chapters)} · 씀 {len(chapters) - failed} · 준비 중 {failed}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
