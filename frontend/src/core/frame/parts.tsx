// The frame's parts (docs/v070/ui/UI_04 — 3-4): title line · ribbon · explorer · work board · window box · detail pane ·
// status line. Text only through roles (t-*) and terms; colours only through names (var(--…)).
import { offProps, tip } from './tipProps';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useOnTop } from './onTop';
import { t } from '../terms';
import { Icon } from './Icon';
import { toolRow } from './toolRow';

// ── ribbon ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Button = { id: string; icon: string; term: string; big?: boolean; on?: boolean; off?: string; run?: () => void;
  /** A tool kept in the row when it is too long (before the ⋯ list). */
  fixed?: boolean;
  /** The choice it is a value of, when the values stand side by side (one place in the row — drawn joined). */
  seg?: string;
  /** Why it is off, already in words (the command list's reason — a term with its numbers). */
  offText?: string;
  /** A small mark beside the name, in words (a command that goes to the old frame — ARCH_07 6.2). */
  badge?: string;
  /** The shortcut shown in the tooltip (e.g. 'Home'); the term key of the one-line meaning. */
  key?: string; one?: string;
  /** Words given by the window (already in the reader's language) — a word button instead of an icon, or the tooltip. */
  label?: string; words?: boolean;
  /** One button for a thing with values (review S4-51): its label is the value in use; ▾ opens these. */
  list?: Button[] };
export type Group = { term: string; buttons: Button[] };
export type Tab = { id: string; term: string; groups: Group[];
  /** The colour name of the analysis unit (UI_08 R-2) · not yet: its words — dimmed, the panel says them (R-3). */
  unit?: string; soon?: string;
  /** The tab of the window in use (REQ-리본-3 · review S4-53): it comes and goes — at the right end, marked (U-71). */
  context?: boolean };

export function TitleLine({ app, right }: { app: string; right?: ReactNode }) {
  return (
    <header className="core-title" data-area="title">
      <span className="t-strong">{app}</span>
      <span className="core-grow" />
      {right}
    </header>
  );
}

/** `head`: the title line merged into the tab row (UI_06 P-1 ~ P-4 — one 36 px line instead of 36 + 32): the app name
 *  on the left, the frame's own commands on the right. */
export function Ribbon({ tabs, folded = false, onFold, head }: { tabs: Tab[]; folded?: boolean;
  /** Fold / unfold (UI_08 R-9 — ∧ · a double click on a tab; a tab pressed while folded unfolds). */
  onFold?: (v: boolean) => void;
  head?: { app: string; center?: ReactNode; right?: ReactNode } }) {
  const [cur, setCur] = useState(tabs[1]?.id ?? tabs[0]?.id);
  // S4-57 ②: the tab shown went (the window in use's tab, its window gone) — back to 홈, never a ribbon with no tab chosen
  const home = tabs.find((x) => x.id === 'tab.home')?.id ?? tabs[1]?.id ?? tabs[0]?.id;
  useLayoutEffect(() => { if (cur && !tabs.some((x) => x.id === cur)) setCur(home); }, [cur, tabs, home]);
  const tab = tabs.find((x) => x.id === cur) ?? tabs.find((x) => x.id === home) ?? tabs[0];
  return (
    <nav className="core-ribbon" data-area="ribbon">
      <div className={`core-ribbon-tabs${head ? ' merged' : ''}`} role="tablist" data-area={head ? 'title' : undefined}>
        {head && <span className="t-strong core-merged-app">{head.app}</span>}
        {tabs.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={x.id === cur} data-tab={x.id}
            className={`${x.id === cur ? 't-strong core-tab on' : 't-body core-tab'}${x.soon ? ' soon' : ''}${x.context ? ' core-tab-context' : ''}`}
            {...(x.soon ? tip({ name: t(x.term), off: x.soon }) : {})} onClick={() => { setCur(x.id); if (folded) onFold?.(false); }}
            onDoubleClick={() => onFold?.(!folded)}>
            {x.unit && <span className="core-tab-unit" style={{ background: `var(--${x.unit})` }} aria-hidden="true" />}{t(x.term)}
          </button>
        ))}
        {head && <><span className="core-grow" />{head.center}<span className="core-grow" /><span className="core-merged-right">{head.right}</span></>}
      </div>
      {!folded && tab && (
        <div className="core-ribbon-panel" role="tabpanel">
          {tab.soon && <div className="core-ribbon-soon t-body" data-testid="ribbon-soon"><Icon name="s-info" size={16} /><span>{tab.soon}</span></div>}
          {tab.groups.map((g) => (
            <section key={g.term} className="core-group">
              <div className="core-group-buttons">
                {g.buttons.filter((b) => b.big).map((b) => <RibbonButton key={b.id} b={b} />)}
                {g.buttons.some((b) => !b.big) && (
                  <div className="core-small-stack">{g.buttons.filter((b) => !b.big).map((b) => <RibbonButton key={b.id} b={b} />)}</div>
                )}
              </div>
              <div className="t-tick core-group-name">{t(g.term)}</div>
            </section>
          ))}
          {onFold && (
            <button type="button" className="core-tbtn core-ribbon-fold" aria-label={t('core.ribbon.fold')} {...tip({ name: t('core.ribbon.fold'), key: 'Ctrl + F1', one: t('core.ribbon.foldOne') })}
              onClick={() => onFold(true)} data-cmd="ribbon.fold"><Icon name="cu" size={16} /></button>
          )}
        </div>
      )}
    </nav>
  );
}

function RibbonButton({ b }: { b: Button }) {
  return (
    <button type="button" className={`core-rbtn${b.big ? ' big' : ' small'}${b.on ? ' on' : ''}${b.off || b.offText ? ' off' : ''}`} {...offProps(!!(b.off || b.offText), b.run)}
      {...tip({ name: t(b.term), key: b.key, off: b.offText ?? (b.off ? t(b.off) : undefined), one: b.one ? t(b.one) : undefined, note: b.badge })} aria-label={t(b.term)} aria-pressed={b.on} data-cmd={b.id}>
      <Icon name={b.icon} size={b.big ? 24 : 16} />
      <span className={b.off || b.offText ? 't-body t-off' : 't-body'}>{t(b.term)}</span>
      {b.badge && <span className="core-badge" data-badge={b.badge} aria-hidden="true"><Icon name="newwin" size={12} /></span>}
    </button>
  );
}

// ── explorer ────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Row = { key: string; depth: number; label: string; icon?: string; count?: number; open?: boolean; picked?: boolean; cur?: boolean; leaf?: boolean };

export function Explorer({ rows, onRow, onToggle, head, filter, onFilter, filterRef, children, foot, tools, under, extra }: {
  rows: Row[]; head?: ReactNode;
  /** The tree part (`TreePane`) in place of the simple rows; `foot` under it (the set's summary · [선택 해제]). */
  children?: ReactNode; foot?: ReactNode;
  /** Beside the title (the head's buttons) · under the filter field (panel · chips) · inside, last (the width grip). */
  tools?: ReactNode; under?: ReactNode; extra?: ReactNode;
  /** The filter text and its change — without them the field is not drawn (never a field that does nothing). */
  filter?: string; onFilter?: (s: string) => void; filterRef?: Ref<HTMLInputElement>;
  onRow: (key: string, mods: { ctrl: boolean; shift: boolean }) => void; onToggle: (key: string) => void;
}) {
  return (
    <aside className="core-explorer">
      <div className="core-explorer-head" data-area="explorer-head">
        <div className="core-explorer-title"><span className="t-strong">{t('core.explorer')}</span>{tools}</div>
        {onFilter && <input ref={filterRef} className="core-input t-body" placeholder={t('core.explorer.filter')} aria-label={t('core.explorer.filter')}
          value={filter ?? ''} onChange={(e) => onFilter(e.target.value)} data-testid="explorer-filter" />}
        {head}
        {under}
      </div>
      {children ?? <ul className="core-tree" role="tree">
        {rows.map((r) => (
          <li key={r.key} role="treeitem" aria-selected={!!r.picked} className={`core-row${r.picked ? ' picked' : ''}${r.cur ? ' cur' : ''}`}
            style={{ paddingLeft: 8 + r.depth * 16 }} onClick={(e) => onRow(r.key, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}>
            <span className="core-fold" onClick={(e) => { e.stopPropagation(); if (!r.leaf) onToggle(r.key); }}>
              {r.leaf ? null : <Icon name={r.open ? 'cd' : 'cr'} size={16} />}
            </span>
            {r.icon && <Icon name={r.icon} size={16} />}
            <span className={r.picked ? 't-value core-row-label' : 't-body core-row-label'}>{r.label}</span>
            {r.count != null && <span className="t-tick">{r.count}</span>}
          </li>
        ))}
      </ul>}
      {foot}
      {extra}
    </aside>
  );
}

// ── window box ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type WinState = { k: 'ok' } | { k: 'say'; term: string; slots?: Record<string, string | number>; tone?: 'info' | 'warn' | 'crit' | 'wait' | 'good'; action?: { term: string; run: () => void } };

/** One side note at the toolbar's right (UI_06 9장). `short`: when the row is cut, the note becomes an `info` icon
 *  with this tooltip (from the last note backwards). Without `short` a note is never shortened. */
export type Note = { id: string; text: string; short?: { name: string; one?: string; /** a short word instead of the icon */ text?: string };
  /** Shortened only after stale has gone to the band (the order: early notes' icons → the band → late notes' icons). */
  late?: boolean };

/** The side notes, in order: stale (14 px + [다시 계산] — a sentence, UI_01 3.4) first, then the 12 px notes. */
function SideNotes({ stale, notes, onRecalc, onTight }: { stale?: boolean; notes: Note[]; onRecalc?: () => void; onTight?: () => void }) {
  const box = useRef<HTMLSpanElement>(null);
  const [icons, setIcons] = useState(0); // how many notes from the last are drawn as icons
  const shortable = notes.filter((x) => x.short).length;
  // icons are taken from the last note backwards; the early ones (not `late`) are the last ones in the list
  const early = notes.filter((x) => x.short && !x.late).length;
  const key = notes.map((x) => x.id + x.text).join('|');
  useLayoutEffect(() => { setIcons(0); }, [key]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = () => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (icons < early) setIcons((n) => n + 1);
      else if (stale) onTight?.(); // still cut: stale goes to the band (UI_06 Q3)
      else if (icons < shortable) setIcons((n) => n + 1);
    };
    check();
    const ro = new ResizeObserver(() => { setIcons(0); requestAnimationFrame(check); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [icons, shortable, early, key, stale, onTight]);
  if (!stale && !notes.length) return null;
  let left = icons;
  const drawn = [...notes].reverse().map((x) => { const ic = !!x.short && left > 0; if (ic) left--; return { x, ic }; }).reverse();
  return (
    <span ref={box} className="core-left" data-notes={notes.map((x) => x.id).join(' ')}>
      {stale && <span className="t-body core-stale">{t('core.win.stale')} <button type="button" className="core-link t-body" onClick={onRecalc}>{t('core.win.recalc')}</button></span>}
      {drawn.map(({ x, ic }) => ic
        ? <span key={x.id} className={x.short!.text ? 't-tick core-note core-note-short' : 'core-note-icon'} tabIndex={0} aria-label={x.text} data-note={x.id} data-short="1"
            {...tip({ name: x.short!.name, one: x.short!.one ?? (x.text !== x.short!.name ? x.text : undefined) })}>{/* (S7-65 §2 ①: shortened — the tooltip says it all) */}{x.short!.text ?? <Icon name="s-info" size={16} />}</span>
        : <span key={x.id} className="t-tick core-note" data-note={x.id}>{x.text}</span>)}
    </span>
  );
}

/** A tool row button for a thing with values (review S4-51 — UI_05 3장 #1): the value in use + ▾; the list under it
 *  marks the one in use; a choice closes it (Esc · a press elsewhere close it too — the frame's one place). */
function ToolList({ b }: { b: Button }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useOnTop(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  const off = b.offText;
  return (
    <span ref={box} className="core-toollist">
      <button type="button" className="core-tbtn words" aria-haspopup="menu" aria-expanded={open} {...tip({ name: `${t(b.term)}: ${b.label ?? ''}`, off })} {...offProps(!!off, () => setOpen(!open))} data-cmd={b.id}>
        <span className="t-body">{b.label}</span><span className="core-toollist-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="core-menu core-toollist-menu" role="menu" aria-label={t(b.term)} data-list={b.id}
          ref={(el) => { if (el) el.style.maxHeight = `${Math.max(160, Math.min(560, innerHeight - el.getBoundingClientRect().top - 8))}px`; }}>{/* (밤 12/7: opened lower — never past the screen's bottom; it scrolls) */}
          {b.list!.map((x) => (
            <div key={x.id} role="menuitemradio" aria-checked={!!x.on} tabIndex={-1} data-cmd={x.id} className={`core-menu-line t-body${x.offText ? ' off' : ''}`}
              aria-disabled={x.offText ? true : undefined} {...(x.offText ? tip({ name: x.label ?? '', off: x.offText }) : {})}
              onClick={() => { setOpen(false); x.run?.(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(false); x.run?.(); } }}>
              <span className="core-menu-mark" aria-hidden="true">{x.on ? '✓' : ''}</span><span className="core-grow">{x.label}</span>
            </div>
          ))}
        </div>
      )}
    </span>
  );
}

/** rc5 #1 (S9a §5 · remount_check R1): the scroll places in a window's body, kept by the frame while the body is down (a
 *  hidden tab) — by the element's order in the body; never in the model (a reload starts at the top). */
const SCROLLS = new Map<string, { i: number; top: number; left: number }[]>();
function useScrollKept(id: string | undefined, body: React.RefObject<HTMLDivElement>) {
  useLayoutEffect(() => {
    const b = body.current;
    if (!id || !b) return undefined;
    let f = 0, user = false;
    const keep = () => { f = 0; const all = [...b.querySelectorAll('*')]; SCROLLS.set(id, all.flatMap((e, i) => (e.scrollTop > 0 || e.scrollLeft > 0 ? [{ i, top: e.scrollTop, left: e.scrollLeft }] : []))); };
    const onScroll = () => { if (!f) f = requestAnimationFrame(keep); };
    // (back: the body draws late — tried until each place can be reached, at most 4 s; a person's own wheel or press stops it)
    const want = SCROLLS.get(id) ?? [];
    const stop = () => { user = true; };
    let tries = 0, k = 0;
    const put = () => {
      if (user || !want.length) return;
      const all = [...b.querySelectorAll('*')];
      let done = 0;
      for (const x of want) { const e = all[x.i] as HTMLElement | undefined; if (!e) continue; if (e.scrollHeight - e.clientHeight >= x.top - 1 && e.scrollWidth - e.clientWidth >= x.left - 1) { e.scrollTop = x.top; e.scrollLeft = x.left; done += 1; } }
      if (done < want.length && ++tries < 16) k = window.setTimeout(put, 250);
    };
    put();
    b.addEventListener('scroll', onScroll, true); b.addEventListener('wheel', stop, { passive: true }); b.addEventListener('pointerdown', stop);
    return () => { b.removeEventListener('scroll', onScroll, true); b.removeEventListener('wheel', stop); b.removeEventListener('pointerdown', stop); if (f) cancelAnimationFrame(f); clearTimeout(k); };
  }, [id, body]);
}
/** A window closed: its kept scroll places go. */
export const forgetScroll = (id: string) => { SCROLLS.delete(id); };

export function WindowBox(p: {
  icon: string; name: string; active: boolean; summary: string; count: number; sync?: string; line?: string; lineClear?: { tip: string; run: () => void };
  /** The count in words when it is not a plain n (a paged window: "i / n" — review S3-6 · 차례 5). */
  countText?: string;
  tools: Button[]; state: WinState; changing?: boolean; stale?: boolean; left?: string; notes?: Note[]; onRecalc?: () => void;
  onFocus?: () => void; children?: ReactNode;
  /** ✕. Without it the button is off with its reason (no button that does nothing — UI_06 "말 + 길"). */
  onClose?: () => void;
  /** ⋯ — the window's commands; off with its reason until the frame has the menu (U-46). */
  moreOff?: string;
  /** [?] — the window's operations (step 12 — ARCH_05 6.1 `help`). */
  onHelp?: () => void;
  /** The smallest size of the window's body (ARCH_05 6.1 `min` · REQ-본-8 — step 12): below it the body does not
   *  shrink, it scrolls. */
  min?: { w: number; h: number };
  /** rc5 #1 (S9a §6-3): the window's id · its kind · where it is (marks for the checks: data-win · data-kind · data-at · data-arr). */
  id?: string; kind?: string; at?: 'tab' | 'float'; arr?: boolean;
  /** rc5 #1 (S9a §2 · 3 · 4 · 5): ▁ minimize · ❐ float (a tab) · ☐ back to a tab (a floating one); a double click on the head
   *  does ❐ / ☐ too. `headDown`: a press on the head (not on a button) — a floating window moves with it. */
  onMin?: () => void; onFloat?: () => void; onTab?: () => void; headDown?: (e: React.PointerEvent) => void;
  /** 별도 창 걸음 0 §2-2: in a separate window — back to the main window */ onHome?: () => void;
  /** a right press on the head: the window's own menu (S9a §3-1 — as its tab's) */ onHeadMenu?: (x: number, y: number) => void;
  /** rc5 #2 (rc5 #2 걸음 0 §2-2 ③): a window of a split — its group's place (1 …): a band of that series colour on its head. */
  band?: number;
  /** U-174: drawn on what the app filled below the frame's '지금 묶음' — marked (data-rep). */
  rep?: boolean;
  /** 검토 S7-100 §2: not drawn again — the table refuses the pick: why, and (split) the ribbon's command. */ hold?: { text: string; act?: { term: string; run: () => void } };
  /** 걸음 3-3: the line under the head — the app's parts in their order (none: no line). */ under?: HeadPart[];
}) {
  const notes = p.notes ?? (p.left ? [{ id: 'left', text: p.left }] : []);
  // stale is a sentence (14 px): when it does not fit the toolbar it becomes a band under it (UI_06 Q3 · P-7)
  const [band, setBand] = useState(false);
  useLayoutEffect(() => { if (!p.stale) setBand(false); }, [p.stale]);
  const bodyEl = useRef<HTMLDivElement>(null);
  useScrollKept(p.id, bodyEl);
  return (
    <section className={`core-win${p.active ? ' active' : ''}`} onMouseDown={p.onFocus} aria-current={p.active || undefined} data-win={p.id} data-kind={p.kind} data-at={p.at} data-arr={p.arr ? 1 : undefined} data-band={p.band || undefined} data-rep={p.rep ? 1 : undefined} style={p.band ? { ['--win-band' as string]: `var(--series-${((p.band - 1) % 8) + 1})` } : undefined}>
      <div className="core-win-head" data-area="win-head" draggable={!!p.onHome || undefined} onDragStart={p.onHome ? (e) => { e.dataTransfer.setData('application/x-anda-win', p.id ?? ''); e.dataTransfer.effectAllowed = 'move'; } : undefined} /* (별도 창 §2-2: the head onto the main window's tab row — that type only, never text/plain) */ onPointerDown={(e) => { if (p.headDown && e.button === 0 && !(e.target as HTMLElement).closest('button, input, select, a')) p.headDown(e); }}
        onDoubleClick={(e) => { if ((e.target as HTMLElement).closest('button, input, select, a')) return; if (p.at === 'float') p.onTab?.(); else p.onFloat?.(); }} style={p.headDown ? { cursor: 'move' } : undefined}
        onContextMenu={(e) => { if (p.onHeadMenu && !(e.target as HTMLElement).closest('button, input, select, a')) { e.preventDefault(); p.onHeadMenu(e.clientX, e.clientY); } }}>
        <Icon name={p.icon} size={20} />
        <span className={`${p.active ? 't-value' : 't-label'} core-win-name`}>{p.name}</span>
        {/* review S3-40: when the head is narrow the conclusion gives way first, then the count, the target last — cut
            from its front so its last part stays */}
        <span className="t-body core-win-target" {...tip({ name: p.summary, onlyCut: true })}><span>{p.summary}</span></span>
        <span className="t-tick core-win-count">{p.countText ?? t('core.win.count', { n: p.count })}</span>
        {p.hold && <span className="t-mark core-chip" data-testid="win-hold">{p.hold.text}{p.hold.act && <button type="button" className="core-link" onClick={p.hold.act.run}>{t(p.hold.act.term)}</button>}</span>}
        {p.sync && <span className="t-mark core-chip" {...tip({ name: t('core.sync.group', { tag: p.sync }) })}>{p.sync}</span>}
        <span className="core-grow" />
        {p.line && <span className="t-body core-ellipsis core-win-line" {...tip({ name: p.line, onlyCut: true })}>{p.line}</span>}
        {p.line && p.lineClear && <button type="button" className="core-tbtn" data-cmd="win.lineClear" aria-label={p.lineClear.tip} {...tip({ name: p.lineClear.tip })} onMouseDown={(e) => e.stopPropagation()} onClick={p.lineClear.run}><Icon name="x" size={16} /></button>}
        {p.onHelp && <button type="button" className="core-tbtn" {...tip({ name: t('core.cmd.help') })} aria-label={t('core.cmd.help')} onClick={p.onHelp} onMouseDown={(e) => e.stopPropagation()} data-cmd="win.help"><Icon name="help" size={16} /></button>}
        <button type="button" className="core-tbtn" {...tip({ name: t('core.cmd.more'), off: p.moreOff })} aria-label={t('core.cmd.more')} {...offProps(!!p.moreOff)} data-cmd="win.more"><Icon name="more" size={16} /></button>
        {p.onMin && <button type="button" className="core-tbtn" {...tip({ name: t('core.cmd.winMin') })} aria-label={t('core.cmd.winMin')} onMouseDown={(e) => e.stopPropagation()} onClick={p.onMin} data-cmd="win.min"><span className="core-glyph" aria-hidden="true">▁</span></button>}
        {p.onHome && <button type="button" className="core-link t-body" onMouseDown={(e) => e.stopPropagation()} onClick={p.onHome} data-cmd="win.home">{t('core.cmd.winHome')}</button>}
        {p.at === 'float' && p.onTab && <button type="button" className="core-tbtn" {...tip({ name: t('core.cmd.winTab') })} aria-label={t('core.cmd.winTab')} onMouseDown={(e) => e.stopPropagation()} onClick={p.onTab} data-cmd="win.tab"><span className="core-glyph" aria-hidden="true">☐</span></button>}
        {p.at !== 'float' && p.onFloat && <button type="button" className="core-tbtn" {...tip({ name: t('core.cmd.winFloat') })} aria-label={t('core.cmd.winFloat')} onMouseDown={(e) => e.stopPropagation()} onClick={p.onFloat} data-cmd="win.float"><span className="core-glyph" aria-hidden="true">❐</span></button>}
        <button type="button" className="core-tbtn" {...tip({ name: t('core.cmd.close'), off: p.onClose ? undefined : t('core.off.noClose') })} aria-label={t('core.cmd.close')}
          {...offProps(!p.onClose, p.onClose)} onMouseDown={(e) => e.stopPropagation()} data-cmd="win.close"><Icon name="x" size={16} /></button>
      </div>
      {!!p.under?.length && <HeadLine parts={p.under} />}
      {(p.tools.length > 0 || notes.length > 0 || p.stale) && (
      <div className="core-win-tools">
          {/* (5단계 차례 1 · UI_04 R-6: more than ten — the rest in one ⋯ list, never dropped) */}
          {toolRow(p.tools).map((b) => b.list ? <ToolList key={b.id} b={b} /> : (
            <button key={b.id} type="button" className={`core-tbtn${b.on ? ' on' : ''}${b.words ? ' words' : ''}${b.seg ? ' seg' : ''}`} data-seg={b.seg} {...tip({ name: b.label ?? t(b.term), one: b.one ? t(b.one) : undefined, key: b.key, off: b.offText ?? (b.off ? t(b.off) : undefined) })} aria-label={b.label ?? t(b.term)} aria-pressed={b.on ?? undefined} {...offProps(!!(b.off || b.offText), b.run)} data-cmd={b.id}>
              {b.words ? <span className="t-body">{b.label}</span> : <Icon name={b.icon} size={20} />}
            </button>
          ))}
          <SideNotes stale={p.stale && !band} notes={notes} onRecalc={p.onRecalc} onTight={() => setBand(true)} />
        </div>
      )}
      {p.stale && band && (
        <div className="core-stale-band t-body" data-note="stale">{t('core.win.stale')} <button type="button" className="core-link t-body" onClick={p.onRecalc}>{t('core.win.recalc')}</button></div>
      )}
      <div ref={bodyEl} className={`core-win-body${p.min ? ' core-win-scroll' : ''}`}>
        {p.state.k === 'ok' ? (p.min ? <div className="core-win-min" style={{ minWidth: p.min.w, minHeight: p.min.h }}>{p.children}</div> : p.children) : (
          <div className={`core-say t-body${p.state.tone === 'warn' ? ' warn' : ''}`}>
            <span className="core-say-line1"><Icon name={`s-${p.state.tone ?? 'info'}`} size={20} />{t(p.state.term, p.state.slots)}</span>
            {p.state.action && <button type="button" className="core-btn t-body" onClick={p.state.action.run}>{t(p.state.action.term)}</button>}
          </div>
        )}
        {/* S3-27: the old picture is hidden, never left looking like the new target's (ARCH_요약 #18) */}
        {p.changing && <div className="core-veil"><span className="t-body">{t('core.win.changing')}</span></div>}
      </div>
    </section>
  );
}

/** 걸음 3-3 (§4): under a window's head — one line, the app's parts by `order`, all short (`tight`) when they do not fit. */
export type HeadPart = { id: string; order: number; node: (tight: boolean) => ReactNode };
function HeadLine({ parts }: { parts: HeadPart[] }) {
  const box = useRef<HTMLDivElement>(null), need = useRef(0);
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    const e = box.current; if (!e) return;
    const fit = () => { if (!tight && (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight)) { need.current = Math.max(e.scrollWidth, e.clientWidth + 1); setTight(true); } else if (tight && e.clientWidth >= need.current) setTight(false); };
    fit(); const o = new ResizeObserver(fit); o.observe(e); return () => o.disconnect();
  }, [tight, parts]);
  return <div ref={box} className="core-win-under" data-testid="win-under" data-tight={tight ? 1 : 0}>
    {[...parts].sort((a, b) => a.order - b.order).map((x) => <span key={x.id} data-part={x.id}>{x.node(tight)}</span>)}</div>;
}

// ── status line ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** One line at the top centre of the work board (UI_04 Q5): what just changed, with [되돌리기]. It goes by itself after
 *  SAY_MS (review S7-10 §3 — it stayed and covered a window's head) — SAY_UNDO_MS when it carries [되돌리기] (rc5 #1) —
 *  not while the pointer is on it. */
export const SAY_MS = 6000;
/** rc5 #1: a line that can be taken back stays this long (unless the pointer is on it). */
export const SAY_UNDO_MS = 15000;
export function SayLine({ say, done }: { say?: { text: string; undo?: () => void; act?: { term: string; run: () => void; tip?: string } }; done?: () => void }) {
  const [over, setOver] = useState(false);
  const d = useRef(done); d.current = done;
  useEffect(() => {
    if (!say || over || !d.current) return;
    // (rc5 #1: a line with [되돌리기] — closing · arranging say one often — goes too, after longer: it covered the windows' tops)
    const k = setTimeout(() => d.current?.(), say.undo || say.act ? SAY_UNDO_MS : SAY_MS);
    return () => clearTimeout(k);
  }, [say, over]);
  if (!say) return null;
  return (
    <div className="core-say-float" role="status" data-testid="say-line" onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}>
      <span className="t-body">{say.text}</span>
      {say.act && <button type="button" className="core-link t-body" data-cmd="say.act" title={say.act.tip ? t(say.act.tip) : undefined} onClick={() => { say.act!.run(); d.current?.(); }}>{t(say.act.term)}</button>}
      {say.undo && <button type="button" className="core-link t-body" onClick={say.undo}>{t('core.say.undo')}</button>}
    </div>
  );
}

/** The status line: words, or words that open something (the jobs' list — S4-32). */
export function StatusLine({ items }: { items: (string | { text: string; run: () => void; id: string })[] }) {
  return (
    <footer className="core-status" data-area="status">
      <span className="core-grow" />
      {items.map((x) => typeof x === 'string' ? <span key={x} className="t-tick">{x}</span>
        : <button key={x.id} type="button" className="core-status-btn t-tick" data-cmd={x.id} onClick={x.run}>{x.text}</button>)}
    </footer>
  );
}
