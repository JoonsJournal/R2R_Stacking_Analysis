"""FP channel → corner mapping (pattern_nominal) in the engine and the bar API (D1 §3)."""

from datetime import timedelta
from pathlib import Path

import numpy as np

from barshape import io, nominal
from test_dataset import T0, _ingest, meta  # noqa: F401  (fixture)
from stacker_fixtures import fname, stacker_csv
from barshape import formats

ROOT = Path(__file__).resolve().parents[2]


def test_corner_labels_per_format():
    noms = io.load_meta(ROOT / "data" / "meta").nominals
    stacker = nominal.resolve(noms, "ANY", "default")
    synth = noms["synthetic_v0"]
    as_pairs = lambda n: [(c["channel"], c["corner"]) for c in n.corners()]  # noqa: E731
    assert as_pairs(stacker) == [("FP1", "TL"), ("FP3", "TR"), ("FP4", "BR"), ("FP2", "BL")]
    assert as_pairs(synth) == [("FP1", "TL"), ("FP2", "TR"), ("FP3", "BR"), ("FP4", "BL")]
    assert stacker.corners()[3]["xy_um"] == [-stacker.a, -stacker.b]
    assert stacker.layer_thickness_um is None
    # display-only keys never change the digest (no index recomputation)
    raw = dict(stacker.raw, layer_thickness_um=2.5)
    assert nominal.Nominal.from_dict("x", raw).digest() == nominal.Nominal.from_dict("x", stacker.raw).digest()


def test_engine_puts_fp2_displacement_on_the_bl_corner(meta):  # noqa: F811
    """Stacker layout FP2 = BL: a bump only on FP2 must appear in the BL displacement column (l4)."""
    def fp(lay):
        v = np.zeros((len(lay), 4, 2)) + np.random.default_rng(0).normal(0, 0.2, (len(lay), 4, 2))
        v[:, :, 0] += np.where(lay % 2 == 0, -1100.0, 0.0)[:, None]
        v[(lay >= 40) & (lay <= 80), 1, 0] += 6.0  # FP2 (column index 1) x +6 µm
        return v
    name = fname(equip="EQC", product="P1", ts=T0, bar=1)
    raw = formats.read_bytes(name, stacker_csv(runs=(120,), start=T0 - timedelta(seconds=6), fp=fp, seed=1, dt_s=6), source=name)
    data = _ingest([raw], meta)
    ld = data.layer_disp
    seg = ld[(ld.layer_idx >= 40) & (ld.layer_idx <= 80)]
    rest = ld[(ld.layer_idx < 30) | (ld.layer_idx > 90)]
    # the affine part spreads some of it; the BL corner keeps by far the largest share
    shift = {c: seg[f"{c}_x"].mean() - rest[f"{c}_x"].mean() for c in ("l1", "l2", "l3", "l4")}
    assert shift["l4"] > 2.0 and shift["l4"] == max(shift.values(), key=abs)
