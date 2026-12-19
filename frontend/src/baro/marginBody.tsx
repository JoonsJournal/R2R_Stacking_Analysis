// 5단계 차례 4 걸음 4 (S5_차례4_걸음0_풀링_마진.md · review S5-8 §2): 마진·Grade in a 2판 window — rc8's MarginGradeTab given
// its model (one at a time — several: paged), its index (the window's option), its rolls (the rolls picked — marks; none:
// the rolls the model shows in the group's period, from the matrix's answer — the cards' very question) and its answers (the
// frame's store). The rolls' what-if is the window's command (pressed: asked; 1 ~ 4 rolls picked — else off with why).
import { useEffect, useMemo, useRef, useState } from 'react';
import { periodOf, withPeriod } from './period';
import { MemoryRouter } from 'react-router-dom';
import type { CompareEquip, MarginGrade, RollMatrix, WhatIfShare } from '../api';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay, cellWhy } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { MarginGradeTab } from '../views/roll/MarginGrade';
import { askSettings, useOldSettings } from './oldSettings';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

const WI_MAX = 4; // (rc8's — the what-if for at most four rolls)

export function MarginBody({ resolved, opt, win, fence, setFence, report, tip, menu, look }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const u = resolved.units[0];
  const model = u?.ref.kind === 'product' ? u.ref : null;
  const [eq, product] = model ? model.id.split('|') : ['', ''];
  const target = model ? `ok|whole|${keyOf(model)}[]` : '';
  const picked = useMemo(() => (u?.marks ?? []).filter((x) => x.kind === 'roll').map((x) => x.id.split('|').slice(2).join('|')), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const period = periodOf(fence);
  // the rolls shown (none picked): the matrix's rows in the period — the cards' question (final grade · bar order)
  const qM = useMemo<Question | null>(() => (model && !picked.length ? { what: 'matrix', root: model.root, target, opt: { metric: 'final_grade', col_mode: 'bar', ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } } : null), [target, picked.length, period?.from, period?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const rM = useResult(`${win}:m`, qM, 'sum');
  const shown = ((rM.cell?.data ?? null) as RollMatrix | null)?.rows.map((r) => r.roll_id) ?? null;
  const rolls = picked.length ? picked : shown ?? [];
  const metric = String(opt.metric ?? 'Tilt');
  const qG = useMemo<Question | null>(() => (model && rolls.length ? { what: 'margingrade', root: model.root, target, opt: { metric, rolls } } : null), [target, metric, rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const rG = useResult(win, qG, 'sum');
  // the equipment's 초기 20층 예측력 (rc8's line under the panels): asked only when these bars have MARGIN — without it the
  // line says nothing (rc8 asked always and hid a refusal)
  const hasMargin = !!((rG.cell?.data ?? null) as MarginGrade | null)?.points.length;
  const qE = useMemo<Question | null>(() => (model && hasMargin ? { what: 'compareequip', root: model.root, target } : null), [target, hasMargin]); // eslint-disable-line react-hooks/exhaustive-deps
  const rE = useResult(`${win}:e`, qE, 'sum');
  const ce = (rE.cell?.data ?? null) as CompareEquip | null;
  // the what-if: asked when the window's command is pressed — for these rolls (a new pick asks again only when pressed again)
  const can = picked.length > 0 && picked.length <= WI_MAX;
  const wkey = `${target}|${picked.join(',')}`;
  const [asked, setAsked] = useState<string | null>(null);
  const on = can && asked === wkey;
  const qW = useMemo<Question | null>(() => (model && on ? { what: 'whatifrolls', root: model.root, target, opt: { rolls: picked } } : null), [on, wkey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rW = useResult(`${win}:w`, qW, 'sum');
  const handlers = useRef<Record<string, () => boolean | void>>({});
  handlers.current = { ...(can && !on ? { 'margin.whatif': () => { setAsked(wkey); } } : {}), ...(period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}) };
  useWindowHandlers(win, handlers);
  // its head: whose rolls · the group's period with its ×
  const pLine = periodLine(period);
  const own = picked.length ? t('baro.margin.scope.picked', { n: picked.length }) : shown ? t('baro.margin.scope.all', { n: shown.length }) : null;
  // (review S5-9 §2 ①: rc8's line over the panels is not drawn here — its bar · B 이하 are the head's; the server's time is not the user's)
  const mgD = (rG.cell?.data ?? null) as MarginGrade | null;
  const bars = mgD ? t('baro.margin.bars', { n: mgD.n_bars, k: mgD.n_worse }) : null;
  useEffect(() => { report?.({ line: [own, bars, pLine].filter(Boolean).join(' · ') || null, lineClear: pLine ? PERIOD_CLEAR : null }); }, [own, bars, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  // (§2 ②: a name cut short (…) — the frame's tooltip says it whole)
  const cutTip = (e: { target: EventTarget; clientX: number; clientY: number }) => { const el = (e.target as HTMLElement).closest?.('td'); if (el && el.scrollWidth > el.clientWidth + 1) tipR.current([el.textContent ?? ''], e.clientX, e.clientY); else if (cutOn.current) tipR.current(null, 0, 0); cutOn.current = !!el && el.scrollWidth > el.clientWidth + 1; };
  const cutOn = useRef(false);
  const tipR = useRef(tip); tipR.current = tip;
  const lookR = useRef(look); lookR.current = look;
  const rootR = useRef(model?.root); rootR.current = model?.root;
  // (걸음 9: a point's double click — the detail pane looks at that bar; the tree finds its roll from its uid — hunt)
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true,
    lookAt: (uid) => { if (rootR.current) lookR.current({ root: rootR.current, kind: 'bar', id: uid }); } }), []);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  const failed = (c: typeof rG.cell) => (c?.state === 'failed' ? cellWhy(c.why) : null);
  return (
    <div className="baro-margin-body baro-old" data-testid="margin-body" data-model={model?.id} data-ds={model?.root} data-rolls={rolls.join(',')} data-metric={metric} data-whatif={on ? '1' : '0'}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}
      onPointerOver={cutTip} onPointerLeave={() => { if (cutOn.current) { cutOn.current = false; tipR.current(null, 0, 0); } }}
      onContextMenu={(e) => { if (!model) return; e.preventDefault(); menu(model, e.clientX, e.clientY); }}>
      {model && rolls.length > 0 && (
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}>
            <MarginGradeTab eq={eq} product={product} rolls={rolls} picked={picked.length > 0} given={{
              metric,
              mg: { data: (rG.cell?.data ?? null) as MarginGrade | null, err: failed(rG.cell), retry: rG.start },
              early: ce && ce.available ? ce.early ?? null : null,
              whatif: { can, on, data: (rW.cell?.data ?? null) as { cut: string; rolls: ({ roll_id: string } & WhatIfShare)[] } | null, err: failed(rW.cell), retry: rW.start },
            }} />
          </WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
      <CellSay cell={rG.cell ?? rM.cell} start={rG.start} leave={rG.leave} />
    </div>
  );
}
