// v0.7.0 G3 (docs/v070/V070_05): the explorer's rows — pure functions (tested in explorerModel.test.ts).
// DB 세트 › 설비 › 제품 모델 › 롤 › Bar. A key names a row: `d:<ds>`, `e:<eq>`, `p:<eq>~<product>`, `r:<eq>~<product>~<roll>`,
// `b:<uid>` ('~' never occurs in the names — lib/pick uses it the same way).
import type { ExplorerBar, ExplorerRoll, ExplorerTree } from '../api';

export type Level = 'd' | 'e' | 'p' | 'r' | 'b';
export type Row = {
  key: string; level: Level; depth: number; label: string; title?: string; n?: string; grade?: string | null;
  eq?: string; product?: string; roll?: string; uid?: string; open?: boolean; leaf?: boolean; loading?: boolean; error?: string;
};
export type Filter = { text: string; grade: 'B' | 'C' | 'D' | null; minBars: number | null; sort: 'name' | 'time' };
export const NO_FILTER: Filter = { text: '', grade: null, minBars: null, sort: 'name' };

const SEP = '~';
export const kEq = (eq: string) => `e:${eq}`;
export const kProd = (eq: string, p: string) => `p:${eq}${SEP}${p}`;
export const kRoll = (eq: string, p: string, r: string) => `r:${eq}${SEP}${p}${SEP}${r}`;
export const kBar = (uid: string) => `b:${uid}`;
export const rollCode = (id: string) => id.split('@')[0];

const coll = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' }); // U-48: names in order, numbers by size (EQ2 < EQ10)
export const byName = (a: string, b: string) => coll.compare(a, b);

const GRADE_RANK: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5 };
/** "B 이하" = the roll's lowest grade is B or worse */
export const gradeAtMost = (g: string | null | undefined, cut: Filter['grade']) => !cut || (!!g && (GRADE_RANK[g] ?? 0) >= GRADE_RANK[cut]);

export function filterActive(f: Filter): boolean {
  return !!f.text.trim() || !!f.grade || f.minBars != null;
}

function rollPasses(r: ExplorerRoll, f: Filter): boolean {
  return gradeAtMost(r.worst, f.grade) && (f.minBars == null || r.n_bars >= f.minBars);
}

/** The visible rows: the tree with what is open, after the filter (a match keeps its parents; a matched parent shows its
 *  children), in name order (numbers by size) or time order (the roll's first bar). */
export function rows(dsKey: string, dsLabel: string, tree: ExplorerTree | null, open: Set<string>, f: Filter,
  bars: Map<string, ExplorerBar[] | 'loading' | { error: string }>, others: { id: string; label: string; n: string }[] = []): Row[] {
  const out: Row[] = [];
  const text = f.text.trim().toLowerCase();
  const hit = (s: string) => !text || s.toLowerCase().includes(text);
  const dOpen = open.has(dsKey);
  const nRolls = tree?.n_rolls ?? 0;
  out.push({ key: dsKey, level: 'd', depth: 0, label: dsLabel, n: tree ? `롤 ${nRolls.toLocaleString()}` : '…', open: dOpen });
  if (dOpen && tree) {
    const eqs = [...tree.equipments].sort((a, b) => byName(a.equip, b.equip));
    for (const e of eqs) {
      const eqHit = hit(e.equip);
      const prods = [...e.products].sort((a, b) => byName(a.product, b.product)).map((p) => {
        const pHit = eqHit || hit(p.product);
        let rs = p.rolls.filter((r) => rollPasses(r, f) && (pHit || hit(r.roll)));
        rs = f.sort === 'time' ? [...rs].sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '')) : [...rs].sort((a, b) => byName(a.roll, b.roll));
        return { p, rs };
      }).filter((x) => x.rs.length || (!filterActive(f)));
      if (!prods.length) continue;
      const ek = kEq(e.equip), eOpen = open.has(ek) || (!!text && !eqHit);
      const nR = prods.reduce((a, x) => a + x.rs.length, 0);
      out.push({ key: ek, level: 'e', depth: 1, label: e.equip, n: `롤 ${nR}`, eq: e.equip, open: eOpen });
      if (!eOpen) continue;
      for (const { p, rs } of prods) {
        const pk = kProd(e.equip, p.product), pOpen = open.has(pk) || (!!text && !eqHit && !hit(p.product));
        out.push({ key: pk, level: 'p', depth: 2, label: p.product, n: `롤 ${rs.length}`, eq: e.equip, product: p.product, open: pOpen });
        if (!pOpen) continue;
        for (const r of rs) {
          const rk = kRoll(e.equip, p.product, r.roll), rOpen = open.has(rk);
          out.push({ key: rk, level: 'r', depth: 3, label: rollCode(r.roll), title: r.roll, n: `bar ${r.n_bars}`, grade: r.worst, eq: e.equip, product: p.product, roll: r.roll, open: rOpen });
          if (!rOpen) continue;
          const bs = bars.get(rk);
          if (bs === 'loading' || bs === undefined) out.push({ key: `${rk}#loading`, level: 'b', depth: 4, label: 'bar 목록을 읽는 중…', leaf: true, loading: true });
          else if (!Array.isArray(bs)) out.push({ key: `${rk}#error`, level: 'b', depth: 4, label: 'bar 목록을 읽지 못했습니다', leaf: true, error: bs.error, eq: e.equip, product: p.product, roll: r.roll });
          else for (const b of bs) out.push({ key: kBar(b.uid), level: 'b', depth: 4, label: b.label.replace(/^Bar(\d)/, 'Bar $1'), title: b.uid, n: `${b.n_layers}층`, grade: b.grade, eq: e.equip, product: p.product, roll: r.roll, uid: b.uid, leaf: true });
        }
      }
    }
  }
  for (const o of others) out.push({ key: `d:${o.id}`, level: 'd', depth: 0, label: o.label, n: o.n, open: false });
  return out;
}

/** What the chosen rows mean (V070_05 4.3): rolls by equipment · model, bars, equipments. */
export type Picked = { eqs: string[]; groups: { eq: string; product: string; rolls: string[] }[]; bars: { uid: string; eq: string; product: string; roll: string }[]; nBars: number };

export function picked(sel: string[], tree: ExplorerTree | null, barsOf: (rk: string) => ExplorerBar[] | null): Picked {
  const groups = new Map<string, { eq: string; product: string; rolls: string[] }>();
  const bars: Picked['bars'] = [];
  const eqs = new Set<string>();
  let nBars = 0;
  const addRoll = (eq: string, p: string, r: ExplorerRoll) => {
    const g = groups.get(`${eq}${SEP}${p}`) ?? { eq, product: p, rolls: [] };
    if (!g.rolls.includes(r.roll)) { g.rolls.push(r.roll); nBars += r.n_bars; }
    groups.set(`${eq}${SEP}${p}`, g);
  };
  for (const k of sel) {
    const [lv, rest] = [k[0], k.slice(2)];
    const parts = rest.split(SEP);
    if (lv === 'e') {
      eqs.add(rest);
      // (V070_05 4.3: one equipment = its FIRST product model's rolls — ③ shows one model at a time)
      const e = tree?.equipments.find((x) => x.equip === rest);
      const first = e ? [...e.products].sort((a, b) => byName(a.product, b.product))[0] : undefined;
      if (e && first) first.rolls.forEach((r) => addRoll(e.equip, first.product, r));
    } else if (lv === 'p') {
      eqs.add(parts[0]);
      tree?.equipments.find((x) => x.equip === parts[0])?.products.find((p) => p.product === parts[1])?.rolls.forEach((r) => addRoll(parts[0], parts[1], r));
    } else if (lv === 'r') {
      eqs.add(parts[0]);
      const r = tree?.equipments.find((x) => x.equip === parts[0])?.products.find((p) => p.product === parts[1])?.rolls.find((x) => x.roll === parts[2]);
      if (r) addRoll(parts[0], parts[1], r);
    } else if (lv === 'b') {
      const [eq, product] = rest.split('|');
      eqs.add(eq);
      let roll = '';
      for (const e of tree?.equipments ?? []) if (e.equip === eq) for (const p of e.products) if (p.product === product)
        for (const r of p.rolls) if (barsOf(kRoll(eq, product, r.roll))?.some((b) => b.uid === rest)) roll = r.roll;
      bars.push({ uid: rest, eq, product, roll });
      nBars++;
    }
  }
  return { eqs: [...eqs], groups: [...groups.values()], bars, nBars };
}

/** The one button under the explorer (V070_05 4.3): its name, where it goes, or why it is off. */
export function action(p: Picked): { label: string; off: string | null; kind: 'none' | 'rolls' | 'bar' | 'compare' } {
  if (p.bars.length && !p.groups.length) return p.bars.length === 1 ? { label: '이 bar 열기', off: null, kind: 'bar' } : { label: '첫 bar 열기', off: null, kind: 'bar' };
  if (!p.groups.length && !p.eqs.length) return { label: '선택한 롤 분석', off: '롤을 고르세요', kind: 'none' };
  if (p.eqs.length > 1) return { label: '선택한 설비 비교', off: null, kind: 'compare' };
  if (p.groups.length > 1) return { label: '선택한 롤 분석', off: '설비 하나 · 제품 모델 하나의 롤만 함께 봅니다 (U-49)', kind: 'rolls' };
  return { label: '선택한 롤 분석', off: null, kind: 'rolls' };
}
