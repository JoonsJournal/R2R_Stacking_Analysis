// 7-나 R3: the reference band — two widths and the middle line where the numbers say; nothing when they are missing.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RefBand } from './band';

const y = (v: number) => 100 - v; // (value 0 at y 100 — up is larger)
const q = { q05: 1, q25: 3, q50: 5, q75: 7, q95: 9, n: 40 };

describe('RefBand', () => {
  it('5 ~ 95 % faint · 25 ~ 75 % darker · the middle line — at the values', () => {
    const h = renderToStaticMarkup(<svg><RefBand q={q} y={y} x0={10} x1={110} tip="보통" /></svg>);
    const rects = [...h.matchAll(/<rect x="10" width="100" y="([\d.]+)" height="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(rects).toEqual([[91, 8], [93, 4]]); // (q95 9 → y 91 · height 8 to q05 / q75 7 → y 93 · height 4)
    expect(h).toContain('y1="95"'); // (the middle 5)
    expect(h).toContain('data-n="40"');
  });
  it('one width (영향 보기) · missing numbers draw nothing', () => {
    expect([...renderToStaticMarkup(<svg><RefBand q={q} y={y} x0={0} x1={10} tip="" one /></svg>).matchAll(/<rect/g)].length).toBe(1);
    expect(renderToStaticMarkup(<svg><RefBand q={null} y={y} x0={0} x1={10} tip="" /></svg>)).toBe('<svg></svg>');
    expect(renderToStaticMarkup(<svg><RefBand q={{ ...q, q50: NaN }} y={y} x0={0} x1={10} tip="" /></svg>)).toBe('<svg></svg>');
  });
});
