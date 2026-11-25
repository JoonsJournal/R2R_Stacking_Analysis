// 5단계 차례 4 걸음 4 (S5_차례4_걸음0_풀링_마진.md · review S5-8 §2): 풀링 추세 in a 2판 window — rc8's PooledPanel given its
// model (one at a time — several: paged), its index · k (the window's options) and its answer (the frame's store — two
// windows of the same model and options ask once). The period is the group's view (the matrix's period bar · × — as the
// cards): its first · last bar from the model's ribbon (the bars' order and start times), as rc8's BottomTab did. The rolls
// picked are not its question (its head says so — as 롤 비교).
import { useEffect, useMemo, useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { Pooled, Ribbon } from '../api';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { PooledPanel } from '../views/roll/LayerPanels';
import { askSettings, useOldSettings } from './oldSettings';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

export function PooledBody({ resolved, opt, win, view, report, tip, menu }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const ref = resolved.units[0]?.ref;
  const model = ref?.kind === 'product' ? ref : null;
  const [eq, product] = model ? model.id.split('|') : ['', ''];
  const target = model ? `ok|whole|${keyOf(model)}[]` : '';
  const pm = String(opt.metric ?? 'scale_profile'), k = Number(opt.k ?? 10);
  const qR = useMemo<Question | null>(() => (model ? { what: 'ribbon', root: model.root, target } : null), [target]); // eslint-disable-line react-hooks/exhaustive-deps
  const qP = useMemo<Question | null>(() => (model ? { what: 'pooled', root: model.root, target, opt: { metric: pm, k } } : null), [target, pm, k]); // eslint-disable-line react-hooks/exhaustive-deps
  const rR = useResult(`${win}:r`, qR, 'sum'), rP = useResult(win, qP, 'sum');
  const ribbon = (rR.cell?.data ?? null) as Ribbon | null;
  const pooled = (rP.cell?.data ?? null) as Pooled | null;
  const period = (view.get('period') as { from: string | null; to: string | null } | null | undefined) ?? null;
  // the period's first · last bar (rc8's BottomTab — the ribbon's bars in their order, their start times)
  const vw = useMemo(() => {
    if (!ribbon) return null;
    const from = period?.from ?? null, to = period?.to ?? null;
    const inPeriod = (s: string | null) => !s || ((!from || s >= from) && (!to || s <= to));
    const bars = ribbon.bars.filter((b) => inPeriod(b.start_time));
    const first = bars[0]?.index ?? 0, last = bars[bars.length - 1]?.index ?? 0;
    return {
      first, last, epochs: ribbon.epochs.filter((e) => e.index >= first && e.index <= last).map((e) => e.index),
      rollStarts: ribbon.rolls.slice(1).map((r) => r.index_from).filter((i) => i >= first && i <= last),
      label: (i: number) => ribbon.bars[i]?.label ?? '', rolls: new Set(bars.map((b) => b.roll_id)).size,
    };
  }, [ribbon, period?.from, period?.to]);
  // its head: how many rolls and that they are not the rolls picked (as 롤 비교) · the group's period with its ×
  const pLine = periodLine(period);
  const own = vw ? t('baro.pooled.line', { n: vw.rolls }) : null;
  useEffect(() => { report?.({ line: [own, pLine].filter(Boolean).join(' · ') || null, lineClear: pLine ? PERIOD_CLEAR : null }); }, [own, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  const handlers = useRef<Record<string, () => boolean | void>>({});
  handlers.current = period ? { 'period.clear': () => { view.set('period', null); } } : {};
  useWindowHandlers(win, handlers);
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true }), []);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-pooled-body baro-old" data-testid="pooled-body" data-model={model?.id} data-ds={model?.root} data-pm={pm} data-k={k}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}
      onContextMenu={(e) => { if (!model) return; e.preventDefault(); menu(model, e.clientX, e.clientY); }}>
      {vw && model && (
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}>
            <PooledPanel eq={eq} product={product} metric={pm} first={vw.first} last={vw.last} epochs={vw.epochs} rollStarts={vw.rollStarts}
              label={vw.label} given={{ pm, k, pooled }} />
          </WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
      <CellSay cell={rP.cell ?? rR.cell} start={rP.start} leave={rP.leave} />
    </div>
  );
}
