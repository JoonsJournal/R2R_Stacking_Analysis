"""Tiny writer for stacker_fpvalue_v1-shaped csv bytes used by format/segment tests."""

from datetime import datetime, timedelta

import numpy as np

HEADER = ("LayerNum,LayerGrad,FP1_DX,FP1_DY,FP2_DX,FP2_DY,FP3_DX,FP3_DY,FP4_DX,FP4_DY,"
          "FP5_DX,FP5_DY,FP6_DX,FP6_DY,StackTime")


def fname(equip="XXXX", product="CL05A405MA5EU9B", ts=datetime(2026, 10, 23, 3, 31, 30), bar=8):
    return f"StackerLayerData_{equip}_{product}_{ts:%Y-%m-%d %H_%M_%S}_Bar{bar}_FPValue.csv"


def stacker_csv(runs=(600,), start=datetime(2026, 10, 23, 3, 31, 30), fp=None, ampm=False,
                encoding="utf-8", blank_tail=2, seed=0, dt_s=6.0) -> bytes:
    """Rows newest-first. `runs` = layer counts of consecutive stacking attempts (restarts).

    fp: optional callable(layer_num_array) -> (n, 4, 2) values for FP1..FP4.
    """
    rng = np.random.default_rng(seed)
    rows = []
    t = start
    for n in runs:
        lay = np.arange(1, n + 1)
        vals = fp(lay) if fp else rng.normal(0, 1.5, (n, 4, 2)) + np.where(lay % 2 == 0, -1100.0, 0.0)[:, None, None] * [1, 0]
        for i, k in enumerate(lay):
            t = t + timedelta(seconds=dt_s)
            if ampm:
                h = t.hour % 12 or 12
                ts = f"{t:%Y-%m-%d} {'오전' if t.hour < 12 else '오후'} {h}:{t:%M:%S}"
            else:
                ts = f"{t:%Y-%m-%d %H:%M:%S}"
            v = vals[i].reshape(-1)
            rows.append(",".join([str(k), "ABCD"[rng.integers(4)], *(f"{x:.3f}" for x in v), "0", "0", "0", "0", ts]))
    text = "\r\n".join([HEADER, *rows[::-1]] + [""] * blank_tail) + "\r\n"
    return text.encode(encoding)
