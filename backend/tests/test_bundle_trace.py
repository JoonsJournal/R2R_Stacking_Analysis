"""0-가 A-2 · A-3 · A-4 · A-7 · A-9 (U-83 · U-95): the release ZIP carries only what the manifest names, its version is a
clean name, its file and top folder are Sherlock_BARo_ANDA_<version>, and the trace check finds the words as they go out."""

from __future__ import annotations

import importlib.util
import json
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _mod(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


mb = _mod("make_bundle", ROOT / "scripts" / "make_bundle.py")
tc = _mod("trace_check", ROOT / "scripts" / "trace_check.py")
W1 = "cl" + "aude"  # (the words are spelled apart here so this file does not carry them whole)
W2 = "회" + "사"
W3 = "comp" + "any"
W4 = "git" + "hub"


# ---------------------------------------------------------------- A-2 the allow list
def test_only_the_manifest_ships():
    m = mb.manifest()
    for rel in ("backend/app/main.py", "backend/barshape/dataset.py", "backend/pyproject.toml", "backend/uv.lock", "data/meta/roll_map.csv",
                "data/raw/.gitkeep", "config/sites.example.yaml", "ports.json", "run.bat", "run.sh"):
        assert mb.included(rel, m), rel
    for rel in ("docs/CHANGELOG.md", "docs/D2_shape_index_spec.md", "README.md", "CHANGELOG.md", "Makefile", ".github/workflows/ci.yml",
                ".vscode/tasks.json", ".gitattributes", ".gitignore", "frontend/src/App.tsx", "frontend/package.json", "frontend/e2e/x.spec.ts",
                "backend/tests/test_x.py", "scripts/make_bundle.py", "imgs/camera.avif", "config/trace_words.json", "config/bundle_manifest.json",
                "data/raw/EQ01_BAR0001.csv", "docs/v070_reports/NOW.md", "backend/app/__pycache__/x.pyc", f"{W1.upper()}.md"):
        assert not mb.included(rel, m), rel
    # a new file anywhere outside the named places does not ship by itself
    assert not mb.included("docs/NEW_PLAN.md", m) and not mb.included("newdir/x.py", m) and not mb.included("frontend/src/shell/New.tsx", m)
    # made by the tool: VERSION, the built screen, the wheels
    assert mb.included("VERSION", m, made=True) and mb.included("frontend/dist/assets/index-x.js", m, made=True)
    assert mb.included("wheels/numpy-2.5.4-cp312-cp312-win_amd64.whl", m, made=True)
    assert not mb.included("frontend/dist/assets/index-x.js.map", m, made=True)  # (no source map, ever)
    # secrets never, whatever the manifest says
    bad = {**m, "include": [*m["include"], "config/**", "docker/**"]}
    assert not mb.included("config/sites.yaml", bad) and not mb.included("config/secrets.yaml", bad) and not mb.included("docker/compose.yml", bad)
    assert not mb.included("config/terms.json", bad)  # (U-184 · 검토 S7-96 §4-1: the site's word file — never shipped, so never overwritten)
    assert not mb.included("config/site_columns.json", bad)  # (written while running — which optional columns a site has; U-133 · review S5-6 ②)
    # the user's README and CHANGELOG come from packaging/ (REVIEW_S1_1 3장 ③)
    assert m["map"] == {"packaging/README.txt": "README.txt", "packaging/CHANGELOG.md": "docs/CHANGELOG.md", "packaging/INSTALL_AND_RUN.txt": "설치와_실행.txt"}  # (S5-10b)
    for frm in m["map"]:
        assert (ROOT / frm).is_file(), frm


# ---------------------------------------------------------------- A-4 the version · A-9 the name
@pytest.mark.parametrize("v,want", [("0.7.0-d1124", "0.7.0-d1124"), ("v0.7.0-rc1", "0.7.0-rc1"), ("0.7.0", "0.7.0"), ("0.0.0-ci12", "0.0.0-ci12")])
def test_clean_version(v, want):
    assert mb.clean_version(v) == want


@pytest.mark.parametrize("v", ["v0.6.0-rc8-90-g7eccc69", "0.7.0-d1124-dirty", "manual-12", "ci", "", None, "0.7", "0.7.0-d1124/x"])
def test_version_with_a_repository_trace_is_refused(v):
    with pytest.raises(SystemExit):
        mb.clean_version(v)


def test_zip_name_and_top_folder():
    assert mb.zip_name("0.7.0-d1127", offline=True) == "Sherlock_BARo_ANDA_0.7.0-d1127.zip"
    assert mb.zip_name("0.7.0-d1127", offline=False) == "Sherlock_BARo_ANDA_0.7.0-d1127_net.zip"


# ---------------------------------------------------------------- A-3 · A-7 the trace check
def _zip(tmp: Path, files: dict[str, str], top: str = "Sherlock_BARo_ANDA_0.0.0", comment: bytes = b"") -> Path:
    p = tmp / "b.zip"
    with zipfile.ZipFile(p, "w") as z:
        z.comment = comment
        for n, body in files.items():
            z.writestr(zipfile.ZipInfo(f"{top}/{n}", date_time=(2026, 11, 24, 0, 0, 0)), body)
    return p


def test_clean_zip_passes(tmp_path):
    assert tc.check_zip(_zip(tmp_path, {"backend/app/x.py": "# the standard Datum\nprint('표준 공식')\n", "VERSION": "0.0.0\n"})) == []


@pytest.mark.parametrize("text", [
    f"# made with {W1.capitalize()}\n", f"x = 1  # {W1.upper()}.md\n", "Co-" "Authored-By: someone\n", "anth" "ropic\n",
    f"msg = '{W2} 규정'\n", "집" " PC 에서\n", "집" "PC\n", "집" "에서 잰 값\n", "집" "-비교-1h\n",
    f"# the {W3} Datum\n", f"{W3.capitalize()} export\n", f"{W3}_like\n", f"{W3}-scale\n", "the work PC\n", "home-pc\n", "0.29 s at home\n",
    "dock" "er compose up\n", "dock" "er/compose.yml\n", f"see {W4}.com/x\n", f"{W4.capitalize()} 릴리스\n",
])
def test_each_word_is_found(tmp_path, text):
    probs = tc.check_zip(_zip(tmp_path, {"backend/app/x.py": text}))
    assert len(probs) >= 1 and "backend/app/x.py:1" in probs[0], (text, probs)


@pytest.mark.parametrize("text", ["x = '/Users/someone/R2R/data'\n", "C:\\Users\\someone\\Desktop\n", "C:\\\\Users\\\\someone\\\\Desktop\n", "log to /home/someone/x\n",
                                  "by someone@example.com\n"])
def test_builder_paths_and_e_mail_are_found(tmp_path, text):
    assert tc.check_zip(_zip(tmp_path, {"backend/app/x.py": text})) != [], text


def test_source_map_pointer_and_mixed_times_are_found(tmp_path):
    assert any("sourceMappingURL" in p for p in tc.check_zip(_zip(tmp_path, {"frontend/dist/assets/a.js": "x\n//# sourceMappingURL=a.js.map"})))
    p = tmp_path / "t.zip"
    with zipfile.ZipFile(p, "w") as z:
        z.writestr(zipfile.ZipInfo("T/a.txt", date_time=(2026, 11, 24, 0, 0, 0)), "x")
        z.writestr(zipfile.ZipInfo("T/b.txt", date_time=(2026, 11, 24, 9, 41, 0)), "x")
    assert any("시각" in x for x in tc.check_zip(p))


@pytest.mark.parametrize("text", ["집계 결과\n", "모집에서\n", "수집에서\n", "decompose\n", "this.compose(a, b)\n", "accompanying\n", "homepage\n"])
def test_ordinary_words_pass(tmp_path, text):
    assert tc.check_zip(_zip(tmp_path, {"backend/app/x.py": text})) == [], text


def test_built_screen_and_names_are_checked(tmp_path):
    probs = tc.check_zip(_zip(tmp_path, {"frontend/dist/assets/index-1.js": f'const a="{W2}";', f"docs/{W1.upper()}.md": "x"}))
    assert any("frontend/dist/assets/index-1.js:1" in p for p in probs) and any("[이름" in p for p in probs)
    assert any("소스 지도" in p for p in tc.check_zip(_zip(tmp_path, {"frontend/dist/assets/index-1.js.map": "{}"})))


def test_allow_list_needs_a_reason_and_matches_place_and_text(tmp_path):
    words = json.loads((ROOT / "config" / "trace_words.json").read_text(encoding="utf-8"))
    files = {"frontend/dist/fonts/Pretendard-OFL.txt": f"https://{W4}.com/orioncactus/pretendard\n"}
    assert tc.check_zip(_zip(tmp_path, files)) == []  # allowed: a font licence
    assert tc.check_zip(_zip(tmp_path, {"backend/app/x.py": f"# {W4}\n"})) != []  # the same word elsewhere is not
    no_why = {**words, "allow": [*words["allow"], {"path": "backend/app/x.py", "text": W4, "why": " "}]}
    f = tmp_path / "w.json"
    f.write_text(json.dumps(no_why, ensure_ascii=False), encoding="utf-8")
    assert any("까닭" in p for p in tc.check_zip(_zip(tmp_path, {"VERSION": "0.0.0"}), words=f))


def test_a_data_key_is_allowed_but_not_the_same_word_beside_it(tmp_path):
    key = f'    out = {{"{W3}": {{"final_grade": 1}}}}\n'
    assert tc.check_zip(_zip(tmp_path, {"backend/barshape/whatif.py": key})) == []
    assert tc.check_zip(_zip(tmp_path, {"backend/barshape/whatif.py": f"# the {W3} Datum\n"})) != []
    assert tc.check_zip(_zip(tmp_path, {"frontend/dist/assets/BarView-1.js": f"i(n.{W3})"})) == []
    assert tc.check_zip(_zip(tmp_path, {"frontend/dist/assets/BarView-1.js": f'"the {W3} Datum"'})) != []


def test_zip_comment_extra_fields_home_path_and_one_top_folder(tmp_path):
    assert any("comment" in p for p in tc.check_zip(_zip(tmp_path, {"VERSION": "x"}, comment=b"made on a PC")))
    assert any("흔적" in p for p in tc.check_zip(_zip(tmp_path, {"a.txt": "/Users/someone/x"}), home_hints=("/Users/someone",)))
    p = tmp_path / "two.zip"
    with zipfile.ZipFile(p, "w") as z:
        z.writestr("A/x.txt", "x")
        z.writestr("B/x.txt", "x")
    assert any("맨 위 폴더" in x for x in tc.check_zip(p))


def test_the_word_file_is_not_shipped_and_the_shipped_sources_are_clean():
    """The files the manifest ships, as they are in this checkout, pass the check (the built screen is checked on the
    real bundle)."""
    import subprocess
    m = mb.manifest()
    names = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout.split()
    groups, allow, probs = tc.load()
    assert probs == []
    hits = []
    for n in names:
        if not mb.included(n, m) or n.lower().endswith(tc.BINARY):
            continue
        try:
            hits += tc.scan_text(n, (ROOT / n).read_text(encoding="utf-8"), groups, allow)
        except UnicodeDecodeError:
            continue
    for frm, to in m["map"].items():
        hits += tc.scan_text(to, (ROOT / frm).read_text(encoding="utf-8"), groups, allow)
    assert hits == [], hits[:10]


# ---------------------------------------------------------------- S5-10b an rc's zip: how to install · what to test
def test_rc_number_and_check_doc():
    assert [mb.rc_number(v) for v in ("0.7.0-rc2", "0.7.0-rc12", "0.7.0-d1124", "0.7.0", "0.7.0-rc7.1", "0.7.0-rc7p1")] == [2, 12, None, None, 7, None]  # (rc7.1: a fix of rc7 — S8-5c)
    text = "1. 연결 → ● 연결됨. ![](../v070_review/img/RC1_DB_2.png)\n   ![사진](x.png)\n2. 끝\n"
    assert mb.check_doc(text) == "1. 연결 → ● 연결됨.\n\n2. 끝\n"  # (the pictures' links out — no pictures in the zip)


def test_install_text_is_mapped_to_the_zips_top():
    m = mb.manifest()
    assert m["map"]["packaging/INSTALL_AND_RUN.txt"] == mb.INSTALL == "설치와_실행.txt"
    assert (ROOT / "packaging" / "INSTALL_AND_RUN.txt").is_file()
    assert "설치와_실행.txt" in (ROOT / "packaging" / "README.txt").read_text(encoding="utf-8").splitlines()[1]


def _bundle(tmp_path, name, files):
    work = '{"web": 8010, "api": 8011, "e2e_web": 18010, "e2e_api": 18011}'
    base = {"frontend/dist/index.html": "x", "frontend/dist/assets/index-abc.js": "x", "backend/app/web.py": "x", "ports.json": work}
    with zipfile.ZipFile(tmp_path / name, "w") as z:
        for n, body in {**base, **files}.items():
            z.writestr(f"{mb.TOP}/{n}", body)
    return tmp_path / name


def test_an_rc_zip_must_carry_install_and_check(tmp_path):
    ok = {"VERSION": "0.7.0-rc2\n", "설치와_실행.txt": "x", "docs/CHECK_rc2.md": "x"}
    assert mb.check_bundle(_bundle(tmp_path, "ok.zip", ok), offline=False) == []
    no_install = {k: v for k, v in ok.items() if k != "설치와_실행.txt"}
    assert mb.check_bundle(_bundle(tmp_path, "a.zip", no_install), offline=False) == ["설치와_실행.txt 없음"]
    no_check = {k: v for k, v in ok.items() if k != "docs/CHECK_rc2.md"}
    assert mb.check_bundle(_bundle(tmp_path, "b.zip", no_check), offline=False) == ["docs/CHECK_rc2.md 없음 — rc 의 ZIP 에는 그 판에서 시험할 것"]
    # (a build that is not an rc: no CHECK needed — the install text still is)
    assert mb.check_bundle(_bundle(tmp_path, "d.zip", {"VERSION": "0.7.0-d1124\n", "설치와_실행.txt": "x"}), offline=False) == []


def test_moved_chunk_is_said_but_not_allowed():
    """검토 S7-79 §1: text an allow line takes in another chunk still fails here — and the failure says where it moved."""
    groups, allow, _ = tc.load(tc.WORDS)
    line = "x See: https://" + W4 + ".com/react-spring/react-use-measure y"
    out = tc.scan_text("frontend/dist/assets/Elsewhere-abc.js", line, groups, allow)
    assert out and all("조각이 'frontend/dist/assets/Elsewhere-abc.js' 로 옮겼음" in o for o in out)
    other = tc.scan_text("frontend/dist/assets/Elsewhere-abc.js", "a " + W4 + " page", groups, allow)
    assert other and not any("옮겼음" in o for o in other)  # (the same word without the address: no such note)
