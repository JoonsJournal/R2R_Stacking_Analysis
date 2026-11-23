// The search over the app's tree (UI_08 3장 Q-4 ~ Q-9 — within what was received): 설비 · 제품 모델 · 롤 · Bar, five lines
// each and the count. A name's part, any case. A roll's line: its code (the time cut — Q-8), equipment · model · bars ·
// lowest grade. Bars: those read (a roll opened). "bar n" = the bar n of the roll the current one is in (Q11); no roll →
// "롤을 먼저 고르세요"; its bars not read yet → being read (asked now).
import type { TargetRef } from '../core/targets';
import { t } from '../core/terms';
import type { BaroTree } from './tree';

type Item = { ref?: TargetRef; text: string; sub?: string; off?: string };
type Group = { id: string; head: string; icon?: string; total: number; items: Item[] };

export function search(tree: BaroTree, text: string, o: { root: string | null; cur: TargetRef | null }): Group[] {
  if (!o.root) return [];
  const q = text.toLowerCase();
  const d = (r: TargetRef) => tree.describe(r);
  const eqs: TargetRef[] = [], products: TargetRef[] = [], rolls: TargetRef[] = [], bars: TargetRef[] = [];
  for (const e of tree.children(tree.rootRef(o.root), {}) ?? []) {
    eqs.push(e);
    for (const p of tree.children(e, {}) ?? []) {
      products.push(p);
      for (const r of tree.children(p, {}) ?? []) {
        rolls.push(r);
        for (const b of tree.children(r, {}) ?? []) bars.push(b);
      }
    }
  }
  const hit = (r: TargetRef) => d(r).label.toLowerCase().includes(q) || (d(r).full ?? '').toLowerCase().includes(q);
  const out: Group[] = [];
  const add = (id: string, icon: string, list: TargetRef[], line: (r: TargetRef) => Item) => {
    const found = list.filter(hit);
    out.push({ id, head: t(`baro.k.${id}`), icon, total: found.length, items: found.slice(0, 50).map(line) });
  };
  add('eq', 'o-eq', eqs, (r) => ({ ref: r, text: d(r).label, sub: t('baro.unit.roll', { n: d(r).count ?? 0 }) }));
  add('product', 'o-pm', products, (r) => ({ ref: r, text: d(r).label, sub: r.id.split('|')[0] }));
  add('roll', 'o-ro', rolls, (r) => { const [eq, p] = r.id.split('|'); const i = d(r); return { ref: r, text: i.label, sub: `${eq} · ${p} · ${t('baro.unit.bar', { n: i.count ?? 0 })} · ${i.mark ?? '–'}` }; });
  // "bar n": the bar n of the current one's roll (Q-9 · Q11)
  const m = /^bar\s*(\d+)$/i.exec(text.trim());
  if (m) {
    const cur = o.cur;
    const roll = cur?.kind === 'roll' ? cur : cur?.kind === 'bar' ? (tree.path(cur) ?? []).find((x) => x.kind === 'roll') : undefined;
    if (!roll) out.push({ id: 'bar', head: t('baro.k.bar'), icon: 'o-ba', total: 1, items: [{ text: `Bar ${m[1]}`, off: t('baro.search.rollFirst') }] });
    else {
      const kids = tree.children(roll, {});
      const b = kids?.find((x) => d(x).label.replace(/\s+/g, '').toLowerCase() === `bar${m[1]}`);
      if (!kids) { tree.loadOf(roll); out.push({ id: 'bar', head: t('baro.k.bar'), icon: 'o-ba', total: 1, items: [{ text: `Bar ${m[1]}`, off: t('baro.search.reading') }] }); }
      else out.push({ id: 'bar', head: t('baro.k.bar'), icon: 'o-ba', total: b ? 1 : 0, items: b ? [{ ref: b, text: d(b).label, sub: `${d(roll).label} · ${d(b).mark ?? '–'}` }] : [] });
    }
  } else add('bar', 'o-ba', bars, (r) => ({ ref: r, text: d(r).label, sub: `${(tree.path(r) ?? []).map((x) => d(x).label).slice(1).join(' · ')} · ${d(r).mark ?? '–'}` }));
  return out;
}
