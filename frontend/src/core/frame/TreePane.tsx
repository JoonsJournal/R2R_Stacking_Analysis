// The explorer's tree (docs/v070/ui/UI_07 12장 "core 가 갖출 것" — stage 4 step 2 ②-a): rows drawn only where seen
// (one row height), opening asks the source for children (a loading row · a failed row with [다시 읽기]), clicks and
// keys go to the one click rule (`pickAt` — through `pick`), the current one is followed (its ancestors open and it
// scrolls into view). The part knows no word of the process: the source describes every row.
import { MidText } from './MidText';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { Mods } from '../targets/act';
import { keyOf, type TargetRef } from '../targets/types';
import { t } from '../terms';
import { Icon } from './Icon';
import { tip } from './tipProps';

export const ROW_H = 28;
const BUSY_ROWS = 4;

/** What the source says of a row: its name (and the whole name for the tooltip), the count as words, a mark (a letter
 *  and a colour name — UI_07 ② 다 · 라), whether it can be chosen, and its icon. */
export type RowInfo = { label: string; full?: string; count?: string; mark?: { text: string; color?: string } | null; pick: boolean; icon?: string; dim?: boolean;
  /** The count's own words when the short count leaves something out (S4-61 — the app's words, shown as the count's tooltip). */
  countTip?: string;
  /** A row that is not chosen but goes somewhere (another root — UI_07 Q8). */
  go?: () => void;
  /** A colour name for the icon (an analysis unit — UI_07 E-3); none = the text's. */
  iconColor?: string };
/** busy: the children come later — a long preparation the source describes (its words, how far 0 ~ 1, one action —
 *  review S4-24: a root made again for this version, with [기다리지 않기]). */
export type Load = { state: 'ready' } | { state: 'loading' } | { state: 'failed'; why: string }
  | { state: 'busy'; say: string; detail?: string; share?: number; note?: string; action?: { text: string; run: () => void } };

export type TreeSource = {
  readonly version: number;
  subscribe(fn: () => void): () => void;
  /** The roots shown (the current one first). */
  roots(): TargetRef[];
  load(ref: TargetRef): Load;
  children(ref: TargetRef): TargetRef[];
  info(ref: TargetRef): RowInfo;
  reread(ref: TargetRef): void;
  /** The ancestors, root first (undefined: not known yet). */
  path(ref: TargetRef): TargetRef[] | undefined;
  leaf(ref: TargetRef): boolean;
  /** Rows opened for the view only while filtering — the path to what matches (UI_07 E-26); never kept. */
  autoOpen?(): string[];
};

type Line =
  | { k: 'node'; ref: TargetRef; key: string; depth: number; open: boolean; leaf: boolean; info: RowInfo }
  | { k: 'loading'; key: string; depth: number }
  | { k: 'failed'; key: string; depth: number; of: TargetRef; why: string }
  | { k: 'busy'; key: string; depth: number; say: string; detail?: string; share?: number; note?: string; action?: { text: string; run: () => void } }
  | { k: 'gap'; key: string; depth: number };

function flatten(src: TreeSource, open: Set<string>): Line[] {
  const out: Line[] = [];
  const walk = (ref: TargetRef, depth: number) => {
    const key = keyOf(ref);
    const leaf = src.leaf(ref);
    const isOpen = !leaf && open.has(key);
    out.push({ k: 'node', ref, key, depth, open: isOpen, leaf, info: src.info(ref) });
    if (!isOpen) return;
    const l = src.load(ref);
    if (l.state === 'loading') out.push({ k: 'loading', key: `${key}#loading`, depth: depth + 1 });
    else if (l.state === 'failed') out.push({ k: 'failed', key: `${key}#failed`, depth: depth + 1, of: ref, why: l.why });
    else if (l.state === 'busy') { // BUSY_ROWS high — the words · how far · the meter and its note · the action (narrow at 1366)
      out.push({ k: 'busy', key: `${key}#busy`, depth: depth + 1, say: l.say, detail: l.detail, share: l.share, note: l.note, action: l.action });
      for (let i = 1; i < BUSY_ROWS; i++) out.push({ k: 'gap', key: `${key}#busy${i}`, depth: depth + 1 });
    }
    else for (const c of src.children(ref)) walk(c, depth + 1);
  };
  for (const r of src.roots()) walk(r, 0);
  return out;
}

/** The first root is open and shows nothing below it (a filter left nothing). */
function emptyUnder(lines: Line[]): boolean {
  return lines[0]?.k === 'node' && lines[0].open && (lines.length < 2 || lines[1].k !== 'node' || lines[1].depth === 0);
}

export type TreePaneProps = {
  source: TreeSource;
  /** Open nodes (keys) — kept by the frame per root (UI_07 ③ Q3). */
  open: string[];
  setOpen: (keys: string[]) => void;
  members: TargetRef[];
  cur: TargetRef | null;
  /** rc5 #2: the frame's '지금 묶음' and the nodes above it — those rows drawn marked (the pick is not changed). */
  lead?: TargetRef[];
  pick: (ref: TargetRef, mods: Mods) => void;
  /** The set becomes these (Ctrl + A — UI_07 E-50). */
  pickAll?: (refs: TargetRef[]) => void;
  onEnter?: () => void;
  onDouble?: (ref: TargetRef) => void;
  /** The row's quick menu (right click · Shift + F10 · the menu key — UI_07 E-60): never changes what is chosen. */
  onMenu?: (ref: TargetRef, x: number, y: number, opener: HTMLElement | null) => void;
  /** The tree's name for assistive tech (the app's words — UI_07 E-86). */
  label?: string;
  /** Under an open root with nothing to show (a filter left nothing): the words and the way out (UI_07 E-34). */
  none?: { text: string; action: { text: string; run: () => void } };
};

export function TreePane(p: TreePaneProps) {
  const { source } = p;
  const [, redraw] = useState(0);
  useEffect(() => source.subscribe(() => redraw((n) => n + 1)), [source]);
  const auto = source.autoOpen?.() ?? [];
  const open = useMemo(() => new Set([...p.open, ...auto]), [p.open, auto.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const lines = flatten(source, open); // (the source's version changes the lines — recomputed every draw, cheap)
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, h: 600 });
  const [focus, setFocus] = useState<string | null>(null);
  const anchor = useRef<TargetRef | null>(null);
  const members = useMemo(() => new Set(p.members.map(keyOf)), [p.members]);
  const curKey = p.cur ? keyOf(p.cur) : null;
  const leadKeys = useMemo(() => new Set((p.lead ?? []).map(keyOf)), [p.lead]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setView((v) => ({ ...v, h: el.clientHeight })));
    ro.observe(el);
    setView({ top: el.scrollTop, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // follow the current one, wherever it changed (UI_07 E-17 · E-54): open its ancestors, then bring it into view
  const followed = useRef<string | null>(null);
  useEffect(() => {
    if (!p.cur || !curKey || followed.current === curKey) return;
    const path = source.path(p.cur);
    if (!path) return; // not known yet — tried again when the source learns more (version)
    const need = path.map(keyOf).filter((k) => !open.has(k));
    if (need.length) { p.setOpen([...p.open, ...need]); return; }
    const i = lines.findIndex((l) => l.k === 'node' && l.key === curKey);
    if (i < 0) return;
    followed.current = curKey;
    const el = box.current;
    if (el && (i * ROW_H < el.scrollTop || (i + 1) * ROW_H > el.scrollTop + el.clientHeight)) el.scrollTop = Math.max(0, i * ROW_H - el.clientHeight / 2);
  });

  const toggle = (key: string, on?: boolean) => {
    const isOpen = open.has(key);
    const want = on ?? !isOpen;
    if (want === isOpen) return;
    p.setOpen(want ? [...p.open, key] : p.open.filter((k) => k !== key));
  };
  const choose = (ref: TargetRef, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    const mods: Mods = { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, anchor: anchor.current };
    if (!e.shiftKey) anchor.current = ref;
    setFocus(keyOf(ref));
    p.pick(ref, mods);
  };

  const nodes = lines.filter((l): l is Extract<Line, { k: 'node' }> => l.k === 'node');
  const fi = Math.max(0, nodes.findIndex((l) => l.key === (focus ?? curKey)));
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = nodes[fi];
    if (!at) return;
    const go = (j: number) => { const n = nodes[Math.max(0, Math.min(nodes.length - 1, j))]; if (n) { setFocus(n.key); scrollTo(n.key); } return n; };
    // ↓ ↑ move the focus and choose that row; Shift widens from the anchor (UI_07 E-45)
    const step = (j: number) => { const n = go(j); if (n && n.info.pick && n.key !== at.key) choose(n.ref, { ctrlKey: false, metaKey: false, shiftKey: e.shiftKey }); };
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); step(fi + 1); break;
      case 'ArrowUp': e.preventDefault(); step(fi - 1); break;
      case 'ArrowRight': e.preventDefault(); if (!at.leaf && !at.open) toggle(at.key, true); else go(fi + 1); break;
      case 'ArrowLeft': {
        e.preventDefault();
        if (at.open) toggle(at.key, false);
        else { const up = source.path(at.ref)?.slice(-1)[0]; if (up) { setFocus(keyOf(up)); scrollTo(keyOf(up)); } }
        break;
      }
      case ' ': e.preventDefault(); if (at.info.pick) choose(at.ref, { ctrlKey: true, metaKey: false, shiftKey: false }); break;
      case 'Enter': e.preventDefault(); p.onEnter?.(); break;
      case 'ContextMenu': case 'F10': { // (Shift + F10 · the menu key — K-6); Esc is the frame's (ARCH_05 6.7)
        if (e.key === 'F10' && !e.shiftKey) return;
        if (!at.info.pick || !p.onMenu) return;
        e.preventDefault();
        const el = box.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(at.key)}"]`);
        const r = el?.getBoundingClientRect();
        p.onMenu(at.ref, (r?.left ?? 0) + 24, r?.bottom ?? 0, box.current);
        break;
      }
      case 'a': case 'A': {
        if (!(e.ctrlKey || e.metaKey) || !at.info.pick) return;
        e.preventDefault(); // everything shown at the focused level, under any parent (UI_07 E-50 · UI_02 B-23 "같은 단계를 모두")
        const same = nodes.filter((n) => n.depth === at.depth && n.info.pick).map((n) => n.ref);
        if (same.length) { p.pickAll?.(same); anchor.current = same[0]; }
        break;
      }
      default: break;
    }
  };
  const scrollTo = (key: string) => {
    const i = lines.findIndex((l) => l.key === key);
    const el = box.current;
    if (!el || i < 0) return;
    if (i * ROW_H < el.scrollTop) el.scrollTop = i * ROW_H;
    else if ((i + 1) * ROW_H > el.scrollTop + el.clientHeight) el.scrollTop = (i + 1) * ROW_H - el.clientHeight;
  };

  // only the rows in view (and a few around) are drawn (UI_07 E-15)
  const first = Math.max(0, Math.floor(view.top / ROW_H) - 6);
  const last = Math.min(lines.length, Math.ceil((view.top + view.h) / ROW_H) + 6);
  const focusKey = nodes[fi]?.key ?? null;
  return (
    <div ref={box} className="core-tree-box" role="tree" aria-label={p.label ?? t('core.explorer')} aria-multiselectable="true" tabIndex={0}
      onScroll={(e) => setView({ top: e.currentTarget.scrollTop, h: e.currentTarget.clientHeight })} onKeyDown={keys}
      aria-activedescendant={focusKey ? `tree-${focusKey}` : undefined} data-testid="tree" data-rows={lines.length}>
      {p.none && emptyUnder(lines) && (
        <div className="core-row-none t-body" data-testid="tree-none" style={{ top: ROW_H }}>
          <span>{p.none.text}</span><button type="button" className="core-link t-body" onClick={p.none.action.run}>{p.none.action.text}</button>
        </div>
      )}
      <div style={{ height: lines.length * ROW_H, position: 'relative' }}>
        {lines.slice(first, last).map((l, j) => {
          const top = (first + j) * ROW_H;
          const pad = 8 + l.depth * 16;
          if (l.k === 'loading') return <div key={l.key} className="core-row core-row-note t-label" style={{ top, paddingLeft: pad + 20 }} role="none">{t('core.tree.loading')}</div>;
          if (l.k === 'gap') return null;
          if (l.k === 'busy') return (
            <div key={l.key} className="core-row-busy" style={{ top, height: ROW_H * BUSY_ROWS, paddingLeft: pad + 4 }} role="status" data-testid="tree-busy">
              <span className="core-ellipsis t-body" {...tip({ name: l.say, onlyCut: true })}>{l.say}</span>
              <span className="core-ellipsis t-label" {...tip({ name: l.detail ?? '', onlyCut: true })}>{l.detail ?? ''}</span>
              <span className="core-row-busy-foot">
                {l.share != null && <span className="core-row-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(l.share * 100)}><span style={{ width: `${Math.round(l.share * 100)}%` }} /></span>}
                {l.note && <span className="t-label core-row-busy-note">{l.note}</span>}
              </span>
              {l.action && <span><button type="button" className="core-link t-body" onClick={l.action.run}>{l.action.text}</button></span>}
            </div>);
          if (l.k === 'failed') return (
            <div key={l.key} className="core-row core-row-note t-body" style={{ top, paddingLeft: pad + 20 }} role="none" data-testid="tree-failed">
              <Icon name="s-warn" size={16} /><span className="core-ellipsis">{t('core.tree.failed', { why: l.why })}</span>
              <button type="button" className="core-link t-body" onClick={() => source.reread(l.of)}>{t('core.tree.reread')}</button>
            </div>);
          const picked = members.has(l.key);
          const cur = curKey === l.key;
          const i = l.info;
          return (
            <div key={l.key} id={`tree-${l.key}`} role="treeitem" aria-level={l.depth + 1} aria-selected={i.pick ? picked : undefined} aria-expanded={l.leaf ? undefined : l.open}
              className={`core-row${picked ? ' picked' : ''}${cur ? ' cur' : ''}${leadKeys.has(l.key) ? ' led' : ''}${focusKey === l.key ? ' focus' : ''}${i.dim ? ' dim' : ''}`} style={{ top, paddingLeft: pad }} data-lead={leadKeys.has(l.key) ? 1 : undefined}
              data-key={l.key} {...tip({ name: i.full ?? i.label, onlyCut: !i.full })}
              onClick={(e: MouseEvent) => { if (i.go) i.go(); else if (i.pick) choose(l.ref, e); else { setFocus(l.key); toggle(l.key); } }}
              onDoubleClick={() => { if (i.pick && p.onDouble) p.onDouble(l.ref); else toggle(l.key); }}
              onContextMenu={(e: MouseEvent) => { e.preventDefault(); if (i.pick && p.onMenu) { setFocus(l.key); p.onMenu(l.ref, e.clientX, e.clientY, box.current); } }}>
              <span className="core-fold" onClick={(e) => { e.stopPropagation(); if (!l.leaf) toggle(l.key); }}>
                {l.leaf ? null : <Icon name={l.open ? 'cd' : 'cr'} size={16} />}
              </span>
              {i.icon && <span className="core-row-icon" style={i.iconColor ? { color: `var(--${i.iconColor})` } : undefined}><Icon name={i.icon} size={16} /></span>}
              <MidText className={`${picked || cur || leadKeys.has(l.key) ? 't-value' : 't-body'} core-row-label`} text={i.label} /> {/* (S4-49: cut in the middle — names that differ at the end stay apart) */}
              {i.mark && <span className="t-mark core-row-mark" style={i.mark.color ? { color: `var(--${i.mark.color})` } : undefined}>{i.mark.text}</span>}
              {i.count && <span className="t-tick core-row-count" {...(i.countTip ? tip({ name: i.countTip }) : {})}>{i.count}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
