// rc5 #4 ② (S9d 걸음 0 §3-2 · 검토 S7-81 — U-164 (가)): 롤 비교 — every roll of a model (means ± 95 % CI · the roll share),
// for up to six models (equipment × model) on one sheet: a block each, top to bottom, its colour band and name (groupColor) ·
// [같은 눈금] (on at first): the blocks share one value range. Each block is rc8's RollStats over its model's roll matrix — the
// same question the cards · the roll matrix ask (nothing new reckoned).
import { useEffect, useMemo, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { RollMatrix } from '../api';
import { useWindowHandlers } from '../core/app/handlers';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { RollStats, rollStatsOf } from '../views/roll/Cards';
import { CARDS_OPTIONS } from './cardsOptions';
import { GROUP_MAX, groupsOf } from './groupColor';
import { askSettings, useOldSettings } from './oldSettings';
import { periodOf, withPeriod } from './period';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

export const ROLLSTATS_OPTIONS: OptionDef[] = [...CARDS_OPTIONS,
  { key: 'samescale', term: 'baro.opt.rollstats.samescale', scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { tools: 30, menu: true } }];

type Group = ReturnType<typeof groupsOf<BodyProps['resolved']['units'][number]>>[number];

/** One model's roll matrix — the same question as the cards · the roll matrix. */
function Ask({ win, g, q, onData }: { win: string; g: Group; q: Question; onData: (key: string, m: RollMatrix | null) => void }) {
  const r = useResult(`${win}:g:${g.key}`, q, 'sum');
  const m = r.cell && !r.cell.old ? ((r.cell.data ?? null) as RollMatrix | null) : null;
  useEffect(() => { onData(g.key, m); }, [g.key, m]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** The range the blocks share — every block's means ± CI (null: none drawn). */
export function sharedRange(ms: RollMatrix[]): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (const m of ms) { if (m.kind === 'categorical') continue; const s = rollStatsOf(m); if (s.per.length < 2) continue; lo = Math.min(lo, s.lo); hi = Math.max(hi, s.hi); }
  return Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : null;
}

export function RollstatsBody({ resolved, opt, win, fence, setFence, report, tip, menu }: BodyProps) {
  const th = theme();
  const col = (n: string) => color(n, th);
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const all = useMemo(() => groupsOf(resolved.units), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = all.slice(0, GROUP_MAX);
  const metric = (opt.metric as string) ?? 'final_grade', colMode = (opt.col as string) ?? 'bar', same = opt.samescale !== false;
  const period = periodOf(fence);
  const qOf = (g: Group): Question => ({ what: 'matrix', root: g.units[0].ref.root, target: `ok|whole|${keyOf({ root: g.units[0].ref.root, kind: 'product', id: g.key })}[]`,
    opt: { metric, col_mode: colMode, ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } });
  const [mats, setMats] = useState<Record<string, RollMatrix | null>>({});
  const onData = useMemo(() => (key: string, m: RollMatrix | null) => setMats((s) => (s[key] === m ? s : { ...s, [key]: m })), []);
  const ready = groups.map((g) => mats[g.key]).filter((m): m is RollMatrix => !!m);
  const range = same && groups.length > 1 ? sharedRange(ready) : null;
  const nRolls = ready.reduce((a, m) => a + m.rows.length, 0);
  const pLine = periodLine(period);
  useEffect(() => { report?.({ line: [groups.length > 1 ? t('baro.rollstats.lineGroups', { g: groups.length, n: nRolls }) : ready[0] ? t('baro.rollstats.line', { n: ready[0].rows.length }) : null,
    all.length > GROUP_MAX ? t('baro.rollcmp.moreGroups', { n: all.length, m: GROUP_MAX }) : null, pLine].filter(Boolean).join(' · ') || null, lineClear: pLine ? PERIOD_CLEAR : null }); }, [groups.length, nRolls, all.length, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  const handlers = useRef<Record<string, () => boolean | void>>({});
  handlers.current = period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {};
  useWindowHandlers(win, handlers);
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (k, sl) => t(k, sl), layers: true }), []);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-cards-body baro-old baro-cards-fill" data-testid="cards-body-stats" data-groups={groups.length} data-same={range ? 1 : 0} data-model={groups[0]?.key}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
      {groups.map((g) => <Ask key={g.key} win={win} g={g} q={qOf(g)} onData={onData} />)}
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PaintProvider value={paint}><WinHostContext.Provider value={host}>
          {groups.map((g) => { const m = mats[g.key]; return (
            <div key={g.key} className="baro-rollstats-block" data-testid="rollstats-block" data-group={g.key} data-color={g.color} style={{ flex: '1 1 0', minHeight: 150, display: 'flex', flexDirection: 'column' }}
              onContextMenu={(e) => { e.preventDefault(); menu({ root: g.units[0].ref.root, kind: 'product', id: g.key }, e.clientX, e.clientY); }}>
              {groups.length > 1 && <div className="t-label" style={{ display: 'flex', alignItems: 'center', gap: 6, color: col('text-2') }}>
                <span style={{ display: 'inline-block', width: 14, height: 4, background: col(g.color) }} />{g.eq} · {g.product}</div>}
              {m ? <RollStats m={m} fill domain={range ?? undefined} dot={groups.length > 1 ? col(g.color) : undefined} /> : <div className="t-label muted">{t('baro.rollcmp.loading')}</div>}
            </div>); })}
        </WinHostContext.Provider></PaintProvider>
      </MemoryRouter>
    </div>
  );
}
