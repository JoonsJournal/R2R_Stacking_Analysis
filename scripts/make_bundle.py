"""Release bundle: the program of a git ref + built frontend + launchers → one zip for PCs without Node.

    uv run python ../scripts/make_bundle.py --ref HEAD --version 0.7.0-d1124             (from backend/)
    uv run python ../scripts/make_bundle.py --ref HEAD --version 0.7.0-d1124 --offline

Steps: `git archive <ref>` into a temp dir → build the frontend there (node_modules of this checkout are linked,
nothing is downloaded) → overlay run.bat / run.sh / ports.json from the working tree → zip.
0-가 A-2 (U-83): only what config/bundle_manifest.json names is shipped (an allow list — a new file never ships by
itself); A-4: the version is a clean name (0.7.0-d1124 · 0.7.0-rc1, no commit hash); A-9 (U-95): the file is
release/Sherlock_BARo_ANDA_<version>.zip (offline; the one that needs internet ends in _net.zip) and holds one top
folder of the same name; A-3: the zip is then checked as it is (scripts/trace_check.py) and removed on any hit.
Never included whatever the manifest says: the test DB tooling (docker/, seed) and credential files (config/sites.yaml,
secrets, keys).

--offline (PCs without internet): wheels/ gets every runtime dependency of the ref's uv.lock as
Windows x86-64 CPython 3.12 wheels (incl. pymssql, python-tds, pyOpenSSL, cryptography) plus
wheels/requirements.txt; run.bat then builds backend/.venv from them with --no-index. Python 3.12
itself must be on the PC (uv python or python.org); it is not bundled.
"""

from __future__ import annotations

import argparse
import fnmatch
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOP = "Sherlock_BARo_ANDA"  # A-9: the zip's name and its one top folder: <TOP>_<version>
MANIFEST = ROOT / "config" / "bundle_manifest.json"
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?$")
WORK_PORTS = {"web": 8010, "api": 8011}  # ports assigned on the production PC — a bundle must default to them
OVERLAY = ["run.bat", "run.sh", "ports.json"]
EXCLUDE_DIRS = {"node_modules", ".venv", "__pycache__", ".pytest_cache", "test-results", "playwright-report"}
DATA_ONLY_GITKEEP = ("data/raw/", "data/datasets/", "data/incoming/", "data/processed/", "data/logs/")
EXCLUDE_FILES = ["*.zip", "StackerLayerData_*", ".DS_Store", "*.pyc"]
# test-only DB tooling and anything that could carry credentials never ship
EXCLUDE_PREFIXES = ("docker/", "scripts/seed_mssql.py", "scripts/docker_env.py")
SECRET_PATTERNS = ("config/sites.yaml", "config/secrets.yaml", "config/site_stats.json", "config/site_columns.json", "config/equipment_sizes.yaml", "config/terms.json", "data/catalog/*", "data/cache/*", "*.secrets.yaml",
                   "*.env", "*.pem", "*.key", "*.pfx")
# terms.json (U-184 · 검토 S7-96 §4-1: the site's own words — kept by the site, never shipped, so a new version never overwrites it) ·
# site_stats.json (measured speeds of a site's DB), data/catalog/ (a site's equipment list cache) and data/cache/
# (DB rows, measured values) stay on that PC
WHEEL_PLATFORM = ("x86_64-pc-windows-msvc", "win_amd64", "3.12")  # uv platform, pip platform tag, Python
REQUIRED_WHEELS = ("pymssql", "python_tds", "pyopenssl", "cryptography", "numpy", "pandas", "fastapi", "uvicorn")


def manifest(path: Path = MANIFEST) -> dict:
    """config/bundle_manifest.json: include · map · made · exclude (A-2)."""
    m = json.loads(path.read_text(encoding="utf-8"))
    return {k: m.get(k, [] if k != "map" else {}) for k in ("include", "map", "made", "exclude")}


def _match(rel: str, pats: list[str]) -> bool:
    return any(fnmatch.fnmatch(rel, p) for p in pats)


def included(rel: str, m: dict | None = None, made: bool = False) -> bool:
    """A repository file (or, made=True, a file the tool writes) goes into the zip: named by the manifest, and never a
    secret · test DB tool · cache, whatever the manifest says."""
    m = m or manifest()
    parts = rel.split("/")
    if EXCLUDE_DIRS & set(parts[:-1]):
        return False
    if any(rel.startswith(d) for d in DATA_ONLY_GITKEEP) and parts[-1] != ".gitkeep":
        return False
    if rel.startswith(EXCLUDE_PREFIXES) or any(fnmatch.fnmatch(rel, pat) for pat in SECRET_PATTERNS):
        return False
    if any(fnmatch.fnmatch(parts[-1], pat) for pat in EXCLUDE_FILES) or _match(rel, m["exclude"]):
        return False
    return _match(rel, m["made"] if made else m["include"])


def clean_version(v: str | None) -> str:
    """A-4: the version shown on the screen and in the zip's name — 0.7.0-d1124 · 0.7.0-rc1 (a leading v dropped); no
    commit hash, no "dirty", nothing from the repository."""
    if not v:
        raise SystemExit("판 이름(--version)을 주세요 — 예: 0.7.0-d1124 (저장소의 자취가 든 git describe 는 쓰지 않음)")
    v = v.strip()
    v = v[1:] if v[:1] in "vV" else v
    if not VERSION_RE.match(v) or re.search(r"-g[0-9a-f]{7,}|dirty", v):
        raise SystemExit(f"판 이름이 맞지 않음: {v!r} — 0.7.0-d1124 의 꼴(숫자 셋 + 붙임 하나, 커밋 번호 없음)")
    return v


RC_RE = re.compile(r"-rc(\d+)(?:\.\d+)?$")  # (12/14 S8-5c: 0.7.0-rc7.1 — a fix of rc7 carries CHECK_rc7 too)
CHECK_SRC = "docs/v070_reports/CHECK_rc{n}.md"  # (RULE_rc_릴리스 · S5-10b: what the user tests in that rc — shipped in the zip)
INSTALL = "설치와_실행.txt"  # (S5-10b: the zip's top — how to install · run; packaging/INSTALL_AND_RUN.txt through the manifest's map)


def rc_number(version: str) -> int | None:
    m = RC_RE.search(version)
    return int(m.group(1)) if m else None


def check_doc(text: str) -> str:
    """CHECK_rc<n>.md for the zip: the pictures' links out (no pictures in the zip — the release's text has them)."""
    text = re.sub(r"[ \t]*!\[[^\]]*\]\([^)]*\)", "", text)
    return text


def zip_name(version: str, offline: bool) -> str:
    return f"{TOP}_{version}{'' if offline else '_net'}.zip"


def run(cmd: list[str], cwd: Path) -> None:
    print("  $", " ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True, shell=sys.platform == "win32")


def wheels(backend: Path, dest: Path) -> int:
    """Windows CPython 3.12 wheels of the locked runtime dependencies (same versions as uv.lock)."""
    uv_plat, pip_plat, py = WHEEL_PLATFORM
    dest.mkdir(parents=True, exist_ok=True)
    locked = dest / "_locked.txt"
    run(["uv", "export", "--frozen", "--no-dev", "--no-hashes", "--no-emit-project", "--no-header",
         "-o", str(locked)], backend)
    # markers evaluated for Windows (pip download would evaluate them for this machine)
    run(["uv", "pip", "compile", str(locked), "--python-platform", uv_plat, "--python-version", py,
         "--no-header", "--no-annotate", "-o", str(dest / "requirements.txt")], backend)
    locked.unlink()
    run(["uv", "run", "--no-project", "--with", "pip", "python", "-m", "pip", "download", "--no-deps",
         "--only-binary=:all:", "--platform", pip_plat, "--python-version", py, "--implementation", "cp",
         "-r", str(dest / "requirements.txt"), "-d", str(dest), "--quiet"], backend)
    return len(list(dest.glob("*.whl")))


def build(ref: str, version: str, out_dir: Path, offline: bool = False) -> Path:
    version = clean_version(version)
    top = f"{TOP}_{version}"
    m = manifest()
    # (검토 S8-18 §1: an annotated tag names a tag object — `git show -s` then prints the tag's header first and the day was read
    #  from it: the ref is read as its commit once, here)
    ref = subprocess.run(["git", "rev-parse", "--verify", f"{ref}^{{commit}}"], cwd=ROOT, check=True, capture_output=True, text=True).stdout.strip()
    with tempfile.TemporaryDirectory(prefix="bundle_") as tmp:
        src = Path(tmp) / "src"
        src.mkdir()
        tar = subprocess.run(["git", "archive", "--format=tar", ref], cwd=ROOT, check=True, capture_output=True).stdout
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            t.extractall(src, filter="data")
        for rel in OVERLAY:  # current launchers for every bundle
            if (ROOT / rel).exists():
                (src / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ROOT / rel, src / rel)
        (src / "VERSION").write_text(version + "\n", encoding="utf-8")  # no .git in a bundle: banner / server-info
        for frm, to in m["map"].items():  # a repository file shipped under another name (README · CHANGELOG for the user)
            if not (src / frm).is_file():
                raise SystemExit(f"묶음 목록의 map 에 있는 {frm} 가 {ref} 에 없음")
            (src / to).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src / frm, src / ("_mapped_" + to.replace("/", "__")))
        rc = rc_number(version)
        extra: dict[str, str] = {}
        if rc is not None:  # an rc carries what the user tests in it (S5-10b)
            chk = src / CHECK_SRC.format(n=rc)
            if not chk.is_file():
                raise SystemExit(f"{CHECK_SRC.format(n=rc)} 가 {ref} 에 없음 — rc 의 ZIP 에는 그 판에서 시험할 것이 들어감(RULE_rc_릴리스)")
            (src / f"_extra_docs__CHECK_rc{rc}.md").write_text(check_doc(chk.read_text(encoding="utf-8")), encoding="utf-8")
            extra[f"_extra_docs__CHECK_rc{rc}.md"] = f"docs/CHECK_rc{rc}.md"
        if offline:
            print("wheels (Windows x86-64, CPython 3.12)")
            print(f"  {wheels(src / 'backend', src / 'wheels')} wheels")
        fe = src / "frontend"
        nm = ROOT / "frontend" / "node_modules"
        if not nm.is_dir():
            raise SystemExit("frontend/node_modules 가 없습니다 — 먼저 frontend 에서 npm install")
        try:
            os.symlink(nm, fe / "node_modules", target_is_directory=True)
        except OSError:  # Windows without symlink privilege: a directory junction does the same here
            subprocess.run(["cmd", "/c", "mklink", "/J", str(fe / "node_modules"), str(nm)], check=True, capture_output=True)
        print(f"frontend build ({ref})")
        run(["npm", "run", "build"], fe)
        if not (fe / "dist" / "index.html").exists():
            raise SystemExit("frontend 빌드 결과(dist/index.html)가 없습니다")
        out_dir.mkdir(parents=True, exist_ok=True)
        dest = out_dir / zip_name(version, offline)
        # REVIEW_S1_2 S1-22: every member carries one time — the ref's commit day at 00:00 (no working hours in the zip; the
        # same source gives the same zip)
        day = subprocess.run(["git", "show", "-s", "--format=%cs", ref], cwd=ROOT, check=True, capture_output=True, text=True,
                             encoding="utf-8").stdout.strip()
        stamp = (*(int(x) for x in day.split("-")), 0, 0, 0)
        made = {"VERSION"} | {p.relative_to(src).as_posix() for p in (src / "frontend" / "dist").rglob("*") if p.is_file()} \
            | ({p.relative_to(src).as_posix() for p in (src / "wheels").rglob("*") if p.is_file()} if offline else set())
        mapped = {"_mapped_" + to.replace("/", "__"): to for to in m["map"].values()} | extra
        n = 0
        with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as z:
            for p in sorted(src.rglob("*")):
                if p.is_symlink() or not p.is_file():
                    continue
                rel = p.relative_to(src).as_posix()
                if rel in mapped:
                    rel = mapped[rel]
                elif not (included(rel, m, made=True) if rel in made else included(rel, m)):
                    continue
                info = zipfile.ZipInfo(f"{top}/{rel}", date_time=stamp)  # (A-9가: name · one time only — no extra fields)
                info.external_attr = (0o100755 if rel == "run.sh" else 0o100644) << 16
                info.create_system = 3
                info.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(info, p.read_bytes())
                n += 1
        problems = check_bundle(dest, offline)
        if not problems:
            sys.path.insert(0, str(ROOT / "scripts"))
            import trace_check  # noqa: E402 — the trace check of the zip as it is (A-3 · A-9)
            problems = trace_check.check_zip(dest, home_hints=(str(Path.home()),))
        if problems:
            dest.unlink()
            raise SystemExit("묶음 검사 실패 — " + "; ".join(problems[:40]) + (f" … 모두 {len(problems)}곳" if len(problems) > 40 else ""))
        print(f"{dest} — {n} files, {dest.stat().st_size / 1e6:.1f} MB (frontend/dist 확인)")
        return dest


def check_bundle(zip_path: Path, offline: bool | None = None) -> list[str]:
    """Problems of a release zip: the built screen (index.html + assets/*.js), ports.json with the
    work-PC ports and a VERSION file must be inside; Docker / seed tooling and credential files must not.
    Offline (None = when wheels/ is inside): requirements.txt and a Windows cp312 wheel for each required
    package; every requirement has a wheel."""
    with zipfile.ZipFile(zip_path) as z:
        names = set(z.namelist())
        tops = {n.split("/", 1)[0] for n in names}
        top = next(iter(tops)) if len(tops) == 1 else ""  # (A-9: the one top folder, Sherlock_BARo_ANDA_<version>)
        ports_raw = z.read(f"{top}/ports.json") if f"{top}/ports.json" in names else None
        version_raw = z.read(f"{top}/VERSION") if f"{top}/VERSION" in names else b""
    problems = []
    if len(tops) != 1:
        problems.append(f"맨 위 폴더가 하나가 아님 {sorted(tops)[:5]}")
    if not version_raw.strip():
        problems.append("VERSION 없음")
    if ports_raw is None:
        problems.append("ports.json 없음")
    else:
        try:
            ports = json.loads(ports_raw.decode("utf-8"))
        except ValueError:
            ports = {}
        bad = {k: ports.get(k) for k, v in WORK_PORTS.items() if ports.get(k) != v}
        if bad:
            problems.append(f"ports.json 의 기본 포트가 운영 서버 배정값이 아님 {bad} (기대 {WORK_PORTS})")
    if f"{top}/frontend/dist/index.html" not in names:
        problems.append("frontend/dist/index.html 없음")
    if not any(n.startswith(f"{top}/frontend/dist/assets/") and n.endswith(".js") for n in names):
        problems.append("frontend/dist/assets/*.js 없음")
    if f"{top}/backend/app/web.py" not in names:
        problems.append("backend/app/web.py 없음")
    if f"{top}/{INSTALL}" not in names:  # (S5-10b: how to install · run — at the zip's top)
        problems.append(f"{INSTALL} 없음")
    rc = rc_number(version_raw.decode("utf-8").strip()) if version_raw.strip() else None
    if rc is not None and f"{top}/docs/CHECK_rc{rc}.md" not in names:
        problems.append(f"docs/CHECK_rc{rc}.md 없음 — rc 의 ZIP 에는 그 판에서 시험할 것")
    with zipfile.ZipFile(zip_path) as z:  # RC6 1-9: Windows cmd misreads labels · goto in an LF batch file
        lf_bat = sorted(n[len(top) + 1:] for n in names if n.endswith(".bat") and b"\n" in z.read(n).replace(b"\r\n", b""))
    if lf_bat:
        problems.append(f".bat 이 CRLF 가 아님 {lf_bat}")
    rels = [n[len(top) + 1:] for n in names if n.startswith(f"{top}/")]
    leaked = sorted(r for r in rels if r.startswith(EXCLUDE_PREFIXES) or any(fnmatch.fnmatch(r, p) for p in SECRET_PATTERNS))
    if leaked:
        problems.append(f"테스트 전용·비밀 파일 포함 {leaked[:5]}")
    whl = [r[len("wheels/"):] for r in rels if r.startswith("wheels/") and r.endswith(".whl")]
    if offline is None:
        offline = bool(whl)
    if offline:
        if "wheels/requirements.txt" not in rels:
            problems.append("wheels/requirements.txt 없음")
        else:
            with zipfile.ZipFile(zip_path) as z:
                req = z.read(f"{top}/wheels/requirements.txt").decode("utf-8")
            norm = lambda n: n.lower().replace("-", "_").replace(".", "_")  # noqa: E731
            have = {norm(w.split("-")[0]) for w in whl}
            need = {norm(line.split("==")[0].split("[")[0].strip()) for line in req.splitlines()
                    if line.strip() and not line.startswith(("#", "-"))}
            if need - have:
                problems.append(f"wheel 없는 의존성 {sorted(need - have)[:8]}")
            if any(norm(x) not in have for x in REQUIRED_WHEELS):
                problems.append(f"필수 wheel 없음 {[x for x in REQUIRED_WHEELS if norm(x) not in have]}")
        bad = [w for w in whl if not (w.endswith("-none-any.whl") or "win_amd64" in w)
               or not (any(t in w for t in ("-cp312-", "-abi3-", "-py3-", "-py2.py3-")))]
        if bad:
            problems.append(f"Windows x86-64 / CPython 3.12 용이 아닌 wheel {bad[:5]}")
    return problems


def main() -> None:
    for s in (sys.stdout, sys.stderr):  # a cp1252/cp949 console must not crash on Korean or symbols
        s.reconfigure(errors="backslashreplace")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--ref", default="HEAD", help="git ref (tag / branch / commit)")
    ap.add_argument("--version", default=None, help="the version, a clean name: 0.7.0-d1124 (required)")
    ap.add_argument("--out", default=str(ROOT / "release"), help="output folder (git-ignored *.zip)")
    ap.add_argument("--check", default=None, help="only check an existing bundle zip (exit 1 on problems)")
    ap.add_argument("--offline", action="store_true", help="add wheels/ (Windows x86-64, CPython 3.12) for PCs without internet")
    a = ap.parse_args()
    if a.check:
        problems = check_bundle(Path(a.check))
        print("OK" if not problems else "묶음 검사 실패 — " + "; ".join(problems))
        raise SystemExit(1 if problems else 0)
    build(a.ref, a.version, Path(a.out), a.offline)


if __name__ == "__main__":
    main()
