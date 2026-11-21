// v0.7.0 J3 (docs/v070/V070_10 1.1): what the search box finds — 기능 (the command list: name · description · a few English
// words) · 설비 · 제품 모델 · 롤 · Bar (the bars of the roll looked at), each group five rows and the count. Only in the data
// received (the explorer tree).
import type { ExplorerBar, ExplorerTree } from '../api';

export type Hit =
  | { kind: 'cmd'; id: string; label: string; desc: string; off: string | null }
  | { kind: 'eq'; eq: string; n: number }
  | { kind: 'prod'; eq: string; product: string; n: number }
  | { kind: 'roll'; eq: string; product: string; roll: string; n: number; worst: string | null }
  | { kind: 'bar'; eq: string; product: string; roll: string; uid: string; label: string; grade: string | null };
export type Group = { key: 'cmd' | 'eq' | 'prod' | 'roll' | 'bar'; title: string; hits: Hit[]; total: number; note?: string };

/** English and short words → the command ids they mean (10 1.1: "fit" finds 전체 보기). */
export const ALIAS: Record<string, string[]> = {
  fit: ['chart.full', 'chart.fit'], heat: ['roll.layers'], heatmap: ['roll.layers'], zoom: ['chart.tool.zoom'], pan: ['chart.tool.pan'], trend: ['roll.trend'],
  matrix: ['roll.matrix'], datum: ['roll.datum'], '3d': ['bar.3d'], margin: ['roll.margin'], cause: ['go.cause'], db: ['data.db'],
  dark: ['view.dark'], light: ['view.light'], present: ['view.present'], detail: ['view.detail'],
};

export const GROUP_TITLE = { cmd: '기능', eq: '설비', prod: '제품 모델', roll: '롤', bar: 'Bar' } as const;
const PER = 5;

export function barQuery(q: string): number | null {
  const m = q.trim().match(/^bar\s*(\d{1,4})$/i);
  return m ? Number(m[1]) : null;
}

export function search(qRaw: string, src: { tree: ExplorerTree | null; cmds: { id: string; label: string; desc: string; off: string | null }[];
  bars: ExplorerBar[] | null; roll: { eq: string; product: string; roll: string } | null }, all: Partial<Record<Group['key'], boolean>> = {}): Group[] {
  const q = qRaw.trim().toLowerCase();
  if (!q) return [];
  const has = (s: string) => s.toLowerCase().includes(q);
  const out: Group[] = [];
  const push = (key: Group['key'], hits: Hit[], note?: string) => { if (hits.length || note) out.push({ key, title: GROUP_TITLE[key], hits: all[key] ? hits : hits.slice(0, PER), total: hits.length, note }); };
  const alias = new Set(Object.entries(ALIAS).filter(([w]) => w.startsWith(q) || q.startsWith(w) && q.length <= w.length + 1).flatMap(([, ids]) => ids));
  const rank = (c: { id: string; label: string; desc: string }) => (alias.has(c.id) ? 0 : has(c.label.replace(/\n/g, '')) ? 1 : has(c.desc) ? 2 : has(c.id) ? 3 : 9);
  push('cmd', src.cmds.map((c) => [rank(c), c] as const).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]) // (the meant word first, then the name, the description, the id)
    .map(([, c]) => ({ kind: 'cmd', id: c.id, label: c.label.replace(/\n/g, ''), desc: c.desc, off: c.off })));
  const eqs: Hit[] = [], prods: Hit[] = [], rolls: Hit[] = [];
  for (const e of src.tree?.equipments ?? []) {
    if (has(e.equip)) eqs.push({ kind: 'eq', eq: e.equip, n: e.products.reduce((a, p) => a + p.rolls.length, 0) });
    for (const p of e.products) {
      if (has(p.product)) prods.push({ kind: 'prod', eq: e.equip, product: p.product, n: p.rolls.length });
      for (const r of p.rolls) if (has(r.roll)) rolls.push({ kind: 'roll', eq: e.equip, product: p.product, roll: r.roll, n: r.n_bars, worst: r.worst });
    }
  }
  push('eq', eqs); push('prod', prods); push('roll', rolls);
  const bn = barQuery(qRaw);
  if (bn != null) {
    if (!src.roll) push('bar', [], '롤을 먼저 고르세요 — 지금 고른 롤의 Bar 를 찾습니다');
    else if (!src.bars) push('bar', [], 'bar 목록을 읽는 중…');
    else push('bar', src.bars.filter((b) => Number(b.label.match(/^Bar\s*(\d+)/i)?.[1]) === bn)
      .map((b) => ({ kind: 'bar', ...src.roll!, uid: b.uid, label: b.label, grade: b.grade })), undefined);
    const g = out.find((x) => x.key === 'bar');
    if (g && !g.hits.length && !g.note) g.note = `이 롤에 Bar ${bn} 이 없습니다`;
    if (!g && src.roll && src.bars) out.push({ key: 'bar', title: 'Bar', hits: [], total: 0, note: `이 롤에 Bar ${bn} 이 없습니다` });
  }
  return out;
}
