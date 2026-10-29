import importlib.util
import shutil
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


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
    shutil.copy(ROOT / "data" / "meta" / "pattern_nominal.json", meta)
    manifest = gen.generate(raw, meta)
    return {"raw": raw, "meta": meta, "manifest": manifest}
