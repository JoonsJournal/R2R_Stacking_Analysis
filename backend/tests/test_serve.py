"""app.serve: arguments / environment, busy-port message, IP listing."""

import json
import socket

import pytest

from app import serve


def test_args_and_env(monkeypatch):
    monkeypatch.setenv("R2R_HOST", "0.0.0.0")
    monkeypatch.setenv("R2R_PORT", "8123")
    a = serve.parse([])
    assert (a.host, a.port) == ("0.0.0.0", 8123)
    a = serve.parse(["--host", "127.0.0.1", "--port", "9000"])
    assert (a.host, a.port) == ("127.0.0.1", 9000)


def test_busy_port_gives_a_clear_message(capsys):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        s.listen()
        port = s.getsockname()[1]
        assert serve.main(["--mode", "single", "--host", "127.0.0.1", "--port", str(port)]) == 2
    err = capsys.readouterr().err
    assert f"포트 {port} 를 이미 다른 프로그램이 쓰고 있습니다" in err


def test_local_ips_are_ipv4_non_loopback():
    for ip in serve.local_ips():
        assert socket.inet_aton(ip) and not ip.startswith("127.")


def test_port_served_on_all_interfaces_is_busy_for_localhost_too(capsys):
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(("0.0.0.0", 0))
        s.listen()
        port = s.getsockname()[1]
        assert serve.main(["--mode", "single", "--port", str(port)]) == 2  # default host 127.0.0.1
    assert "이미 다른 프로그램이 쓰고 있습니다" in capsys.readouterr().err


def test_missing_frontend_build_explains_both_fixes(tmp_path, monkeypatch, capsys):
    import app.spa as spa
    monkeypatch.setattr(spa, "DIST", tmp_path / "no_dist")
    import uvicorn
    monkeypatch.setattr(uvicorn, "run", lambda *a, **k: None)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    assert serve.main(["--mode", "single", "--port", str(port)]) == 0
    out = capsys.readouterr().out
    assert "화면 빌드(frontend/dist)가 없습니다" in out and "Sherlock_BARo_ANDA_<판>.zip" in out and "npm ci && npm run build" in out


def test_bundle_check_requires_the_built_screen(tmp_path):
    import importlib.util
    import zipfile
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    spec = importlib.util.spec_from_file_location("make_bundle", root / "scripts" / "make_bundle.py")
    mb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mb)
    work = '{"web": 8010, "api": 8011, "e2e_web": 18010, "e2e_api": 18011}'

    def bundle(name, files):
        with zipfile.ZipFile(tmp_path / name, "w") as z:
            for n, body in files.items():
                z.writestr(f"{mb.TOP}/{n}", body)
        return tmp_path / name

    screen = {"frontend/dist/index.html": "x", "frontend/dist/assets/index-abc.js": "x", "backend/app/web.py": "x",
              "VERSION": "v0.4.0-rc4\n", "설치와_실행.txt": "x", "docs/CHECK_rc4.md": "x"}  # (S5-10b: an rc's zip carries both)
    assert mb.check_bundle(bundle("good.zip", {**screen, "ports.json": work})) == []
    # e.g. GitHub 'Source code (zip)' or a stripped .js
    no_js = {k: v for k, v in screen.items() if not k.endswith(".js")}
    assert mb.check_bundle(bundle("no_js.zip", {**no_js, "ports.json": work})) == ["frontend/dist/assets/*.js 없음"]
    assert mb.check_bundle(bundle("no_ports.zip", screen)) == ["ports.json 없음"]
    other = '{"web": 8000, "api": 8011}'
    problems = mb.check_bundle(bundle("other_ports.zip", {**screen, "ports.json": other}))
    assert len(problems) == 1 and "운영 서버 배정값이 아님" in problems[0] and "'web': 8000" in problems[0]
    no_version = {k: v for k, v in screen.items() if k != "VERSION"}
    assert mb.check_bundle(bundle("no_version.zip", {**no_version, "ports.json": work})) == ["VERSION 없음"]
    for leak in ("config/secrets.yaml", "config/sites.yaml", "docker/compose.yml", "docker/.env", "scripts/seed_mssql.py",
                 "config/site_stats.json", "config/equipment_sizes.yaml", "data/catalog/busan.json",
                 "data/cache/busan/20261109/0900.parquet"):
        problems = mb.check_bundle(bundle("leak.zip", {**screen, "ports.json": work, leak: "x"}))
        assert len(problems) == 1 and "비밀 파일 포함" in problems[0] and leak in problems[0], leak
    assert mb.check_bundle(bundle("examples.zip", {**screen, "ports.json": work, "config/sites.example.yaml": "x",
                                                   "config/equipment_sizes.example.yaml": "x"})) == []
    assert not mb.included("docker/compose.yml") and not mb.included("config/secrets.yaml") and mb.included("config/sites.example.yaml")
    assert not mb.included("data/catalog/busan.json") and not mb.included("data/cache/busan/manifest.json")
    # offline bundle: requirements.txt, a Windows cp312 wheel for every requirement, the DB drivers
    req = "numpy==2.5.4\npymssql==2.4.6\npython-tds==1.17.1\npyopenssl==26.4.0\ncryptography==50.0.2\npandas==3.1.0\n" \
          "fastapi==0.162.0\nuvicorn==0.54.0\n"
    whl = {f"wheels/{w}": "x" for w in (
        "numpy-2.5.4-cp312-cp312-win_amd64.whl", "pymssql-2.4.6-cp312-cp312-win_amd64.whl", "python_tds-1.17.1-py3-none-any.whl",
        "pyopenssl-26.4.0-py3-none-any.whl", "cryptography-50.0.2-cp311-abi3-win_amd64.whl", "pandas-3.1.0-cp312-cp312-win_amd64.whl",
        "fastapi-0.162.0-py3-none-any.whl", "uvicorn-0.54.0-py3-none-any.whl")}
    full = {**screen, "ports.json": work, "wheels/requirements.txt": req, **whl}
    assert mb.check_bundle(bundle("offline.zip", full)) == []
    no_req = {k: v for k, v in full.items() if k != "wheels/requirements.txt"}
    assert mb.check_bundle(bundle("offline_noreq.zip", no_req)) == ["wheels/requirements.txt 없음"]
    no_drv = {k: v for k, v in full.items() if "pymssql" not in k}
    problems = mb.check_bundle(bundle("offline_nodrv.zip", {**no_drv, "wheels/requirements.txt": req}))
    assert any("wheel 없는 의존성 ['pymssql']" in x for x in problems) and any("필수 wheel 없음" in x for x in problems)
    mac = {**full, "wheels/numpy-2.5.4-cp312-cp312-macosx_11_0_arm64.whl": "x"}
    assert any("Windows x86-64" in x for x in mb.check_bundle(bundle("offline_mac.zip", mac)))
    assert mb.check_bundle(bundle("plain.zip", {**screen, "ports.json": work}), offline=True) == ["wheels/requirements.txt 없음"]


def test_make_bundle_fails_without_frontend_build(tmp_path, monkeypatch):
    import importlib.util
    from pathlib import Path
    import pytest
    root = Path(__file__).resolve().parents[2]
    if not (root / "frontend" / "node_modules").is_dir():
        pytest.skip("frontend/node_modules not installed")
    spec = importlib.util.spec_from_file_location("make_bundle", root / "scripts" / "make_bundle.py")
    mb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mb)
    monkeypatch.setattr(mb, "run", lambda cmd, cwd: None)  # the frontend build "produces nothing"
    with pytest.raises(SystemExit, match="dist"):
        mb.build("HEAD", "0.0.0-test", tmp_path)
    assert list(tmp_path.glob("*.zip")) == []


def test_ports_file_and_env_override(monkeypatch, tmp_path):
    from app import ports
    assert ports.load() == {"web": 8010, "api": 8011, "e2e_web": 18010, "e2e_api": 18011}  # repo ports.json
    monkeypatch.delenv("R2R_WEB_PORT", raising=False)
    monkeypatch.delenv("R2R_API_PORT", raising=False)
    assert (ports.web_port(), ports.api_port()) == (8010, 8011)
    monkeypatch.setenv("R2R_WEB_PORT", "9010")
    monkeypatch.setenv("R2R_API_PORT", "9011")
    assert (ports.web_port(), ports.api_port()) == (9010, 9011)
    monkeypatch.setattr(ports, "PORTS_FILE", tmp_path / "missing.json")  # a bundle without the file
    assert ports.load()["web"] == 8010


def test_paths_are_absolute_from_the_project_root_whatever_the_cwd(tmp_path):
    """run.bat, a VS Code task or a shell elsewhere: same folders (relative env values from the root)."""
    import os
    import subprocess
    import sys
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    code = "import json; from app import paths; print(json.dumps(paths.info()))"
    env = {k: v for k, v in os.environ.items() if not k.startswith("R2R_")}
    env["PYTHONPATH"] = str(root / "backend")
    outs = [subprocess.run([sys.executable, "-c", code], cwd=cwd, env=env, capture_output=True, text=True,
                           encoding="utf-8", check=True).stdout for cwd in (root / "backend", root, tmp_path)]
    assert outs[0] == outs[1] == outs[2]
    info = json.loads(outs[0])
    assert Path(info["datasets_dir"]) == (root / "data" / "datasets").resolve()
    assert Path(info["logs_dir"]) == (root / "data" / "logs").resolve()
    rel = subprocess.run([sys.executable, "-c", code], cwd=tmp_path, env={**env, "R2R_DATASETS_DIR": "data/other"},
                         capture_output=True, text=True, encoding="utf-8", check=True).stdout
    assert Path(json.loads(rel)["datasets_dir"]) == (root / "data" / "other").resolve()


def test_banner_shows_version_and_absolute_folders(capsys, monkeypatch):
    from app import paths
    monkeypatch.setattr(serve, "port_free", lambda *a: None)
    monkeypatch.setattr(serve, "_spawn", lambda *a: (_ for _ in ()).throw(KeyboardInterrupt()))
    serve.main(["--web-port", "18990", "--api-port", "18991"])
    out = capsys.readouterr().out
    i = paths.info()
    assert f"프로젝트 폴더: {i['root']}" in out and f"데이터 폴더: {i['datasets_dir']}" in out
    assert "api.log" in out and f"버전: {i['version']}" in out


def test_site_local_files_are_git_ignored():
    """Credentials, a site's measured speeds and its equipment list cache never enter git."""
    import shutil
    import subprocess
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    if not shutil.which("git") or not (root / ".git").exists():
        pytest.skip("no git checkout")
    for rel in ("config/sites.yaml", "config/secrets.yaml", "config/site_stats.json", "config/equipment_sizes.yaml",
                "data/catalog/busan.json",
                "data/cache/busan/manifest.json", "docker/.env"):
        r = subprocess.run(["git", "check-ignore", "-q", rel], cwd=root)
        assert r.returncode == 0, f"{rel} is not git-ignored"


SUP = r'''
import os, subprocess, sys, time
sys.path.insert(0, sys.argv[1])
from app import serve
kw = {} if os.environ.get("NO_GROUP") else serve.own_group()
child = subprocess.Popen([sys.executable, sys.argv[2]], **kw)
try:
    while True:
        time.sleep(0.2)
except KeyboardInterrupt:
    print("supervisor: stopping", flush=True)
    child.terminate()
    child.wait(10)
'''
CHILD = r'''
import multiprocessing as mp, os, sys, time
def work(_):
    parent = os.getppid()  # (as the real pool's workers: they leave when their parent is gone)
    for _ in range(600):
        if os.getppid() != parent:
            os._exit(0)
        time.sleep(0.1)
if __name__ == "__main__":
    ctx = mp.get_context("spawn")
    pool = ctx.Pool(2)
    pool.map_async(work, range(2))
    time.sleep(3)  # (the workers are up)
    print("pids", " ".join(str(p.pid) for p in pool._pool), flush=True)
    while True:
        time.sleep(0.2)
'''


@pytest.mark.skipif(not hasattr(__import__("os"), "killpg"), reason="POSIX process groups (Windows: CREATE_NEW_PROCESS_GROUP — no test PC)")
@pytest.mark.parametrize("grouped", [True, False])
def test_a_console_ctrl_c_reaches_only_the_supervisor(tmp_path, grouped):
    """FEEDBACK_1127 F12 (가) · (나): a Ctrl+C in the console (SIGINT to the foreground process group) stops the supervisor,
    which stops the API — its analysis workers print no KeyboardInterrupt traceback and are gone within 5 s. Without the
    child's own group (grouped=False — rc2) the workers get the Ctrl+C too and print tracebacks."""
    import os
    import signal
    import subprocess
    import sys
    import time
    from pathlib import Path
    (tmp_path / "sup.py").write_text(SUP, encoding="utf-8")
    (tmp_path / "child.py").write_text(CHILD, encoding="utf-8")
    env = {**os.environ, **({} if grouped else {"NO_GROUP": "1"})}
    sup = subprocess.Popen([sys.executable, str(tmp_path / "sup.py"), str(Path(__file__).resolve().parents[1]), str(tmp_path / "child.py")],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", env=env, start_new_session=True,
                           preexec_fn=lambda: [signal.signal(x, signal.SIG_DFL) for x in (signal.SIGINT, signal.SIGTERM)])  # (as a terminal: an earlier serve.main in this run may have left SIGINT · SIGTERM ignored — inherited)
    line = ""
    t = time.time()
    while "pids" not in line and time.time() - t < 30:
        line = sup.stdout.readline()
    pids = [int(x) for x in line.split()[1:]]
    assert pids, line
    os.killpg(sup.pid, signal.SIGINT)  # (the terminal's Ctrl+C: the whole foreground group)
    out = sup.communicate(timeout=20)[0]
    def alive(p):
        try:
            os.kill(p, 0)
            return True
        except OSError:
            return False
    t = time.time()
    while any(alive(p) for p in pids) and time.time() - t < 5:
        time.sleep(0.2)
    left = [p for p in pids if alive(p)]
    for p in left:
        os.kill(p, signal.SIGKILL)
    if grouped:
        assert "Traceback" not in out and not left, (out[-600:], left)
    else:
        assert "Traceback" in out, out[-600:]  # (rc2's console: the workers' KeyboardInterrupt)
