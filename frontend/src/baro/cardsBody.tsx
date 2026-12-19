// 5단계 차례 2 걸음 4 ~ 6 (S5_차례2_걸음0_Cards.md): ③'s cards as 2판 windows — rc8's parts (`views/roll/Cards` — props only:
// the matrix · the rolls · the bars) drawn in the window. The window says its questions — the model's matrix (every roll —
// the card chooses its own: 요약 · 비교 the rolls taken, 롤 비교 all), for 롤 요약 its bars and the rolls' one line (1 ~ 5) —
// and the frame's store asks them (once for windows that ask the same); their waiting · failing are the frame's words.
// A model picked = no roll chosen (rc8: the rolls shown); rolls or bars picked = those rolls.
import { useEffect, useMemo, useRef } from 'react';
import { periodOf, withPeriod } from './period';
import { t } from '../core/terms';
import { MemoryRouter } from 'react-router-dom';
import type { BarSummary, RollMatrix } from '../api';
import { CellSay, cellWhy } from '../core/frame';
import { color, theme } from '../core/style/theme';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { useResult, type Question } from '../core/results';
import { keyOf, type TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { WinDataContext, type WinData } from '../lib/winData';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { RollCompare, RollStats, RollSummary } from '../views/roll/Cards';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { useWindowHandlers } from '../core/app/handlers';
import { rollLinkOf } from './rollLinks';
import './oldParts.css';

export type Card = 'sum' | 'cmp' | 'stats';
const CONCL_MAX = 5; // (rc8's — the one line for 1 ~ 5 rolls)

/** The model of the units (a roll `EQ|P|R@t` → `EQ|P`) and the rolls taken (none when the model itself was picked). */
export function cardsTarget(units: { ref: TargetRef; from: TargetRef[] }[]): { model: TargetRef | null; rolls: string[] } {
  const r0 = units[0]?.ref;
  if (!r0) return { model: null, rolls: [] };
  if (r0.kind === 'product') return { model: r0, rolls: [] };
  const [eq, p] = r0.id.split('|');
  const model: TargetRef = { root: r0.root, kind: 'product', id: `${eq}|${p}` };
  const byModel = units.some((u) => u.from.some((f) => f.kind === 'product'));
  return { model, rolls: byModel ? [] : units.filter((u) => u.ref.kind === 'roll').map((u) => u.ref.id.split('|').slice(2).join('|')) };
}

export function makeCardsBody(card: Card) {
  return function CardsBody({ resolved, opt, win, report, tip, menu, fence, setFence, open, view }: BodyProps) {
    // 걸음 12 (as the FP bodies — S4-24 §2): colours by name and the frame's text sizes in both themes
    const th = theme();
    const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
    const settings = useOldSettings(); // (rc8's parts read the analysis settings — the limits · the quality cut — as the FP bodies)
    const { model, rolls } = useMemo(() => cardsTarget(resolved.units), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
    const metric = (opt.metric as string) ?? 'final_grade';
    const target = model ? `ok|whole|${keyOf(model)}[]` : '';
    // (3-가 걸음 7: the group's period and columns — the matrix's very question when they are the same)
    const period = periodOf(fence);
    const col = (opt.col as string) ?? 'bar';
    const qM = useMemo<Question | null>(() => (model ? { what: 'matrix', root: model.root, target, opt: { metric, col_mode: col, ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } } : null), [target, metric, col, period?.from, period?.to]); // eslint-disable-line react-hooks/exhaustive-deps
    const qB = useMemo<Question | null>(() => (model && card === 'sum' ? { what: 'bars', root: model.root, target } : null), [target]); // eslint-disable-line react-hooks/exhaustive-deps
    const qC = useMemo<Question | null>(() => (model && card === 'sum' && rolls.length > 0 && rolls.length <= CONCL_MAX ? { what: 'rollconclusion', root: model.root, target, opt: { rolls } } : null), [target, rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
    const rM = useResult(win, qM, 'sum'), rB = useResult(`${win}:b`, qB, 'sum'), rC = useResult(`${win}:c`, qC, 'sum');
    const m = (rM.cell?.data ?? null) as RollMatrix | null;
    const bars = ((rB.cell?.data as { bars?: BarSummary[] } | undefined)?.bars ?? null);
    // (롤 비교 — review S5-2 §6: its head says how many rolls and that they are not the rolls chosen)
    const nRows = m?.rows.length ?? null;
    // (review S5-4 ④: the group's period on the head — the cards' numbers are its · × lets it go, from this window too)
    const pLine = periodLine(period);
    const own = card === 'stats' && nRows != null ? t('baro.rollstats.line', { n: nRows }) : null;
    useEffect(() => { report?.({ line: [own, pLine].filter(Boolean).join(' · ') || null, lineClear: pLine ? PERIOD_CLEAR : null }); }, [own, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
    const handlers = useRef<Record<string, () => boolean | void>>({});
    handlers.current = period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {};
    useWindowHandlers(win, handlers);
    // 걸음 8: what the pointer is over — the frame's tooltip (Recharts' own box is not drawn in a 2판 window)
    const tipR = useRef(tip); tipR.current = tip;
    const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (k, sl) => t(k, sl), layers: true }), []); // (걸음 13: the words from the terms · U-133 the machine's layer numbers)
    const data = useMemo<WinData>(() => ({ concl: { data: rC.cell?.data ?? null, err: null, retry: rC.start } }), [rC.cell]); // eslint-disable-line react-hooks/exhaustive-deps
    if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
    return (
      <div className={`baro-cards-body baro-old${card === 'sum' ? '' : ' baro-cards-fill'}`} data-testid={`cards-body-${card}`} data-rolls={rolls.join(',')} data-model={model?.id} data-ds={model?.root} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}
        onContextMenu={(e) => { if (!model) return; e.preventDefault(); menu(model, e.clientX, e.clientY); }}> {/* (걸음 8: the frame's quick menu for the window's model — never the browser's) */}
        {m && (
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{/* (rc8's parts' links · LoadState — the old app's router flags) */}
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><WinDataContext.Provider value={data}>
            {card === 'sum' && <RollSummary m={m} rolls={rolls} bars={bars} from={period?.from ?? null} to={period?.to ?? null} err={rB.cell?.state === 'failed' ? cellWhy(rB.cell.why) : null} onRetry={rB.start}
              onLink={open ? (l) => { const to = rollLinkOf(l, view.get('sel'), win); if (to) open(to.kind, to.at); } : undefined} />}{/* (S7-57b #6 · L2: a fragment → its window, on its place) */}
            {card === 'cmp' && <RollCompare m={m} rolls={rolls} />}
            {card === 'stats' && <RollStats m={m} fill />}
          </WinDataContext.Provider></WinHostContext.Provider></PaintProvider>
          </MemoryRouter>
        )}
        <CellSay cell={rM.cell} start={rM.start} leave={rM.leave} />
      </div>
    );
  };
}
