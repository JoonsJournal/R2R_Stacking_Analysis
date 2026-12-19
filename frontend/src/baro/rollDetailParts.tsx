// rc5 #5 (검토 S7-83 §2 · U-165 L1 · NOTE_1201b U-163): 롤 요약 = the roll windows' detail pane '대상' — a model or rolls picked,
// it is always there: rc8's summary card (the name label and the conclusion's fragments) for the window's model and rolls. The
// window '롤 요약' stays (the same card as a body). A fragment pressed opens the window that explains it, on its place
// (rollLinkOf — rc8's ④ tabs → the 2판 kinds). The questions are the 롤 요약 window's (matrix · bars · conclusion — asked once
// for both; the frame tags the part's watch). A part never reports a head line nor takes the window's commands.
import { useMemo, useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { BarSummary, RollMatrix } from '../api';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf } from '../core/targets/types';
import { t } from '../core/terms';
import { cellWhy } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinDataContext, type WinData } from '../lib/winData';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { RollSummary } from '../views/roll/Cards';
import { cardsTarget } from './cardsBody';
import { useOldSettings } from './oldSettings';
import { periodOf } from './period';
import { rollLinkOf } from './rollLinks';
import './oldParts.css';

const CONCL_MAX = 5; // (rc8's — the one line for 1 ~ 5 rolls: the cards' rule)

/** The roll windows' '대상': the summary card of the window's model (its first group when it draws several) and rolls. */
export function RollTargetPart(p: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const first = useMemo(() => { const u0 = p.resolved.units[0]; if (!u0) return [];
    const k = u0.ref.id.split('|').slice(0, 2).join('|'); return p.resolved.units.filter((u) => u.ref.id.split('|').slice(0, 2).join('|') === k); }, [p.resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => new Set(p.resolved.units.map((u) => u.ref.id.split('|').slice(0, 2).join('|'))).size, [p.resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const { model, rolls } = useMemo(() => cardsTarget(first), [first]);
  const target = model ? `ok|whole|${keyOf(model)}[]` : '';
  const period = periodOf(p.fence);
  const qM = useMemo<Question | null>(() => (model ? { what: 'matrix', root: model.root, target, opt: { metric: 'final_grade', col_mode: 'bar', ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } } : null), [target, period?.from, period?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const qB = useMemo<Question | null>(() => (model ? { what: 'bars', root: model.root, target } : null), [target]); // eslint-disable-line react-hooks/exhaustive-deps
  const qC = useMemo<Question | null>(() => (model && rolls.length > 0 && rolls.length <= CONCL_MAX ? { what: 'rollconclusion', root: model.root, target, opt: { rolls } } : null), [target, rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const rM = useResult(`${p.win}:m`, qM, 'sum'), rB = useResult(`${p.win}:b`, qB, 'sum'), rC = useResult(`${p.win}:c`, qC, 'sum');
  const m = rM.cell && !rM.cell.old ? ((rM.cell.data ?? null) as RollMatrix | null) : null;
  const bars = ((rB.cell?.data as { bars?: BarSummary[] } | undefined)?.bars ?? null);
  const tipR = useRef(p.tip); tipR.current = p.tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (k, sl) => t(k, sl), layers: true }), []);
  const data = useMemo<WinData>(() => ({ concl: { data: rC.cell?.data ?? null, err: null, retry: rC.start } }), [rC.cell]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!model) return null;
  if (settings.k !== 'ready' || !m) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="roll-target-part" data-model={model.id}>{t('baro.rollcmp.loading')}</div>;
  return (
    <div className="baro-old" data-testid="roll-target-part" data-model={model.id} data-rolls={rolls.join(',')} style={{ padding: '0 12px' }}>
      {groups > 1 && <div className="t-label muted" data-testid="roll-target-first">{t('baro.rolltarget.first', { n: groups, g: model.id.replace('|', ' · ') })}</div>}
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PaintProvider value={paint}><WinHostContext.Provider value={host}><WinDataContext.Provider value={data}>
          <RollSummary m={m} rolls={rolls} bars={bars} from={period?.from ?? null} to={period?.to ?? null} err={rB.cell?.state === 'failed' ? cellWhy(rB.cell.why) : null} onRetry={rB.start}
            onLink={p.open ? (l) => { const to = rollLinkOf(l, p.view.get('sel'), p.win); if (to) p.open!(to.kind, to.at); } : undefined} />
        </WinDataContext.Provider></WinHostContext.Provider></PaintProvider>
      </MemoryRouter>
    </div>
  );
}

/** The roll windows' detail parts — '대상' (a kind's own '대상' wins; 롤 요약 itself draws the card as its body). */
export const ROLL_DETAIL = { target: RollTargetPart };
