"""Release bundle: source of a git ref + built frontend + launchers → one zip for PCs without Node.

    uv run python ../scripts/make_bundle.py --ref HEAD --version v0.4.0-rc1      (from backend/)
    uv run python ../scripts/make_bundle.py --ref HEAD --version v0.5.0-rc1 --offline

Steps: `git archive <ref>` into a temp dir → build the frontend there (node_modules of this checkout
are linked, nothing is downloaded) → overlay run.bat / run.sh / .vscode / .gitattributes from the
working tree (older refs get the same launchers; they fall back to `uvicorn app.web:app`) → zip as
R2R_Stacking_Analysis/… into release/R2R_Stacking_Analysis_bundle_<version>.zip.
Never included: node_modules, .venv, data/raw, data/datasets, data/incoming, data/processed
(only their .gitkeep), *.zip, StackerLayerData_*, the test DB tooling (docker/, seed) and credential
files (config/sites.yaml, secrets, keys).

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
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOP = "R2R_Stacking_Analysis"
WORK_PORTS = {"web": 8010, "api": 8011}  # ports assigned on the work PC — a bundle must default to them
OVERLAY = ["run.bat", "run.sh", "ports.json", ".gitattributes", ".vscode/tasks.json", ".vscode/extensions.json", ".vscode/settings.json"]
EXCLUDE_DIRS = {"node_modules", ".venv", "__pycache__", ".pytest_cache", "test-results", "playwright-report"}
DATA_ONLY_GITKEEP = ("data/raw/", "data/datasets/", "data/incoming/", "data/processed/", "data/logs/")
EXCLUDE_FILES = ["*.zip", "StackerLayerData_*", ".DS_Store", "*.pyc"]
# test-only DB tooling and anything that could carry credentials never ship
EXCLUDE_PREFIXES = ("docker/", "scripts/seed_mssql.py", "scripts/docker_env.py")
SECRET_PATTERNS = ("config/sites.yaml", "config/secrets.yaml", "config/site_stats.json", "config/equipment_sizes.yaml", "data/catalog/*", "data/cache/*", "*.secrets.yaml",
                   "*.env", "*.pem", "*.key", "*.pfx")
# site_stats.json (measured speeds of a site's DB), data/catalog/ (a site's equipment list cache) and data/cache/
# (DB rows, measured values) stay on that PC
# v0.7.0 U-47: the work records (reports, reviews, progress · bug · decision · scenario logs, STATUS) stay in the repository and
# out of the bundle — the site gets the program, its manuals and the design documents
WORK_RECORDS = ("docs/rc*_reports/*", "docs/rc*_review/*", "docs/v070/*", "docs/v070_reports/*", "docs/v070_review/*",
                "docs/RC*_PROGRESS.md", "docs/RC*_BUGS.md", "docs/RC*_DECISIONS.md", "docs/RC*_SCENARIOS.md", "docs/RC*_CHROME_CHECK.md",
                "docs/RC*_AUDIT.md", "docs/RC*_UI_REVIEW.md", "docs/RC*_IDEAS.md", "docs/RC*_PLAN.md", "docs/RC*_PRERELEASE_TEST.md",
                "docs/RC*_SPEED.md", "docs/RC*_ANIM_SPEED.md", "docs/RC8_*.md", "docs/V070_*.md", "docs/STATUS.md", "docs/screenshots/*")
WHEEL_PLATFORM = ("x86_64-pc-windows-msvc", "win_amd64", "3.12")  # uv platform, pip platform tag, Python
REQUIRED_WHEELS = ("pymssql", "python_tds", "pyopenssl", "cryptography", "numpy", "pandas", "fastapi", "uvicorn")


def included(rel: str) -> bool:
    parts = rel.split("/")
    if EXCLUDE_DIRS & set(parts[:-1]):
        return False
    if any(rel.startswith(d) for d in DATA_ONLY_GITKEEP) and parts[-1] != ".gitkeep":
        return False
    if rel.startswith(EXCLUDE_PREFIXES) or any(fnmatch.fnmatch(rel, pat) for pat in SECRET_PATTERNS):
        return False
    if any(fnmatch.fnmatch(rel, pat) for pat in WORK_RECORDS):
        return False
    return not any(fnmatch.fnmatch(parts[-1], pat) for pat in EXCLUDE_FILES)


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
    with tempfile.TemporaryDirectory(prefix="r2r_bundle_") as tmp:
        src = Path(tmp) / TOP
        src.mkdir()
        tar = subprocess.run(["git", "archive", "--format=tar", ref], cwd=ROOT, check=True, capture_output=True).stdout
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            t.extractall(src, filter="data")
        for rel in OVERLAY:  # current launchers for every bundle
            if (ROOT / rel).exists():
                (src / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ROOT / rel, src / rel)
        (src / "VERSION").write_text(version + "\n", encoding="utf-8")  # no .git in a bundle: banner / server-info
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
        dest = out_dir / f"R2R_Stacking_Analysis_bundle_{version}{'_offline' if offline else ''}.zip"
        n = 0
        with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as z:
            for p in sorted(src.rglob("*")):
                if p.is_symlink() or not p.is_file():
                    continue
                rel = p.relative_to(src).as_posix()
                if not included(rel):
                    continue
                info = zipfile.ZipInfo.from_file(p, f"{TOP}/{rel}")
                if rel == "run.sh":
                    info.external_attr = 0o100755 << 16
                info.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(info, p.read_bytes())
                n += 1
        problems = check_bundle(dest, offline)
        if problems:
            dest.unlink()
            raise SystemExit("묶음 검사 실패 — " + "; ".join(problems))
        print(f"{dest} — {n} files, {dest.stat().st_size / 1e6:.1f} MB (frontend/dist 확인)")
        return dest


def check_bundle(zip_path: Path, offline: bool | None = None) -> list[str]:
    """Problems of a release zip: the built screen (index.html + assets/*.js), ports.json with the
    work-PC ports and a VERSION file must be inside; Docker / seed tooling and credential files must not.
    Offline (None = when wheels/ is inside): requirements.txt and a Windows cp312 wheel for each required
    package; every requirement has a wheel."""
    with zipfile.ZipFile(zip_path) as z:
        names = set(z.namelist())
        ports_raw = z.read(f"{TOP}/ports.json") if f"{TOP}/ports.json" in names else None
        version_raw = z.read(f"{TOP}/VERSION") if f"{TOP}/VERSION" in names else b""
    problems = []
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
    if f"{TOP}/frontend/dist/index.html" not in names:
        problems.append("frontend/dist/index.html 없음")
    if not any(n.startswith(f"{TOP}/frontend/dist/assets/") and n.endswith(".js") for n in names):
        problems.append("frontend/dist/assets/*.js 없음")
    if f"{TOP}/backend/app/web.py" not in names:
        problems.append("backend/app/web.py 없음")
    with zipfile.ZipFile(zip_path) as z:  # RC6 1-9: Windows cmd misreads labels · goto in an LF batch file
        lf_bat = sorted(n[len(TOP) + 1:] for n in names if n.endswith(".bat") and b"\n" in z.read(n).replace(b"\r\n", b""))
    if lf_bat:
        problems.append(f".bat 이 CRLF 가 아님 {lf_bat}")
    rels = [n[len(TOP) + 1:] for n in names if n.startswith(f"{TOP}/")]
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
                req = z.read(f"{TOP}/wheels/requirements.txt").decode("utf-8")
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
    ap.add_argument("--version", default=None, help="name suffix (default: git describe of the ref)")
    ap.add_argument("--out", default=str(ROOT / "release"), help="output folder (git-ignored *.zip)")
    ap.add_argument("--check", default=None, help="only check an existing bundle zip (exit 1 on problems)")
    ap.add_argument("--offline", action="store_true", help="add wheels/ (Windows x86-64, CPython 3.12) for PCs without internet")
    a = ap.parse_args()
    if a.check:
        problems = check_bundle(Path(a.check))
        print("OK" if not problems else "묶음 검사 실패 — " + "; ".join(problems))
        raise SystemExit(1 if problems else 0)
    version = a.version or subprocess.run(["git", "describe", "--tags", "--always", a.ref], cwd=ROOT, check=True,
                                          capture_output=True, text=True).stdout.strip()
    build(a.ref, version, Path(a.out), a.offline)


if __name__ == "__main__":
    main()
