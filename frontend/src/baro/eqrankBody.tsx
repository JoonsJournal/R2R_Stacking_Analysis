// 7단계 차례 2 걸음 1 (S7_차례2_걸음0_순위_기여): 설비 순위 — rc8 ②'s '설비 효과 [순위 | 깔때기]' (views/timeline/CompareView's
// Ranking · Funnel) in a window. Nothing computed here: rc8's /compare answer (the equipment effects with their intervals and
// calls, the funnel), its words and colours. The data set whole at first; the explorer's pick · the fence narrow the rows drawn
// (the computation is the data set's — the head says '설비 n / N'). A row · point picked is the window's; a right click is the
// equipment's quick menu (넘기기 ▸ 설비 요약 · 관리도 · 타임라인).
import { useEffect, useMemo, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { api, currentDataset, setApiDataset } from '../api';
import { useAsync } from '../hooks';
import { LoadState } from '../components/LoadState';
import { CLS_COLOR, Funnel, JUDGED, type Ok, Ranking } from '../views/timeline/CompareView';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

export const EQRANK_OPTIONS: OptionDef[] = [
  { key: 'view', term: 'baro.opt.eqrank.view', scope: 'window', type: 'pick', toolsOne: true, initial: 'rank', calc: false, onTarget: 'keep', place: { tools: 5, menu: true },
    values: [{ id: 'rank', term: 'baro.opt.eqrank.view.rank' }, { id: 'funnel', term: 'baro.opt.eqrank.view.funnel' }] },
  { key: 'cut', term: 'baro.opt.eqsummary.cut', scope: 'window', type: 'pick', toolsOne: true, initial: 'C', calc: true, onTarget: 'keep', place: { tools: 10, menu: true },
    values: [{ id: 'B', term: 'baro.opt.eqsummary.cut.B' }, { id: 'C', term: 'baro.opt.eqsummary.cut.C' }] },
];

/** rc8's answer narrowed to the equipment drawn (the effects and the funnel's points; the funnel's limits stay the data set's). */
export function narrow(r: Ok, keep: ReadonlySet<string> | null): Ok {
  if (!keep) return r;
  return { ...r, effects: r.effects.filter((e) => keep.has(e.equip)), funnel: { ...r.funnel, points: r.funnel.points.filter((p) => keep.has(p.equip)) } };
}

function Rank({ cut, view, keep, picked, onPick, onMenu, onCount }: { cut: 'B' | 'C'; view: 'rank' | 'funnel'; keep: ReadonlySet<string> | null; picked: string | null;
  onPick: (e: string) => void; onMenu: (e: string, x: number, y: number) => void; onCount: (shown: number, all: number) => void }) {
  const [r, err, , retry] = useAsync(() => api.compare(cut), [cut]);
  const ok = r && r.available ? (r as Ok) : null;
  const shown = useMemo(() => (ok ? narrow(ok, keep) : null), [ok, keep]);
  useEffect(() => { if (ok && shown) onCount(shown.effects.length, ok.effects.length); }, [ok, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <LoadState err={err} onRetry={retry} label="설비 비교를 계산하는 중…" />;
  if (!r.available) return <div className="panel empty" data-testid="cmp-none">{r.note}</div>;
  const s = shown!;
  return (
    <div data-testid="eqrank-panel" data-n={s.effects.length} data-view={view}
      onContextMenu={(e) => { const g = (e.target as Element).closest('[data-equip]'); if (!g) return; e.preventDefault(); onMenu(g.getAttribute('data-equip')!, e.clientX, e.clientY); }}>
      <div className="small" data-testid="cmp-summary">{ok!.summary}<span className="muted"> · bar {ok!.n_bars}개 · 설비 {ok!.n_equipments}대 · NG {ok!.n_ng}개 별도</span></div>
      {s.effects.length > 0 && !s.effects.some((e) => JUDGED.has(e.cls)) && (
        <div className="small warn-txt" data-testid="cmp-few">판정한 설비 없음 — 판정은 설비마다 bar {ok!.levels?.judge_min_bars ?? 50}개·롤 {ok!.levels?.judge_min_rolls ?? 5}개 이상(대개 1~2주치 데이터)에서 합니다.
          {s.effects.some((e) => e.cls === '표본 적음') ? ' 흐린 점은 표본 적음 — 값과 CI 만 보이고 판정하지 않습니다.' : ''}</div>)}
      {ok!.levels && <div className="small muted" data-testid="cmp-levels">{['문제', '보통', '우수', '표본 적음', '자료 부족'].map((k) => `${k} ${ok!.levels!.counts[k] ?? 0}`).join(' · ')}</div>}
      {view === 'rank' ? <Ranking r={s} sel={picked} onPick={onPick} /> : <Funnel r={s} sel={picked} onPick={onPick} cut={cut} />}
      <div className="row small muted" style={{ gap: 8 }}>
        {Object.entries(CLS_COLOR).map(([k, c]) => <span key={k}><span style={{ display: 'inline-block', width: 10, height: 10, background: c, borderRadius: 2 }} /> {k}</span>)}
      </div>
    </div>
  );
}

export function EqrankBody({ resolved, opt, tip, menu, report }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const keep = useMemo(() => (eqKey ? new Set(eqKey.split(',')) : null), [eqKey]);
  const cut = opt.cut === 'B' ? 'B' : 'C', view = opt.view === 'funnel' ? 'funnel' : 'rank';
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true }), []);
  const [picked, setPicked] = useState<string | null>(null);
  const [count, setCount] = useState({ shown: 0, all: 0 });
  useEffect(() => { report?.({ line: count.all && count.shown < count.all ? t('baro.eqtimeline.line.shown', { a: count.shown, b: count.all }) : null }); }, [count.shown, count.all, resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (root && currentDataset() !== root) setApiDataset(root);
  return (
    <div className="baro-eqrank-body baro-old" data-testid="eqrank-body" data-ds={root} data-cut={cut} data-picked={picked ?? ''} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {root && (
        <MemoryRouter key={root} initialEntries={['/equipment?view=compare']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}>
            <Rank cut={cut} view={view} keep={keep} picked={picked} onPick={(e) => setPicked((p) => (p === e ? null : e))}
              onMenu={(e, x, y) => menu({ root, kind: 'eq', id: e }, x, y)} onCount={(shown, all) => setCount((c) => (c.shown === shown && c.all === all ? c : { shown, all }))} />
          </WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
    </div>
  );
}
