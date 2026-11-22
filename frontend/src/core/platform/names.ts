// Names: download file names and ids (docs/v070/arch/ARCH_06 6.6 · ARCH_01 6.7).
// Ids are time + Math.random — crypto.randomUUID does not exist at the field's origin (SPIKE_2 ③).

// not allowed in Windows file names: < > : " / \ | ? * and the control characters (built from code points, which
// keeps the control range out of a regex literal)
const BAD = new RegExp(`[<>:"/\\\\|?*${String.fromCharCode(0)}-${String.fromCharCode(31)}]`, 'g');
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** A part of a file name: no characters Windows refuses, spaces as '_', no leading/trailing dots or spaces. */
export function namePart(s: string, max = 48): string {
  let t = s.normalize('NFC').replace(BAD, ' ').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^[._]+|[._]+$/g, '');
  if (t.length > max) t = t.slice(0, max).replace(/[._]+$/, '');
  return RESERVED.test(t) ? `${t}_` : t;
}

const two = (n: number) => String(n).padStart(2, '0');

/** Local time as YYYYMMDD_HHMM. */
export function stamp(at: Date): string {
  return `${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}_${two(at.getHours())}${two(at.getMinutes())}`;
}

/** term name + short target label + time + extension — the one naming function for downloads. */
export function fileName(p: { term: string; target?: string; at: Date; ext: string }): string {
  const ext = p.ext.replace(/^\./, '').toLowerCase();
  if (!/^[a-z0-9]{1,8}$/.test(ext)) throw new Error(`bad extension: ${p.ext}`);
  const parts = [namePart(p.term), p.target ? namePart(p.target) : '', stamp(p.at)].filter(Boolean);
  return `${parts.join('_')}.${ext}`;
}

/** A new id for a window, a set, a group or a host: time (base 36) + 6 random characters. */
export function newId(now: number = Date.now(), rand: () => number = Math.random): string {
  let r = '';
  while (r.length < 6) r += Math.floor(rand() * 36).toString(36);
  return `${now.toString(36)}${r}`;
}
