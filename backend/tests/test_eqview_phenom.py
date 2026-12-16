"""7단계 차례 1 걸음 1 — the L1 file (S7_차례1_걸음0 §3 ⑨ ⑩ · §1-4).

⑨ resume · stamps: stopped and run again → only the rest measured; one roll's bars changed → that roll alone; a cause.json
key the labels read changed → all again; a key they do not read → none. ⑩ the target does not change a label: the
asking window's equipment (`front`) changes the order only; the equipment pass reads the equipment's measured rolls,
whatever is asked. The answers are counted by hand here (the fake measure counts its calls)."""
from __future__ import annotations

import pandas as pd
import pytest

from app.eqview import phenom


def bars(spec: dict[tuple[str, str], int]) -> pd.DataFrame:
    """{(eq, product): rolls} → a bar table: 4 bars a roll, the rolls an hour apart."""
    out = []
    for (eq, prod), n in spec.items():
        for r in range(n):
            for b in range(4):
                out.append({"equip_id": eq, "product": prod, "roll_id": f"{eq}-{prod}-R{r:02d}", "uid": f"{eq}-{prod}-{r}-{b}",
                            "status": "valid", "usable": True, "src": "", "start_time": f"2026-11-{1 + r // 24:02d}T{r % 24:02d}:{b:02d}:00"})
    return pd.DataFrame(out)


class Fake:
    def __init__(self, stop_after: int | None = None):
        self.calls: list[str] = []
        self.passes: list[tuple[str, tuple[str, ...]]] = []
        self.stop_after = stop_after

    def labels(self, eq, prod, roll, only=None):
        self.calls.append(roll)
        self.only = getattr(self, "only", []) + [only]
        out = {"settle": {"seen": True, "hit": roll.endswith("R00"), "v": 1.0, "x": "Sx"}, "sway": {"seen": True, "hit": False, "v": 2.0, "x": "P"}}
        return out if only is None else {k: v for k, v in out.items() if k in only}

    def eq_pass(self, eq, rolls):
        self.passes.append((eq, tuple(rolls)))
        return {r: {"cam_flip": {"seen": True, "hit": False}, "cam_step": {"seen": len(rolls) >= 4, "hit": False}} for r in rolls}

    def check(self):
        if self.stop_after is not None and len(self.calls) >= self.stop_after:
            raise RuntimeError("stopped")


SPEC = {("EQ01", "M1"): 5, ("EQ01", "M2"): 2, ("EQ02", "M1"): 4}
CFG = {"stop": {"min_minutes": 10}, "shape": {"min_r2": 0.5}, "sway": {"window_bars": 4}, "camera": {"flip": -0.6}, "level": {}, "show": {"x": 1}}


def go(tmp, bf, fake, stamp=None, **kw):
    return phenom.run(tmp, stamp or phenom.file_stamp("ck", "sd", CFG), phenom.roll_table(bf), fake.labels, fake.eq_pass, check=fake.check, **kw)


def test_stopped_then_resumed_measures_the_rest_only(tmp_path):
    bf = bars(SPEC)
    f1 = Fake(stop_after=4)
    with pytest.raises(RuntimeError):
        go(tmp_path, bf, f1)
    kept = phenom.read(tmp_path, phenom.file_stamp("ck", "sd", CFG))
    assert len(kept) == 4  # (the rows so far are written on a stop)
    f2 = Fake()
    out = go(tmp_path, bf, f2)
    assert len(out) == 11 and len(f2.calls) == 7 and not set(f2.calls) & set(kept["roll"])


def test_one_roll_changed_measures_that_roll_alone(tmp_path):
    bf = bars(SPEC)
    go(tmp_path, bf, Fake())
    bf.loc[bf["uid"] == "EQ02-M1-2-1", "status"] = "ng"
    f = Fake()
    go(tmp_path, bf, f)
    assert f.calls == ["EQ02-M1-R02"]


def test_a_key_the_labels_read_makes_its_families_again_another_does_not(tmp_path):
    """U-201 ③: a key outside the families → nothing · the camera key → cam_noise alone on every roll (+ each equipment's
    pass for cam_flip · cam_step) · the other families' values kept."""
    bf = bars(SPEC)
    go(tmp_path, bf, Fake())
    f = Fake()
    go(tmp_path, bf, f, stamp=phenom.file_stamp("ck", "sd", {**CFG, "show": {"x": 2}}))
    assert f.calls == [] and f.passes == []
    f = Fake()
    out = go(tmp_path, bf, f, stamp=phenom.file_stamp("ck", "sd", {**CFG, "camera": {"flip": -0.5}}))
    assert len(f.calls) == 11 and set(f.only) == {frozenset({"cam_noise"})}
    assert sorted(e for e, _ in f.passes) == ["EQ01", "EQ02"]
    assert out["settle_v"].tolist() == [1.0] * 11 and out["sway_v"].tolist() == [2.0] * 11  # (kept — not asked again)


def test_a_layer_key_makes_sway_alone_again_and_the_engine_key_all(tmp_path):
    bf = bars(SPEC)
    go(tmp_path, bf, Fake())
    f = Fake()
    go(tmp_path, bf, f, stamp=phenom.file_stamp("ck", "sd", {**CFG, "sway": {"window_bars": 5}}))
    assert len(f.calls) == 11 and set(f.only) == {frozenset({"sway"})} and f.passes == []
    f = Fake()
    go(tmp_path, bf, f, stamp=phenom.file_stamp("ck", "sd2", {**CFG, "sway": {"window_bars": 5}}))  # (the roll-trend settings: every family that reads roll files)
    assert len(f.calls) == 11 and set(f.only) == {frozenset({"settle", "radius", "cam_noise", "jig"})}
    f = Fake()
    go(tmp_path, bf, f, stamp=phenom.file_stamp("ck2", "sd2", CFG))  # (another engine key: the file dropped — all of it)
    assert len(f.calls) == 11 and set(f.only) == {None}


def test_the_file_before_the_family_stamps_is_taken_over(tmp_path):
    """A file written with the whole stamp of before (today's settings) is read as it is — not made again — and its rows get
    today's family stamps; after it, a family change is that family alone."""
    bf = bars(SPEC)
    st = phenom.file_stamp("ck", "sd", CFG)
    rows = go(tmp_path, bf, Fake(), stamp=st)
    phenom.write(tmp_path, rows.drop(columns=[c for c in rows.columns if c.endswith("_stamp")]), st.legacy)  # (the old form: no '#')
    f = Fake()
    go(tmp_path, bf, f, stamp=st)
    assert f.calls == [] and f.passes == []


def test_the_order_front_first_big_cells_latest_first():
    t = phenom.roll_table(bars(SPEC))
    plan = [r for _, _, r in phenom.todo(t, {}, front=["EQ02"])]
    assert plan[:4] == ["EQ02-M1-R03", "EQ02-M1-R02", "EQ02-M1-R01", "EQ02-M1-R00"]
    assert plan[4:9] == [f"EQ01-M1-R{i:02d}" for i in (4, 3, 2, 1, 0)] and plan[9:] == ["EQ01-M2-R01", "EQ01-M2-R00"]
    assert [r for _, _, r in phenom.todo(t, {}, bad_share={"EQ02": 0.5})][0].startswith("EQ02")


def test_the_cap_and_all():
    t = phenom.roll_table(bars({("EQ01", "M1"): 33}))
    assert len(phenom.todo(t, {})) == phenom.CAP and len(phenom.todo(t, {}, all_=True)) == 33


def test_the_target_changes_the_order_not_a_label(tmp_path):
    bf = bars(SPEC)
    a, b = tmp_path / "a", tmp_path / "b"
    a.mkdir()
    b.mkdir()
    fa, fb = Fake(), Fake()
    ra = go(a, bf, fa, front=["EQ01"]).sort_values("roll", ignore_index=True)
    rb = go(b, bf, fb, front=["EQ02"]).sort_values("roll", ignore_index=True)
    assert fa.calls != fb.calls  # (another order)
    cols = [c for c in ra.columns if c != "ms"]
    pd.testing.assert_frame_equal(ra[cols], rb[cols])
    # the equipment pass: every measured roll of the equipment, whatever was asked first
    last = {e: rolls for e, rolls in fa.passes}
    assert len(last["EQ01"]) == 7 and len(last["EQ02"]) == 4


def test_a_roll_not_computed_is_said(tmp_path):
    """Review S7-20 ①: the file row names the families not computed; such a roll is not 'seen'."""
    class Broken(Fake):
        def labels(self, eq, prod, roll):
            self.calls.append(roll)
            return {"jig": {"seen": False, "hit": False, "err": True}}
    out = go(tmp_path, bars({("EQ01", "M1"): 3}), Broken())
    assert (out["err"] == "jig").all() and not out["jig_seen"].any()


def test_the_meander_answer_version_makes_sway_alone_again(tmp_path, monkeypatch):
    """걸음 0 영향보기 ② ④ §0: the meander answer's version (SWAY_V · swayClean) is in the sway family's stamp — it changes →
    sway alone on every roll · the other families kept · the equipments' pass not asked."""
    from app.causeanalysis import analyze as ca
    bf = bars(SPEC)
    go(tmp_path, bf, Fake())
    monkeypatch.setattr(ca, "SWAY_CLEAN", not ca.SWAY_CLEAN)  # (the answer's version changes either way)
    f = Fake()
    out = go(tmp_path, bf, f)
    assert len(f.calls) == 11 and set(f.only) == {frozenset({"sway"})} and f.passes == []
    assert out["settle_v"].tolist() == [1.0] * 11
