import importlib.util
import os
import shutil
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
# the API log of test servers goes to a temp folder, never data/logs
os.environ.setdefault("R2R_LOG_DIR", tempfile.mkdtemp(prefix="r2r_logs_"))


def load_generator():
    spec = importlib.util.spec_from_file_location("gen_synthetic", ROOT / "scripts" / "gen_synthetic.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="session")
def gen():
    return load_generator()


@pytest.fixture(scope="session")
def synth(tmp_path_factory, gen):
    """Full-size synthetic dataset generated into a temp dir (never touches data/)."""
    base = tmp_path_factory.mktemp("synth")
    raw, meta = base / "raw", base / "meta"
    meta.mkdir()
    shutil.copytree(ROOT / "data" / "meta" / "pattern_nominal", meta / "pattern_nominal")
    manifest = gen.generate(raw, meta)
    return {"raw": raw, "meta": meta, "manifest": manifest}


# ---- bar identities read from the synthetic manifest (never hard-coded in tests) ----

@pytest.fixture(scope="session")
def manifest(synth):
    return synth["manifest"]


@pytest.fixture(scope="session")
def acceptance(manifest):
    """(equip_id, bar_id, component kinds) of the forced acceptance bar (tilt + waist)."""
    a = manifest["acceptance_bars"][0]
    return a["equip_id"], a["bar_id"], {c["kind"] for c in a["components"]}


@pytest.fixture(scope="session")
def epoch_bars(manifest):
    """{equip_id: [bar_after, ...]} for every equipment (empty list when no camera epoch)."""
    eqs = sorted({b["equip_id"] for b in manifest["bars"]})
    return {eq: ([manifest["epoch_jumps"][eq]["bar_after"]] if eq in manifest["epoch_jumps"] else []) for eq in eqs}


@pytest.fixture(scope="session")
def episode(manifest):
    """(equip_id, bar_from, bar_to) of the sub-threshold waist episode."""
    eq, e = next(iter(manifest["waist_episodes"].items()))
    return eq, e["bar_from"], e["bar_to"]


@pytest.fixture(scope="session")
def clean_bar(manifest, epoch_bars):
    """A normal bar without disturbances on an equipment without a camera epoch."""
    b = next(b for b in manifest["bars"] if b["case"] == "normal" and not b["disturbances"]
             and not epoch_bars[b["equip_id"]])
    return b["equip_id"], b["bar_id"]


# ---- API client of the tests: dataset queries carry ?dataset=<the default dataset> unless given ----

DATASET_ROUTES = ("/equipments", "/bar", "/bars/", "/timeline", "/explorer", "/eqview")  # (/eqview: 7단계 — every one a data route)


class DatasetClient:
    """TestClient wrapper: the screen always sends ?dataset=<its choice>; tests that do not care which
    dataset get the server's default (the one loaded last). The requirement itself is tested in
    test_datasets_per_viewer.py."""

    def __init__(self, client):
        self._c = client

    def __getattr__(self, name):
        return getattr(self._c, name)

    def _url(self, url: str, kw: dict) -> str:
        from app.store import store
        path = url.split("?", 1)[0]
        if path.startswith(DATASET_ROUTES) and "dataset=" not in url and "dataset" not in (kw.get("params") or {}):
            ds = store.default_id or store.default()  # in memory first: timing tests measure the server, not this
            if ds and kw.get("params") is not None:
                kw["params"] = {**kw["params"], "dataset": ds}
            elif ds:  # appended to the url: httpx `params=` would replace a query already in it
                url += ("&" if "?" in url else "?") + f"dataset={ds}"
        return url

    def get(self, url, **kw):
        return self._c.get(self._url(url, kw), **kw)

    def post(self, url, **kw):
        return self._c.post(self._url(url, kw), **kw)


@pytest.fixture(autouse=True)
def _own_row_cache(tmp_path, monkeypatch):
    """Every test its own DB row cache (app.rowcache): a cached hour of one test must not serve another."""
    monkeypatch.setenv("R2R_CACHE_DIR", str(tmp_path / "row_cache"))
