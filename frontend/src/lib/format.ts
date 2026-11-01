export const SHAPE_KO: Record<string, string> = {
  normal: '정상', tilt: '경사', bow: '휨', waist: '호리병', barrel: '배럴', zigzag: '엇갈림 드리프트', parity: '홀짝 엇갈림',
  twist: '비틀림', periodic: '주기', mixed: '복합',
};
export const SHAPE_COLOR: Record<string, string> = {
  normal: 'var(--st-ok)', tilt: 'var(--c-tilt)', bow: 'var(--c-bow)', waist: 'var(--c-scale)', barrel: 'var(--c-scale)',
  zigzag: 'var(--c-zigzag)', parity: 'var(--c-zigzag)', twist: 'var(--accent)', periodic: 'var(--c-bow)', mixed: 'var(--st-warning)',
};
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

export const FORMAT_KO: Record<string, string> = { synthetic_v0: '합성 9컬럼', stacker_fpvalue_v1: 'StackerLayerData FPValue' };

export function period(p: string[] | null | undefined): string {
  if (!p) return '기간 없음';
  const [a, b] = p.map((x) => x.slice(0, 10));
  return a === b ? a : `${a} ~ ${b}`;
}

export const barHref = (uid: string) => `/bar/u/${encodeURIComponent(uid)}`;
