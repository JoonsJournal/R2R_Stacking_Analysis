// 5단계 차례 5 걸음 4 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10): 품질 사슬 in a 2판 window — rc8's QualityChainTab
// given its rolls (the rolls picked in the matrix's order; only the model: the period's first roll — Q4, rc8's), its
// conclusion's roll (the roll of the group's current bar — Q1; none there: the first picked), its index (the window's option)
// and its answers (the frame's store, roll by roll: the conclusion's roll first, the others with its answer's index — rc8's).
// The part reads the group's zoom through the window's store (lib/winStore) and its channels through the FP run chart's
// adapter (baro/fprunLink — the pointer · the span · the quick menu · the detail pane · the tooltip).
import { useEffect, useMemo, useRef, useState } from 'react';
import { withPeriod } from './period';
import { MemoryRouter } from 'react-router-dom';
import type { QualityChain } from '../api';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay, cellWhy } from '../core/frame';
import { useResult, type Question } from '../core/results';
import type { Cell } from '../core/results/types';
import { color, theme } from '../core/style/theme';
import type { TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { rollLabel } from '../lib/format';
import { WinLinkContext } from '../lib/winLink';
import { WinHostContext, WinStoreContext, useWinStoreOf, type WinHost } from '../lib/winStore';
import { WinViewContext, type WinView } from '../lib/winView';
import { QualityChainTab } from '../views/roll/QualityChain';
import { useFprunLink } from './fprunLink';
import { groupZoom, zoomFor } from './groupZoom';
import { useModelRolls } from './modelRolls';
import { askSettings, useOldSettings } from './oldSettings';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { SettingsSay } from './SettingsSay';
import { baroTree } from './treeRef';
import './oldParts.css';

/** One roll's question in the frame's store — its cell said to the body (a child: the rolls are as many as picked). */
function ChainAsk({ win, q, roll, say }: { win: string; q: Question | null; roll: string; say: (roll: string, c: Cell | undefined, start: () => void) => void }) {
  const r = useResult(`${win}:c:${roll}`, q, 'sum');
  const sayR = useRef(say); sayR.current = say;
  useEffect(() => { sayR.current(roll, r.cell ?? undefined, r.start); }, [r.cell, roll]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => sayR.current(roll, undefined, () => {}), [roll]);
  return null;
}

export function ChainBody({ resolved, opt, setOpt, win, view, fence, setFence, pick, menu, look, tip, report, say }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const { model, eq, product, target, picked: picked0, selUid, period, rM, rolls, rollOfUid, rollRefs } = useModelRolls(resolved, view, win, fence);
  const selRoll = rollOfUid(selUid);
  const curRoll = selRoll && rolls.includes(selRoll) ? selRoll : rolls[0] ?? null; // (Q1)
  const metric = String(opt.metric ?? 'auto') === 'auto' ? '' : String(opt.metric);
  // the answers, roll by roll: the conclusion's roll first (with the window's index — 'auto': the server's), the others
  // with its answer's index
  const [cells, setCells] = useState<Record<string, { cell: Cell | undefined; start: () => void }>>({});
  const sayCell = useMemo(() => (roll: string, cell: Cell | undefined, start: () => void) => setCells((c) => (c[roll]?.cell === cell ? c : { ...c, [roll]: { cell, start } })), []);
  const main = cells[curRoll ?? '']?.cell;
  const mainData = (main?.state === 'ready' || main?.state === 'stale') ? (main.data as QualityChain) : null;
  const q = (roll: string, mt: string | null): Question | null => (model ? { what: 'qualitychain', root: model.root, target, opt: { roll, ...(mt ? { metric: mt } : {}) } } : null);
  const ch = useMemo(() => {
    if (!mainData || !curRoll) return null;
    const others = rolls.filter((r) => r !== curRoll).map((r) => cells[r]?.cell).map((c) => (c?.state === 'ready' || c?.state === 'stale' ? (c.data as QualityChain) : null));
    return { ...mainData, bars: [...mainData.bars, ...others.flatMap((o) => o?.bars ?? [])], focus: mainData.bars.map((b) => b.uid) };
  }, [mainData, cells, rolls.join(','), curRoll]); // eslint-disable-line react-hooks/exhaustive-deps
  // the channels (the FP run chart's adapter) · the group's zoom and axis · the window's own value band (chainCmax)
  // (the part's handlers — its `handle` replaces them — and this body's own, merged when a command runs)
  const partH = useRef<Record<string, () => boolean | void>>({}), ownH = useRef<Record<string, () => boolean | void>>({});
  const handlers = useMemo(() => ({ get current() { return { ...partH.current, ...ownH.current }; } }), []);
  const link = useFprunLink({ win, root: model?.root ?? null, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers: partH });
  const zFor = zoomFor(model?.root, eq, product, rolls), zForR = useRef(zFor); zForR.current = zFor; // (the FP run chart's kept zoom is ours for the same rolls)
  const zoom = groupZoom(view.get('zoom'), zFor);
  const axisMode = ((view.get('axisMode') as string | undefined) ?? 'layers') as 'layers' | 'equal';
  const viewR = useRef(view); viewR.current = view;
  const optR = useRef(opt); optR.current = opt;
  const setO = useRef(setOpt); setO.current = setOpt;
  const winView = useMemo<WinView>(() => ({
    parity: 'all', paritySplit: false, axisMode, fpMark: 'dot', fpJoinAll: false, zoom, playing: 'stopped',
    setParity: () => {}, setParitySplit: () => {}, setZoom: (z) => viewR.current.set('zoom', z), setFpMark: () => {}, setFpJoinAll: () => {},
    now: () => ({ zoom: groupZoom(viewR.current.get('zoom'), zForR.current), playing: 'stopped' }),
    dataset: model?.root ?? null, hosted: true,
  }), [axisMode, zoom ? zoom.join('-') : '', model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const cmax = useRef<number | null>(null);
  const store = useWinStoreOf(() => ({
    axisTool: { get: () => optR.current.tool ?? 'select', set: (v) => setO.current('tool', v) }, // (걸음 7: the kind's tool option)
    rollZoom: { get: () => groupZoom(viewR.current.get('zoom'), zForR.current), set: (v) => viewR.current.set('zoom', v) },
    chainCmax: { get: () => cmax.current, set: (v) => { cmax.current = v as number | null; } },
  }), [zoom ? zoom.join('-') : '', String(opt.tool)]);
  // its head: whose conclusion (Q1) · only the model: the first roll (Q4) · the group's period with its ×
  const pLine = periodLine(period);
  const own = !curRoll ? null : !picked0.length ? t('baro.chain.head.firstRoll') : t(selRoll === curRoll ? 'baro.chain.head.cur' : 'baro.chain.head.firstPicked', { roll: rollLabel(curRoll, rolls) });
  useEffect(() => { report?.({ line: [own, pLine].filter(Boolean).join(' · ') || null, lineClear: pLine ? PERIOD_CLEAR : null }); }, [own, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  ownH.current = { ...(period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}) };
  useWindowHandlers(win, handlers);
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true, dataset: model?.root ?? null }), [model?.root]);
  // a bar clicked: the group's current bar (the tree places it under its roll first — as the matrix)
  const onBar = (uid: string) => {
    if (!model) return;
    const ref: TargetRef = { root: model.root, kind: 'bar', id: uid };
    const roll = rollOfUid(uid) ?? rolls.find((r) => cells[r]?.cell?.state === 'ready' && (cells[r]!.cell!.data as QualityChain).bars.some((b) => b.uid === uid));
    if (roll) baroTree()?.place(ref, { root: model.root, kind: 'roll', id: `${eq}|${product}|${roll}` });
    pick(ref, {});
  };
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  const failed = main?.state === 'failed' ? cellWhy(main.why) : null;
  return (
    <div className="baro-chain-body baro-old" data-testid="chain-body" data-model={model?.id} data-ds={model?.root} data-rolls={rolls.join(',')} data-cur={curRoll ?? ''} data-metric={metric || 'auto'}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {curRoll && (
        <ChainAsk win={win} q={q(curRoll, metric || null)} roll={curRoll} say={sayCell} />
      )}
      {curRoll && mainData && rolls.filter((r) => r !== curRoll).map((r) => <ChainAsk key={r} win={win} q={q(r, mainData.metric)} roll={r} say={sayCell} />)}
      {model && rolls.length > 0 && (
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><WinViewContext.Provider value={winView}><WinLinkContext.Provider value={link}><WinStoreContext.Provider value={store}>
            <QualityChainTab eq={eq} product={product} rolls={rolls} selUid={selUid} onBar={onBar}
              given={{ cur: curRoll, metric, ch, err: failed, retry: cells[curRoll ?? '']?.start ?? (() => {}) }} />
          </WinStoreContext.Provider></WinLinkContext.Provider></WinViewContext.Provider></WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
      <CellSay cell={main ?? rM.cell} start={cells[curRoll ?? '']?.start ?? rM.start} leave={rM.leave} />
    </div>
  );
}
