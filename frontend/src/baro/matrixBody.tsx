// 5단계 차례 3-가 걸음 4 (S5_차례3가_걸음0_매트릭스.md): the roll matrix in a 2판 window — rc8's MatrixPanel (props only) given
// the model's matrix (the frame's store asks it — the cards' very question when the index · columns are the same), the
// rolls and bar picked as its marks (rc8's 둘레: the model's other rolls stay), the row order (행 정렬 · 고른 롤만), the
// overlay · cell display · colour range · dim from the options. A row head or a cell picks that roll · bar (the frame's
// pick — the window does not decide what a click does); modifiers · the region · the pointer are step 6.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { RollMatrix } from '../api';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay, onTopCount } from '../core/frame';
import { t } from '../core/terms';
import { color, theme } from '../core/style/theme';
import { useResult, type Question } from '../core/results';
import { keyOf, type TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import type { Pointer } from '../lib/link';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { limitsFor, scaleFor } from '../lib/matrixColor';
import type { RangeMode } from '../lib/analysisSettings';
import MatrixPanel from '../views/roll/MatrixPanel';
import PeriodFilter from '../views/roll/PeriodFilter';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { baroTree } from './treeRef';
import './oldParts.css';

/** rc8's matrix literals → the theme's chart names (걸음 12). */
const MX_INK: Record<string, string> = {
  '#1C1F24': 'chart-label', '#5B6470': 'chart-tick', '#6B7280': 'chart-mark-muted', '#FFFFFF': 'chart-paper', '#D9DCE1': 'chart-rule',
  '#9AA3AF': 'chart-rule-strong', '#1F5FBF': 'chart-select', '#174A97': 'chart-select', '#6B3FA0': 'chart-event', 'RGBA(31,95,191,0.08)': 'chart-select-wash-1',
};

export function MatrixBody({ resolved, opt, win, pick, view, menu, tip, look, report }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings(); // (rc8's limits · the quality cut)
  const wordsHost = useMemo<WinHost>(() => ({ w: (k, sl) => t(k, sl) }), []);
  // 걸음 12 (as the FP bodies' 12-가 — S4-24 §2): rc8's canvas neutrals by the theme's names · its fonts the frame's 12 px
  // (the colours with a meaning — grades · the index's scale · causes · shapes — stay rc8's)
  const mxPaint = useMemo(() => ({
    ink: (c: string) => { const n = MX_INK[c.replace(/\s/g, '').toUpperCase()]; return n ? color(n) : c; },
    font: (f: string) => `${/^bold /.test(f) ? 'bold ' : ''}12px ${/monospace/.test(f) ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : "Pretendard, 'Malgun Gothic', sans-serif"}`,
  }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const u = resolved.units[0];
  const model = u?.ref.kind === 'product' ? u.ref : null;
  const marks = u?.marks ?? [];
  // (the rolls · bar picked are marks; a roll · bar made the current one inside the model — a click here or in the explorer:
  //  ARCH_02's rule — is drawn as chosen too)
  const cur = resolved.cur.ref;
  const picked = useMemo(() => {
    const rs = marks.filter((x) => x.kind === 'roll').map((x) => x.id.split('|').slice(2).join('|'));
    return rs.length ? rs : cur?.kind === 'roll' ? [cur.id.split('|').slice(2).join('|')] : [];
  }, [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const selUid = marks.find((x) => x.kind === 'bar')?.id ?? (cur?.kind === 'bar' ? cur.id : null);
  const metric = (opt.metric as string) ?? 'final_grade', col = (opt.col as string) ?? 'bar';
  const target = model ? `ok|whole|${keyOf(model)}[]` : '';
  // 걸음 7 (review S5-3 · NOTE_1125 6): the period is the group's view — the cards · this matrix (later 풀링) ask in it
  const period = (view.get('period') as { from: string | null; to: string | null } | null | undefined) ?? null;
  const q = useMemo<Question | null>(() => (model ? { what: 'matrix', root: model.root, target, opt: { metric, col_mode: col, ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } } : null), [target, metric, col, period?.from, period?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(win, q, 'sum');
  const m = (r.cell?.data ?? null) as RollMatrix | null;
  const scale = useMemo(() => (m ? scaleFor(m, ((opt.range as RangeMode) ?? 'auto')) : null), [m, opt.range]);
  const lim = m && settings.k === 'ready' ? limitsFor(m.metric) : null;
  const order = useMemo(() => {
    if (!m) return [];
    let idx = m.rows.map((_, i) => i);
    if (opt.onlySel && picked.length) idx = idx.filter((i) => picked.includes(m.rows[i].roll_id));
    if (opt.sort !== 'mean') return idx;
    const key = (i: number) => { const v = m.rows[i].mean; return v == null ? -Infinity : m.kind === 'diverging' ? Math.abs(v) : m.lower_is_worse ? -v : v; };
    return idx.sort((a, b) => key(b) - key(a));
  }, [m, opt.sort, opt.onlySel, picked]);
  // (the window's height is the matrix's — rc8's divider is the window's size here)
  const box = useRef<HTMLDivElement | null>(null);
  const [h, setH] = useState(480);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setH(Math.max(160, Math.floor(el.getBoundingClientRect().height) - 96)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [settings.k]);
  // 걸음 6 (ARCH_05 6.9 ④ — the channels through the window): the pointer is the group's signal (`ptr` — never kept; the
  // matrix draws another window's as its hovered cell, the body not drawn again) · the region (dragged cells) is the
  // window's own — its count said on the body (its menu "이 bar 들을 고름" is step 9)
  const viewR = useRef(view); viewR.current = view;
  const pointer = useMemo(() => ({
    set: (uid: string | null) => viewR.current.live('ptr', { uid, layer: null, from: win, play: null } satisfies Pointer, 'ptr'),
    sub: (f: (uid: string | null) => void) => viewR.current.sub('ptr', () => { const p = viewR.current.get('ptr') as Pointer | undefined; if (p && p.from !== win) f(p.uid ?? null); }),
  }), [win]);
  const [region, setRegion] = useState<number[] | null>(null);
  // 걸음 9: what the window's commands ask of the drawing (by id — the frame's useWindowHandlers)
  const api = useRef<{ fit: () => void; clearRegion: () => void } | null>(null);
  const handlers = useRef<Record<string, () => boolean | void>>({});
  handlers.current = { 'matrix.full': () => { api.current?.fit(); }, 'matrix.regionClear': () => { api.current?.clearRegion(); },
    ...(period ? { 'matrix.periodClear': () => { view.set('period', null); }, 'period.clear': () => { view.set('period', null); } } : {}) };
  // (review S5-4 ④: the period on the head · × lets it go)
  const pLine = periodLine(period);
  useEffect(() => { report?.({ line: pLine, lineClear: pLine ? PERIOD_CLEAR : null }); }, [pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  useWindowHandlers(win, handlers);
  const eqp = model ? model.id.split('|') : ['', ''];
  const rollRef = (rollId: string): TargetRef => ({ root: model!.root, kind: 'roll', id: `${eqp[0]}|${eqp[1]}|${rollId}` });
  // a cell's bar, placed under its roll in the tree first (the matrix knows it — the frame then sees the bar inside the set's
  // model even before the roll's bars are read: a click in a roll the explorer had not opened replaced the set by that bar)
  const barAt = (i: number): TargetRef => {
    const ref: TargetRef = { root: model!.root, kind: 'bar', id: m!.cells.uid[i] };
    baroTree()?.place(ref, rollRef(m!.rows[m!.cells.row[i]].roll_id));
    return ref;
  };
  // the tree reads the current bar's roll (as the FP run chart's link): a bar chosen here — or kept from before a reload —
  // is then known to the frame (its path), so the windows following the group resolve it (step 14: 롤 요약 waited for good)
  const selRow = m && selUid ? m.cells.row[m.cells.uid.indexOf(selUid)] : undefined;
  const selRoll = selRow != null && m ? m.rows[selRow]?.roll_id ?? null : null;
  useEffect(() => { const tree = baroTree(); if (tree && selRoll && model) tree.loadOf(rollRef(selRoll)); }, [selRoll, model?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div ref={box} className="baro-matrix-body baro-old" data-testid="matrix-body" data-model={model?.id} data-ds={model?.root} data-rolls={picked.join(',')} data-sel={selUid ?? ''} data-nrows={m ? order.length : 0} data-region={region?.length ?? 0}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {m && (
        <PaintProvider value={paint}><WinHostContext.Provider value={wordsHost}>{/* (걸음 13: the words from the terms) */}
          {/* (rc8's period bar — the bars per hour, dragged to choose: the group's period · a plain press does not clear it) */}
          <PeriodFilter m={m} from={period?.from ?? null} to={period?.to ?? null} clickClears={false}
            onChange={(f, t) => view.set('period', f || t ? { from: f, to: t } : null)} />
          <MatrixPanel m={m} scale={scale} dim={opt.dim !== false} lim={lim} order={order} selectedRolls={picked} editMode={false}
            cellMode={(opt.cell as 'final' | 'band') ?? 'final'} causeOverlay={opt.overlay === 'factor'} maxH={h} selUid={selUid}
            onRowHeader={(row, k) => { if (model) pick(rollRef(m.rows[row].roll_id), { ctrl: k?.ctrl, shift: k?.shift }); }}
            onCell={(i, k) => { if (model) pick(barAt(i), { ctrl: k?.ctrl, shift: k?.shift }); }}
            onSelect={(r) => setRegion(r ? r.cells : null)} pointer={pointer}
            onTip={tip} onDouble={(i) => { if (model) look(barAt(i)); }} // (걸음 8: the frame's tooltip · the detail pane — U-43)
            inFrame paint={mxPaint} blocked={() => onTopCount() > 0} api={api} onContext={(at, x, y) => { // (걸음 9: the place's quick menu — NOTE_1125 8.5)
              if (!model) return;
              const bar = (i: number): TargetRef => barAt(i);
              if (at.cell != null && region?.includes(at.cell)) menu({ place: 'region', ref: bar(at.cell), refs: region.map(bar), head: t('baro.matrix.at.region', { n: region.length }) }, x, y);
              else if (at.cell != null) menu({ place: 'cell', ref: bar(at.cell) }, x, y);
              else if (at.row != null) menu({ place: 'row', ref: rollRef(m.rows[at.row].roll_id) }, x, y);
              else if (at.cells) menu({ place: 'col', refs: at.cells.map(bar), head: t('baro.matrix.at.col', { n: at.cells.length }) }, x, y);
              else menu({ place: 'empty', head: t('baro.kind.rollmatrix') }, x, y);
            }} />
        </WinHostContext.Provider></PaintProvider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
