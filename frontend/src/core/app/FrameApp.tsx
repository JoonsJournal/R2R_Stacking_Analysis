// The frame of any process (review S4-4 · C-17): a process gives only its `AppDef` (core/app/def); the frame does the
// rest. Stage 4 — this file only ties the parts together (review S4-14): the world (storage · bus · memory —
// world.ts), what is chosen (selection.ts), the roots (roots.ts), the boards (boards.ts), the explorer (explorer.tsx),
// the detail pane (detail.tsx), the command list (commands.ts), the one place for keys (keys.ts), the windows
// (windows.tsx).
import type { CSSProperties } from 'react';
import { useState } from 'react';
import { closeTop, Icon, QuickMenu, Ribbon, StatusLine, TipHost } from '../frame';
import { defineCommands, offOf, ribbonOf, type CmdCtx } from '../commands';
import { copyText } from '../platform';
import { resolve, type TargetRef } from '../targets';
import { keyOf } from '../targets/types';
import { t } from '../terms';
import { useBoards } from './boards';
import { frameCommands, menuGroups, tabsOf } from './commands';
import type { AppDef } from './def';
import { DetailArea } from './detail';
import { useDetail } from './detailState';
import { ExplorerArea } from './explorer';
import { useExplorer } from './explorerState';
import { useKeys } from './keys';
import { useRoots } from './roots';
import { offForState, useSelection } from './selection';
import { BoardArea } from './windows';
import { useWorld } from './world';

export function FrameApp({ def }: { def: AppDef }) {
  const W = useWorld(def);
  const R = useRoots(def);
  const S = useSelection(def, W, R.list);
  const B = useBoards(W);
  const E = useExplorer(def, W, S, R.roots, R.onChange);
  const D = useDetail(W, S);
  const keys = useKeys();
  const [presenting, setPresenting] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; ref: TargetRef; opener: HTMLElement | null } | null>(null);
  const { source } = E.state;

  const pickBelow = (ref: TargetRef) => { // UI_07 E-66: the shown children (open it first; children not read yet come when read)
    if (!source) return;
    const k = keyOf(ref);
    if (!E.state.openNodes.includes(k)) E.state.setOpen([...E.state.openNodes, k]);
    const go = () => { if (source.load(ref).state !== 'ready') return false; S.pickAll(source.children(ref)); return true; };
    if (go()) return;
    const off = def.tree.subscribe(() => { if (go()) off(); });
  };
  const copyName = (ref: TargetRef) => { // E-68: said whether it worked (U-96 — the field's page may refuse the clipboard)
    const i = source?.info(ref);
    const what = i?.full ?? i?.label ?? ref.id;
    void copyText(what).then((r) => W.setSay({ text: r.ok ? t('core.menu.copied', { what }) : t('core.menu.copyFail') }));
  };
  const cmds = defineCommands(frameCommands({
    def, open: B.open, pick: S.pick, pickAll: S.pickAll, isMember: S.isMember, unpick: S.unpick, pickBelow, copyName,
    offFor: (refs, takes) => (refs.length && S.set ? offForState(resolve({ ...S.set, members: refs, cur: refs[0] ?? null, span: null }, takes, { set: 'follow', pick: 'all' }, def.tree).state) : null),
    isLeaf: (r) => !!source?.leaf(r), lookAt: D.lookAt,
    layout: B.layout, toLayout: B.toLayout, addBoard: B.add,
    explorerShown: E.state.shown, toggleExplorer: E.state.toggleShown,
    detailOpen: D.open, toggleDetail: D.toggle, th: W.th, toTheme: W.toTheme,
    presenting, togglePresent: () => setPresenting((v) => !v),
  }));
  const ctx = (): CmdCtx => ({ win: W.focused ?? null, members: S.members, root: S.root, say: (text) => W.setSay({ text }) });
  // Esc, one step at a time (ARCH_05 6.7): ① what is on top (menu · panel) ③ ④ the span, the current one ⑦ the detail
  // pane when the focus is in it and nothing else is let go (D-8). The chosen set is never emptied by Esc (#29).
  const esc = () => {
    if (closeTop()) return;
    if (S.escapeStep()) return;
    if (D.open && document.activeElement?.closest('.core-detail')) { D.put({ open: false }); return; }
    if (presenting) setPresenting(false); // (⑦ — 발표 보기 is left last)
  };
  keys.now.current = { cmds, ctx, esc };
  const run = keys.run;
  const nameOf = (r: TargetRef) => def.who?.(r) ?? source?.info(r).label ?? r.id;
  const dflt = cmds.get('open.default')!;
  const closeMenu = () => { const o = menu?.opener; setMenu(null); o?.focus(); };
  return (
    <div className={`core-root core-frame merged${E.state.shown ? '' : ' no-explorer'}${presenting ? ' present' : ''}`} data-shell-frame={def.id}
      style={E.state.width ? ({ '--explorer-w': `${E.state.width}px` } as CSSProperties) : undefined}>
      <Ribbon tabs={ribbonOf(cmds, tabsOf(def), ctx(), (id) => run(id))} head={{ app: t(def.title), right: (
        <button type="button" onClick={() => W.toTheme(W.th === 'dark' ? 'light' : 'dark')} data-cmd="theme">
          <Icon name={W.th === 'dark' ? 'moon' : 'sun'} size={16} /><span className="t-body">{t(W.th === 'dark' ? 'core.theme.dark' : 'core.theme.light')}</span>
        </button>) }} />
      {E.state.shown && (
        <ExplorerArea def={def} S={S} roots={R.roots} E={E}
          run={{ text: dflt.label?.(ctx()) ?? t(dflt.term), off: offOf(dflt, ctx()), go: () => run('open.default') }}
          onEnter={() => run('open.default')} onDouble={(r) => D.lookAt(r)} onMenu={(r, x, y, opener) => setMenu({ x, y, ref: r, opener })} />
      )}
      <BoardArea def={def} W={W} S={S} B={B} showPicked={() => D.show('picked')} goExplorer={() => E.state.filterRef.current?.focus()} />
      {D.open && <DetailArea def={def} W={W} S={S} D={D} source={source} nameOf={nameOf} />}
      {menu && <QuickMenu x={menu.x} y={menu.y} head={nameOf(menu.ref)} groups={menuGroups(cmds, ctx(), menu.ref, run)} close={closeMenu} />}
      <StatusLine items={[t('core.status.ready'), t('core.status.jobs', { n: 0 }), t(W.th === 'dark' ? 'core.theme.dark' : 'core.theme.light')]} />
      <TipHost />
    </div>
  );
}
