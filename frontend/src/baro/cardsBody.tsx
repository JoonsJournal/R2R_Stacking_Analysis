// 5단계 차례 2 걸음 4 ~ 6 (S5_차례2_걸음0_Cards.md): ③'s cards as 2판 windows — rc8's parts (`views/roll/Cards` — props only:
// the matrix · the rolls · the bars) drawn in the window. The window says its questions — the model's matrix (every roll —
// the card chooses its own: 요약 · 비교 the rolls taken, 롤 비교 all), for 롤 요약 its bars and the rolls' one line (1 ~ 5) —
// and the frame's store asks them (once for windows that ask the same); their waiting · failing are the frame's words.
// A model picked = no roll chosen (rc8: the rolls shown); rolls or bars picked = those rolls.
import { useMemo } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { BarSummary, RollMatrix } from '../api';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { keyOf, type TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { WinDataContext, type WinData } from '../lib/winData';
import { RollCompare, RollStats, RollSummary } from '../views/roll/Cards';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';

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
  return function CardsBody({ resolved, opt, win }: BodyProps) {
    const settings = useOldSettings(); // (rc8's parts read the analysis settings — the limits · the quality cut — as the FP bodies)
    const { model, rolls } = useMemo(() => cardsTarget(resolved.units), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
    const metric = (opt.metric as string) ?? 'final_grade';
    const target = model ? `ok|whole|${keyOf(model)}[]` : '';
    const qM = useMemo<Question | null>(() => (model ? { what: 'matrix', root: model.root, target, opt: { metric, col_mode: 'bar' } } : null), [target, metric]); // eslint-disable-line react-hooks/exhaustive-deps
    const qB = useMemo<Question | null>(() => (model && card === 'sum' ? { what: 'bars', root: model.root, target } : null), [target]); // eslint-disable-line react-hooks/exhaustive-deps
    const qC = useMemo<Question | null>(() => (model && card === 'sum' && rolls.length > 0 && rolls.length <= CONCL_MAX ? { what: 'rollconclusion', root: model.root, target, opt: { rolls } } : null), [target, rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
    const rM = useResult(win, qM, 'sum'), rB = useResult(`${win}:b`, qB, 'sum'), rC = useResult(`${win}:c`, qC, 'sum');
    const m = (rM.cell?.data ?? null) as RollMatrix | null;
    const bars = ((rB.cell?.data as { bars?: BarSummary[] } | undefined)?.bars ?? null);
    const data = useMemo<WinData>(() => ({ concl: { data: rC.cell?.data ?? null, err: null, retry: rC.start } }), [rC.cell]); // eslint-disable-line react-hooks/exhaustive-deps
    if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
    return (
      <div className="baro-cards-body" data-testid={`cards-body-${card}`} data-rolls={rolls.join(',')} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
        {m && (
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{/* (rc8's parts' links · LoadState — the old app's router flags) */}
          <WinDataContext.Provider value={data}>
            {card === 'sum' && <RollSummary m={m} rolls={rolls} bars={bars} from={null} to={null} err={rB.cell?.state === 'failed' ? rB.cell.why ?? '' : null} onRetry={rB.start} />}
            {card === 'cmp' && <RollCompare m={m} rolls={rolls} />}
            {card === 'stats' && <RollStats m={m} />}
          </WinDataContext.Provider>
          </MemoryRouter>
        )}
        <CellSay cell={rM.cell} start={rM.start} leave={rM.leave} />
      </div>
    );
  };
}
