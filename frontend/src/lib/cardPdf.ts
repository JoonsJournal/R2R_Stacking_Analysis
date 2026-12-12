// U-191 · S7-100c §3 #3 (카드 PDF): a card as a one-page PDF (A4, portrait — landscape when the card is wider than tall) — the card's
// picture (lib/cardPng, JPEG) placed in the page with 36 pt margins. No library: a PDF of five objects, the JPEG kept as it is
// (DCTDecode). Old frame safe (no core here).
import { cardCanvas } from './cardPng';

const enc = new TextEncoder();

/** The PDF's bytes from a JPEG (its pixels w × h) — pure (the tests' way in). */
export function pdfOfJpeg(jpeg: Uint8Array, w: number, h: number): Uint8Array {
  const land = w > h, PW = land ? 842 : 595, PH = land ? 595 : 842, M = 36;
  const s = Math.min((PW - 2 * M) / w, (PH - 2 * M) / h), dw = +(w * s).toFixed(2), dh = +(h * s).toFixed(2), x = M, y = +(PH - M - dh).toFixed(2);
  const draw = `q ${dw} 0 0 ${dh} ${x} ${y} cm /Im0 Do Q`;
  const parts: Uint8Array[] = [], offs: number[] = [];
  let n = 0;
  const put = (b: Uint8Array | string) => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); n += u.length; };
  const obj = (i: number, body: () => void) => { offs[i] = n; put(`${i} 0 obj\n`); body(); put('\nendobj\n'); };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => { put(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); put(jpeg); put('\nendstream'); });
  obj(5, () => put(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  const xref = n;
  put(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((i) => `${String(offs[i]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(n); let k = 0; for (const p of parts) { out.set(p, k); k += p.length; }
  return out;
}

/** Save the card as `<name>.pdf`. */
export async function saveCardPdf(el: HTMLElement, name: string, ratio?: number): Promise<boolean> {
  const cv = await cardCanvas(el, 2, ratio);
  if (!cv) return false;
  const b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1], bin = atob(b64), jpeg = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([pdfOfJpeg(jpeg, cv.width, cv.height)], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.download = `${name}.pdf`; a.href = url; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
