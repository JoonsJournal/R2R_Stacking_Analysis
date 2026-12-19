// 5단계 차례 5 걸음 4 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10 Q2 · Q3): 진단 in a 2판 window — rc8's drawer body
// (DiagPanel) given the diagnosis of its rolls (the rolls picked; only the model: the period's first roll — Q4) under the
// group's analysis condition: the frame's question `diagnosis` (baro/rtHost — the FP run chart's · 롤 경향's very
// question, so the store asks once). A candidate pressed stresses it for the group (the group's view `focus` — Q3): the
// head says "강조: …" and its × lets it go. An evidence line: its bar → the group's current bar (here); a tab only → that
// window when the tab is a 2판 window now (the frame's open.<kind> — review S5-11 (다)), else the old roll screen's tab.
import { setOptCarry } from './optCarry';
import { useEffect, useMemo, useRef, useState } from 'react';
import { withPeriod } from './period';
import { MemoryRouter } from 'react-router-dom';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf, type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { diagMarkdown, localDay, saveMarkdown } from '../lib/diagMarkdown';
import { WinLinkContext } from '../lib/winLink';
import { WinHostContext, WinStoreContext, useWinStoreOf, type WinHost } from '../lib/winStore';
import { WinViewContext, type WinView } from '../lib/winView';
import { DiagPanel } from '../views/roll/DiagPanel';
import { DiagOnePage } from './diagOnePage';
import { plateOn } from '../lib/cardPlate';
import { useFprunLink } from './fprunLink';
import { toLegacy } from './legacy/bridge';
import { useModelRolls } from './modelRolls';
import { askSettings, useOldSettings } from './oldSettings';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { useRtHost } from './rtHost';
import { SettingsSay } from './SettingsSay';
import { baroTree } from './treeRef';
import './oldParts.css';

/** The × of the head's stress line (the window's handler `focus.clear`). */
const FOCUS_CLEAR = { term: 'baro.focus.clear', cmd: 'focus.clear' };
type Focus = { bars: string[]; label: string } | null;
/** The stress in words — a candidate (`hyp-<id>`): its id and name (the settings' names — `baro.lbl.hyp_<id>`); else the
 *  label as it is. */
const focusWords = (f: Focus): string | null => {
  if (!f) return null;
  const id = f.label.startsWith('hyp-') ? f.label.slice(4) : null;
  return t('baro.focus.line', { what: id ? `${id} ${t(`baro.lbl.hyp_${id}`)}` : f.label });
};

/** The roll screen's tabs that are 2판 windows now (an evidence line naming one opens it here — review S5-11 (다)). */
const KIND_OF_TAB: Record<string, string> = { trend: 'rolltrend', chain: 'rollchain', fprun: 'fprun', margin: 'rollmargin', pooled: 'rollpooled', layers: 'rollheat', datum: 'rolldatum' }; // (잇기 대조표 R6: 층 히트맵 · Datum 추세 are 2판 windows too)

export function DiagBody({ resolved, opt, setOpt, win, view, fence, setFence, pick, menu, look, tip, report, say, open }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const { model, picked, period, rM, rolls, rollOfUid, rollRef, rollRefs } = useModelRolls(resolved, view, win, fence);
  const qR = useMemo<Pick<Question, 'root' | 'target'> | null>(() => (model && rollRefs.length ? { root: model.root, target: `ok|whole|${rollRefs.map((x) => `${keyOf(x)}[]`).join(',')}` } : null), [rollRefs, model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const setO = useRef(setOpt); setO.current = setOpt;
  const rt = useRtHost({ win, q: qR, o: opt, setOpt: (k, v) => setO.current(k, v) });
  // (rc8: the one page's MARGIN × growth dots — the same rolls' bar results; asked only while the one page is shown)
  const [d1Old, setD1Old] = useState(false); // (판 10: [자세히 ▸] — the old panel)
  const qBr = useMemo<Question | null>(() => (qR && plateOn('diag') && !d1Old ? { what: 'eqbarres', root: qR.root, target: qR.target } : null), [qR?.root, qR?.target, d1Old]); // eslint-disable-line react-hooks/exhaustive-deps
  const br = useResult(`${win}:br`, qBr, 'sum');
  const barRes = br.cell && (br.cell.state === 'ready' || br.cell.state === 'stale') ? (br.cell.data as { cols: string[]; bars: Record<string, unknown[]> }) : null;
  // (the part's handlers — its `handle` replaces them — and this body's own, merged when a command runs)
  const partH = useRef<Record<string, () => boolean | void>>({}), ownH = useRef<Record<string, () => boolean | void>>({});
  const handlers = useMemo(() => ({ get current() { return { ...partH.current, ...ownH.current }; } }), []);
  const link = useFprunLink({ win, root: model?.root ?? null, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers: partH });
  const focus = (view.get('focus') as Focus | undefined) ?? null;
  const viewR = useRef(view); viewR.current = view;
  const winView = useMemo<WinView>(() => ({
    parity: 'all', paritySplit: false, axisMode: 'layers', fpMark: 'dot', fpJoinAll: false, zoom: null, playing: 'stopped',
    setParity: () => {}, setParitySplit: () => {}, setZoom: (z) => viewR.current.set('zoom', z), setFpMark: () => {}, setFpJoinAll: () => {},
    now: () => ({ zoom: null, playing: 'stopped' }), dataset: model?.root ?? null, hosted: true,
  }), [model?.root]);
  const store = useWinStoreOf(() => ({
    rtFocus: { get: () => (viewR.current.get('focus') as unknown) ?? null, set: (v) => viewR.current.set('focus', v) }, // (Q3 — the group's)
  }), [focus ? focus.label : '']);
  // its head: only the model — the first roll (Q4) · the group's stress (Q3) · the period; the × lets the stress go first
  const pLine = periodLine(period), fLine = focusWords(focus);
  const own = rolls.length && !picked.length ? t('baro.chain.head.firstRoll') : null;
  useEffect(() => { report?.({ line: [own, fLine, pLine].filter(Boolean).join(' · ') || null, lineClear: fLine ? FOCUS_CLEAR : pLine ? PERIOD_CLEAR : null }); }, [own, fLine, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  const diag = rt.diag;
  ownH.current = {
    ...(period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}),
    ...(focus ? { 'focus.clear': () => { view.set('focus', null); } } : {}),
    ...(diag ? { 'export.md': () => { saveMarkdown(diagMarkdown(diag, (id) => t(`baro.lbl.hyp_${id}`)), `진단_${diag.equip_id}_${localDay()}.md`); } } : {}),
  };
  useWindowHandlers(win, handlers);
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true, dataset: model?.root ?? null }), [model?.root]);
  // an evidence line: with a bar — that bar the group's current one, here (the trend's · the FP run chart's windows follow);
  // a tab only — that tab of the old roll screen (the bridge). rc8 calls onTab then onBar in one click: the tab waits a
  // tick, a bar in the same click lets it go.
  const tabSoon = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onBar = (uid: string) => {
    if (tabSoon.current) { clearTimeout(tabSoon.current); tabSoon.current = null; }
    if (!model) return;
    const ref: TargetRef = { root: model.root, kind: 'bar', id: uid };
    const roll = rollOfUid(uid);
    if (roll) baroTree()?.place(ref, rollRef(roll));
    pick(ref, {});
  };
  const onTab = (tab: string, row?: string) => {
    if (tabSoon.current) clearTimeout(tabSoon.current);
    tabSoon.current = setTimeout(() => {
      tabSoon.current = null;
      const kind = KIND_OF_TAB[tab];
      if (kind === 'rollheat' && row === 'mode') setOptCarry({ kinds: ['rollheat'], opts: { colour: 'mode' }, from: t('baro.kind.rolldiag'), what: t('baro.opt.heat.colour.mode') }); // (R6: the evidence of the modes → the heat map's colour)
      if (kind && open) { open(kind); return; } // (a 2판 window over the rolls chosen — the group follows it)
      const tree = baroTree();
      if (tree && model) toLegacy({ tree, screen: 'roll', root: model.root, members: rollRefs, params: { tab, ...(row ? { row } : {}) }, say: (s) => say?.(s), words: (n) => t('baro.say.narrowed', n) });
    }, 0);
  };
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-diag-body baro-old" data-testid="diag-body" data-model={model?.id} data-ds={model?.root} data-rolls={rolls.join(',')} data-focus={focus?.label ?? ''} data-cur={resolved.cur.ref?.id ?? ''}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {model && rolls.length > 0 && diag && (
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><WinViewContext.Provider value={winView}><WinLinkContext.Provider value={link}><WinStoreContext.Provider value={store}>
            {plateOn('diag') && !d1Old ? <DiagOnePage diag={diag} trend={rt.d} barRes={barRes} rollKept={String(opt.d1roll ?? '')} keepRoll={(x) => setOpt('d1roll', x)} onTab={onTab} onBar={onBar} onOld={() => setD1Old(true)} onCause={open ? () => { window.setTimeout(() => open('causean'), 0); } : undefined} /> : <DiagPanel diag={diag} err={rt.diagErr} onRetry={rt.diagRetry} onTab={onTab} onBar={onBar} />}{/* (S7-196a D · 판 10: the one page — behind its switch) */}
          </WinStoreContext.Provider></WinLinkContext.Provider></WinViewContext.Provider></WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
      {!diag && (rt.diagSay ?? (rt.err ? <div className="small">{rt.err} <button type="button" className="btn sm" onClick={() => rt.retry?.()}>{t('baro.diag.retry')}</button></div> : null))}
      {!rolls.length && <CellSay cell={rM.cell} start={rM.start} leave={rM.leave} />}
    </div>
  );
}
