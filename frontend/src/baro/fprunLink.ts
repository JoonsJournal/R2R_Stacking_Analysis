// The FP 연속 차트 window's channels (stage 4 차례 4 걸음 6 — ARCH_05 6.9 ④ · ARCH_02 6.7 · review S4-37): what rc8's chart
// called on the old app's modules (`lib/winLink` lists them) given by the window.
//   the choice   — the chart's point · layer · span are its sync group's (`group.<id>.view.sel` — every window of the
//                  group, in every browser window of the work space); a bar chosen goes to the frame by the one click
//                  rule (`pick` — the explorer and the detail pane follow). Nothing goes to the old link's channel:
//                  an old-frame tab in the same browser is not moved, nor moves this.
//   the pointer  — a signal of the group (`ptr` — never kept, the frame is not drawn again for it).
//   the menu     — the frame's quick menu for the bar under the pointer; the rows' and the value axis' own menus
//                  come with the window's commands (step 9).
//   other screens — "Bar 보기에서 열기" goes to the old frame by the bridge (as the ribbon's analyses not moved yet);
//                  the animation is not here yet — its buttons are off with the reason (U-46); the main window and
//                  the window's place are the frame's (none here).
import { runXlsx } from './exportJob';
import { useEffect, useMemo, useRef } from 'react';
import { copyText } from '../core/platform';
import { t } from '../core/terms';
import type { TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import type { Pointer, Selection } from '../lib/link';
import type { WinLink } from '../lib/winLink';
import { toLegacy } from './legacy/bridge';
import { baroTree } from './treeRef';

const NO_SEL: Selection = { roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 };
const NO_PTR: Pointer = { uid: null, layer: null, from: '', play: null };

/** Give a bar to the frame once its tree knows where it is (a bar not known yet would be taken for one outside the
 *  chosen rolls — and replace them); not known within WAIT_MS → not given (the chart's own point stays). */
const WAIT_MS = 5000;
function frameKnows(ref: TargetRef, go: (ref: TargetRef) => void): void {
  const tree = baroTree();
  if (!tree) return;
  if (tree.path(ref)) { go(ref); return; }
  const off = tree.subscribe(() => { if (tree.path(ref)) { off(); clearTimeout(t); go(ref); } });
  const t = setTimeout(off, WAIT_MS);
}

/** `/bar/u/<uid>` (rc8's `barHref`) → the bar's uid (null: not a bar's address). */
export function barOf(href: string): string | null {
  const m = /^\/bar\/u\/([^?#]+)/.exec(href);
  return m ? decodeURIComponent(m[1]) : null;
}

export function useFprunLink(o: { win: string; root: string | null; rolls: TargetRef[]; view: BodyProps['view']; pick: BodyProps['pick']; menu: BodyProps['menu']; look: BodyProps['look']; tip: BodyProps['tip']; say: (text: string) => void;
  handlers: { current: Record<string, () => boolean | void> } }): WinLink {
  const cur = useRef(o); cur.current = o;
  // the tree reads the bars of the window's rolls (a bar chosen in the chart is then known to the frame — its path)
  const rollsKey = o.rolls.map((r) => r.id).join(',');
  useEffect(() => { const tree = baroTree(); if (tree) for (const r of cur.current.rolls) tree.loadOf(r); }, [rollsKey]);
  const selSubs = useRef(new Set<() => void>());
  const sel = (o.view.get('sel') as Selection | undefined) ?? NO_SEL;
  const selKey = `${sel.from}|${sel.at}|${sel.n}`;
  useEffect(() => { for (const f of selSubs.current) f(); }, [selKey]);
  const n = useRef(0);
  return useMemo<WinLink>(() => {
    const bar = (uid: string): TargetRef => ({ root: cur.current.root ?? '', kind: 'bar', id: uid });
    const getSelection = () => (cur.current.view.get('sel') as Selection | undefined) ?? NO_SEL;
    const getPointer = () => (cur.current.view.get('ptr') as Pointer | undefined) ?? NO_PTR;
    return {
      id: o.win,
      getSelection,
      subscribeSelection: (f) => { selSubs.current.add(f); return () => { selSubs.current.delete(f); }; },
      choose: (c) => {
        const was = getSelection();
        const next: Selection = { ...was, ...c, from: o.win, at: Date.now(), n: ++n.current } as Selection;
        cur.current.view.set('sel', next);
        if (c.uid && c.uid !== was.uid) frameKnows(bar(c.uid), (ref) => cur.current.pick(ref, {})); // (the frame's one click rule — the current one)
      },
      clearSelection: () => { const was = getSelection(); cur.current.view.set('sel', { ...was, uid: null, layer: null, span: null, from: o.win, at: Date.now(), n: ++n.current }); },
      getPointer,
      subscribePointer: (f) => cur.current.view.sub('ptr', () => f(getPointer())),
      setPointer: (uid, layer) => cur.current.view.live('ptr', { uid, layer: layer ?? null, from: o.win, play: null } satisfies Pointer, 'ptr'),
      setPlay: (play, state) => { // (애니메이션 걸음 5: the group's play head · play state — live, not kept)
        cur.current.view.live('ptr', { ...getPointer(), from: o.win, play } satisfies Pointer, 'ptr');
        if (cur.current.view.get('playing') !== state) cur.current.view.live('playing', state);
      },
      anim: null,
      animOff: t('baro.fprun.animLater'),
      main: null,
      place: null,
      menu: (spec) => { if (spec.uid) cur.current.menu(bar(spec.uid), spec.x, spec.y); },
      nav: (to) => {
        const tree = baroTree();
        if (!tree) return;
        const words = (x: { from: number; to: number }) => t('baro.say.narrowed', x);
        const uid = barOf(to);
        if (uid) { toLegacy({ tree, screen: 'bar', root: cur.current.root, members: [bar(uid)], say: () => {}, words }); return; }
        // (step 7: 원인 분석 — the old frame's cause screen with the window's rolls; the condition's bars are its own there)
        if (to.startsWith('/cause')) toLegacy({ tree, screen: 'cause', root: cur.current.root, members: cur.current.rolls, say: () => {}, words });
      },
      look: (uid) => frameKnows(bar(uid), (ref) => cur.current.look(ref)), // (U-43: a double click → the detail pane)
      tip: (lines, x, y) => cur.current.tip(lines, x, y),
      handle: (map) => { cur.current.handlers.current = map; }, // (step 9: the body gives these to the frame's commands)
      w: (key, slots) => t(key, slots), // (step 13: the window's words from keys)
      copy: (text) => copyText(text).then((r) => r.ok), // (step 14 · G-f: the frame's copy — the old way over plain http)
      exportXlsx: (url, file) => { void runXlsx(url, file, (s) => cur.current.say(s)); }, // (12-나: the frame's job list · its line)
      hosted: true,
    };
  }, [o.win]);
}
