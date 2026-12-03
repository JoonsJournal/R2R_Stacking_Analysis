// 차례 5 걸음 3 (S7_차례5_걸음3_걸음0_AA §5 · 검토 S7-56a §2 · S7-86 §2): Sankey A (어디서 — 롤 사이 · bar 사이 · bar 안 곧게 자란 몫)
// → its modes → A′ (the found phenomenon's measured share · '유형에 잡히지 않은 몫'). Measured — solid; on the variation's own
// scale (100 = the variation this split covers). Nothing reckoned here: the answer's `contrib` (D2 §8.8) and its folds.
import type { CauseContrib } from '../../api';
import type { SLink, SNode } from './sankeyLayout';

export type ANode = SNode & { label: string; kind: 'where' | 'mode' | 'fam' | 'rest' | 'fold'; part?: 'roll' | 'bar' | 'layer' | 'rb'; hatched?: boolean };
export type AGraph = { nodes: ANode[]; links: (SLink & { part: string })[]; head: string | null; why: string | null };

const MIN_SHOWN = 3; // (a mode under 3 % goes to '그 밖의 모드' — the family's mode always shown)
const NAME: Record<string, string> = { Tx: '이동 MD', Ty: '이동 CD', Sx: '간격 MD', Sy: '간격 CD', Ax: '가로 밀림', By: '세로 밀림', Kx: '사다리꼴 X', Ky: '사다리꼴 Y' };
export const modeName = (m: string) => NAME[m] ?? m;

/** The A layer (pure). `fam`: the family shown in B (its key) · `expand`: draw a variation under the floor too (S7-86 §2). */
export function sankeyA(c: CauseContrib | null | undefined, fam: string | null, expand = false): AGraph | null {
  if (!c || !c.where || !c.modes) return null;
  const small = c.why === 'small';
  if ((!c.enough && !(small && expand)) || (c.fold?.A === 'all' && !(small && expand))) {
    const why = c.why === 'rolls' ? `어디서 · 어떤 꼴: 판단 불가 — 롤 ${c.n_rolls}개(5개부터)` : small ? `변동이 작음 — ${c.rms_um ?? '?'} µm(6 µm 아래) · 몫은 잡음일 수 있음` : c.fold?.A === 'all' ? `어디서: 롤 ${c.n_rolls}개로는 가를 수 없음` : '판단 불가';
    return { nodes: [{ id: 'fold', col: 0, label: why, kind: 'fold', hatched: true }], links: [], head: null, why };
  }
  const merge = c.fold?.A === 'merge';
  const parts: ('roll' | 'bar' | 'layer' | 'rb')[] = merge ? ['rb', 'layer'] : ['roll', 'bar', 'layer'];
  const word: Record<string, string> = { roll: '롤 사이', bar: '롤 안 bar 사이', layer: 'bar 안 — 곧게 자란 몫', rb: `롤 · bar 사이 — 롤 ${c.n_rolls}개로는 둘을 가를 수 없음` };
  const share = (o: { roll: number; bar: number; layer: number }, p: string) => (p === 'rb' ? o.roll + o.bar : (o as Record<string, number>)[p]);
  const f = (c.families ?? []).find((x) => x.key === fam) ?? null;
  const shown = c.modes.filter((m) => m.share >= MIN_SHOWN || m.mode === f?.mode);
  const etc = c.modes.filter((m) => !shown.includes(m));
  const nodes: ANode[] = parts.map((p) => ({ id: `w:${p}`, col: 0, label: `${word[p]} ${Math.round(share(c.where!, p))} %${p === 'roll' && c.cam_step ? ' · 카메라 시작값의 뜀도 듦' : ''}`, kind: 'where', part: p }));
  const links: (SLink & { part: string })[] = [];
  const modeNodes = [...shown.map((m) => ({ id: `m:${m.mode}`, label: `${modeName(m.mode)} ${Math.round(m.share)} %`, of: [m] })), ...(etc.length ? [{ id: 'm:etc', label: `그 밖의 모드 ${Math.round(etc.reduce((a, m) => a + m.share, 0))} %`, of: etc }] : [])];
  for (const mn of modeNodes) {
    nodes.push({ id: mn.id, col: 1, label: mn.label, kind: 'mode' });
    for (const p of parts) { const v = mn.of.reduce((a, m) => a + share(m, p), 0); if (v > 0) links.push({ from: `w:${p}`, to: mn.id, value: v, part: p }); }
  }
  const sized = f && f.sized && f.x != null && !(c.fold?.families ?? {})[f.key];
  if (sized && f.mode) nodes.push({ id: `f:${f.key}`, col: 2, label: `잡힌 몫 ${Math.round(f.x!)} %`, kind: 'fam' });
  nodes.push({ id: 'rest', col: 2, label: `유형에 잡히지 않은 몫 ${Math.round(sized ? 100 - f!.x! : 100)} %`, kind: 'rest' });
  for (const mn of modeNodes) {
    const total = mn.of.reduce((a, m) => a + m.share, 0);
    const x = sized && mn.of.some((m) => m.mode === f!.mode) ? Math.min(total, f!.x!) : 0;
    if (x > 0) links.push({ from: mn.id, to: `f:${f!.key}`, value: x, part: 'fam' });
    if (total - x > 0) links.push({ from: mn.id, to: 'rest', value: total - x, part: 'rest' });
  }
  const head = c.covered_pct != null ? `이 그림이 가른 것 = 자리 변동의 약 ${Math.round(c.covered_pct)} % · 층의 흔들림 · 굽음 ${Math.round(100 - c.covered_pct)} % 는 밖(모드로 가르지 못함)` : null;
  const why = f && !f.sized ? '크기를 재지 않는 유형 — A′ 띠 없음' : f && (c.fold?.families ?? {})[f.key] ? '이 유형의 몫은 구간이 넓어 가를 수 없음' : small ? `변동이 작음 — ${c.rms_um} µm(6 µm 아래) · 몫은 잡음일 수 있음` : null;
  return { nodes, links, head, why };
}
