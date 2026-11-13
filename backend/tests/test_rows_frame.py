"""DB rows → frame in pieces (rc4 P9): the same frame as one conversion (types included), whatever lands in which
piece — a decimal column empty in the first piece, an integer column with a gap in one piece only."""

from __future__ import annotations

from decimal import Decimal

import pandas as pd

from barshape.dbsource import stitch

NAMES = ["index", "equip_name", "roll", "bar_no", "fp1_x", "margin", "grade", "note"]


def _one_frame(names, rows):
    """rows_frame as it was before the pieces (the reference)."""
    df = pd.DataFrame.from_records(rows, columns=names)
    for c in df.columns:
        if df[c].dtype == object:
            first = df[c].dropna()
            if len(first) and isinstance(first.iloc[0], Decimal):
                df[c] = pd.to_numeric(df[c], errors="coerce")
    if len(df):
        df["equip_name"] = df["equip_name"].astype(str).str.strip()
        df["roll"] = df["roll"].astype(str).str.strip()
        df["bar_no"] = pd.to_numeric(df["bar_no"], errors="coerce")
    return df


def _rows(n):
    out = []
    for i in range(n):
        out.append((i, f" EQ{i % 7:03d} ", f"R{i // 900} ", i // 120 + 1,
                    Decimal(f"{(i % 1000) / 7:.3f}"),
                    None if i < stitch.FRAME_PIECE + 5 else Decimal(f"{(i % 300) / 3:.3f}"),  # empty in piece 1
                    None if stitch.FRAME_PIECE * 2 <= i < stitch.FRAME_PIECE * 2 + 3 else i % 5,  # a gap in piece 3
                    "x" if i % 2 else None))
    return out


def test_pieces_make_the_same_frame():
    rows = _rows(stitch.FRAME_PIECE * 3 + 777)
    pd.testing.assert_frame_equal(stitch.rows_frame(NAMES, rows), _one_frame(NAMES, rows))


def test_small_and_empty():
    for rows in (_rows(10), []):
        pd.testing.assert_frame_equal(stitch.rows_frame(NAMES, rows), _one_frame(NAMES, rows))
