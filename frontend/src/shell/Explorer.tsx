// v0.7.0 G3 (docs/v070/V070_05): the explorer — the received data as a tree (DB 세트 › 설비 › 제품 모델 › 롤 › Bar) and
// where to choose what to analyse. A roll's bars are read when the roll is opened. Only the visible rows are drawn.
// The choice writes the one selection (lib/link: equipment · model · chosen rolls · bar) and follows it back — a bar
// chosen in a chart is shown here with a frame (지금 보는 것), the chosen rows with a light fill (고른 것).
import { type KeyboardEvent, type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type DatasetInfo, type ExplorerBar, useDatasetId } from '../api';
import { useAsync } from '../hooks';
import { Icon, type IconName } from '../icons/Icon';
import { store, stored } from '../lib/browserStore';
import { barHref } from '../lib/format';
import { choose, getSelection, lookedAt, useSelection } from '../lib/link';
import { rollHref } from '../lib/pick';
import { useUI } from '../store';
import type { CmdCtx } from './cmdCore';
import { setExplorerShown } from './explorerShown';
import { detail } from './detailState';
import { explorerRowMenu } from './menus';
import { onExplorerGo } from './explorerGo';
import { action, filterActive, type Filter, kBar, kEq, kProd, kRoll, NO_FILTER, picked, type Row, rows } from './explorerModel';

const ROW_H = 26;
const ICON: Record<Row['level'], IconName> = { d: 'o-db', e: 'o-eq', p: 'o-pm', r: 'o-ro', b: 'o-ba' };
const DOM: Record<Row['level'], string> = { d: 'no', e: 'eq', p: 'no', r: 'ro', b: 'ba' };

const readSet = (k: string): Set<string> | null => { try { const v = JSON.parse(stored(k) ?? 'null'); return Array.isArray(v) ? new Set(v as string[]) : null; } catch { return null; } };
const sessGet = (k: string): string[] => { try { const v = JSON.parse(sessionStorage.getItem(`r2r.${k}`) ?? '[]'); return Array.isArray(v) ? v as string[] : []; } catch { return []; } };
const sessSet = (k: string, v: string[]) => { try { sessionStorage.setItem(`r2r.${k}`, JSON.stringify(v)); } catch { /* not kept */ } };

export function Explorer({ ctx }: { ctx: CmdCtx }) {
  const ds = useDatasetId();
  const dsKey = `d:${ds ?? ''}`;
  const version = useUI((s) => s.dsVersion);
  const [list] = useAsync(() => api.datasets(), [version]);
  const [tree, treeErr, , retryTree] = useAsync(() => (ds ? api.explorer() : Promise.resolve(null)), [ds, version]);
  const [open, setOpenState] = useState<Set<string>>(() => readSet(`explorer.open.${ds}`) ?? new Set([dsKey]));
  const setOpen = (f: (o: Set<string>) => Set<string>) => setOpenState((o) => { const n = f(o); store(`explorer.open.${ds}`, JSON.stringify([...n])); return n; });
  useEffect(() => { setOpenState(readSet(`explorer.open.${ds}`) ?? new Set([dsKey])); setSelState(sessGet(`explorer.sel.${ds}`)); setBars(new Map()); }, [ds]); // eslint-disable-line react-hooks/exhaustive-deps
  const [bars, setBars] = useState(new Map<string, ExplorerBar[] | 'loading' | { error: string }>());
  const [sel, setSelState] = useState<string[]>(() => sessGet(`explorer.sel.${ds}`));
  const [anchor, setAnchor] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [f, setF] = useState<Filter>(() => { try { return { ...NO_FILTER, ...JSON.parse(stored('explorer.filter') ?? '{}') }; } catch { return NO_FILTER; } });
  useEffect(() => { store('explorer.filter', JSON.stringify({ ...f, text: '' })); }, [f]);
  const [menu, setMenu] = useState(false);
  const [width, setWidth] = useState(() => Math.min(420, Math.max(240, Number(stored('explorer.width')) || 292)));
  const box = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ top: 0, h: 600 });

  // ── bars of an opened roll (read once per roll) ──
  const loadBars = useCallback((rk: string, eq: string, product: string, roll: string) => {
    setBars((m) => new Map(m).set(rk, 'loading'));
    api.explorerBars(eq, product, roll).then((b) => setBars((m) => new Map(m).set(rk, b)))
      .catch((e: unknown) => setBars((m) => new Map(m).set(rk, { error: e instanceof Error ? e.message : String(e) })));
  }, []);
  useEffect(() => { // rolls open from before (this browser) — read their bars
    if (!tree) return;
    for (const k of open) if (k.startsWith('r:') && !bars.has(k)) { const [eq, p, r] = k.slice(2).split('~'); loadBars(k, eq, p, r); }
  }, [tree, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const others = useMemo(() => (list ?? []).filter((d) => d.id !== ds).map((d: DatasetInfo) => ({ id: d.id, label: d.name, n: `bar ${d.n_bars.toLocaleString()}` })), [list, ds]);
  const mine = list?.find((d) => d.id === ds);
  const all = useMemo(() => rows(dsKey, mine?.name ?? ds ?? '데이터 세트', tree ?? null, open, f, bars, others), [dsKey, mine?.name, ds, tree, open, f, bars, others]);
  const barsOf = (rk: string) => { const v = bars.get(rk); return Array.isArray(v) ? v : null; };
  const pk = picked(sel, tree ?? null, barsOf);
  const act = action(pk);

  // ── the one selection: write it when the explorer chooses, follow it when another place chooses ──
  const pushed = useRef('');
  const setSel = (next: string[], why: 'user' | 'follow' = 'user') => {
    setSelState(next);
    sessSet(`explorer.sel.${ds}`, next);
    if (why !== 'user') return;
    const p = picked(next, tree ?? null, barsOf);
    if (p.bars.length === 1 && !p.groups.length) {
      const b = p.bars[0];
      choose({ uid: b.uid, roll: b.roll || undefined, eq: b.eq, product: b.product });
    } else if (p.groups.length === 1 && p.eqs.length === 1) {
      const g = p.groups[0];
      choose({ eq: g.eq, product: g.product, rolls: g.rolls });
    } else return;
    const l = lookedAt(ds); // (what was just written: not followed back)
    if (l) pushed.current = `r:${l.eq}~${l.product ?? ''}~${l.rolls.join(',')}|b:${l.uid ?? ''}`;
  };
  const look = useSelection();
  const cur = look.uid && (!look.ds || look.ds === ds) ? kBar(look.uid) : null;
  useEffect(() => { // another place chose: the rolls become the explorer's choice, the bar is opened to and framed
    const l = lookedAt(ds);
    if (!l || !tree) return;
    const sig = `r:${l.eq}~${l.product ?? ''}~${l.rolls.join(',')}|b:${l.uid ?? ''}`;
    if (sig === pushed.current) return;
    pushed.current = sig;
    const product = l.product ?? tree.equipments.find((e) => e.equip === l.eq)?.products[0]?.product;
    if (!product) return;
    // the rolls and the bar are followed apart (B-8: a bar of another equipment left in the selection hid the rolls)
    if (l.rolls.length) {
      setOpen((o) => new Set([...o, dsKey, kEq(l.eq), kProd(l.eq, product)]));
      setSel(l.rolls.map((r) => kRoll(l.eq, product, r)), 'follow');
    } else if (sel.length && sel.every((k) => k.startsWith('r:'))) {
      setSel([], 'follow'); // (the rolls were let go elsewhere — ③ without a choice — so are they here)
    }
    if (!l.uid) return;
    const parts = l.uid.split('|');
    if (parts[0] !== l.eq) return; // (a bar of another equipment: not what is looked at now)
    const e = tree.equipments.find((x) => x.equip === parts[0]);
    const p = e?.products.find((x) => x.product === parts[1]);
    const t = parts[2]?.replace(/T(\d\d)(\d\d)(\d\d)$/, 'T$1:$2:$3').replace(/^(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
    const roll = getSelection().roll ?? p?.rolls.find((r) => barsOf(kRoll(parts[0], parts[1], r.roll))?.some((b) => b.uid === l.uid))?.roll
      ?? p?.rolls.find((r) => !!t && !!r.start && !!r.end && r.start <= t && t <= r.end)?.roll;
    if (e && p && roll) {
      const rk = kRoll(e.equip, p.product, roll);
      setOpen((o) => new Set([...o, dsKey, kEq(e.equip), kProd(e.equip, p.product), rk]));
      if (!bars.has(rk)) loadBars(rk, e.equip, p.product, roll);
      setFocus(kBar(l.uid));
    }
  }, [look.at, tree]); // eslint-disable-line react-hooks/exhaustive-deps

  // B-8: rolls of one equipment · model chosen here are always the one selection's rolls (they were written to it); when
  // the one selection moved on (another screen, a reload of ③, Back), follow it — whatever order the two arrived in
  useEffect(() => {
    if (!tree || !sel.length || !sel.every((k) => k.startsWith('r:'))) return;
    const groups = new Set(sel.map((k) => k.split('~').slice(0, 2).join('~')));
    if (groups.size !== 1) return;
    const l = lookedAt(ds);
    const [eq, product] = sel[0].slice(2).split('~');
    const mine = sel.map((k) => k.split('~')[2]).sort().join(',');
    if (l && l.eq === eq && (l.product ?? product) === product && [...l.rolls].sort().join(',') === mine) return;
    if (l && l.rolls.length) {
      const p = l.product ?? tree.equipments.find((e) => e.equip === l.eq)?.products[0]?.product;
      if (p) { setSel(l.rolls.map((r) => kRoll(l.eq, p, r)), 'follow'); return; }
    }
    setSel([], 'follow');
  }, [look.at, tree, sel.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── keep the focused / framed row in view ──
  const idxOf = (k: string | null) => (k ? all.findIndex((r) => r.key === k) : -1);
  useEffect(() => {
    const i = idxOf(focus);
    const el = box.current;
    if (i < 0 || !el) return;
    const y = i * ROW_H;
    if (y < el.scrollTop) el.scrollTop = y;
    else if (y + ROW_H > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW_H - el.clientHeight;
  }, [focus, all.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const on = () => setScroll({ top: el.scrollTop, h: el.clientHeight });
    on();
    el.addEventListener('scroll', on, { passive: true });
    const ro = new ResizeObserver(on); ro.observe(el);
    return () => { el.removeEventListener('scroll', on); ro.disconnect(); };
  }, []);

  // ── actions ──
  const toggle = (r: Row, want?: boolean) => {
    if (r.leaf) return;
    if (r.level === 'd' && r.key !== dsKey) { // another dataset: switch to it — on this screen's first page, like the old switcher (B-9: not this
      const root = (ctx.path.match(/^\/(roll|bar|equipment|cause|data)/)?.[0]) ?? '/roll'; // screen's address — its equipment may not be there)
      ctx.go(`${root}?dataset=${encodeURIComponent(r.key.slice(2))}`); return;
    }
    const isOpen = open.has(r.key) || !!r.open;
    const next = want ?? !isOpen;
    if (next === isOpen) return;
    setOpen((o) => { const n = new Set(o); if (next) n.add(r.key); else n.delete(r.key); return n; });
    if (next && r.level === 'r' && r.eq && r.product && r.roll && !Array.isArray(bars.get(r.key))) loadBars(r.key, r.eq, r.product, r.roll);
  };
  const selectable = (r: Row) => r.level !== 'd' && !r.loading && !r.error;
  const click = (r: Row, e: MouseEvent | KeyboardEvent) => {
    setFocus(r.key);
    if (r.level === 'd' && r.key !== dsKey) { toggle(r); return; } // (B-7: another dataset's row opens that dataset)
    if (!selectable(r)) return;
    if (e.shiftKey && anchor) {
      const a = idxOf(anchor), b = idxOf(r.key);
      if (a >= 0 && b >= 0) {
        const lv = all[a].level;
        const span = all.slice(Math.min(a, b), Math.max(a, b) + 1).filter((x) => x.level === lv && selectable(x)).map((x) => x.key);
        setSel(e.ctrlKey || e.metaKey ? [...new Set([...sel, ...span])] : span);
        return;
      }
    }
    if (e.ctrlKey || e.metaKey) setSel(sel.includes(r.key) ? sel.filter((k) => k !== r.key) : [...sel, r.key]);
    else setSel([r.key]);
    setAnchor(r.key);
  };
  // J3 (V070_10 1.1): the search box's Enter chooses a row as a click would (no analysis opened); Tab filters by its text
  const wantBar = useRef<{ rk: string; uid: string } | null>(null);
  useEffect(() => onExplorerGo((g) => {
    if (g.kind === 'filter') { setF((x) => ({ ...x, text: g.text })); return; }
    if (g.kind === 'eq') { setOpen((o) => new Set([...o, dsKey])); setSel([kEq(g.eq)]); setFocus(kEq(g.eq)); setAnchor(kEq(g.eq)); return; }
    if (g.kind === 'prod') { setOpen((o) => new Set([...o, dsKey, kEq(g.eq)])); setSel([kProd(g.eq, g.product)]); setFocus(kProd(g.eq, g.product)); return; }
    const rk = kRoll(g.eq, g.product, g.roll);
    if (g.kind === 'roll') { setOpen((o) => new Set([...o, dsKey, kEq(g.eq), kProd(g.eq, g.product)])); setSel([rk]); setFocus(rk); setAnchor(rk); return; }
    setOpen((o) => new Set([...o, dsKey, kEq(g.eq), kProd(g.eq, g.product), rk]));
    if (Array.isArray(bars.get(rk))) { setSel([kBar(g.uid)]); setFocus(kBar(g.uid)); } else { wantBar.current = { rk, uid: g.uid }; if (!bars.has(rk)) loadBars(rk, g.eq, g.product, g.roll); }
  }));
  useEffect(() => { // a bar asked for before its roll's bars were read
    const w = wantBar.current;
    if (w && Array.isArray(bars.get(w.rk))) { wantBar.current = null; setSel([kBar(w.uid)]); setFocus(kBar(w.uid)); }
  }, [bars]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () => {
    if (act.off) return;
    if (act.kind === 'bar' && pk.bars[0]) ctx.go(barHref(pk.bars[0].uid));
    else if (act.kind === 'rolls') { const g = pk.groups[0]; const h = rollHref(g.rolls.map((roll) => ({ equip: g.eq, product: g.product, roll }))); if (h) ctx.go(h); }
    else if (act.kind === 'compare') ctx.go('/equipment?view=compare');
  };
  const enter = (r: Row | undefined) => {
    if (!r) return;
    if (r.level === 'b' && r.uid) { ctx.go(barHref(r.uid)); return; }
    if (r.level === 'r' && r.eq && r.product && r.roll) { const h = rollHref([{ equip: r.eq, product: r.product, roll: r.roll }]); if (h) ctx.go(h); return; }
    if (r.level === 'p' && r.eq && r.product) { ctx.go(`/roll/${encodeURIComponent(r.eq)}?product=${encodeURIComponent(r.product)}`); return; }
    if (r.level === 'e' && r.eq) { ctx.go(`/roll/${encodeURIComponent(r.eq)}`); return; }
    toggle(r);
  };
  // H2 (V070_08 2.2): the row's quick menu — a row not chosen is chosen first (as Windows' explorer)
  const rowMenu = (r: Row, e: MouseEvent) => {
    e.preventDefault();
    if (r.loading || r.error) return;
    if (selectable(r) && !sel.includes(r.key)) { setSel([r.key]); setAnchor(r.key); }
    const n = selectable(r) && !sel.includes(r.key) ? 1 : sel.length;
    const below = () => {
      if (r.level === 'r') { toggle(r, true); const bs = barsOf(r.key); if (bs) setSel(bs.map((b) => kBar(b.uid))); return; }
      const rows2 = all.filter((x) => x.level === 'r' && x.eq === r.eq && (r.level === 'e' || x.product === r.product));
      if (!rows2.length) toggle(r, true);
      setSel(rows2.map((x) => x.key));
    };
    explorerRowMenu(e, r, { n, summary: `${act.label.replace('선택한 ', '')} · ${pk.groups.reduce((a, g) => a + g.rolls.length, 0) ? `롤 ${pk.groups.reduce((a, g) => a + g.rolls.length, 0)}` : `bar ${pk.bars.length}`} 선택` }, ctx,
      { selectBelow: below, clear: () => setSel([]) });
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = Math.max(0, idxOf(focus));
    const r = all[i];
    const move = (j: number) => { const n = all[Math.max(0, Math.min(all.length - 1, j))]; if (!n) return; setFocus(n.key); if (e.shiftKey) click(n, e); else if (selectable(n)) { setSel([n.key]); setAnchor(n.key); } };
    if (e.key === 'ArrowDown') { e.preventDefault(); move(focus ? i + 1 : 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); if (r && !r.leaf && !(open.has(r.key) || r.open)) toggle(r, true); else move(i + 1); }
    else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (r && !r.leaf && (open.has(r.key) || r.open)) toggle(r, false);
      else { for (let j = i - 1; j >= 0; j--) if (all[j].depth < (r?.depth ?? 0)) { setFocus(all[j].key); break; } }
    } else if (e.key === ' ') { e.preventDefault(); if (r && selectable(r)) setSel(sel.includes(r.key) ? sel.filter((k) => k !== r.key) : [...sel, r.key]); }
    else if (e.key === 'Enter') { e.preventDefault(); enter(r); }
    else if (e.key === 'Escape') { e.preventDefault(); setSel([]); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); const lv = r?.level ?? 'r'; setSel(all.filter((x) => x.level === lv && selectable(x)).map((x) => x.key)); }
  };

  // ── drawing: only the visible rows ──
  const first = Math.max(0, Math.floor(scroll.top / ROW_H) - 8);
  const last = Math.min(all.length, Math.ceil((scroll.top + scroll.h) / ROW_H) + 8);
  const fOn = filterActive(f);
  const chips: [string, () => void][] = [];
  if (f.grade) chips.push([`등급 ${f.grade} 이하`, () => setF({ ...f, grade: null })]);
  if (f.minBars != null) chips.push([`bar ${f.minBars}개 이상`, () => setF({ ...f, minBars: null })]);
  if (f.sort === 'time') chips.push(['시간순', () => setF({ ...f, sort: 'name' })]);
  const startResize = (e: React.PointerEvent) => {
    const x0 = e.clientX, w0 = width;
    const mv = (ev: PointerEvent) => setWidth(Math.min(420, Math.max(240, w0 + ev.clientX - x0)));
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); setWidth((w) => { store('explorer.width', String(w)); return w; }); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const noData = list && !list.length;
  const empty = tree && open.has(dsKey) && all.filter((r) => r.level !== 'd').length === 0;

  return (
    <aside className="ns-explorer" style={{ width }} aria-label="탐색기" data-testid="explorer">
      <div className="ph">
        <span>탐색기</span><span className="grow" />
        <button type="button" className={`ib${fOn ? ' on' : ''}`} aria-label="필터" aria-pressed={fOn} title={fOn ? '필터가 걸려 있습니다 — 걸러서 안 보이는 것이 있음' : '필터: 등급 · bar 수'} data-testid="explorer-filter" onClick={() => setMenu((m) => !m)}><Icon name="filter" size={16} /></button>
        <button type="button" className={`ib${f.sort === 'time' ? ' on' : ''}`} aria-label="정렬" title={`정렬: ${f.sort === 'time' ? '시간순(롤의 첫 bar) — 누르면 이름순' : '이름순 — 누르면 시간순'}`} data-testid="explorer-sort" onClick={() => setF({ ...f, sort: f.sort === 'time' ? 'name' : 'time' })}><Icon name="sort" size={16} /></button>
        <button type="button" className="ib" aria-label="모두 접기" title="모두 접기 — 설비까지만" data-testid="explorer-collapse" onClick={() => setOpen(() => new Set([dsKey]))}><Icon name="cu" size={16} /></button>
        <button type="button" className="ib" aria-label="탐색기 닫기" title="탐색기 닫기 (보기 › 탐색기로 다시)" data-testid="explorer-close" onClick={() => setExplorerShown(false)}><Icon name="sbl" size={16} /></button>
      </div>
      <div className="ex-tools">
        <label className="fld"><Icon name="search" size={14} />
          <input type="search" placeholder="이름으로 거르기" value={f.text} data-testid="explorer-text" onChange={(e) => setF({ ...f, text: e.target.value })} aria-label="이름으로 거르기" />
        </label>
        {chips.length > 0 && <div className="ex-chips">{chips.map(([t, x]) => <span key={t} className="ex-chip" data-testid="explorer-chip">{t}<button type="button" aria-label={`${t} 풀기`} onClick={x}><Icon name="x" size={12} /></button></span>)}</div>}
        {menu && (
          <div className="ex-menu" data-testid="explorer-filter-menu" role="dialog" aria-label="필터">
            <label>등급 <select value={f.grade ?? ''} onChange={(e) => setF({ ...f, grade: (e.target.value || null) as Filter['grade'] })} data-testid="explorer-grade">
              <option value="">모두</option><option value="B">B 이하</option><option value="C">C 이하</option><option value="D">D 이하</option></select></label>
            <label>bar 수 <select value={f.minBars ?? ''} onChange={(e) => setF({ ...f, minBars: e.target.value ? Number(e.target.value) : null })} data-testid="explorer-minbars">
              <option value="">모두</option><option value="8">8개 이상</option><option value="20">20개 이상</option><option value="50">50개 이상</option></select></label>
            <div className="muted">기간 · 판정 · 숨긴 것 · 그룹은 다음 시험판에서</div>
            <button type="button" className="btn sm" onClick={() => setMenu(false)}>닫기</button>
          </div>
        )}
      </div>
      <div className="ex-rows" ref={box} tabIndex={0} role="tree" aria-label="받아 둔 자료" aria-multiselectable onKeyDown={onKey} data-testid="explorer-tree">
        {noData ? (
          <div className="ex-empty" data-testid="explorer-nodata">받아 둔 자료가 없습니다
            <div className="row"><button type="button" className="btn sm" onClick={() => ctx.screen('/data')}>DB 연결</button><button type="button" className="btn sm" onClick={() => ctx.screen('/data')}>파일 열기</button></div></div>
        ) : treeErr ? (
          <div className="ex-empty">목록을 읽지 못했습니다 — {treeErr}<button type="button" className="btn sm" onClick={retryTree}>다시 읽기</button></div>
        ) : (
          <div style={{ height: all.length * ROW_H + (empty ? 60 : 0), position: 'relative' }}>
            {all.slice(first, last).map((r, j) => {
              const i = first + j;
              const isSel = sel.includes(r.key), isCur = r.key === cur, isOpen = open.has(r.key) || r.open;
              return (
                <div key={r.key} role="treeitem" aria-level={r.depth + 1} aria-selected={selectable(r) ? isSel : undefined} aria-expanded={r.leaf ? undefined : !!isOpen}
                  className={`tr${isSel ? ' sel' : ''}${isCur ? ' cur' : ''}${r.key === focus ? ' foc' : ''}${r.level === 'd' && r.key !== dsKey ? ' other' : ''}`}
                  data-dom={DOM[r.level]} data-key={r.key} data-level={r.level} title={r.title ?? r.label}
                  style={{ top: i * ROW_H, paddingLeft: 6 + r.depth * 16 }}
                  onClick={(e) => click(r, e)} onContextMenu={(e) => rowMenu(r, e)} onDoubleClick={() => (r.level === 'b' || r.level === 'r' ? detail.open() : toggle(r))}>{/* (U-43: a roll · bar = the detail window, Enter = its analysis; V-17 ended with H1) */}
                  <span className="tw" onClick={(e) => { e.stopPropagation(); toggle(r); }}>{!r.leaf && <Icon name={isOpen ? 'cd' : 'cr'} size={12} />}</span>
                  {!r.loading && !r.error && <Icon name={ICON[r.level]} size={16} />}
                  <span className={`lab${r.level === 'd' ? '' : ' mono'}`}>{r.label}</span>
                  {r.error && <button type="button" className="btn sm" data-testid="explorer-reread" onClick={(e) => { e.stopPropagation(); if (r.eq && r.product && r.roll) loadBars(kRoll(r.eq, r.product, r.roll), r.eq, r.product, r.roll); }}>다시 읽기</button>}
                  {r.grade !== undefined && (r.grade ? <span className={`gd g${r.grade}`} title={`등급 ${r.grade}`}>{r.grade}</span> : <span className="gd gn" title="등급 없음">–</span>)}
                  {r.n && <span className="n">{r.n}</span>}
                </div>
              );
            })}
            {empty && <div className="ex-empty" style={{ position: 'absolute', top: all.length * ROW_H, left: 0, right: 0 }} data-testid="explorer-nofit">거른 결과가 없습니다
              <button type="button" className="btn sm" onClick={() => setF(NO_FILTER)}>필터 풀기</button></div>}
          </div>
        )}
      </div>
      <div className="ex-foot" data-testid="explorer-summary">
        <div className="row g6">
          <span className="i3">선택</span>
          {pk.bars.length && !pk.groups.length ? <b>bar {pk.bars.length}</b>
            : pk.groups.length ? <><b>롤 {pk.groups.reduce((a, g) => a + g.rolls.length, 0)}</b><span className="i3">·</span><span>bar {pk.nBars.toLocaleString()}</span></> : <span className="i3">없음</span>}
          <span className="grow" />
          <span className="i3 mono ex-where">{pk.eqs.length > 1 ? `설비 ${pk.eqs.length}` : pk.groups.length === 1 ? `${pk.groups[0].eq} · ${pk.groups[0].product}` : pk.bars[0] ? `${pk.bars[0].eq} · ${pk.bars[0].product}` : ''}</span>
        </div>
        <div className="row g6">
          <button type="button" className="btn primary grow" data-testid="explorer-run" aria-disabled={act.off ? true : undefined} title={act.off ?? undefined} onClick={run}>{act.label}</button>
          <button type="button" className="btn" aria-label="선택 풀기" title="선택 풀기 (Esc)" data-testid="explorer-clear" onClick={() => setSel([])}><Icon name="x" size={12} /></button>
        </div>
      </div>
      <div className="ex-resize" onPointerDown={startResize} title="끌어서 넓이 (240 ~ 420)" />
    </aside>
  );
}
