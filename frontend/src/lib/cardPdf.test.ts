// U-191 카드 PDF: the PDF's frame — the header · five objects · the JPEG whole · the cross reference points at each object.
import { describe, expect, it } from 'vitest';
import { pdfOfJpeg } from './cardPdf';

describe('pdfOfJpeg', () => {
  it('a one-page PDF holding the JPEG as it is · landscape when wider', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const b = pdfOfJpeg(jpeg, 1200, 600), t = new TextDecoder('latin1').decode(b);
    expect(t.startsWith('%PDF-1.4')).toBe(true);
    expect(t).toContain('/MediaBox [0 0 842 595]');
    expect(t).toContain('/Width 1200 /Height 600');
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true);
    const xref = Number(t.match(/startxref\n(\d+)/)![1]);
    expect(t.slice(xref, xref + 4)).toBe('xref');
    for (const [i, off] of [...t.matchAll(/(\d{10}) 00000 n/g)].map((m, k) => [k + 1, Number(m[1])] as const)) expect(t.slice(off, off + `${i} 0 obj`.length)).toBe(`${i} 0 obj`);
    const at = b.indexOf(0xff); expect([...b.slice(at, at + jpeg.length)]).toEqual([...jpeg]);
    expect(pdfOfJpeg(jpeg, 600, 1200).length).toBeGreaterThan(0);
    expect(new TextDecoder('latin1').decode(pdfOfJpeg(jpeg, 600, 1200))).toContain('/MediaBox [0 0 595 842]');
  });
});
