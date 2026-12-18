// The windows of this frame (review S4-14 — FrameApp split · rc5 #1 창과 탭): the tab row, the said line, "no window",
// and the windows drawn — the tab shown, or the arrangement's cells (a hidden tab's body is taken down — S9a §5) — each
// of the registered kinds: its head names what it draws (S4-12), its state from the resolve, with nothing chosen the
// frame says it once in the window in use (UI_06 Q1 · S4-8).
import { WinFence } from '../frame/WinFence';
import { ResultsScope } from '../results';
import { pickInOwnSet, setOfWindow } from './selection';
import { stateOf } from './winState';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDetailSlot } from './detailSlots';
import type { Button } from '../frame/parts';
import type { BodyProps, DetailParts, MenuAt, WinReport } from '../windows/kind';
import { FloatBox, Icon, Main, MinStrip, SayLine, TabStrip, tipAt, WindowBox, type TabLine, type WinState } from '../frame';
import { resolve, type Resolved, type TargetRef, type TargetSet } from '../targets';
import { offWords } from '../commands/registry';
import { t } from '../terms';
import { allOf, pinWindow } from '../ws/place';
import { view } from '../ws/view';
import { forOf, optionsOf, setOption, setView, toKept, viewKey, viewOf } from '../windows/options';
import type { Places } from './places';
import type { AppDef } from './def';
import type { Selection } from './selection';
import type { World } from './world';
import { runHandler } from './handlers';
import { leadFor, leadOf, putLead, within } from './lead';

export function BoardArea({ def, W, S, P, showPicked, onTabMenu, goExplorer, cover, onStart, onMenu, onLook, onOpen, toolsOf, onHelp, reports, setReports, offerOf, gateOf, onOutAt, onHome, onWinIn, tabsOnly, tabsMore, detailWin = null }: { def: AppDef; /** G9 §1: a separate window's tabs — a tab dragged down does not float */ tabsOnly?: boolean; /** G9 §2: 창 배치 lines below the window list */ tabsMore?: { id: string; text: string; off?: string; run: () => void }[][]; /** 별도 창: a tab let go outside · back to the main window · a separate window's head dropped here */ onOutAt?: (id: string, sx: number, sy: number, grabX: number) => void; onHome?: (id: string) => void; onWinIn?: (id: string) => void; /** 검토 S7-100 §2 (X1(G)): the level table on the pick for a kind — the ribbon's gate */ gateOf?: (kind: string) => { off: unknown; side?: TargetRef[][]; up?: boolean } | null; W: World; S: Selection; P: Places; showPicked: () => void; goExplorer: () => void;
  /** A tab's own menu (its right click — the window's lines: close · close the others · …). */ onTabMenu?: (win: string, x: number, y: number) => void;
  /** NOTE_1201b §2: the window the detail pane follows — its kind's tab parts drawn there. */ detailWin?: string | null;
  /** A kind's offered command as a button (걸음 2-4) — null while it cannot run. */ offerOf?: (o: { cmd: string; term: string }) => { term: string; run: () => void } | null;
  /** A window's tool row from the command list (step 11 — that window as the context). */ toolsOf?: (win: string) => Button[];
  /** The window's [?] (step 12): its operations. */ onHelp?: (kind: string) => void;
  /** What each window's body says for its frame (step 11 — kept by the frame: the detail pane reads it too, S4-25). */
  reports: Record<string, WinReport>; setReports: (f: (m: Record<string, WinReport>) => Record<string, WinReport>) => void;
  /** The frame's quick menu (a window's body asks it for a target — step 6; the window it came from — S4-55). */ onMenu?: (at: TargetRef | MenuAt, x: number, y: number, win?: string) => void;
  /** The detail pane looks at a target (a double click in a window — U-43, step 8) · on a tab (S8-9a Q-1). */ onLook?: (ref: TargetRef, tab?: 'target' | 'picked' | 'result' | 'option') => void;
  /** A body opens a window of another kind (review S5-11 (다) — the ribbon's open.<kind>); `from` — that body's window. */ onOpen?: (kind: string, at?: Record<string, unknown>, from?: string) => void;
  /** [시작] in the empty board's words (UI_08 H-2). */ onStart?: () => void;
  /** What covers the board (the start panel · a dialog — UI_08 4장). */ cover?: ReactNode }): ReactNode {
  // (the windows resolve against the tree: a node it reads later — a pick kept over a reload whose parent the app reads
  //  then — must resolve them again; nothing else draws the board then. One draw a frame for a burst of reads.)
  const [, treeTick] = useState(0);
  useEffect(() => { let f = 0; const off = def.tree.subscribe(() => { if (!f) f = requestAnimationFrame(() => { f = 0; treeTick((n) => n + 1); }); }); return () => { off(); if (f) cancelAnimationFrame(f); }; }, [def.tree]);
  const drawn = P.arranged.length ? P.arranged : P.shown ? [P.shown] : []; // (the windows whose bodies are up — S9a §5 — and the floating ones)
  const anyWindow = drawn.length + P.floats.length > 0;
  const mainRef = useRef<HTMLElement>(null);
  const lead = leadOf(W.w, W.host);
  const kept = useRef<Record<string, TargetSet | 'whole' | null>>({}); // (X1(G): a following window's last set — kept while the table refuses the pick · 'whole': it drew the data set whole)
  useEffect(() => { kept.current = {}; }, [S.root]); // (검토 S7-105 §2-1: another data set — none of the old one's targets kept)
  // S9a §5-2: the windows that draw on a WebGL canvas — at most glMax at once (the window in use always); the least lately
  // used say so with [이 창을 그리기] (pressed: drawn — another rests)
  const used = useRef<string[]>([]);
  if (W.focused && used.current[0] !== W.focused) used.current = [W.focused, ...used.current.filter((x) => x !== W.focused)].slice(0, 64);
  const glMax = def.glMax ?? 4;
  const glOn = [...drawn, ...P.floats].filter((id) => def.kinds.get(W.w.windows[id]?.kind ?? '')?.gl || reports[id]?.gl); // (a window that shows 3D at times — while it says so)
  const glRest = new Set(glOn.length > glMax ? [...glOn].sort((a, b) => { const r = (x: string) => { const i = used.current.indexOf(x); return i < 0 ? 999 : i; }; return r(a) - r(b); }).slice(glMax).filter((x) => x !== W.focused) : []);
  const noPick = !S.members.length;
  const order = allOf(W.w, W.host);
  // F2 ④: a window bound to its own set beside others of its group — "견줌 i / k" in its head (the frame's order)
  const bandOf = (id: string): number => { // (rc5 #2: its place among the split windows of its group — 0: not split)
    const h = W.w.windows[id];
    if (!h || !h.binding || h.binding.set === 'follow' || W.w.sets[h.binding.set]?.origin.how === 'pin') return 0;
    const all = order.filter((x) => W.w.windows[x]?.group === h.group && W.w.windows[x]?.binding?.set !== 'follow' && W.w.sets[W.w.windows[x]!.binding!.set]?.origin.how !== 'pin');
    return all.length > 1 ? all.indexOf(id) + 1 : 0;
  };
  const sideOf = (id: string): string | null => {
    const h = W.w.windows[id];
    if (!h || !h.binding || h.binding.set === 'follow') return null;
    const all = order.filter((x) => W.w.windows[x]?.group === h.group && W.w.windows[x]?.binding?.set !== 'follow' && W.w.sets[W.w.windows[x]!.binding!.set]?.origin.how !== 'pin'); // (📌 is not 견줌)
    return all.length > 1 ? t('core.win.side', { i: all.indexOf(id) + 1, k: all.length }) : null;
  };
  const speaker = noPick && anyWindow ? ([...drawn, ...P.floats].find((x) => x === W.focused) ?? drawn[0] ?? P.floats[0]) : null;
  /** The head's target: what the window draws, named by the app (S4-12). */
  const targetOf = (r: Resolved | null): string => {
    const units = r?.units.map((u) => u.ref) ?? [];
    const from = r?.units.flatMap((u) => u.from).filter((f) => !units.some((x) => x.kind === f.kind && x.id === f.id && x.root === f.root)) ?? [];
    return units.length ? def.targetName?.(units, from) ?? t('core.explorer.picked', { n: units.length }) : '';
  };
  const box = (id: string, headDown?: (e: React.PointerEvent) => void) => {
          const win = W.w.windows[id];
          const kind = win ? def.kinds.get(win.kind) : undefined;
          if (!win || !kind) return <section key={`gone-${id}`} className="core-win core-win-empty" aria-hidden="true" />;
          const own = setOfWindow(S.set, W.w.sets, win.binding); // (F2 ①: a bound window resolves against its own set)
          // (rc5 #2: a following window of a kind that reads a level of the frame's '지금 묶음' — that level, if the lead has it)
          const lf = kind.follows && win.binding?.set === 'follow' && lead && lead.win !== id ? leadFor(def.tree, lead, kind.follows, def.leadFill?.fill) : null; // (U-174: below — the app's one)
          const at0 = lf?.ref ?? null;
          const ledBy = at0 && !(own?.cur && within(def.tree, own.cur, [at0])) ? at0 : null; // (its current one already there or below — as it is)
          const rep = !!ledBy && !!lf?.rep;
          // (in the pick: its current one moves there — paging stays · outside it: the window draws that one)
          const set0 = ledBy && own ? (within(def.tree, ledBy, own.members) ? { ...own, cur: ledBy } : { ...own, id: `${own.id}~lead`, members: [ledBy], cur: ledBy, span: null })
            : ledBy ? { id: `${id}~lead`, origin: { how: 'explorer' as const }, members: [ledBy], cur: ledBy, span: null, fence: {}, kept: false, at: 0, by: '' } : own; // (S12d: nothing picked — the lead alone)
          // (검토 S7-100 §2: the table refuses the new pick (✕ · off) or splits it (2 ~ 4) — a following window is not drawn again: its last
          //  set stays, a chip says why · split: its current one inside → that one; else [나란히 열기] (the ribbon's command))
          const g = !ledBy && win.binding?.set === 'follow' && own && !noPick ? gateOf?.(kind.id) : null, inSide = g?.side && own?.cur && g.side.some((p) => within(def.tree, own.cur!, p)) ? own.cur : null;
          // (검토 S7-105 §2-2: nothing kept (a reload) — the refused pick is not drawn either: empty, the same chip)
          const k0 = kept.current[id], keptWhole = k0 === 'whole'; // (12/7: a window that drew the data set whole keeps drawing it whole while held — not empty)
          const hold = !!g && ((!!g.off && !g.up) || (!!g.side && !inSide)), set = hold ? (keptWhole ? null : k0 ?? null) : inSide && own ? { ...own, members: [inSide] } : set0;
          if (!hold) kept.current[id] = set ?? (kind.takes.empty ? 'whole' : null);
          const r = set || ((kind.takes.empty || kind.bodyWhenEmpty) && (!hold || keptWhole)) ? resolve(set ?? { id: '', origin: { how: 'explorer' }, members: [], cur: null, span: null, fence: {}, kept: false, at: 0, by: '' }, kind.takes, win.binding, def.tree, { root: S.root ? def.tree.rootRef(S.root) : undefined, fill: def.leadFill?.fill }) : null; // (a fresh workspace has no set yet · 물음 ④: the app's fill)
          const empty = (noPick && !kind.takes.empty && !kind.bodyWhenEmpty && !ledBy) || (hold && !set && !keptWhole); // (S12d: a lead is something to draw) // (S7-29 §3: a kind taking the data set whole never says 'pick' · S8-24b: nor one drawing its own way in)
          const state: WinState = glRest.has(id) ? { k: 'say', term: 'core.state.glRest', slots: { n: glMax }, tone: 'info', action: { term: 'core.state.glDraw', run: () => W.sync.focus(id) } } : empty
            ? id === speaker ? { k: 'say', term: 'core.board.empty', tone: 'info', action: { term: 'core.explorer.go', run: goExplorer } } : { k: 'say', term: kind.term, tone: 'info' }
            : stateOf(r, showPicked, kind.words, kind.takes.over === 'page', kind.offer ? offerOf?.(kind.offer) ?? null : null,
              { name: (k) => { const x = def.tree.kind(k); return x ? t(x.term) : k; }, side: kind.takes.mixed === 'refuse' && kind.takes.same?.length ? offerOf?.({ cmd: `side.${kind.id}`, term: r?.state.k === 'mixed' && r.state.groups.length > 4 ? 'core.state.sideFour' : 'core.state.sideOpen' }) ?? null : null });
          return (
            <WindowBox key={id} id={id} kind={kind.id} at={win.place?.at === 'float' ? 'float' : 'tab'} arr={!!win.place?.arr} icon={kind.icon} headDown={headDown} band={bandOf(id)} rep={rep}
              hold={hold ? { text: g!.off ? t('core.win.noFollow', { why: offWords(g!.off as never) }) : t('core.win.sideAsk'), act: g!.off ? undefined : offerOf?.({ cmd: `open.${kind.id}`, term: 'core.win.sideOpen' }) ?? undefined } : undefined}
              onHome={onHome ? () => onHome(id) : undefined}
              onMin={() => P.minimize(id)} onFloat={() => P.float(id)} onTab={() => P.toTab(id)} onHeadMenu={onTabMenu ? (x, y) => onTabMenu(id, x, y) : undefined} name={t(kind.term)} active={W.focused === id} summary={ledBy ? (rep && def.leadFill ? t(def.leadFill.term, { name: targetOf(r) }) : t('core.lead.follows', { name: targetOf(r) })) : sideOf(id) ? `${sideOf(id)} · ${targetOf(r)}` : targetOf(r)} count={r?.n.units ?? 0}
              countText={r && r.state.k === 'over' && kind.takes.over === 'page' && r.units.length && r.cur.index != null ? t('core.win.page', { i: r.cur.index + 1, n: r.n.units }) : undefined}
              line={r && !empty ? reports[id]?.line ?? undefined : undefined}
              lineClear={r && !empty && reports[id]?.lineClear ? { tip: t(reports[id]!.lineClear!.term), run: () => { runHandler(id, reports[id]!.lineClear!.cmd); } } : undefined} notes={r && !empty ? reports[id]?.notes : undefined} onHelp={onHelp ? () => onHelp(kind.id) : undefined} min={kind.min}
              onFocus={() => { if (W.focused !== id) W.sync.focus(id); }} onClose={() => P.close(id)} moreOff={t('core.win.moreLater')}
              tools={r && !empty ? toolsOf?.(id) ?? [] : []} state={state}
              under={r && !empty ? def.headLine?.({ win: id, kind: kind.id, units: r.units.map((u) => u.ref), members: set?.members ?? [], root: S.root, fence: set?.fence ?? {}, setFence: S.setFence,
                pinned: set?.origin.how === 'pin', unpin: () => W.act(pinWindow(W.w, { win: id, set: null })), pick: (ref) => { const c = pickInOwnSet(W.w, id, ref); W.act([...(c ?? []), putLead(W.host, { ref, win: id })]); if (!c) S.pick(ref, {}); } }) : undefined}>
              {r && <BodyWithParts Body={kind.Body} parts={id === detailWin ? kind.detail : undefined} resolved={r} fence={set?.fence ?? {}} setFence={S.setFence} opt={optionsOf(W.w, kind, id)} setOpt={(key, v) => W.act(setOption(view(W.ws.model), kind, id, key, v))} win={id}
                view={{
                  // step 12 (`keep`): a kept value carries what it was for — another target does not use it
                  get: (key) => { const k = viewKey(W.w, id, key); const l = k ? W.live.get(k) : undefined; return l !== undefined ? l : forOf(kind, r, viewOf(W.w, id, key), key); },
                  set: (key, v) => W.act(setView(view(W.ws.model), id, key, toKept(kind, r, key, v))),
                  live: (key, v, t) => { const k = viewKey(W.w, id, key); if (k) W.live.put(k, v, t); },
                  sub: (key, fn) => { const k = viewKey(W.w, id, key); return k ? W.live.sub(k, fn) : () => {}; },
                }}
                pickMany={(refs) => S.pickAll(refs)}
                pick={(ref, mods) => { const c = pickInOwnSet(W.w, id, ref); W.act([...(c ?? []), putLead(W.host, { ref, win: id })]); if (!c) S.pick(ref, mods); }} /* (rc5 #2: a press in a window is the frame's '지금 묶음') */ menu={(at, x, y) => onMenu?.(at, x, y, id)} look={(ref, tab) => onLook?.(ref, tab)} open={(k, at) => onOpen?.(k, at, id)} bound={!!win.binding && win.binding.set !== 'follow'}
                lead={(ref) => W.act([putLead(W.host, ref ? { ref, win: id } : null)])}
                leadRef={ledBy ? lead!.ref : null}
                tip={(lines, x, y) => tipAt(lines?.length ? { name: lines[0], one: lines.slice(1).join(' · ') || undefined } : null, x, y)}
                report={(rep) => setReports((m) => (JSON.stringify(m[id]) === JSON.stringify(rep) ? m : { ...m, [id]: rep }))}
                say={(text) => W.setSay({ text })} glFull={glOn.filter((x) => x !== id).length >= glMax ? glMax : 0} />}
            </WindowBox>
          );
        };
  const line = (id: string): TabLine => {
    const x = W.w.windows[id], k = x ? def.kinds.get(x.kind) : undefined;
    return { id, kind: x?.kind ?? '', icon: k?.icon ?? 'info', name: k ? t(k.term) : x?.kind ?? id, at: x?.place?.at ?? 'tab', arr: !!x?.place?.arr };
  };
  return (
    <div className="core-board-wrap" data-area="board">
      <TabStrip tabs={P.tabs.map(line)} all={order.map(line)} shown={P.arranged.length ? null : P.shown} onPick={(id) => { const at = W.w.windows[id]?.place?.at; if (at === 'tab') P.pick(id); else W.sync.focus(id); }} onClose={P.close} onMenu={onTabMenu} onList={(id) => P.bring(id)}
        onMove={(id, before) => P.move(id, before)} onFloatAt={tabsOnly ? undefined : (id, x, y) => { const m = mainRef.current?.getBoundingClientRect(); P.float(id, m ? { x: x - m.left - 40, y: y - m.top - 12 } : undefined); }} onOutAt={onOutAt} onWinIn={onWinIn} more={tabsMore} />
      <Main arr={P.arranged.length ? P.arr : null} n={P.arranged.length} mainRef={mainRef} onCuts={P.cuts} onWinIn={onWinIn}
        floats={[...P.floats].sort().map((id) => { const pl = W.w.windows[id]?.place; const kd = def.kinds.get(W.w.windows[id]?.kind ?? ''); const k = P.floats.indexOf(id); return pl ? ( // (drawn in a steady order, stacked by z only — moved in the page between press and click, a button's click was lost)
          <FloatBox key={id} id={id} z={k + 1} main={mainRef} min={kd?.min} rect={pl.rect ?? P.defaultRect(k)} onRect={(r) => P.setRect(id, r)} onRaise={() => { P.raise(id); if (W.focused !== id) W.sync.focus(id); }}>
            {(down) => box(id, down)}
          </FloatBox>) : null; })}
        over={<>
        <SayLine say={W.say} done={() => W.setSay(undefined)} />
        {!anyWindow && (
          <div className="core-board-say" data-testid="board-say">
            <Icon name="s-info" size={20} /><span className="t-body">{t('core.board.noWindow')}</span>
            {onStart && <button type="button" className="core-link t-body" onClick={onStart} data-cmd="board.start">{t('core.start.name')}</button>}
          </div>
        )}
      </>}>
        {drawn.map((id) => box(id))}
      </Main>
      <MinStrip mins={P.mins.map(line)} onRestore={P.restore} onClose={P.close} onMenu={onTabMenu} />
      {cover}
    </div>
  );
}

/** NOTE_1201b §2: a window's body and — for the window the detail pane follows — its kind's tab parts, drawn into the pane's
 *  nodes with the very same props (a portal: the same questions · the group's values · no second resolve). */
function BodyWithParts({ Body, parts, ...p }: BodyProps & { Body: (p: BodyProps) => ReactNode; parts?: DetailParts }) {
  return <WinFence name={p.win}><Body {...p} />{parts && <DetailPortals parts={parts} p={p} />}</WinFence>; // (검토 S7-141: one window's error stays in it)
}
function DetailPortals({ parts, p }: { parts: DetailParts; p: BodyProps }) {
  const nodes = { target: useDetailSlot('target'), picked: useDetailSlot('picked'), result: useDetailSlot('result') };
  // (each part a component of its own — its hooks are its own, whether the pane's node is there or not)
  return <>{(['target', 'picked', 'result'] as const).map((k) => { const Part = parts[k]; return Part && nodes[k] ? <Fragment key={k}>{createPortal(<ResultsScope.Provider value={`#${k}`}><Part {...p} /></ResultsScope.Provider>, nodes[k]!)}</Fragment> : null; /* (S7-75 §2 (가): the part's own key) */ })}</>;
}
