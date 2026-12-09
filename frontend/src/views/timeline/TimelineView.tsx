// ② 적층 설비 보기 — rows = equipments, x = time (site local), one bar per roll coloured by the roll
// mean of an index (drawing rules: RollBar.tsx). Search · sort (나쁜 순 / 이름 / 롤 수) · group by model ·
// row height live in the URL; only the rows in view are drawn (155 equipments at 부산), the equipment
// column and the time axis stay in place while scrolling, the minimap moves the view. Hover = roll summary;
// click (several) → panel → [롤 보기로 비교] opens ③ with just those rolls.
import { useShellMode } from '../../lib/shellMode';
import { useWinHost } from '../../lib/winStore';
import { usePaint } from '../../lib/chartPaint';
import { lookedAt, useSelection } from '../../lib/link';
import { XlsxButton } from '../../components/ChartTools';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countUse, keyName, wheelZooms } from '../../lib/interaction';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { forgetScreen, loadScroll, saveScreen, saveScroll, saveTarget, useSessionState } from '../../lib/viewState';
import { api, type TimelineEquipment, type TimelineRoll, useDatasetId } from '../../api';
import { LoadState } from '../../components/LoadState';
import { Shell } from '../../components/Shell';
import { useAsync } from '../../hooks';
import { fmt, SHAPE_KO } from '../../lib/format';
import { colorOf, limitsFor, rangeScale, type Scale } from '../../lib/matrixColor';
import { pooledQuantiles } from '../../lib/layerScale';
import { useAnalysisSync } from '../../lib/analysisSettings';
import { AnalysisBadges } from '../../components/AnalysisBar';
import { useAppNav, withSticky } from '../../lib/nav';
import { decodePick, encodePick, type PickItem, pickGroups, rollHref, saveLastPick } from '../../lib/pick';
import { useUI } from '../../store';
import { Minimap } from './Minimap';
import { CompareView } from './CompareView';
import { RollBar } from './RollBar';
import { barAt, buildRows, timeTicks, DEFAULT_SORT, type Density, ms, ROW_PX, scopeTimeline, SHARE_STOPS, shareColor, SORTS, type SortKey, TICK_PX, type TimelineScope, windowRows } from './rows';
import { GradeDistBar, GradeLegend } from '../../components/GradeLegend';
import { GradeNotice } from '../../components/GradeNotice';
import { enabledKeys, pickMetric, QUALITY_DEFAULT, TL_GROUPS, TL_LOWER } from '../../lib/qualityMetrics';
import { store as storeKey } from '../../lib/browserStore';
import { type CellMode, type Cut, pickCell, pickCut, pLe, saveCell, saveCut } from '../../lib/qualityCut';
import { L } from '../../lib/labels';
import { CAUSE_COLORS } from '../../lib/palette';

const METRIC_KEYS = enabledKeys(TL_GROUPS);
const METRIC_LABEL = Object.fromEntries(TL_GROUPS.flatMap((g) => g.items));
const QUALITY = new Set(TL_GROUPS[0].items.map(([k]) => k));
const ROLL_QUALITY_TAB = 'margin'; // E3: ② quality → ③ 마진·Grade
const LABEL_W = 110;
const DIST_W = 104; // the equipment's grade distribution column (PLAN H4)
const AXIS_H = 26;
const RIGHT_PAD = 16; // room for a ▷ end at the right edge
const LEFT_PAD = 16; // … and a ◁ end at the left edge
const hhmm = (s: string | number | null) => (s == null ? '-' : typeof s === 'number'
  ? `${String(new Date(s).getMonth() + 1).padStart(2, '0')}-${String(new Date(s).getDate()).padStart(2, '0')} ${String(new Date(s).getHours()).padStart(2, '0')}:${String(new Date(s).getMinutes()).padStart(2, '0')}`
  : s.slice(5, 16).replace('T', ' '));
/** H15: the direction of a signed tilt component in words. */
const tiltDir = (metric: string, v: number | null) => (/_(MD|CD)$/.test(metric) && v != null && v !== 0
  ? ` (${v > 0 ? '+' : '−'}${metric.endsWith('MD') ? 'MD' : 'CD'} 방향)` : '');
const MARK_MIN_PX = 2; // PLAN P3: below this per bar, roll colours only
const MARK_CHUNK = 20; // equipments per bar-marks request
const MARK_FLUSH_MS = 80; // bar marks that came meanwhile are drawn together

interface Picked { equip: string; roll: TimelineRoll }
/** 차례 3 걸음 3: the equipment record kinds in words (rc8's 설비 기록 — 원인 분석 ⑤). */
const RECORD_KIND: Record<string, string> = { stop: '긴 정지 (사유)', maintenance: '유지보수', camera: '카메라 조정', consumable: '소모품 교체', other: '기타' }; // (CauseView's words)
const same = (a: PickItem, b: PickItem) => a.equip === b.equip && a.product === b.product && a.roll === b.roll;

/** ② [타임라인 | 설비 비교] (PLAN 3.3): the compare view reads only its own answer (the timeline's data is not loaded). */
export default function TimelineView() {
  const [sp] = useSearchParams();
  return sp.get('view') === 'compare' ? <CompareScreen /> : <TimelineScreen />;
}

function ViewSwitch() {
  const [sp, setSp] = useSearchParams();
  const v = sp.get('view') === 'compare' ? 'compare' : 'timeline';
  const go = (k: string) => { const n = new URLSearchParams(sp); if (k === 'timeline') n.delete('view'); else n.set('view', k); setSp(n); };
  return (
    <span className="seg" role="group" aria-label="② 보기" data-testid="tl-view">
      <button type="button" className={v === 'timeline' ? 'on' : ''} data-testid="tl-view-timeline" onClick={() => go('timeline')}>타임라인</button>
      <button type="button" className={v === 'compare' ? 'on' : ''} data-testid="tl-view-compare" onClick={() => go('compare')}>설비 비교</button>
      <XlsxButton name="quality" cmd="eq.report" url={api.qualityReportUrl()} label="품질 보고서 xlsx" file="quality.xlsx" testid="quality-report" style={{ marginLeft: 6 }}
        title="설비·롤·bar 의 등급 분포, B·C 이하 비율, 주 갈래와 주 요인 (Main factor) (xlsx, 시트 3개 — 이름은 텍스트, 날짜는 날짜 형식) — 큰 데이터셋은 몇 초" />
    </span>
  );
}

function CompareScreen() {
  const [sp, setSp] = useSearchParams();
  const cut: Cut = pickCut(sp.get('cut'));
  return (
    <Shell crumbs={<span className="muted">② 적층 설비 보기 — 설비 비교</span>}>
      <div className="row" style={{ gap: 8, marginBottom: 8 }}>
        <ViewSwitch />
        <span className="seg" role="group" aria-label="등급 기준">
          {(['B', 'C'] as const).map((c) => (
            <button key={c} type="button" className={cut === c ? 'on' : ''} onClick={() => { const n = new URLSearchParams(sp); n.set('cut', c); setSp(n); }}>{c} 이하</button>))}
        </span>
      </div>
      <CompareView cut={cut} />
    </Shell>
  );
}

/** 7단계 차례 3: what a 2판 window gives the timeline to draw (its target's equipment · the fence's models and period). */
export const TimelineScopeContext = createContext<TimelineScope | null>(null);

/** The timeline itself — the old frame's ② screen, and (7단계 차례 3) the 2판 window's body inside a MemoryRouter. */
export function TimelineScreen() {
  const [sp, setSp] = useSearchParams();
  const nav = useAppNav();
  const scopeM = useContext(TimelineScopeContext)?.metric; // (S7-57e: a window's colour index — its option)
  const metric = scopeM && METRIC_KEYS.includes(scopeM) ? scopeM : pickMetric(sp.get('metric'), 'r2r.metric.tl', METRIC_KEYS);
  const model = sp.get('model');
  const q = sp.get('q') ?? '';
  const cut: Cut = pickCut(sp.get('cut')); // H14 [B | C]
  const cell: CellMode = pickCell(sp.get('cell')); // H13 [최종 등급 | 층 등급 띠]
  const cutSort: SortKey = cut === 'B' ? 'le_b' : DEFAULT_SORT;
  const sort: SortKey = SORTS.some(([k]) => k === sp.get('sort')) ? (sp.get('sort') as SortKey) : cutSort;
  const group = sp.get('group') === 'model';
  const density: Density = sp.get('h') === 'dense' ? 'dense' : 'normal';
  const rowH = ROW_PX[density];
  const ds = useDatasetId();
  const version = useUI((s) => s.dsVersion); // a merge into this dataset → refetch
  // PLAN P3 · P4: the rows and roll colours first (detail=roll, every equipment), then the marks of the bars of
  // the rows in view, 20 equipments a request, then the rest — the screen fills as they come
  const [base, err, loading, retry] = useAsync(() => (ds ? api.timeline(metric, 'roll') : new Promise<never>(() => {})), [metric, ds, version]);
  const [marks, setMarks] = useState<ReadonlyMap<string, TimelineEquipment>>(new Map());
  useEffect(() => { setMarks(new Map()); }, [base]);
  const scope = useContext(TimelineScopeContext); // (7단계 차례 3: a window's target · fence — null in the old frame)
  const tl = useMemo(() => (base ? scopeTimeline({ ...base, equipments: base.equipments.map((e) => marks.get(e.equip_id) ?? e) }, scope) : null), [base, marks, scope]);
  const [hover, setHover] = useState<{ p: Picked; x: number; y: number; t: number } | null>(null);
  const [zoom, setZoom] = useSessionState('timeline', `zoom.${ds ?? '-'}`, 1); // S2: kept in this browser tab
  const loc = useLocation();
  useEffect(() => { saveScreen('timeline', ds, loc.pathname + loc.search); }, [ds, loc.pathname, loc.search]);
  // the pick is the app's (store + this URL's ?pick= + the browser's last pick): ③ and the sidebar open the same rolls
  const rollPick = useUI((s) => s.rollPick);
  const setUI = useUI((s) => s.set);
  const items = useMemo(() => (rollPick && rollPick.dataset === ds ? rollPick.items : []), [rollPick, ds]);
  const setItems = (next: PickItem[]) => {
    setUI({ rollPick: { dataset: ds, items: next } });
    saveLastPick(ds, next);
    setParam('pick', next.length ? encodePick(next) : null);
  };
  // v0.7.0 (검토 R4-4): in the new frame the explorer and ② choose the same rolls — rolls chosen elsewhere (the explorer,
  // ③, the search box) become ②'s 선택한 롤; ② keeps its own several-equipment pick when nothing new was chosen
  const newFrame = useShellMode() === 'new';
  const inWindow = !!useWinHost();
  const { pc } = usePaint(); // (7단계 차례 3: the grade colours by name in a window)
  const look = useSelection();
  const lookSeen = useRef(look.at);
  useEffect(() => {
    if (!newFrame || look.at === lookSeen.current) return;
    lookSeen.current = look.at;
    const l = lookedAt(ds);
    if (!l?.product || !l.rolls.length) return;
    const next = l.rolls.map((roll) => ({ equip: l.eq, product: l.product!, roll }));
    if (next.length === items.length && next.every((n) => items.some((x) => same(x, n)))) return;
    setItems(next);
  }, [look.at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {  // a link with ?pick= (reload, shared URL) selects those rolls
    const fromUrl = decodePick(sp.get('pick'));
    if (fromUrl.length && ds) setUI({ rollPick: { dataset: ds, items: fromUrl } });
  }, [ds]); // eslint-disable-line react-hooks/exhaustive-deps
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(scope?.folded?.first ?? []));
  const box = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState({ left: 0, top: 0, w: 1000, h: 600 });
  const setParam = (k: string, v: string | null) => setSp((cur) => {  // from the latest URL, not this render's
    const n = new URLSearchParams(cur);
    if (v == null || v === '') n.delete(k); else n.set(k, v);
    return n;
  }, { replace: true });

  useEffect(() => {  // the scroll box's size → the time axis width and the rows in view
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setVp((v) => ({ ...v, w: el.clientWidth, h: el.clientHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tl]);

  const view = useMemo(() => {
    if (!tl?.period) return null;
    const t0 = ms(tl.period[0]), t1 = ms(tl.period[1]);
    const pad = Math.max((t1 - t0) * 0.01, 60_000);
    const models = [...new Set(tl.equipments.flatMap((e) => e.rolls.map((r) => r.product)))].sort();
    return { t0: t0 - pad, t1: t1 + pad, models };
  }, [tl]);
  const rows = useMemo(() => (tl ? buildRows(tl, { q, sort, group, collapsed, model }) : []), [tl, q, sort, group, collapsed, model]);
  const nEquips = rows.filter((r) => r.kind === 'equip').length;
  const nBase = base?.equipments.length ?? 0;
  useEffect(() => { scope?.onCount?.(nEquips, nBase); }, [nEquips, nBase]); // eslint-disable-line react-hooks/exhaustive-deps -- (S7-36 §3: the window's head says what is seen of the data set)
  useEffect(() => {  // ③ [◀ 이전 설비 | 다음 설비 ▶] follow this order (search, sort, groups)
    if (tl) setUI({ equipOrder: { dataset: ds, list: buildRows(tl, { q, sort, group, collapsed: new Set(), model }).flatMap((r) => (r.kind === 'equip' ? [r.equip] : [])) } });
  }, [tl, ds, q, sort, group, model]); // eslint-disable-line react-hooks/exhaustive-deps
  // the ③ matrix's colour rule (#11): its range mode (fixed = the display table), its inversion; auto / all =
  // p2–p98 of the roll means shown
  const rangeMode = useUI((s) => s.rangeMode);
  useAnalysisSync({ range: rangeMode });
  const lim = limitsFor(metric);
  const quality = QUALITY.has(metric);
  const leMetric = metric === 'final_grade' || metric === 'le_c'; // the roll colour = its ○-or-worse share (H14)
  const metricLabel = metric === 'le_c' ? `${cut} 이하 bar 비율` : metric === 'Tilt_MD' ? L('tilt_md') : metric === 'Tilt_CD' ? L('tilt_cd') : METRIC_LABEL[metric];
  const scale = useMemo<Scale>(() => {
    if (quality) {  // shares (%) and scores: a fixed 0…100 ramp, inverted where higher is better
      return { kind: 'sequential', lo: 0, hi: 100, invert: TL_LOWER.has(metric) };
    }
    const means = Float32Array.from((tl?.equipments ?? []).flatMap((e) => e.rolls.map((r) => r.mean ?? NaN)));
    const [p2, p98] = pooledQuantiles([means], [0.02, 0.98]);
    const kind = lim?.abs || /_(MD|CD)$/.test(metric) ? 'diverging' : 'sequential';
    const data: [number, number] = kind === 'sequential' && !lim?.lower ? [Math.min(0, p2), p98] : [p2, p98];
    return rangeScale(metric, kind, rangeMode, { auto: data, all: data }, !!lim?.lower) ?? { kind, lo: 0, hi: 1, invert: false };
  }, [tl, metric, rangeMode, lim, quality]);

  const width = Math.max(600, vp.w - LABEL_W - DIST_W - LEFT_PAD - RIGHT_PAD - 2) * zoom;
  const xOf = (t: number) => (view ? LEFT_PAD + ((t - view.t0) / (view.t1 - view.t0)) * width : 0);
  const tOf = (x: number) => (view ? view.t0 + ((x - LEFT_PAD) / width) * (view.t1 - view.t0) : 0);
  const svgW = LEFT_PAD + width + RIGHT_PAD;
  // zooming keeps the time in the middle of the view where it was
  const centre = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const zoomTo = (z: number) => {
    const el = box.current;
    if (el && view) centre.current = tOf(el.scrollLeft + (el.clientWidth - LABEL_W - DIST_W) / 2);
    setZoom(z);
  };
  useEffect(() => {  // RC5 2.5: the zoom key + wheel zooms the time axis (a plain wheel scrolls the list, Shift + wheel across)
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!wheelZooms(e)) return;
      e.preventDefault();
      countUse('timeline.key.zoom+wheel');
      zoomTo(Math.max(1, Math.min(60, zoom * (e.deltaY > 0 ? 1 / 1.25 : 1.25))));
    };
    // (차트 조작 대조표 '설비 타임라인' 빠짐 → 됨 · 검토 S7-152a §1-2: a drag moves the time across (past 4 px — a click stays a click,
    //  the click that ends a drag picks nothing) · Home = the whole time again)
    // (the drag kept in a ref — this effect runs again on every render, a hover's among them)
    const down = (e: PointerEvent) => { if (e.button !== 0) return; dragRef.current = { x: e.clientX, left: el.scrollLeft, moved: false }; el.focus({ preventScroll: true }); };
    const move = (e: PointerEvent) => { const drag = dragRef.current; if (!drag) return; const dx = e.clientX - drag.x; if (!drag.moved && Math.abs(dx) < 4) return; drag.moved = true; el.scrollLeft = drag.left - dx; };
    const up = () => { const drag = dragRef.current; if (drag?.moved) { countUse('timeline.drag'); const stop = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); }; el.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => el.removeEventListener('click', stop, { capture: true }), 0); } dragRef.current = null; };
    const key = (e: KeyboardEvent) => { if (e.key !== 'Home') return; e.preventDefault(); countUse('timeline.key.home'); setZoom(1); el.scrollLeft = 0; };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); el.addEventListener('keydown', key);
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); el.removeEventListener('keydown', key); };
  });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || centre.current == null) return;
    el.scrollLeft = Math.max(0, xOf(centre.current) - (el.clientWidth - LABEL_W - DIST_W) / 2);
    centre.current = null;
  }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemOf = (p: Picked): PickItem => ({ equip: p.equip, product: p.roll.product, roll: p.roll.roll_id });
  const winKey = (e: string, r: TimelineRoll) => `${e}|${r.product}|${r.roll_id}`; // (7단계 차례 3: a window's pick — the roll's target id)
  const isPicked = (e: string, r: TimelineRoll) => (scope?.picked ? scope.picked.has(winKey(e, r)) : items.some((x) => same(x, itemOf({ equip: e, roll: r }))));
  const toggle = (p: Picked) => {
    const it = itemOf(p);
    if (ds && !items.some((x) => same(x, it))) saveTarget({ dataset: ds, equip: it.equip, product: it.product, roll: it.roll, uid: null }); // S3
    setItems(items.some((x) => same(x, it)) ? items.filter((x) => !same(x, it)) : [...items, it]);
  };
  const rollOf = useMemo(() => {
    const m = new Map<string, TimelineRoll>();
    tl?.equipments.forEach((e) => e.rolls.forEach((r) => m.set(`${e.equip_id}~${r.product}~${r.roll_id}`, r)));
    return m;
  }, [tl]);
  const groups = useMemo(() => pickGroups(items).map((g) => ({ ...g, rolls: g.rolls.map((id) => rollOf.get(`${g.equip}~${g.product}~${id}`))
    .filter((r): r is TimelineRoll => !!r) })), [items, rollOf]);
  const nPicked = groups.reduce((n, g) => n + g.rolls.length, 0);
  // E3: from a quality or cause index ③ opens with its quality analysis tab (품질 사슬; 마진·Grade in 묶음 5)
  const openRoll = () => { const to = rollHref(items); if (to) nav(QUALITY.has(metric) || metric === 'main_factor' || metric === 'first_drop' ? `${to}&tab=${ROLL_QUALITY_TAB}` : to); };

  // the time axis: days always; then the finest step of 10 min … 12 h whose labels are ≥ 48 px apart
  const axis = useMemo(() => (view ? timeTicks(view.t0, view.t1, width) : { days: [] as number[], hours: [] as number[] }), [view, width]); // (rows.timeTicks — the 관리도's too)

  const [i0, i1] = windowRows(vp.top, Math.max(0, vp.h - AXIS_H), rowH, rows.length);
  // S2: the scroll position kept while away, restored once the rows are drawn
  const restored = useRef(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (restored.current || !el || !view || !rows.length) return;
    restored.current = true;
    const s = loadScroll('timeline', ds);
    if (s) { el.scrollTop = s.top ?? 0; el.scrollLeft = s.left ?? 0; setVp((v) => ({ ...v, top: el.scrollTop, left: el.scrollLeft })); }
  }, [view, rows.length, ds]);
  useEffect(() => { if (restored.current) saveScroll('timeline', ds, { top: vp.top, left: vp.left }); }, [vp.top, vp.left, ds]);
  // zoomed out (a bar under 2 px on average) the rolls keep their roll colour: no bar marks are asked for
  const fine = useMemo(() => {
    if (!base || !view) return false;
    const per = base.equipments.flatMap((e) => e.rolls.filter((r) => r.n_bars > 0 && r.start && r.end)
      .map((r) => (ms(r.end) - ms(r.start)) / r.n_bars)).sort((a, b) => a - b);
    const mid = per.length ? per[Math.floor(per.length / 2)] : 0;
    return (mid * width) / (view.t1 - view.t0) >= MARK_MIN_PX;
  }, [base, view, width]);
  const marksRef = useRef(marks);
  marksRef.current = marks;
  const inView = useRef<string[]>([]);
  inView.current = rows.slice(i0, i1).flatMap((r) => (r.kind === 'equip' ? [r.equip] : []));
  const order = useRef<string[]>([]);
  order.current = rows.flatMap((r) => (r.kind === 'equip' ? [r.equip] : []));
  useEffect(() => {
    if (!base || !fine) return;
    let alive = true;
    const have = new Set<string>(marksRef.current.keys());
    // the answers are put on screen together every MARK_FLUSH_MS (one render of 155 rows per answer kept the
    // browser from painting until all had come)
    const pending: TimelineEquipment[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      if (!alive || !pending.length) return;
      const got = pending.splice(0);
      setMarks((m) => { const n = new Map(m); got.forEach((e) => n.set(e.equip_id, e)); return n; });
    };
    (async () => {
      for (;;) {
        const all = [...inView.current, ...order.current, ...base.equipments.map((e) => e.equip_id)];
        const next = [...new Set(all)].filter((e) => !have.has(e)).slice(0, MARK_CHUNK);
        if (!alive || !next.length) return;
        next.forEach((e) => have.add(e));
        const part = await api.timeline(metric, 'bar', next).catch(() => null);
        if (!alive || !part) return;
        pending.push(...part.equipments);
        if (!timer) timer = setTimeout(flush, MARK_FLUSH_MS);
      }
    })().finally(() => { if (alive) flush(); });
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [base, fine, metric]);
  const nMarked = marks.size, nAll = base?.equipments.length ?? 0;
  const fullH = rows.length * rowH;
  const onScroll = () => { const el = box.current; if (el) setVp((v) => ({ ...v, left: el.scrollLeft, top: el.scrollTop })); };
  const moveTo = (fx: number, fy: number) => {
    const el = box.current;
    if (!el) return;
    el.scrollLeft = Math.max(0, fx * svgW - (el.clientWidth - LABEL_W - DIST_W) / 2);
    el.scrollTop = Math.max(0, fy * fullH - (el.clientHeight - AXIS_H) / 2);
  };
  const toggleGroup = (m: string) => setCollapsed((s) => { const n = new Set(s); if (n.has(m)) n.delete(m); else n.add(m); scope?.folded?.set([...n]); return n; });

  const resetScreen = () => { forgetScreen('timeline', ds); setZoom(1); restored.current = true; box.current?.scrollTo(0, 0); setSp(new URLSearchParams(ds ? { dataset: ds } : {}), { replace: true }); };
  if (scope?.reset) scope.reset.current = resetScreen; // (S7-57e: a window's [처음 상태로] — its tool row)
  const crumbs = (
    <>
      <span className="muted">② 적층 설비 보기{tl?.site ? ` — 사이트 ${tl.site}` : ''}</span>
      <label htmlFor="tl-metric" className="small">색</label>
      <select id="tl-metric" className="select sm" value={metric} onChange={(e) => {
        storeKey('r2r.metric.tl', e.target.value);
        setParam('metric', e.target.value === QUALITY_DEFAULT ? null : e.target.value);
      }}>
        {TL_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map(([k, l]) => <option key={k} value={k} disabled={g.disabled}>{l}</option>)}
          </optgroup>
        ))}
      </select>
      <button type="button" className="btn sm" data-testid="reset-view" title="이 화면의 색·정렬·검색·확대·스크롤을 처음 상태로"
        onClick={resetScreen}>처음 상태로</button>
      <label htmlFor="tl-model" className="small">제품 모델</label>
      <select id="tl-model" className="select sm" value={model ?? ''} onChange={(e) => setParam('model', e.target.value || null)}>
        <option value="">전체</option>
        {(view?.models ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </>
  );

  if (!ds) return <Navigate to={withSticky('/data')} replace />;
  const hb = hover ? barAt(hover.p.roll, hover.t) : null;
  const showBar = hover && hb && (xOf(ms(hover.p.roll.end)) - xOf(ms(hover.p.roll.start))) / Math.max(1, hover.p.roll.bars.length) >= TICK_PX;
  return (
    <Shell crumbs={crumbs}>
      {!tl && <LoadState err={err} label="적층 설비 타임라인을 불러오는 중…" onRetry={retry} />}
      {tl && !view && <div className="panel empty">이 데이터셋에 시각이 있는 롤이 없습니다</div>}
      {tl && view && (
        <div className={`tl-page${inWindow ? ' one' : ''}`}>{/* (in a window: no side column — S7-33 §2 ③) */}
          <section className="panel tl-main" aria-label="적층 설비 타임라인">
            <div className="row">
              {!inWindow && <ViewSwitch />}{/* (차례 3: in a window the compare view is its own window) */}
              <span className="panel-title">설비별 롤 타임라인</span>
              <AnalysisBadges screen="timeline" className="chip" />
              <GradeLegend />
              {!inWindow && <GradeNotice />}{/* (S7-33 §2 ②: rc8's one-time notice — not in a window) */}
              {inWindow && leMetric && ( /* (S7-34 §2: what a roll's colour is — its C-or-worse share on the grade colours) */
                <span className="small row" style={{ gap: 4, alignItems: 'center' }} data-testid="tl-share-legend"
                  title={`롤의 색 = ${cut} 이하 bar 비율 — ${SHARE_STOPS.map(([v], i) => `${v} % ${'ABCDE'[i]}`).join(' · ')} 의 색 (사이는 섞음) · 막대에 올리면 그 롤의 비율`}>{cut} 이하 0 %
                  <svg width={96} height={12} aria-hidden data-testid="tl-share-ticks">{/* (S7-35 §2: the stops seen — a mark at 5 · 15 · 35 %) */}
                    <defs><linearGradient id="tl-share-g">{SHARE_STOPS.map(([v, n]) => <stop key={v} offset={v / 70} stopColor={pc(n, '#888888')} />)}</linearGradient></defs>
                    <rect x={0} y={1} width={96} height={9} fill="url(#tl-share-g)" />
                    {SHARE_STOPS.slice(1, -1).map(([v]) => <line key={v} x1={(v / 70) * 96} x2={(v / 70) * 96} y1={0} y2={12} stroke="var(--text-1, #111)" strokeWidth={1} />)}
                  </svg>70 %+</span>)}
              {fine && nMarked < nAll && <span className="chip small" data-testid="tl-progress">{inWindow ? `bar 표시 받는 중 · 설비 ${nMarked} / ${nAll}` : `설비 ${nMarked} / ${nAll}`}</span>}
              {inWindow && scope?.markPick && ( /* (걸음 3 · S7-37 §2: a phenomenon's marks — 끔 at first; ● = came out · k / n at the row's end) */
                <label className="small row" style={{ gap: 4, alignItems: 'center' }} title="고른 현상이 나온 롤에 ● · 줄 끝에 '나온 롤 / 볼 수 있던 롤' (읽는 중이면 '계산 a / b')">현상 표지
                  <select className="input sm" data-testid="tl-mark-pick" value={scope.markPick.value} onChange={(e) => scope.markPick!.set(e.target.value)}>
                    {scope.markPick.values.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                  </select>{scope.markOf && <span className="muted">● 나옴</span>}</label>)}
              {inWindow ? <span className="small muted" data-testid="tl-zoom-say">확대하면 bar 마다의 등급</span>/* (S7-35a §2-4: the stripes come in when a bar is 2 px or wider; rc8's 히트맵 (다음) not drawn — S7-35 §3) */
              : <span className="row" role="tablist" aria-label="보기" style={{ gap: 4 }}>
                <button type="button" className="btn sm primary" role="tab" aria-selected="true">롤 막대</button>
                <button type="button" className="btn sm" role="tab" aria-selected="false" disabled title="다음 버전">히트맵 (다음)</button>
              </span>}
              <span className="row" style={{ marginLeft: 'auto', gap: 4 }}>
                <button type="button" className="btn sm" onClick={() => zoomTo(Math.max(1, zoom / 1.5))} disabled={zoom <= 1} aria-label="축소">−</button>
                <button type="button" className="btn sm" onClick={() => zoomTo(Math.min(60, zoom * 1.5))} aria-label="확대">+</button>
                <button type="button" className="btn sm" onClick={() => zoomTo(1)}>맞춤</button>
                <span className="small muted" data-testid="tl-hint">휠 = 위아래 · {keyName()}+휠 = 확대 · Shift+휠 = 가로</span>
              </span>
            </div>
            <div className="row tl-tools">
              <input className="select sm" style={{ width: 180 }} aria-label="설비 검색" placeholder="설비·제품 모델 검색" value={q}
                onChange={(e) => setParam('q', e.target.value)} />
              <label htmlFor="tl-sort" className="small">정렬</label>
              <select id="tl-sort" className="select sm" value={sort} onChange={(e) => setParam('sort', e.target.value === cutSort ? null : e.target.value)}>
                {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <span className="seg" role="group" aria-label="등급 기준" data-testid="cut-mode" title="정렬 · 설비 열 · 색 지수 '○ 이하 bar 비율' · ③ 롤 요약이 따름">
                {(['B', 'C'] as Cut[]).map((c) => (
                  <button key={c} type="button" className={cut === c ? 'on' : ''} onClick={() => { saveCut(c); setParam('cut', c === 'C' ? null : c); }}>{c}</button>
                ))}
              </span>
              {metric === 'final_grade' && (
                <span className="seg" role="group" aria-label="셀 표시" data-testid="cell-mode">
                  {([['final', '최종 등급'], ['band', '층 등급 띠']] as const).map(([k, l]) => (
                    <button key={k} type="button" className={cell === k ? 'on' : ''} onClick={() => { saveCell(k); setParam('cell', k === 'final' ? null : k); }}>{l}</button>
                  ))}
                </span>
              )}
              <label className="small row" style={{ gap: 4 }}>
                <input type="checkbox" checked={group} onChange={(e) => setParam('group', e.target.checked ? 'model' : null)} /> 제품 모델별 묶기
              </label>
              <span className="row" role="group" aria-label="행 높이" style={{ gap: 2 }}>
                {(['dense', 'normal'] as Density[]).map((d) => (
                  <button key={d} type="button" className={`btn sm${density === d ? ' primary' : ''}`} aria-pressed={density === d}
                    onClick={() => setParam('h', d === 'normal' ? null : d)}>{d === 'dense' ? '촘촘' : '보통'}</button>
                ))}
              </span>
              <span className="small muted" data-testid="tl-count">설비 {nEquips}{nEquips !== tl.equipments.length ? ` / ${tl.equipments.length}` : ''}대{loading ? ' · 갱신 중…' : ''}</span>
              <span style={{ marginLeft: 'auto' }} />
              <Minimap rows={rows} t0={view.t0} t1={view.t1} onMove={moveTo}
                view={{ left: vp.left, top: vp.top, width: Math.max(1, vp.w - LABEL_W - DIST_W), height: Math.max(1, vp.h - AXIS_H), fullW: svgW, fullH: Math.max(1, fullH) }} />
            </div>
            <div className="tl-scroll" ref={box} tabIndex={-1} onScroll={onScroll} data-testid="timeline" data-zoom={zoom} role="img" aria-label="설비 × 시간 롤 막대">
              <div className="tl-axis" style={{ width: LABEL_W + DIST_W + svgW, height: AXIS_H }}>
                <div className="tl-corner" style={{ width: LABEL_W + DIST_W }}>설비 <span className="muted small">· 등급 분포</span></div>
                <svg width={svgW} height={AXIS_H} style={{ position: 'absolute', left: LABEL_W + DIST_W, top: 0 }}>
                  {axis.days.map((t) => (
                    <g key={t}>
                      <line x1={xOf(t)} x2={xOf(t)} y1={0} y2={AXIS_H} stroke="var(--border)" />
                      <text x={xOf(t) + 3} y={12} fontSize={11} fontWeight={600} fill="var(--text)">{hhmm(t).slice(0, 5)}</text>
                    </g>
                  ))}
                  {axis.hours.map((t) => (
                    <g key={t}>
                      <line x1={xOf(t)} x2={xOf(t)} y1={AXIS_H - 6} y2={AXIS_H} stroke="var(--border)" />
                      <text x={xOf(t) + 2} y={AXIS_H - 3} fontSize={10} fill="var(--muted)">{hhmm(t).slice(6)}</text>
                    </g>
                  ))}
                </svg>
              </div>
              <div className="tl-body" style={{ width: LABEL_W + DIST_W + svgW, height: fullH }}>
                <svg width={svgW} height={fullH} style={{ position: 'absolute', left: LABEL_W + DIST_W, top: 0 }} aria-hidden>
                  <defs>{/* bar gaps: pale hatching (never a colour of the scale) */}
                    <pattern id="tl-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                      <rect width="5" height="5" fill="var(--panel)" /><line x1="0" y1="0" x2="0" y2="5" stroke="var(--muted)" strokeWidth="1" />
                    </pattern>
                  </defs>
                  {axis.days.map((t) => <line key={t} x1={xOf(t)} x2={xOf(t)} y1={0} y2={fullH} stroke="var(--border)" />)}
                </svg>
                {rows.slice(i0, i1).map((row, k) => {
                  const i = i0 + k;
                  if (row.kind === 'group') {
                    return (
                      <div key={`g${row.model}`} className="tl-row tl-grouprow" style={{ top: i * rowH, height: rowH }}>
                        <button type="button" className="tl-label tl-grouphead" style={{ width: LABEL_W + DIST_W }} aria-expanded={!row.collapsed}
                          onClick={() => toggleGroup(row.model)} data-testid="tl-group">
                          {row.collapsed ? '▸' : '▾'} {row.model} <span className="muted">({row.n})</span>
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div key={row.equip} className="tl-row" style={{ top: i * rowH, height: rowH }} data-testid="tl-row" data-equip={row.equip}>
                      <div className="tl-label" style={{ width: LABEL_W + DIST_W, fontSize: density === 'dense' ? 11 : 12 }} title={row.model ?? ''}>
                        <span className="tl-name">{row.equip}</span>
                        <GradeDistBar dist={row.dist} width={52} height={density === 'dense' ? 6 : 8} cut={cut} />
                      </div>
                      <svg width={svgW} height={rowH} style={{ position: 'absolute', left: LABEL_W + DIST_W, top: 0 }}>
                        <line x1={0} x2={svgW} y1={rowH - 0.5} y2={rowH - 0.5} stroke="var(--border)" strokeDasharray="2 3" />
                        {row.rolls.map((r, k) => (  // (a roll name can repeat within an equipment's row: one per model)
                          <RollBar key={`${k}:${r.roll_id}`} roll={r} equip={row.equip} xOf={xOf} h={rowH} fill={metric === 'main_factor' ? CAUSE_COLORS[r.main_group ?? 'none'] : (inWindow && leMetric && shareColor(pLe(r.grade_dist, cut) == null ? null : 100 * pLe(r.grade_dist, cut)!, (n) => pc(n, '#888888'))) || colorOf(scale, leMetric ? (pLe(r.grade_dist, cut) == null ? null : 100 * pLe(r.grade_dist, cut)!) : r.mean)} picked={isPicked(row.equip, r)}
                            gradeStripes={metric === 'final_grade'} bands={metric === 'final_grade' && cell === 'band'}
                            onHover={(o, e) => {
                              const b = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                              setHover({ p: { equip: row.equip, roll: o }, x: e.clientX, y: e.clientY, t: tOf(e.clientX - b.left) });
                            }}
                            onLeave={() => setHover(null)} onPick={(o, e) => (scope?.onPick ? scope.onPick(winKey(row.equip, o), { ctrl: !!(e && (e.ctrlKey || e.metaKey)), shift: !!e?.shiftKey }) : toggle({ equip: row.equip, roll: o }))}
                            onMenu={scope?.onMenu ? (o, e) => { setHover(null); scope.onMenu!(winKey(row.equip, o), e.clientX, e.clientY); } : undefined} />
                        ))}
                        {scope?.records?.[row.equip]?.map((rec) => { // (차례 3 걸음 3 · S7-37 §2: the equipment's records — a line at its time · read only)
                          const x = xOf(ms(rec.at));
                          return Number.isFinite(x) && (
                            <g key={rec.id} data-testid="tl-record" data-kind={rec.kind}>
                              <line x1={x} x2={x} y1={0} y2={rowH} stroke="var(--text-2, #555)" strokeWidth={1.5} />
                              <line x1={x} x2={x} y1={0} y2={rowH} stroke="transparent" strokeWidth={7} style={{ cursor: 'help' }}><title>{`${rec.at.replace('T', ' ').slice(0, 16)} · ${RECORD_KIND[rec.kind] ?? rec.kind}${rec.memo ? ` — ${rec.memo}` : ''}`}</title></line>
                            </g>);
                        })}
                        {scope?.changes?.[row.equip] && (() => { const cp = scope.changes![row.equip], x = xOf(ms(cp.t0)); // (걸음 5: the 관리도's change point — a dashed line)
                          return Number.isFinite(x) && <line data-testid="tl-change" x1={x} x2={x} y1={0} y2={rowH} stroke="var(--accent, #1F5FBF)" strokeWidth={1.5} strokeDasharray="4 3" style={{ cursor: 'help' }}>
                            <title>{`바뀐 점 ${cp.t0.replace('T', ' ').slice(0, 16)} · C 이하 비율 ${fmt(cp.before, 1)} → ${fmt(cp.after, 1)} % (관리도)`}</title></line>; })()}
                        {scope?.markOf && row.rolls.map((r, k) => { // (차례 3 걸음 3: the phenomenon came out in this roll — a dot on its bar)
                          if (scope.markOf!(winKey(row.equip, r)) !== 'hit' || !r.start || !r.end) return null;
                          return <circle key={`m${k}`} data-testid="tl-mark" cx={(xOf(ms(r.start)) + xOf(ms(r.end))) / 2} cy={rowH / 2} r={Math.min(4, rowH / 4)}
                            fill="var(--text-1, #111)" stroke="var(--panel)" strokeWidth={2.5} pointerEvents="none" />; // (S7-38 §2: a wider ring of the paper — seen on a light stripe too)
                        })}
                        {scope?.rowMark && (() => { const w = scope.rowMark!(row.equip); const last = row.rolls.reduce((a, r) => (r.end ? Math.max(a, xOf(ms(r.end))) : a), 0);
                          return w && <text data-testid="tl-rowmark" x={last + 6} y={rowH / 2} dominantBaseline="middle" fontSize={11} fill={w.reading ? 'var(--muted)' : 'var(--text-1, #111)'}>{w.text}</text>; })()}
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>
            {hover && (
              <div className="tooltip" style={{ position: 'fixed', left: hover.x, top: hover.y, zIndex: 20 }} data-testid="tl-tip">
                <b>{hover.p.equip} · 롤 {hover.p.roll.roll_id.split('@')[0]}</b> ({hover.p.roll.product})<br />
                {hhmm(hover.p.roll.start)} ~ {hhmm(hover.p.roll.end)}<br />
                bar {hover.p.roll.n_bars}{hover.p.roll.n_ng ? ` · NG ${hover.p.roll.n_ng}` : ''} · bar {hover.p.roll.bar_from}–{hover.p.roll.bar_to}{hover.p.roll.layers ? ` · ${hover.p.roll.layers}층` : ''}<br />
                {showBar && hb && <>{hb.i}번째 bar {hhmm(hb.start)} ~ {hhmm(hb.end).slice(6)}{hb.restart ? ' · 재시작 있음' : ''}<br /></>}
                {metric === 'main_factor' ? `주 요인 (Main factor) ${hover.p.roll.main_group ? L(hover.p.roll.main_group) : '없음(등급 하락 bar 없음)'}`
                  : leMetric ? `${cut} 이하 bar 비율 ${fmt(100 * (pLe(hover.p.roll.grade_dist, cut) ?? NaN), 1)} %`
                  : quality ? `${metricLabel} ${fmt(hover.p.roll.mean, metric === 'score' ? 0 : 1)} ${tl.unit}`
                  : `롤 평균 ${metricLabel} ${fmt(hover.p.roll.mean, 2)} ${tl.unit}${tiltDir(metric, hover.p.roll.mean)}`}<br />
                {hover.p.roll.grade_dist && hover.p.roll.grade_dist.n > 0 && <>최종 등급 {(['A', 'B', 'C', 'D', 'E'] as const).map((g) => `${g} ${hover.p.roll.grade_dist!.counts[g]}`).join(' · ')}<br /></>}
                {showBar && hb && hover.p.roll.grades?.[hb.i - 1] !== undefined && <>이 bar 최종 등급 {hover.p.roll.grades[hb.i - 1] ?? '없음'}{hover.p.roll.grade_ng?.[hb.i - 1] ? ' (미완 — 그때까지의 등급, 분포 제외)' : ''}<br /></>}
                형상: {Object.entries(hover.p.roll.shape_counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${SHAPE_KO[k] ?? k} ${n}`).join(' · ') || '-'}<br />
                카메라 {hover.p.roll.layouts.join('/') || '-'}대{hover.p.roll.cam_off ? ` · OFF ${hover.p.roll.cam_off} bar` : ''}
                {hover.p.roll.head_cut ? ' · 앞 잘림' : ''}{hover.p.roll.in_progress ? ' · 진행 중' : ''}
                {hover.p.roll.gaps.length ? ` · 빈 시간 ${hover.p.roll.gaps.length}곳` : ''}
              </div>
            )}
            {(() => { // (S7-36 §3: in a window the long explanation goes into [?] — the line keeps its gist; the old frame as it was)
              const colour = metric === 'final_grade'
                ? `색 = bar 마다 ${cell === 'band' ? '층 등급 띠(등급이 바뀐 지점부터 다음 등급 색)' : '최종 등급'}(줄무늬, 옅은 칸 = 미완 bar — 분포 제외) — 축소해 bar 가 2 px 보다 좁으면 롤의 ${cut} 이하 bar 비율 색`
                : quality ? `색 = ${metricLabel} (0 → 100 ${tl.unit})`
                : metric === 'main_factor' ? `색 = 롤의 B 이하 bar 에서 가장 많은 주 요인 갈래 — ${['group_trend', 'group_jitter', 'group_datum'].map((g) => L(g)).join(' · ')} · 회색 = 없음`
                : /_(MD|CD)$/.test(metric) ? `색 = ${metricLabel} (발산: + ${metric.endsWith('MD') ? 'MD' : 'CD'} 방향 · − 반대 방향, ${tl.unit})`
                : `색 = 롤 평균 ${metric} (0 → ${lim ? `주의 ${lim.caution} · 경고 ${lim.warning}` : ''} ${tl.unit})`;
              const full = `막대 = 롤(첫 bar 시작 ~ 마지막 bar 끝) · ${colour} · ◁ 점선 = 앞 잘림 · ▷ 점선 = 진행 중 · 옅은 빗금 = bar 사이 빈 시간(15분 초과) · ▲ = 재시작 · 확대하면 bar 경계 눈금 · 시간 = 사이트 현지 시각 · 로드되지 않은 기간은 비어 있음 (① 에서 로드)`;
              return inWindow
                ? <div className="small muted" data-testid="tl-legend" data-folded="1">막대 = 롤 · 점선 = 앞 잘림 / 진행 중 · 빗금 = 빈 시간 · ▲ = 재시작 <span style={{ cursor: 'help' }} title={full} data-testid="tl-legend-help">[?]</span></div>
                : <div className="small muted" data-testid="tl-legend">{full}</div>;
            })()}
          </section>
          {!inWindow && ( /* (7단계 차례 3 · S7-33 §2 ③: rc8's side panel — in a window the picks are the window's and its menu leads on) */
          <aside className="panel tl-side" aria-label="선택한 롤">
            <span className="panel-title">선택한 롤 {nPicked ? `(${nPicked})` : ''}</span>
            {!nPicked && <div className="small muted">막대를 눌러 롤을 고르세요 (여러 개) — 사이드바 "롤 보기"도 이 롤들을 엽니다</div>}
            {groups.map((g) => (
              <div key={`${g.equip}~${g.product}`} className="tl-group">
                <div className="small"><b>{g.equip}</b> · {g.product}</div>
                {g.rolls.map((r) => (
                  <div key={r.roll_id} className="row small" style={{ gap: 6 }}>
                    <span>롤 {r.roll_id.split('@')[0]} · {hhmm(r.start)} · bar {r.n_bars}</span>
                    <button type="button" className="btn sm" aria-label="선택 해제" onClick={() => toggle({ equip: g.equip, roll: r })}>✕</button>
                  </div>
                ))}
              </div>
            ))}
            {nPicked > 0 && <button type="button" className="btn sm primary" onClick={openRoll} data-testid="tl-open">{`③ 롤 보기 · ${QUALITY.has(metric) || metric === 'main_factor' || metric === 'first_drop' ? '마진·Grade' : 'FP 연속 차트'} 로 비교 (${nPicked})`}</button>}{/* (RC8 F · I1: the tab it opens, said) */}
            {groups.length > 1 && <div className="small muted">설비·제품 모델이 다른 롤은 ③ 에서 설비·제품 모델별 구간으로 나뉩니다 (레버 암이 다를 수 있음)</div>}
            {nPicked > 0 && <button type="button" className="btn sm" onClick={() => setItems([])}>선택 비우기</button>}
          </aside>)}
        </div>
      )}
    </Shell>
  );
}
