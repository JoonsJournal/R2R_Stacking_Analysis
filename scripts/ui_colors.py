"""Colour arithmetic for the colour names (docs/v070/ui/UI_01): WCAG contrast (translucent colours composited on
the surface first), OKLab distance x100, and the same distance under protan / deutan simulation (Machado 2009,
severity 1.0). Used to check a token file:  python3 scripts/ui_colors.py <tokens.json> [dark|light]
"""

from __future__ import annotations

import json
import math
import re
import sys


def parse(c: str) -> tuple[float, float, float, float]:
    c = c.strip()
    if c.startswith("#"):
        h = c[1:]
        if len(h) == 3:
            h = "".join(x * 2 for x in h)
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0
    m = re.match(r"rgba?\(([^)]+)\)", c)
    if not m:
        raise ValueError(c)
    p = [float(x) for x in m.group(1).split(",")]
    return p[0], p[1], p[2], (p[3] if len(p) > 3 else 1.0)


def over(top: str, under: str) -> tuple[float, float, float]:
    r, g, b, a = parse(top)
    R, G, B, _ = parse(under)
    return r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)


def _lin(c: float) -> float:
    c /= 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def lum(rgb) -> float:
    return 0.2126 * _lin(rgb[0]) + 0.7152 * _lin(rgb[1]) + 0.0722 * _lin(rgb[2])


def contrast(fg: str, bg: str) -> float:
    b = over(bg, "#000000")
    f = over(fg, "#{:02x}{:02x}{:02x}".format(*[round(x) for x in b]))
    x, y = lum(f), lum(b)
    return round((max(x, y) + 0.05) / (min(x, y) + 0.05), 2)


def _oklab(rgb):
    r, g, b = (_srgb_lin(x) for x in rgb)
    l_ = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m_ = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s_ = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
            1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
            0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_)


def _srgb_lin(c: float) -> float:
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _srgb(c: float) -> float:
    c = max(0.0, min(1.0, c))
    return 255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)


MACHADO = {  # severity 1.0, on linear RGB
    "protan": ((0.152286, 1.052583, -0.204868), (0.114503, 0.786281, 0.099216), (-0.003882, -0.048116, 1.051998)),
    "deutan": ((0.367322, 0.860646, -0.227968), (0.280085, 0.672501, 0.047413), (-0.011820, 0.042940, 0.968881)),
}


def simulate(rgb, kind: str):
    v = [_srgb_lin(x) for x in rgb]
    m = MACHADO[kind]
    return tuple(_srgb(sum(m[i][j] * v[j] for j in range(3))) for i in range(3))


def de(a: str, b: str, bg: str, kind: str | None = None) -> float:
    x, y = over(a, bg), over(b, bg)
    if kind:
        x, y = simulate(x, kind), simulate(y, kind)
    p, q = _oklab(x), _oklab(y)
    return round(100 * math.dist(p, q), 1)


def de_any(a: str, b: str, bg: str) -> tuple[float, float]:
    """(normal, worst of protan / deutan)."""
    return de(a, b, bg), min(de(a, b, bg, "protan"), de(a, b, bg, "deutan"))


if __name__ == "__main__":
    d = json.load(open(sys.argv[1], encoding="utf-8"))
    t = sys.argv[2] if len(sys.argv) > 2 else "dark"
    v = {k: x[t] for k, x in d.items() if not k.startswith("_")}
    surf = [k for k in ("surface-0", "surface-1", "surface-2", "surface-3") if k in v]
    print("text on surfaces:")
    for k in ("text-1", "text-2", "text-3", "text-off"):
        print(f"  {k:10}", [contrast(v[k], v[s]) for s in surf])
    print("strokes on surfaces:")
    for k in ("stroke-1", "stroke-2", "stroke-3"):
        print(f"  {k:10}", [contrast(v[k], v[s]) for s in surf])
    paper = v.get("chart-paper", v[surf[-2]])
    s = [v[f"series-{i}"] for i in range(1, 9) if f"series-{i}" in v]
    print("series adjacent (normal / cvd):", [de_any(s[i], s[i + 1], paper) for i in range(len(s) - 1)])
    print("series on paper (contrast):", [contrast(c, paper) for c in s])
