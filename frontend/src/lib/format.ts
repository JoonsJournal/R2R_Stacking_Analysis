export const SHAPE_KO: Record<string, string> = {
  normal: '정상', tilt: '경사', bow: '휨', waist: '호리병', barrel: '배럴', zigzag: '엇갈림 드리프트',
  twist: '비틀림', periodic: '주기', s_shape: 'S자', step: '계단', kink: '꺾임', mixed: '복합',
};
export { SHAPE_COLORS as SHAPE_COLOR } from './palette'; // one colour per shape kind (#13)
export function shapeName(label: string, kinds: string[]): string {
  if (label === 'mixed') return kinds.map((k) => SHAPE_KO[k] ?? k).join('+');
  return SHAPE_KO[label] ?? label;
}
export function fmt(v: number | null | undefined, digits = 2): string {
  if (v == null || !isFinite(v)) return '–';
  return v.toFixed(digits);
}
export function num(f: Record<string, unknown>, k: string): number {
  const v = f[k];
  return typeof v === 'number' ? v : NaN;
}

export const FORMAT_KO: Record<string, string> = { synthetic_v0: '합성 9컬럼', stacker_fpvalue_v1: 'StackerLayerData FPValue', mssql_barsdata_v1: 'DB log.BarsData' };

export function period(p: string[] | null | undefined): string {
  if (!p) return '기간 없음';
  const [a, b] = p.map((x) => x.slice(0, 10));
  return a === b ? a : `${a} ~ ${b}`;
}

export const barHref = (uid: string) => `/bar/u/${encodeURIComponent(uid)}`;

/** The roll code of a roll id (DB rolls are `code@YYYYMMDDTHHMM`, the first bar's start). */
export const rollCode = (id: string) => id.split('@')[0];

/** What the screen shows for a roll: its code only; with its start (MM/DD HH:MM) when the same code is
 *  another roll too among `all` (the code was used again after a pause — two rolls). */
export function rollLabel(id: string, all?: Iterable<string>): string {
  const code = rollCode(id);
  const t = id.split('@')[1];
  if (!t || !all) return code;
  let n = 0;
  for (const x of all) if (rollCode(x) === code) n++;
  return n < 2 ? code : `${code} · ${t.slice(4, 6)}/${t.slice(6, 8)} ${t.slice(9, 11)}:${t.slice(11, 13)}`;
}

/** PLAN O3: a size on disk — GB from 1 GB, else MB. */
export const bytes = (b: number | null | undefined) => (b == null ? '–' : b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${(b / 1024 ** 2).toFixed(b >= 10 * 1024 ** 2 ? 0 : 1)} MB`);
