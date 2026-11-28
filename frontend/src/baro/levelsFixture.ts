// 7단계 차례 0 걸음 1: an invented data set for the level table's tests (지어낸 보기 — no field data): EQ1 › CM01 (R1 · R2) ·
// CM02 (R3) / EQ2 › CM01 (R4) / EQ3 › CM03 (R5) … EQ7 › CM07 (R9); bars b1 · b2 in EQ1|CM01|R1, b3 in EQ2|CM01|R4.
import type { Off } from '../core/commands/types';
import type { TreeView } from '../core/targets/tree';
import type { TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import { BARO_KINDS } from './tree';

export const ROOT = 'ds';
export const ref = (kind: string, id: string): TargetRef => ({ root: ROOT, kind, id });
const MODELS: Record<string, string[]> = { EQ1: ['CM01', 'CM02'], EQ2: ['CM01'], EQ3: ['CM03'], EQ4: ['CM04'], EQ5: ['CM05'], EQ6: ['CM06'], EQ7: ['CM07'] };
const ROLLS: Record<string, string[]> = { 'EQ1|CM01': ['R1', 'R2'], 'EQ1|CM02': ['R3'], 'EQ2|CM01': ['R4'], 'EQ3|CM03': ['R5'], 'EQ4|CM04': ['R6'], 'EQ5|CM05': ['R7'], 'EQ6|CM06': ['R8'], 'EQ7|CM07': ['R9'] };
const BARS: Record<string, string> = { b1: 'EQ1|CM01|R1', b2: 'EQ1|CM01|R1', b3: 'EQ2|CM01|R4' };
export const eq = (id: string) => ref('eq', id), model = (id: string) => ref('product', id), roll = (id: string) => ref('roll', id), bar = (id: string) => ref('bar', id);
const kinds = new Map(BARO_KINDS.map((k) => [k.id, k]));
export const tree: TreeView = {
  kind: (id) => kinds.get(id),
  parent: (r) => (r.kind === 'dataset' ? null : r.kind === 'eq' ? ref('dataset', ROOT) : r.kind === 'product' ? eq(r.id.split('|')[0])
    : r.kind === 'roll' ? model(r.id.split('|').slice(0, 2).join('|')) : BARS[r.id] ? roll(BARS[r.id]) : undefined),
  children: (r) => (r.kind === 'dataset' ? Object.keys(MODELS).map(eq) : r.kind === 'eq' ? (MODELS[r.id] ?? []).map((m) => model(`${r.id}|${m}`))
    : r.kind === 'product' ? (ROLLS[r.id] ?? []).map((x) => roll(`${r.id}|${x}`)) : r.kind === 'roll' ? Object.keys(BARS).filter((b) => BARS[b] === r.id).map(bar) : []),
  rank: (r) => r.id.length, inFence: () => true, between: () => undefined, find: () => ({ k: 'same' }),
};
export const R1 = roll('EQ1|CM01|R1'), R2 = roll('EQ1|CM01|R2'), R3 = roll('EQ1|CM02|R3'), R4 = roll('EQ2|CM01|R4');
/** A reason as it is read. */
export const say = (o: Off | null): string => (o == null ? '' : typeof o === 'string' ? t(o) : t(o.term, o.slots));
