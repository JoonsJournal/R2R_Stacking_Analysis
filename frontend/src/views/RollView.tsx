// ③ 롤 보기 — roll matrix (wire_02_roll). Rows = (estimated) rolls of one equipment × product,
// columns = position in the roll with bar 1 on the right. Settings live in the URL (shareable).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { visit } from '../lib/recent';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { api, clearCache, type ColMode, type RollMatrix, type RollsUpdate, useDatasetId } from '../api';
import { LoadState } from '../components/LoadState';
import { ConfirmDialog } from '../components/Notice';
import { Shell } from '../components/Shell';
import { useAsync } from '../hooks';
import { barHref } from '../lib/format';
import { rememberScreen, useAppNav } from '../lib/nav';
import { clearNotice, followOn, type FollowNotice, forgetScreen, loadScroll, saveScreen, saveScroll, saveTarget, setFollow, takeNotice } from '../lib/viewState';
import { decodePick, type PickGroup, pickGroups, rollHref } from '../lib/pick';
import { limitsFor, scaleFor } from '../lib/matrixColor';
import { AnalysisBadges, RangeSelect } from '../components/AnalysisBar';
import { useAnalysisSync } from '../lib/analysisSettings';
import { useSessionState } from '../lib/viewState';
import { useUI } from '../store';
import { CellLegend, Legend, RollCompare, RollStats, RollSummary } from './roll/Cards';
import LayerHeatmaps from './roll/LayerHeatmaps';
import { PooledPanel } from './roll/LayerPanels';
import { enabledKeys, type MetricGroup, MX_QUALITY, pickMetric, QUALITY_DEFAULT } from '../lib/qualityMetrics';
import { store, stored } from '../lib/browserStore';
import { QualityChainTab } from './roll/QualityChain';
import { MarginGradeTab } from './roll/MarginGrade';
import { L, Lko, Ltip } from '../lib/labels';
import { GradeNotice } from '../components/GradeNotice';
import MatrixPanel, { type Selection } from './roll/MatrixPanel';
import { FLAG, POOLED_FOR } from './roll/matrixUtil';
import PeriodFilter from './roll/PeriodFilter';
import { PickSections } from './roll/PickSections';
import { RollFpRun } from './roll/RollFpRun';
import { RollDatum } from './roll/RollDatum';
import { RollTrend } from './roll/RollTrend';
import { DiagDrawer } from './roll/DiagPanel';
import { AxisControls } from '../components/BarAxisHead';
import { ChartWindow } from '../components/ChartWindow';
import { openFprunDetached, setFprunPlace, startFprunSync } from '../lib/fprunWindow';
import { GapInput, OverridePanel, ProgressOverlay, RollBadge } from './roll/RollControl';
import { demoMatrix } from './roll/demo';
import { pickCell, saveCell } from '../lib/qualityCut';
import { CHART_KINDS, CHART_TITLE, type ChartKind, openChartDetached, setChartPlace } from '../lib/chartWindow';
import { choose, getSelection, lookedAt, subscribeSelection } from '../lib/link';
import { useOfferMany } from '../shell/commandBus';
import { useShellMode } from '../lib/shellMode';
import { showPlace } from '../shell/flash';
import { windowMenu } from '../shell/menus';
import { RollFoldBar } from '../shell/RollFoldBar';
import { openAnimation } from '../lib/animLink';

const SHAPE_METRICS: [string, string][] = [
  ['Tilt', 'Tilt 크기 |g| (µm/100층)'], ['Shape', '형상 유형 (범주)'], ['Tilt_MD', '경사 MD 성분 (Tilt MD) ±'], ['Tilt_CD', '경사 CD 성분 (Tilt CD) ±'],
  ['Bow', 'Bow'], ['Scale', 'Scale-profile (호리병−/배럴+)'], ['Twist', 'Twist 크기'], ['Zigzag', 'Zigzag 드리프트'],
  ['Overlap', 'Overlap'], ['BSI', 'BSI'],
  ['Periodicity', 'Periodicity'], ['Envelope', 'Envelope'], ['Placement', '배치 B (R1 기준)'],
];
const MX_GROUPS: MetricGroup[] = [
  { label: '품질', items: MX_QUALITY }, { label: '원인', items: [['main_factor', '주 요인 (Main factor) — 갈래 범주색']] },
  { label: '형상', items: SHAPE_METRICS },
];
const MX_KEYS = enabledKeys(MX_GROUPS);
// L1 analysis panel tabs in the order of the plan (the FP run chart first and the default; the Datum trend … later)
type LowerTab = 'fprun' | 'trend' | 'datum' | 'layers' | 'chain' | 'margin' | 'pooled';
const SIDE_TABS: [string, string][] = [['fprun', 'FP 연속 차트'], ['trend', '롤 경향'], ['datum', 'Datum 추세'], ['layers', '층 히트맵'], ['chain', '품질 사슬']]; // RC6 7-3 나란히
const LOWER_TABS: [LowerTab, string][] = [['fprun', 'FP 연속 차트'], ['trend', '롤 경향'], ['datum', 'Datum 추세'], ['layers', '층 히트맵'], ['chain', '품질 사슬'], ['margin', '마진·Grade'], ['pooled', '풀링 추세']];
const COLS: [ColMode, string][] = [
  ['bar', 'bar 순번 (bar 1 왼쪽 정렬)'], ['cum', '누적 층수 = 웹 사용량 (셀 폭 ∝ 층수)'], ['norm', '롤 길이 정규화 (0–100%)'],
];

export default function RollView() {
  const eq = useParams().eq ?? '';
  const [sp, setSp] = useSearchParams();
  const nav = useAppNav();
  const loc = useLocation();
  const ds = useDatasetId();
  const notify = useUI((s) => s.notify);
  const metric = pickMetric(sp.get('metric'), 'r2r.metric.mx', MX_KEYS); // PLAN H5: final grade unless chosen
  const cellMode = pickCell(sp.get('cell')); // H13: the same key as ②, remembered in this browser
  const col = (sp.get('col') as ColMode) ?? 'bar';
  const sort = sp.get('sort') === 'mean' ? 'mean' : 'time';
  const from = sp.get('from');
  const to = sp.get('to');
  const only = sp.get('only'); // rolls picked in ② (same equipment · model): only these rows
  const demo = import.meta.env.DEV ? sp.get('demo') : null;
  // every setting of this screen is in the URL: a reload or a copied link shows the same view
  // the analysis settings shared with ② ④ (lib/analysisSettings): colour range, parity view
  const range = useUI((s) => s.rangeMode);
  const parity = useUI((s) => s.parity);
  useAnalysisSync({ range, parity });
  const dim = sp.get('dim') !== '0';
  const selected = useMemo(() => (sp.get('rolls') ? sp.get('rolls')!.split(',').filter(Boolean) : []), [sp]);
  useEffect(() => {  // S4: the equipment · rolls looked at (not the tab or the selected bar)
    if (!eq) return;
    const q = new URLSearchParams(); if (sp.get('product')) q.set('product', sp.get('product')!); if (selected.length) q.set('rolls', selected.join(','));
    visit('roll', `③ ${eq}${selected.length ? ` · 롤 ${selected.length}개` : ''}`, `/roll/${encodeURIComponent(eq)}${q.size ? `?${q}` : ''}`);
  }, [eq, selected.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  // L1 analysis panel: the tab in the URL, else the last one seen in this browser, else the first (층 히트맵)
  const [stack, setStack] = useSessionState<string[]>('roll', 'side.stack', []); // RC6 7-3 나란히 보기
  // v0.7.0 G4 (V070_06 3장): the window layouts of the new frame on this stack — 위아래 (= 나란히, rc6) · 좌우 · 2 × 2 · 1 + 3
  const [layout, setLayout] = useSessionState<'tb' | 'lr' | 'g22' | 'l13'>('roll', 'side.layout', 'tb');
  const [activePane, setActivePane] = useState<string | null>(null);
  const newFrame = useShellMode() === 'new';
  // RC8 F · rc6 #12: a piece of evidence opens its tab beside the one looked at (나란히) — the FP run chart does not
  // disappear under the person's eyes; a tab that cannot stand beside (마진 · 풀링) is switched to as before
  // RC8 F · rc6 #26: what the evidence opened says so — "진단의 근거에서 옴 — [돌아가기]" (back to the stack · tab before)
  const [fromEv, setFromEv] = useState<{ k: string; stack: string[]; tab: string } | null>(null);
  const openEvidence = (k: string, row?: string) => {
    const cur = sp.get('tab') ?? 'fprun', can = (x: string) => SIDE_TABS.some(([t]) => t === x);
    setFromEv({ k, stack, tab: cur });
    const hm: Record<string, string | null> = k === 'layers' && (row === 'mode' || row === 'cam') ? { hm_c: row, hm_m: null } : {};
    if (k !== cur && can(k) && can(cur)) {
      const base = stack.length >= 2 ? stack : [cur];
      setStack(base.includes(k) ? base : [...(base.length >= 3 ? base.slice(0, 2) : base), k]);
      if (Object.keys(hm).length) setParam(hm);
      return;
    }
    store('roll.tab', k); setParam({ tab: k === 'fprun' ? null : k, ...hm });
  };
  const tab: LowerTab = LOWER_TABS.some(([k]) => k === sp.get('tab')) ? (sp.get('tab') as LowerTab)
    : (LOWER_TABS.some(([k]) => k === stored('roll.tab')) ? stored('roll.tab') as LowerTab : 'fprun');
  const causeOverlay = sp.get('overlay') !== '0'; // H8 원인 겹치기 (on by default)
  const [mxH, setMxH] = useState(() => Number(stored('mxMaxH')) || 480); // L1: the divider (this browser)
  const [sumOpen, setSumOpen] = useState(() => window.innerWidth >= 1400); // L1: the summary column folded under 1400 px
  const mxSec = useRef<HTMLElement>(null);
  const [mxSecH, setMxSecH] = useState(400); // the summary column scrolls within the matrix panel's height
  useEffect(() => {
    const el = mxSec.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMxSecH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const [bumps, setRev] = useState(0);
  const rev = bumps + useUI((s) => s.dsVersion); // reload button or a merge into this dataset → refetch
  const [ask, setAsk] = useState<{ body: RollsUpdate; label: string } | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [busy, setBusy] = useState<{ label: string; done: Record<string, number> | null } | null>(null);
  const [, setSel] = useState<Selection | null>(null);
  useEffect(() => { rememberScreen('roll', ds, loc.pathname + loc.search); saveScreen('roll', ds, loc.pathname + loc.search); }, [ds, loc.pathname, loc.search]);
  // S3: came back following the bar seen on ④ to another equipment — say so, with the way back (8 s, then faded)
  const [notice, setNoticeState] = useState<FollowNotice | null>(() => takeNotice());
  const [noticeFaded, setNoticeFaded] = useState(false);
  useEffect(() => { clearNotice(); }, []);
  useEffect(() => { if (!notice) return; setNoticeFaded(false); const t = setTimeout(() => setNoticeFaded(true), 8000); return () => clearTimeout(t); }, [notice]);
  const [follow, setFollowState] = useState(followOn);
  const selUid = sp.get('sel'); // S3: the bar seen on ④ (outlined in the matrix)
  const [fpFocus, setFpFocus] = useState<{ uid: string; nonce: number } | null>(null); // D-2: Datum 추세 → the run chart at 1~20층
  // S2: the page scroll kept while away (per equipment · model), restored once the matrix is drawn
  const scrollKey = `${eq}~${sp.get('product') ?? ''}`;
  const scrolled = useRef<string | null>(null);

  const [eqs, eqsErr, , eqsRetry] = useAsync(() => api.equipments(), [rev]);
  const eqInfo = eqs?.find((e) => e.equip_id === eq);
  const product = sp.get('product') ?? eqInfo?.products[0]?.product ?? null;
  const ready = eqs != null || !!demo;
  // ◀ ▶ walk the equipments in ②'s order (its search · sort), else by name
  const equipOrder = useUI((s) => s.equipOrder);
  const eqList = useMemo(() => {
    const all = (eqs ?? []).map((e) => e.equip_id);
    const fromTl = equipOrder && equipOrder.dataset === ds ? equipOrder.list.filter((x) => all.includes(x)) : [];
    return fromTl.length ? fromTl : [...all].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  }, [eqs, equipOrder, ds]);
  const pos = eqList.indexOf(eq);
  const goEq = (e: string) => {  // another equipment: keep the display settings and the period, drop this one's model · rolls
    const next = new URLSearchParams(sp);
    ['product', 'rolls', 'only', 'pick'].forEach((k) => next.delete(k));
    const q = next.toString();
    nav(`/roll/${encodeURIComponent(e)}${q ? `?${q}` : ''}`);
  };
  // rolls picked in ② on several equipments · models: a section each
  const groups = useMemo(() => pickGroups(decodePick(sp.get('pick'))), [sp]);
  const multi = groups.length > 1;
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  const lowerGroup = groups.find((g) => `${g.equip}~${g.product}` === openKeys[0]) ?? groups[0] ?? null; // PickSections' keys
  const openOne = (g: PickGroup) => { const to = rollHref([...g.rolls.map((roll) => ({ equip: g.equip, product: g.product, roll }))]); if (to) nav(to); };
  const [res, err, , retry] = useAsync<RollMatrix>(
    () => (demo ? Promise.resolve(demoMatrix(demo, col))
      : ready ? api.matrix(eq, { product, metric, col_mode: col, from, to, only }) : new Promise<never>(() => {})),
    [eq, product, metric, col, from, to, only, ready, rev, demo]);
  const [barList, barErr, , barRetry] = useAsync(() => (ready && !demo ? api.bars(eq, product) : new Promise<never>(() => {})), [eq, product, ready, rev, demo]);
  // keep the last matrix on screen while the next one loads (no flicker on filter / metric changes)
  const [m, setM] = useState<RollMatrix | null>(null);
  useEffect(() => { if (res) setM(res); }, [res]);
  useEffect(() => { setEditMode(false); }, [eq, product]);
  // RC7 묶음 7 B28: a roll correction (split · merge — this screen's or someone else's) renames the rolls after it; the
  // chosen rolls follow their bars (by name, the last roll fell out of the view after a split)
  const selBars = useRef<string[]>([]), selVer = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!m || demo) return;
    const v = m.rolls_version;
    if (selVer.current !== undefined && v !== selVer.current && selBars.current.length && selected.length) {
      const keep = new Set(selBars.current);
      const ids = [...new Set(m.cells.uid.map((u, i) => (keep.has(u) ? m.rows[m.cells.row[i]]?.roll_id : null)).filter((x): x is string => !!x))];
      if (ids.length && ids.join(',') !== selected.join(',')) setParam({ rolls: ids.join(',') });
    }
    selVer.current = v;
    const sel = new Set(selected);
    selBars.current = m.cells.uid.filter((_, i) => sel.has(m.rows[m.cells.row[i]]?.roll_id));
  }, [m, selected.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  // roll corrections are shared: say so when someone else changed them since this screen last saw them
  const seenVersion = useRef<string | null | undefined>(undefined);
  const mine = useRef<string | null>(null);
  useEffect(() => {
    if (!res || demo) return;
    const v = res.rolls_version;
    if (seenVersion.current !== undefined && v !== seenVersion.current && v !== mine.current) {
      notify(`다른 사용자가 롤 보정을 바꿨습니다${res.rolls_by ? ` (${res.rolls_by}` : ' ('}${v ? `, ${v.slice(0, 19).replace('T', ' ')})` : ')'} — 지금 화면에 반영되었습니다`);
    }
    seenVersion.current = v;
  }, [res, demo, notify]);
  // no prefetch of the other column modes (PLAN P6: only what is shown is requested)

  const setParam = (kv: Record<string, string | null>) => {
    const next = new URLSearchParams(sp);
    Object.entries(kv).forEach(([k, v]) => (v == null ? next.delete(k) : next.set(k, v)));
    setSp(next, { replace: true });
  };

  // RC7 2-1: a bar chosen in a tab is the one selection (the other tabs, ④, the animation, the separate windows follow);
  // a choice made anywhere for this equipment's bar becomes the outlined bar here (`sel` — each tab draws it)
  const pickBar = (u: string) => { setParam({ sel: u }); choose({ uid: u }); };
  // (the latest setter: react-router's `prev` is the address of the render that made the setter — this subscription lives
  // across renders, and an old one put back `tab=margin` after a tab click — RC7 묶음 7 B8)
  const setSpNow = useRef(setSp);
  setSpNow.current = setSp;
  useEffect(() => subscribeSelection(() => {
    const u = getSelection().uid;
    if (!u || !u.startsWith(`${eq}|`)) return;
    setSpNow.current((prev) => { if (prev.get('sel') === u) return prev; const next = new URLSearchParams(prev); next.set('sel', u); return next; }, { replace: true });
  }), [eq]);
  // RC8 묶음 A (U-8): the chosen rolls are the one set looked at — written when they change here, taken when another
  // screen (⑤) or window changes them for this equipment · model; a ③ opened without rolls takes the set
  const rollsKey = selected.join(',');
  const notHere = useMemo(() => (m ? selected.filter((r) => !m.rows.some((x) => x.roll_id === r)) : []), [m, selected]);
  // RC7 I8 (RC8 묶음 A): a bar chosen elsewhere (④, another window) whose roll is not in the set — said, with [그 롤 더하기]
  const outRoll = useMemo(() => {
    if (!m || !selUid || !selected.length) return null;
    const i = m.cells.uid.indexOf(selUid);
    const r = i >= 0 ? m.rows[m.cells.row[i]]?.roll_id : null;
    return r && !selected.includes(r) ? { roll: r, label: selUid.split('|')[3] ?? selUid } : null;
  }, [m, selUid, selected]);
  useEffect(() => {
    if (!eq || !product) return;
    const s = getSelection();
    if (s.eq === eq && (s.product ?? null) === product && (s.rolls ?? []).join(',') === rollsKey) return;
    if (!rollsKey) {
      const l = lookedAt(ds);
      if (l && l.eq === eq && l.product === product && l.rolls.length) { setParam({ rolls: l.rolls.join(',') }); return; }
    }
    choose({ eq, product, rolls: selected });
  }, [eq, product, rollsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribeSelection(() => {
    const s = getSelection();
    if (!s.rolls || s.eq !== eq || (s.product ?? null) !== product) return;
    const r = s.rolls.join(',');
    // (the live address, not react-router's `prev`: a second update in the same tick got a stale prev and put back the
    // address without the `sel` the other subscription had just set)
    if ((new URLSearchParams(window.location.search).get('rolls') ?? '') === r) return;
    setSpNow.current((prev) => {
      const next = new URLSearchParams(prev);
      if (r) next.set('rolls', r); else next.delete('rolls');
      return next;
    }, { replace: true });
  }), [eq, product]);
  const scale = useMemo(() => (m ? scaleFor(m, range) : null), [m, range]);
  const lim = m ? limitsFor(m.metric) : null;
  const order = useMemo(() => {
    if (!m) return [];
    const idx = m.rows.map((_, i) => i);
    if (sort === 'time') return idx;
    const key = (i: number) => {
      const v = m.rows[i].mean;
      if (v == null) return -Infinity;
      return m.kind === 'diverging' ? Math.abs(v) : m.lower_is_worse ? -v : v;
    };
    return idx.sort((a, b) => key(b) - key(a));
  }, [m, sort]);

  // layer heatmap: selected rolls in production order (matrix rows are in time order), else the first shown roll
  const heatRolls = useMemo(() => {
    if (!m) return [];
    if (!selected.length) return m.rows.length ? [m.rows[0].roll_id] : [];
    const at = new Map(m.rows.map((r, i) => [r.roll_id, i]));
    return [...selected].sort((a, b) => (at.get(a) ?? 1e9) - (at.get(b) ?? 1e9) || a.localeCompare(b, undefined, { numeric: true }));
  }, [m, selected]);

  // RC5 2.6 the FP run chart's place; the separate window follows what ③ shows (and gives back a bar chosen there)
  const fprunPlace = useUI((s) => s.fprunPlace);
  const chartPlace = useUI((s) => s.chartPlace); // RC6 MULTIWINDOW 1 · 2-3
  const chartOf = (k: ChartKind) => (!product ? null
    : k === 'trend' ? <RollTrend eq={eq} product={product} rolls={heatRolls} selUid={selUid} onBar={pickBar} />
    : k === 'datum' ? <RollDatum eq={eq} product={product} rolls={heatRolls} selUid={selUid} onBar={pickBar}
      onToFp={(u) => { setFpFocus({ uid: u, nonce: Date.now() }); store('roll.tab', 'fprun'); setParam({ tab: null, sel: u }); }} />
    : k === 'layers'
      ? (heatRolls.length ? <LayerHeatmaps eq={eq} product={product} rolls={heatRolls} fallback={!selected.length} selUid={selUid} onBar={pickBar} /> : <div className="empty small">표시 중 롤이 없습니다</div>)
      : <QualityChainTab eq={eq} product={product} rolls={heatRolls} selUid={selUid} onBar={pickBar} />);
  const fprunPick = useUI((s) => s.fprunPick);
  useEffect(() => { useUI.getState().set({ fprunCtx: product ? { eq, product, rolls: heatRolls, sel: selUid, dataset: ds } : null }); }, [eq, product, heatRolls.join('|'), selUid, ds]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => startFprunSync('main'), []);
  // v0.7.0 G2: the ribbon's 롤 분석 buttons are these same controls (the tab strip, 나란히, ▶ 애니메이션, 진단, the matrix)
  const sideMenu = useRef<HTMLDetailsElement>(null);
  const diagOpen = useUI((s) => s.diagOpen);
  const tabsOff = demo || !product ? '제품 모델을 고른 뒤에 씁니다' : null;
  const tabOffer = (k: LowerTab) => ({ run: () => { store('roll.tab', k); setParam({ tab: k === 'fprun' ? null : k }); }, off: tabsOff, on: !tabsOff && tab === k });
  useOfferMany({
    'roll.fprun': tabOffer('fprun'), 'roll.trend': tabOffer('trend'), 'roll.datum': tabOffer('datum'), 'roll.layers': tabOffer('layers'),
    'roll.chain': tabOffer('chain'), 'roll.margin': tabOffer('margin'), 'roll.pooled': tabOffer('pooled'),
    // (new frame: the 나란히 menu is folded (J2) — the ribbon's 나란히 sets two windows side by side; old frame: the menu)
    'roll.side': { run: () => (newFrame ? applyLayout('lr') : showPlace(sideMenu.current)), off: tabsOff, on: stack.length >= 2 },
    'roll.anim': { run: () => { const c = useUI.getState().fprunCtx; if (c) openAnimation(c); }, off: product ? null : '제품 모델을 고른 뒤에 씁니다' },
    'roll.diag': { run: () => useUI.getState().set({ diagOpen: !useUI.getState().diagOpen }), on: diagOpen, off: product ? null : '제품 모델을 고른 뒤에 씁니다' },
    'roll.matrix': { run: () => showPlace(mxSec.current), off: lowerGroup ? '고른 롤 묶음 보기에서는 매트릭스가 없습니다' : null },
    'win.one': { run: () => applyLayout('one'), on: !tabsOff && stack.length < 2, off: tabsOff },
    'win.lr': { run: () => applyLayout('lr'), on: !tabsOff && stack.length >= 2 && layout === 'lr', off: tabsOff },
    'win.tb': { run: () => applyLayout('tb'), on: !tabsOff && stack.length >= 2 && layout === 'tb', off: tabsOff },
    'win.g22': { run: () => applyLayout('g22'), on: !tabsOff && stack.length >= 2 && layout === 'g22', off: tabsOff },
    'win.l13': { run: () => applyLayout('l13'), on: !tabsOff && stack.length >= 2 && layout === 'l13', off: tabsOff },
    'win.fit': { run: () => { setLayout(stack.length === 2 ? 'lr' : stack.length === 3 ? 'l13' : 'g22'); showWindows(); }, off: tabsOff ?? (stack.length < 2 ? '창이 하나입니다 — 맞출 배열이 없음' : null) },
  });
  /** a layout = the tab looked at first, then the chosen ones, then the next chart tabs, to its number of windows */
  function applyLayout(lay: 'one' | 'lr' | 'tb' | 'g22' | 'l13') {
    if (lay === 'one') { setStack([]); return; }
    const n = lay === 'g22' || lay === 'l13' ? 4 : 2;
    const all = SIDE_TABS.map(([k]) => k);
    const first = all.includes(tab) ? tab : stack[0] ?? 'fprun';
    setStack([first, ...stack.filter((k) => k !== first), ...all.filter((k) => k !== first && !stack.includes(k))].slice(0, n));
    setLayout(lay);
    showWindows();
  }
  /** R4-1: a layout chosen in the new frame brings its windows to the top of the screen — else the press seems to do nothing */
  function showWindows() {
    if (!newFrame) return;
    window.setTimeout(() => document.querySelector('[data-testid="side-stack"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  }
  useEffect(() => { if (fprunPick) setParam({ sel: fprunPick.uid }); }, [fprunPick?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  // a roll correction changes the shared dataset: confirm first (every viewer gets it)
  const rolls = (body: RollsUpdate, label: string) => setAsk({ body, label });
  const applyRolls = async ({ body, label }: { body: RollsUpdate; label: string }) => {
    setAsk(null);
    if (!ds) return;
    setBusy({ label, done: null });
    try {
      const r = await api.setRolls(ds, { ...body, base_version: m?.rolls_version ?? null });
      mine.current = r.version;
      if (r.overwrote) {
        notify(`다른 사용자의 롤 보정(${r.overwrote.by ?? '?'}, ${(r.overwrote.version ?? '').slice(0, 19).replace('T', ' ')})보다 나중에 저장되어 이 보정이 적용되었습니다`);
      }
      setBusy({ label, done: r.timings });
      clearCache();
      setRev((v) => v + 1);
      setTimeout(() => setBusy(null), 700);
    } catch (e) {
      setBusy(null);
      notify(`롤 보정 실패: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const onRowHeader = (r: number) => {
    if (!m) return;
    if (editMode) {
      if (r === 0) return;
      const c = m.cells;
      const first = c.row.map((rr, i) => [rr, i] as const).filter(([rr]) => rr === r).sort((a, b) => c.x0[a[1]] - c.x0[b[1]])[0];
      if (first) rolls({ merge_before: c.uid[first[1]] }, `${m.rows[r].roll_id} 을 ${m.rows[r - 1].roll_id} 와 병합`);
      return;
    }
    const rid = m.rows[r].roll_id;
    const next = selected.includes(rid) ? selected.filter((x) => x !== rid) : [...selected, rid].slice(-5);
    setParam({ rolls: next.length ? next.join(',') : null });
    if (ds && !selected.includes(rid)) saveTarget({ dataset: ds, equip: eq, product, roll: rid, uid: null }); // S3
  };
  const onCell = (i: number) => {
    if (!m || demo) return;
    if (editMode) {
      if (m.cells.flags[i] & FLAG.NG) return;
      rolls({ split_before: m.cells.uid[i] }, `${m.cells.label[i]} 에서 새 롤 시작`);
      return;
    }
    if (!(m.cells.flags[i] & FLAG.UNUSABLE)) nav(`${barHref(m.cells.uid[i])}?events=1`); // E3: ④ with the event band on (묶음 6)
  };

  useLayoutEffect(() => {
    const el = document.querySelector('main.main') as HTMLElement | null;
    if (!el || !m || scrolled.current === scrollKey) return;
    scrolled.current = scrollKey;
    const s = loadScroll('roll', ds);
    if (s && s[scrollKey] != null) el.scrollTop = s[scrollKey];
  }, [m, scrollKey, ds]);
  useEffect(() => {
    const el = document.querySelector('main.main') as HTMLElement | null;
    if (!el) return;
    const onScroll = () => { if (scrolled.current === scrollKey) saveScroll('roll', ds, { ...(loadScroll('roll', ds) ?? {}), [scrollKey]: el.scrollTop }); };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollKey, ds]);

  const crumbs = (
    <>
      <span className="row eq-nav" role="group" aria-label="설비 이동" style={{ gap: 4 }}>
        <button type="button" className="btn sm" disabled={pos <= 0} onClick={() => goEq(eqList[pos - 1])} data-testid="eq-prev"
          title={pos > 0 ? eqList[pos - 1] : '첫 설비'}>◀ 이전 설비</button>
        <label htmlFor="eq" className="sr-only">설비</label>
        <select id="eq" className="select" value={eq} onChange={(e) => goEq(e.target.value)}>
          {(eqList.length ? eqList : [eq]).map((e) => <option key={e}>{e}</option>)}
        </select>
        <button type="button" className="btn sm" disabled={pos < 0 || pos >= eqList.length - 1} onClick={() => goEq(eqList[pos + 1])} data-testid="eq-next"
          title={pos >= 0 && pos < eqList.length - 1 ? eqList[pos + 1] : '마지막 설비'}>다음 설비 ▶</button>
      </span>
      <label htmlFor="product">제품 모델</label>
      <select id="product" className="select" value={product ?? ''} onChange={(e) => setParam({ product: e.target.value, rolls: null, only: null })}>
        {(eqInfo?.products ?? []).map((p) => <option key={p.product} value={p.product}>{p.product} (bar {p.n_bars}{p.n_ng ? ` · NG ${p.n_ng}` : ''})</option>)}
      </select>
      {multi && <span className="chip accent" data-testid="pick-chip">② 에서 고른 롤 · 설비·제품 모델 {groups.length}개 <button type="button" className="btn sm" onClick={() => setParam({ pick: null })}>이 설비 전체 보기</button></span>}
      {only && <span className="chip accent" data-testid="only-rolls">② 에서 고른 롤 {only.split(',').length}개만 <button type="button" className="btn sm" onClick={() => setParam({ only: null })}>전체 보기</button></span>}

      {eqs && !eqInfo && <span className="chip warn" data-testid="no-equipment">{eqs.length ? `이 데이터셋에 설비 ${eq} 없음` : '활성 데이터셋 없음 · ① 에서 로드'}</span>}
      {eqInfo?.products.find((p) => p.product === product)?.nominal_default && <span className="badge muted" data-testid="roll-size-chip" title="이 제품 모델의 설계값 파일이 없어 pattern_nominal/default.json 을 씀 — 모든 지수는 µm 로 정확 (④ 와 같은 표시)">규격 미지정 — µm 만 표시</span>}
      <button type="button" className="btn sm" data-testid="reset-view" title="이 화면의 설정·선택·탭을 처음 상태로 (설비·제품 모델은 그대로)"
        onClick={() => { forgetScreen('roll', ds); nav(`/roll/${encodeURIComponent(eq)}${product ? `?product=${encodeURIComponent(product)}` : ''}`); }}>처음 상태로</button>
    </>
  );

  return (
    <Shell crumbs={crumbs} right={m && <RollBadge m={m} />}>
      {(outRoll || notHere.length > 0) && (  // (RC8 묶음 A: under the head — a chip there wrapped the head onto two lines)
        <div className="row small" style={{ gap: 8, margin: '0 0 6px', flexWrap: 'wrap' }} data-testid="look-notices">
      {outRoll && <span className="chip warn" data-testid="sel-out-of-set">고른 bar {outRoll.label} 의 롤 {outRoll.roll.split('@')[0]} 은 고른 롤 묶음에 없음{' '}
          <button type="button" className="btn sm" data-testid="sel-add-roll" onClick={() => setParam({ rolls: [...selected, outRoll.roll].join(',') })}>그 롤 더하기</button></span>}
        {notHere.length > 0 && <span className="chip warn" data-testid="rolls-not-here" title={notHere.join('\n')}>{/* (RC8 묶음 A: never left out unsaid) */}
          고른 롤 {selected.length}개 가운데 {notHere.length}개는 이 설비 · 제품 모델({product}) · 기간에 없어 뺌: {notHere.map((r) => r.split('@')[0]).join(', ')}</span>}
        </div>)}
      {notice && (
        <div className={`panel follow-notice${noticeFaded ? ' faded' : ''}`} role="status" data-testid="follow-notice">
          Bar 보기에서 보던 <b>{notice.to}</b> 로 이동했습니다.
          <button type="button" className="btn sm" data-testid="follow-back" onClick={() => { setNoticeState(null); nav(notice.back); }}>이전에 보던 {notice.from} 로 돌아가기</button>
          <button type="button" className="btn sm" aria-label="안내 닫기" onClick={() => setNoticeState(null)}>✕</button>
        </div>
      )}
      {eqsErr && <LoadState err={eqsErr} onRetry={eqsRetry} />}
      {!eqsErr && !m && <LoadState err={err} label="롤 매트릭스를 불러오는 중…" onRetry={retry} />}
      {err && m && <LoadState err={err} onRetry={retry} compact />}
      {multi && !demo && (
        <>
          <PickSections groups={groups} metric={metric} col={col} onBar={(uid) => nav(barHref(uid))} onOne={openOne} onOpen={setOpenKeys} />
          {/* the lower panels stay: they follow the first open section, else the first one */}
          {lowerGroup && <PickLower g={lowerGroup} metric={metric} tab={tab === 'pooled' ? 'pooled' : 'layers'} setTab={(t) => setParam({ tab: t })} rev={rev} />}
        </>
      )}
      {m && !multi && (
        <>
          {!demo && <RollFoldBar summary={`기간 ${(from ?? m.period?.[0] ?? '').toString().slice(5, 16).replace('T', ' ')} ~ ${(to ?? m.period?.[1] ?? '').toString().slice(5, 16).replace('T', ' ')} · 롤 ${m.n_rolls}/${m.n_rolls_total} · bar ${m.n_bars} · 지수 ${MX_GROUPS.flatMap((g) => g.items).find(([k]) => k === metric)?.[1] ?? metric}`} />}
          {!demo && <PeriodFilter m={m} from={from} to={to} onChange={(f, t) => setParam({ from: f, to: t })} />}
          <section className="row mx-settings" aria-label="표시 설정">
            <label htmlFor="metric" className="muted">지수</label>
            <select id="metric" className="select sm" value={metric} onChange={(e) => {
              store('r2r.metric.mx', e.target.value);
              setParam({ metric: e.target.value === QUALITY_DEFAULT ? null : e.target.value });
            }}>
              {MX_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map(([k, l]) => <option key={k} value={k} disabled={g.disabled}>{l}</option>)}
                </optgroup>
              ))}
            </select>
            {m.kind === 'grade' && (
              <span className="seg" role="group" aria-label="셀 표시" data-testid="cell-mode">
                {([['final', '최종 등급'], ['band', '층 등급 띠']] as const).map(([k, l]) => (
                  <button key={k} type="button" className={cellMode === k ? 'on' : ''} onClick={() => { saveCell(k); setParam({ cell: k === 'final' ? null : k }); }}>{l}</button>
                ))}
              </span>
            )}
            {m.kind === 'grade' && (
              <label className="row muted" style={{ gap: 4 }} title={`최종 등급 B 이하 셀 밑에 ${L('main_factor')} 갈래 색 — ${['group_trend', 'group_jitter', 'group_datum'].map((g) => L(g)).join(' · ')}`}>
                <input type="checkbox" data-testid="cause-overlay" checked={causeOverlay} onChange={(e) => setParam({ overlay: e.target.checked ? null : '0' })} /> 원인 겹치기
              </label>
            )}
            <label className="row muted" style={{ gap: 4 }} title="④ Bar 보기에서 다른 bar·롤·설비로 가면, 돌아왔을 때 롤 보기가 그 대상으로 바뀜 (설정은 그대로)">
              <input type="checkbox" data-testid="follow-toggle" checked={follow} onChange={(e) => { setFollow(e.target.checked); setFollowState(e.target.checked); }} /> Bar 보기 따라가기
            </label>
            <GradeNotice />
            <RangeSelect id="range" withAll disabled={m.kind === 'categorical' || m.kind === 'grade'} autoNote="p2–p98, 표시 중 롤" fixedNote="표시 범위 표" />
            <AnalysisBadges screen="matrix" className="chip" />
            <label className="row muted" style={{ gap: 6 }}>
              <input type="checkbox" checked={dim} onChange={(e) => setParam({ dim: e.target.checked ? null : '0' })} /> 유의하지 않은 값 흐리게
            </label>
            <label htmlFor="col" className="muted">열 기준</label>
            <select id="col" className="select sm" value={col} onChange={(e) => setParam({ col: e.target.value === 'bar' ? null : e.target.value })}>
              {COLS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <label htmlFor="sort" className="muted">행 정렬</label>
            <select id="sort" className="select sm" value={sort} onChange={(e) => setParam({ sort: e.target.value === 'time' ? null : e.target.value })}>
              <option value="time">생산 시각순</option>
              <option value="mean" disabled={m.kind === 'categorical'}>롤 평균값순</option>
            </select>
            {!demo && <GapInput m={m} busy={!!busy} editMode={editMode} setEditMode={setEditMode}
              onGap={(on, g) => rolls({ gap_enabled: on, gap_minutes: g }, on ? `bar 1 기준 + 정지 ≥ ${g}분에서도 롤 나누기` : '정지 시간 기준 끄기 (bar 1 기준만)')} />}
          </section>
          {editMode && <OverridePanel m={m} busy={!!busy} onUndo={(u) => rolls({ undo: u }, '보정 취소')} onReset={() => rolls({ reset: true }, '롤 보정 초기화')} />}

          {/* L1: the matrix with the roll summary on its right, the divider, the analysis panel, the roll comparison */}
          <div className={`mx-row${sumOpen ? '' : ' sum-folded'}`} data-testid="mx-row">
            <section ref={mxSec} className="panel" aria-label="롤 매트릭스" style={{ position: 'relative', minWidth: 0 }}>
              <div className="row">
                <span className="panel-title">롤 매트릭스</span>
                <span className="small muted">
                  행 = 롤 1개 · 열 = 롤 안 {col === 'bar' ? 'bar 위치' : col === 'norm' ? '상대 위치(롤 길이 정규화)' : `누적 층수${m.axis.pitch_mm ? ` (× ${m.axis.pitch_mm} mm = m)` : ''}`} · 색 = {m.label} · 오른쪽 막대 = 롤 평균
                  {col === 'cum' && !m.axis.ng_consumed ? ' · NG 층은 웹 소비에서 제외(설정)' : ''}
                </span>
                {res !== m && <span className="small muted" style={{ marginLeft: 'auto' }}>갱신 중…</span>}
              </div>
              {m.rows.length ? (
                <MatrixPanel m={m} scale={scale} dim={dim} lim={lim} order={order} selectedRolls={selected} editMode={editMode} cellMode={cellMode}
                  causeOverlay={causeOverlay} maxH={mxH} onRowHeader={onRowHeader} onCell={onCell} onSelect={setSel} demo={!!demo} selUid={selUid} />
              ) : <div className="empty">선택한 기간에 bar 가 없습니다</div>}
            </section>
            <aside className="mx-side" data-testid="mx-summary" data-open={sumOpen ? 1 : 0} style={{ maxHeight: Math.max(200, mxSecH) }}>
              <button type="button" className="btn sm" data-testid="summary-toggle" aria-expanded={sumOpen} onClick={() => setSumOpen(!sumOpen)}>
                {sumOpen ? '롤 요약 접기 ▸' : '◂ 롤 요약'}
              </button>
              {sumOpen && <RollSummary m={m} rolls={selected} bars={demo ? [] : barList?.bars ?? null} from={from} to={to} err={barErr} onRetry={barRetry}
                onLink={(l) => { if (l.tab) { store('roll.tab', l.tab); setParam({ tab: l.tab === 'fprun' ? null : l.tab }); } }} />}
            </aside>
          </div>
          <div className="mx-divider" role="separator" aria-orientation="horizontal" aria-label="매트릭스 높이 조절" data-testid="mx-divider" data-h={mxH}
            title="끌어서 매트릭스 높이 조절 (이 브라우저에 기억)"
            onPointerDown={(e) => {
              const y0 = e.clientY, h0 = mxH;
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              const mv = (ev: PointerEvent) => setMxH(Math.min(1200, Math.max(160, h0 + ev.clientY - y0)));
              const up = (ev: PointerEvent) => {
                const h = Math.min(1200, Math.max(160, h0 + ev.clientY - y0));
                store('mxMaxH', String(Math.round(h)));
                window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
              };
              window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
            }} />

          {!demo && product && fprunPlace === 'float' && (  // RC5 2.6: the FP run chart in a floating window (the shared frame)
            <ChartWindow escCloses={false} id="fprun" title={<b>FP 연속 차트</b>} testid="fprun-window" titleTestid="fprun-window-title" resizeTestid="fprun-window-resize"
              initial={() => ({ x: Math.max(8, window.innerWidth - 1060), y: 90, w: Math.min(1040, window.innerWidth - 16), h: Math.min(700, window.innerHeight - 100) })}
              onClose={() => setFprunPlace('dock')}>
              {({ h }) => <div style={{ height: h - 44, overflow: 'auto', padding: '0 6px' }}>
                <RollFpRun eq={eq} product={product} rolls={heatRolls} selUid={selUid} onBar={pickBar} here="float" /></div>}
            </ChartWindow>
          )}
          {!demo && product && CHART_KINDS.filter((k) => chartPlace[k] === 'float').map((k, i) => (  // RC6 2-3: 층 히트맵 · 품질 사슬 · Datum 추세 floating
            <ChartWindow escCloses={false} key={k} id={`chart-${k}`} title={<b>{CHART_TITLE[k]}</b>} testid={`chart-window-${k}`} titleTestid={`chart-window-${k}-title`}
              initial={() => ({ x: Math.max(8, window.innerWidth - 1000 - i * 30), y: 110 + i * 30, w: Math.min(980, window.innerWidth - 16), h: Math.min(560, window.innerHeight - 120) })}
              onClose={() => setChartPlace(k, 'dock')}
              head={<>
                <button type="button" className="btn sm" data-testid={`chart-window-${k}-dock`} title={Ltip('place_dock')} onClick={() => setChartPlace(k, 'dock')}>▤ {Lko('place_dock')}</button>
                <button type="button" className="btn sm" data-testid={`chart-window-${k}-detach`} title={Ltip('place_detach')} onClick={() => setChartPlace(k, 'detach')}>⧉ {Lko('place_detach')}</button></>}>
              {({ h }) => <div style={{ height: h - 44, overflow: 'auto', padding: '0 6px' }}>{chartOf(k)}</div>}
            </ChartWindow>
          ))}
          {!demo && product && (
            <section className="panel" data-testid="roll-lower">
              <div className="tabs" role="tablist" aria-label="분석 패널">
                {LOWER_TABS.map(([k, l]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} data-testid={`tab-${k}`}
                    onClick={() => { store('roll.tab', k); setParam({ tab: k === 'fprun' ? null : k }); }}>{l}</button>
                ))}
                <details ref={sideMenu} className="menu-inline" data-testid="side-menu" style={{ marginLeft: 8 }}>{/* RC6 7-3 나란히 보기 (MULTIWINDOW 6): two or three tabs stacked on the common bar axis */}
                  <summary className="btn sm" data-testid="side-open" title="나란히 보기 — 탭 두세 개를 위아래로 쌓아 봄(가로축이 같아 표시선 하나가 모든 차트를 지남)">나란히{stack.length >= 2 ? ` ${stack.length}` : ''} ▾</summary>
                  <div className="menu-pop small" style={{ position: 'absolute', zIndex: 30, background: 'var(--panel, #fff)', border: '1px solid var(--border)', padding: 6 }}>
                    {SIDE_TABS.map(([k, l]) => <label key={k} className="row" style={{ gap: 6 }}><input type="checkbox" data-testid={`side-${k}`} checked={stack.includes(k)}
                      disabled={!stack.includes(k) && stack.length >= 3} onChange={(e) => setStack(e.target.checked ? [...stack, k] : stack.filter((x) => x !== k))} />{l}</label>)}
                    <div className="muted">두세 개를 고르면 위아래로 쌓음 · 칸 아래 끝을 끌어 높이 조절</div>
                    {stack.length > 0 && <button type="button" className="btn sm" data-testid="side-clear" onClick={() => setStack([])}>나란히 끄기</button>}
                  </div>
                </details>
                {['fprun', 'trend', 'datum', 'layers', 'chain'].includes(tab) && <span style={{ marginLeft: 'auto' }}><AxisControls axis={null} /></span>}
                {CHART_KINDS.includes(tab as ChartKind) && <span className="seg" role="group" aria-label="창 방식" data-testid="chart-place" data-kind={tab}>
                  {(['dock', 'float', 'detach'] as const).map((k) => <button key={k} type="button" className={(chartPlace[tab as ChartKind] ?? 'dock') === k ? 'on' : ''} data-testid={`chart-place-${k}`}
                    title={Ltip(`place_${k}`)} onClick={() => setChartPlace(tab as ChartKind, k)}>{k === 'dock' ? '▤' : k === 'float' ? '▢' : '⧉'} {Lko(`place_${k}`)}</button>)}
                </span>}
              </div>
              <div className="lower-body">{/* RC6 4-6: the tab · the diagnosis drawer beside it */}<div className="lower-main">
              {fromEv && stack.length < 2 && fromEv.k === (sp.get('tab') ?? 'fprun') && fromEv.k !== fromEv.tab && <div className="small muted" data-testid="from-evidence">진단의 근거에서 옴 — <button type="button" className="btn sm" data-testid="from-evidence-back"
                onClick={() => { const t = fromEv.tab; setFromEv(null); store('roll.tab', t); setParam({ tab: t === 'fprun' ? null : t }); }}>돌아가기</button></div>}
              {stack.length >= 2 ? (
                <div className={`side-stack${newFrame ? ` lay-${layout} n${stack.length}` : ''}`} data-testid="side-stack" data-tabs={stack.join(',')} data-layout={newFrame ? layout : undefined}>{/* RC6 7-3: the chosen tabs stacked, each pane resizable at its bottom edge */}
                  {stack.map((k) => (
                    <div key={k} className={`side-pane${newFrame ? ` ns-win${(activePane ?? stack[0]) === k ? ' on' : ''}` : ''}`} data-testid={`side-pane-${k}`} data-dom="ro"
                      onPointerDownCapture={newFrame ? () => setActivePane(k) : undefined}
                      style={newFrame && layout !== 'tb' ? { overflow: 'auto', minHeight: 0, minWidth: 0 } : { height: k === 'fprun' ? 520 : 380, resize: 'vertical', overflow: 'auto', borderBottom: '2px solid var(--border)', marginBottom: 6 }}>
                      <div className="row small win-h" style={{ gap: 6, position: 'sticky', top: 0, zIndex: 5, background: 'var(--panel)' }}
                        onContextMenu={newFrame ? (e) => { e.preventDefault(); windowMenu(e, `${SIDE_TABS.find(([x]) => x === k)?.[1]} · ${eq}`, {
                          close: () => setStack(stack.filter((x) => x !== k)), only: () => { setStack([]); store('roll.tab', k); setParam({ tab: k === 'fprun' ? null : k }); },
                          float: k === 'fprun' ? () => setFprunPlace('float') : CHART_KINDS.includes(k as ChartKind) ? () => setChartPlace(k as ChartKind, 'float') : undefined,
                          detach: k === 'fprun' ? () => setFprunPlace('detach') : CHART_KINDS.includes(k as ChartKind) ? () => setChartPlace(k as ChartKind, 'detach') : undefined }); } : undefined}><b>{SIDE_TABS.find(([x]) => x === k)?.[1]}</b>
                        {newFrame && <span className="win-chips" data-testid={`win-chips-${k}`}><span className="chip mono">{eq}</span>{product && <span className="chip mono">{product}</span>}<span className="chip">롤 {heatRolls.length}</span></span>}
                        {fromEv?.k === k && <span className="muted" data-testid="from-evidence">진단의 근거에서 옴 — <button type="button" className="btn sm" data-testid="from-evidence-back" onClick={() => { setStack(fromEv.stack); setFromEv(null); }}>돌아가기</button></span>}
                        <button type="button" className="btn sm" aria-label="이 칸 빼기" data-testid={`side-close-${k}`} onClick={() => setStack(stack.filter((x) => x !== k))}>✕</button></div>
                      {k === 'fprun' ? <RollFpRun eq={eq} product={product} rolls={heatRolls} selUid={selUid} onBar={pickBar} /> : chartOf(k as ChartKind)}
                    </div>))}
                </div>
              ) : tab === 'fprun' ? (fprunPlace === 'dock' ? <RollFpRun eq={eq} product={product} rolls={heatRolls} selUid={selUid} onBar={pickBar} focus={fpFocus}
                  onToDatum={() => { store('roll.tab', 'datum'); setParam({ tab: 'datum' }); }} />
                : <div className="empty small row" style={{ gap: 6 }} data-testid="fprun-away">FP 연속 차트: {fprunPlace === 'float' ? '떠 있는 창' : '별도 창'}에서 보는 중
                  <button type="button" className="btn sm" data-testid="fprun-back-dock" onClick={() => setFprunPlace('dock')}>▤ 여기에 붙이기</button>
                  {fprunPlace === 'detach' && <button type="button" className="btn sm" onClick={() => openFprunDetached()?.focus()}>별도 창 앞으로</button>}</div>)
                : CHART_KINDS.includes(tab as ChartKind) ? ((chartPlace[tab as ChartKind] ?? 'dock') === 'dock' ? chartOf(tab as ChartKind)
                  : <div className="empty small row" style={{ gap: 6 }} data-testid="chart-away">{CHART_TITLE[tab as ChartKind]}: {chartPlace[tab as ChartKind] === 'float' ? '떠 있는 창' : '별도 창'}에서 보는 중
                    <button type="button" className="btn sm" data-testid="chart-back-here" onClick={() => setChartPlace(tab as ChartKind, 'dock')}>▤ 여기에 붙이기</button>
                    {chartPlace[tab as ChartKind] === 'detach' && <button type="button" className="btn sm" onClick={() => openChartDetached(tab as ChartKind)?.focus()}>별도 창 앞으로</button>}</div>)
                  : tab === 'margin' ? <MarginGradeTab eq={eq} product={product} picked={selected.length > 0} rolls={selected.length ? selected : m.rows.map((r) => r.roll_id)} />
                  : <BottomTab eq={eq} product={product} metric={metric} from={from} to={to} rev={rev} />}
              </div><DiagDrawer eq={eq} product={product} rolls={heatRolls} onTab={openEvidence} onBar={pickBar} /></div>
            </section>
          )}

          <section className="grid-3 mx-cards">
            <details className="mx-legend-fold" data-testid="mx-legend-fold" style={{ minWidth: 0 }}>  {/* fix 27: folded by default */}
              <summary className="small muted" style={{ cursor: 'pointer' }}>색 범례 · 셀 표시 설명 ▾</summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0, marginTop: 6 }}>
                <Legend m={m} scale={scale} lim={lim} />
                <CellLegend m={m} />
              </div>
            </details>
            <RollCompare m={m} rolls={selected} />
            <RollStats m={m} />  {/* C9 */}
          </section>
        </>
      )}
      {busy && <ProgressOverlay label={busy.label} done={busy.done} />}
      {ask && <ConfirmDialog title="롤 보정" body={ask.label} confirm="적용" onConfirm={() => applyRolls(ask)} onCancel={() => setAsk(null)} />}
    </Shell>
  );
}

/** ③ lower panels for the rolls picked in ② on several equipments (pick=): the summary, the layer heatmaps
 *  and the pooled trend of one section's rolls — the first open section, else the first one. */
function PickLower({ g, metric, tab, setTab, rev }: {
  g: PickGroup; metric: string; tab: 'layers' | 'pooled'; setTab: (t: string | null) => void; rev: number;
}) {
  const only = g.rolls.join(',');
  const [m, err, , retry] = useAsync<RollMatrix>(() => api.matrix(g.equip, { product: g.product, metric, col_mode: 'bar', from: null, to: null, only }),
    [g.equip, g.product, metric, only, rev]);
  const [bars, barErr, , barRetry] = useAsync(() => api.bars(g.equip, g.product), [g.equip, g.product, rev]);
  if (!m) return <LoadState err={err} onRetry={retry} compact />;
  const rolls = m.rows.map((r) => r.roll_id);
  return (
    <>
      <section className="grid-3 mx-cards" data-testid="pick-lower-cards">
        <div className="small muted" style={{ alignSelf: 'start' }} data-testid="pick-lower-target">아래 패널 대상: <b>{g.equip}</b> · {g.product} · 롤 {g.rolls.length}개 (펼친 첫 구간)</div>
        <RollCompare m={m} rolls={[]} />
        <RollSummary m={m} rolls={[]} bars={bars?.bars ?? null} from={null} to={null} err={barErr} onRetry={barRetry} />
      </section>
      <section className="panel" data-testid="roll-lower">
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'layers'} className={tab === 'layers' ? 'on' : ''} onClick={() => setTab(null)}>선택 롤 층 히트맵</button>
          <button type="button" role="tab" aria-selected={tab === 'pooled'} className={tab === 'pooled' ? 'on' : ''} onClick={() => setTab('pooled')}>롤 내 풀링 추세</button>
        </div>
        {tab === 'layers'
          ? (rolls.length ? <LayerHeatmaps eq={g.equip} product={g.product} rolls={rolls} fallback={false} /> : <div className="empty small">표시 중 롤이 없습니다</div>)
          : <BottomTab eq={g.equip} product={g.product} metric={metric} from={null} to={null} rev={rev} />}
      </section>
    </>
  );
}

/** In-roll pooled trend over the bars of the filtered period (ribbon order). */
function BottomTab({ eq, product, metric, from, to, rev }: {
  eq: string; product: string; metric: string; from: string | null; to: string | null; rev: number;
}) {
  const [ribbon, err, , retry] = useAsync(() => api.ribbon(eq, 'Tilt', product), [eq, product, rev]);
  const view = useMemo(() => {
    if (!ribbon) return null;
    const inPeriod = (t: string | null) => !t || ((!from || t >= from) && (!to || t <= to));
    const bars = ribbon.bars.filter((b) => inPeriod(b.start_time));
    const first = bars[0]?.index ?? 0;
    const last = bars[bars.length - 1]?.index ?? 0;
    const epochs = ribbon.epochs.filter((e) => e.index >= first && e.index <= last);
    return {
      first, last, epochs,
      rollStarts: ribbon.rolls.slice(1).map((r) => r.index_from).filter((i) => i >= first && i <= last),
      label: (i: number) => ribbon.bars[i]?.label ?? '',
    };
  }, [ribbon, from, to]);
  if (!ribbon || !view) return <LoadState err={err} onRetry={retry} compact />;
  const pooledMetric = POOLED_FOR[metric.replace(/_(MD|CD)$/, '')] ? metric.replace(/_(MD|CD)$/, '') : 'Scale';
  return <PooledPanel eq={eq} product={product} metric={pooledMetric} first={view.first} last={view.last}
      epochs={view.epochs.map((e) => e.index)} rollStarts={view.rollStarts} label={view.label} />;
}
