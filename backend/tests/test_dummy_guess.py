"""U-135 (S5_U135_걸음0 §7 · 1 ~ 3): the dummy layers guessed from a bar's FP when ADDITIONAL_DATUM is NULL — made bars:
odd layers sit the stagger S lower in Y (AB stacking, as the DB gives it), the dummies first, not alternating."""
import numpy as np
import pytest

from barshape.dbsource import dummy_guess as dg

S = 1000.0


def _bar(m: int, n_product: int = 110, place: str = "between", start_bad: int = 0, tail_shift: float = 0.0,
         off_cam: bool = False, seed: int = 1):
    """Rows of one bar: dummies 1 … m at `place` (between the odd and even places · at the even · at the odd), the
    product from m + 1 by its own number's parity; `start_bad`: product layers from 1 that do not alternate (no dummy);
    `tail_shift`: odd layers from 40 on shifted (a split the Datum does not make)."""
    rng = np.random.default_rng(seed)
    n = m + n_product
    layer = np.arange(1, n + 1, dtype=float)
    y = np.where(layer % 2 == 1, -S, 0.0)
    if m:
        y[:m] = {"between": -S / 2, "even": 0.0, "odd": -S}[place]
    if start_bad:
        y[:start_bad] = 0.0
    y = y + np.where((layer >= 40) & (layer % 2 == 1), tail_shift, 0.0) + 0.02 * layer
    fp = np.zeros((n, 4, 2))
    fp[:, :, 1] = y[:, None] + rng.normal(0, 1.0, (n, 4))
    fp[:, :, 0] = rng.normal(0, 1.0, (n, 4))
    en = np.ones((n, 4), bool)
    if off_cam:
        en[:, 2] = False
        fp[:, 2, :] = rng.uniform(-9000, 9000, (n, 2))  # (junk while off)
    return layer, fp, en


@pytest.mark.parametrize("m", [1, 2, 3, 5, 10, 20, 7])
def test_the_dummies_are_found_between_the_places(m):
    g = dg.guess(*_bar(m))
    assert (g.m, g.why) == (m, "estimated"), g
    assert g.g_before >= dg.G_BEFORE_MIN and g.g_after < dg.G_AFTER_MAX


@pytest.mark.parametrize("m,place", [(5, "even"), (6, "even"), (5, "odd"), (6, "odd"), (10, "even"), (9, "odd")])
def test_a_last_dummy_at_its_own_parity_place_reads_as_product(m, place):
    """The measuring's limit: a dummy is told only by sitting out of its parity's place — the last one sitting where its
    own number's parity would is taken as the product's first (one less; the Datum is not biased by it — the split closes)."""
    g = dg.guess(*_bar(m, place=place))
    last_on = (m % 2 == 0) == (place == "even")
    assert (g.m, g.why) == (m - 1 if last_on else m, "estimated"), g


def test_a_start_whose_split_is_in_the_later_layers_is_not_split():
    """S5-14a §1 (the synthetic 874's 93): the start does not alternate, and the odd / even split is in the later layers
    themselves (from layer 40) — skipping the start does not close it → not split (unconfirmed)."""
    g = dg.guess(*_bar(0, start_bad=4, tail_shift=250.0))
    assert (g.m, g.why) == (None, "unconfirmed") and g.found == 3, g  # (the 4th sits at the even place — read as the first product layer)


def test_a_bar_that_alternates_from_layer_1():
    g = dg.guess(*_bar(0))
    assert (g.m, g.why) == (0, "alternates"), g


@pytest.mark.parametrize("why,make", [
    ("short", lambda: _bar(5, n_product=30)),
    ("no_stagger", lambda: (lambda l, f, e: (l, np.where(np.arange(4)[None, :, None] >= 0, f * np.array([1.0, 0.0]), f), e))(*_bar(5))),
    ("no_piece", lambda: (lambda l, f, e: (l + 3, f, e))(*_bar(5))),
    ("gaps", lambda: (lambda l, f, e: (np.delete(l, 12), np.delete(f, 12, axis=0), np.delete(e, 12, axis=0)))(*_bar(5))),
])
def test_not_guessed(why, make):
    g = dg.guess(*make())
    assert (g.m, g.why) == (None, why), g


def test_a_camera_switched_off_is_left_out():
    g = dg.guess(*_bar(5, off_cam=True))
    assert (g.m, g.why) == (5, "estimated"), g


def test_the_longest_piece_from_layer_1_is_measured():
    """A restart: an early piece of 15 layers, then the whole bar again from 1 — measured on the long one."""
    l1, f1, e1 = _bar(5, n_product=10)
    l2, f2, e2 = _bar(5, seed=2)
    g = dg.guess(np.concatenate([l1, l2]), np.concatenate([f1, f2]), np.concatenate([e1, e2]))
    assert (g.m, g.why) == (5, "estimated"), g


def test_a_start_that_does_not_alternate_and_closes_is_split_by_design():
    """The confirmation's meaning (review S5-15a — Fable's read, path 1): a start of a few layers that do not alternate,
    sitting together, whose skipping closes the split, is taken as a dummy run — it cannot be told from one, and taking
    it out of the Datum is what closes the split. Said here so a change of this rule is a change of this test."""
    g = dg.guess(*_bar(0, start_bad=4))
    assert (g.m, g.why) == (3, "estimated"), g


def _jump(layer: int, by: float, m: int = 0):
    lay, fp, en = _bar(m)
    fp[layer - 1, :, 1] += by
    return lay, fp, en


@pytest.mark.parametrize("layer,by", [(3, 600.0), (4, 600.0), (2, 700.0)])
def test_a_lone_jump_in_the_first_layers_is_not_a_dummy_run(layer, by):
    """Review path 2: one measurement jump near the start (the layers before it alternate) — never split."""
    g = dg.guess(*_jump(layer, by))
    assert g.m in (None, 0) and g.why in ("not_dummy", "alternates", "unconfirmed"), g


def test_a_first_layer_slightly_off_is_not_a_dummy():
    """Review path 3: layer 1 off its place by 0.3 × S while the bar alternates from it — not split."""
    g = dg.guess(*_jump(1, 300.0))
    assert g.m in (None, 0), g


def test_a_small_stagger_in_noise_never_splits_too_many():
    """Review path 4: X stacking's small leftover stagger (S 110) with layer noise 30 µm and 5 dummies — over 2,000 bars
    none loses a product layer (m > 5; before the noise gate: 35 of 2,000). Such bars are left 'noisy' (unknown)."""
    over = []
    for seed in range(2000):
        rng = np.random.default_rng(seed)
        lay, fp, en = _bar(5)
        y = np.where(lay % 2 == 1, -110.0, 0.0)
        y[:5] = -55.0
        fp[:, :, 1] = y[:, None] + rng.normal(0, 30.0, fp[:, :, 1].shape)
        g = dg.guess(lay, fp, en)
        if g.m and g.m > 5:
            over.append((seed, g.m))
    assert over == [], over[:5]
