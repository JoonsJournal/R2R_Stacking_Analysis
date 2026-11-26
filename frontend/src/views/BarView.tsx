// ④ Bar 보기: [work area | sidebar] filling the viewport (no page scroll). Work area = 3D (auto-fit,
// variable width) beside four layer-profile columns sharing the 3D layer heights, controls below.
// Sidebar (own scroll) = shape + key index cards, layer k detail, collapsible detail indices and
// odd/even diagnostics.
import { announceBarSel } from '../lib/mainLink';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { api, type BarStep, currentDataset, get as apiGet, useDatasetId } from '../api';
import { LoadState } from '../components/LoadState';
import { MaInput, RefSelect, SaveViewDefault } from '../components/ViewSettings';
import { AnalysisBadges, ParitySelect, RangeSelect } from '../components/AnalysisBar';
import { GHOST_LABEL, useAnalysisSync } from '../lib/analysisSettings';
import { nearestVisible, visibleIdx } from '../lib/parityView';
import { type CamPos, camsOf } from '../lib/cameraLines';
import type { BarDetail } from '../api';
import type { OffMode } from '../lib/camoff';
import { BadgeRow, CamPanel, DisplayMenu, ViewHead } from './bar/ViewTools';
import type { Pt } from '../lib/stats';
import { oddArray } from '../lib/parity';
import { Shell } from '../components/Shell';
import { useAsync } from '../hooks';
import { colorAt, colorValues, cssColor, qualityColors, segmentSpec } from '../lib/colors';
import { E_LEGEND, GRADE_COLORS, GRADES, gradeMeaning, marginRgb } from '../lib/grade';
import { barHref, fmt, rollLabel, shapeName } from '../lib/format';
import { lastScreen, rememberScreen, store, useAppNav } from '../lib/nav';
import { rollWithLook, rollWithTarget, saveScreen, saveTarget, screenUrl, setNotice, useSessionState } from '../lib/viewState';
import { isSoftwareRenderer, lightMode, rendererName } from '../lib/gpu';
import { useUrlState } from '../lib/urlState';
import { cornerArms, cornerLabel } from '../lib/geometry';
import { autoExaggeration, maxDeviation } from '../lib/ruler';
import { isOdd } from '../lib/parity';
import { cumulativeFromPrefix } from '../lib/stats';
import type { ColorSpec } from '../lib/colors';
import { offCornerIdx, offDisplay } from '../lib/camoff';
import { type LayerColor, useUI } from '../store';
import Bar3D, { GIZMO_MIN_W, type ViewState } from './bar/Bar3D';
import LayerControl from './bar/LayerControl';
import LayerProfiles, { type LayerYMap, PROFILE_PLOT_BOTTOM, PROFILE_PLOT_TOP } from './bar/LayerProfiles';
import { DetailIndices, Fold, IndexCards, LayerDetail, ParityDiff, MarginCard } from './bar/Panels';
import { CausePanel } from './bar/CausePanel';
import { IndexStory } from './bar/IndexStory';
import { TrendTable } from './bar/TrendTable';
import { ConclusionButton, ConclusionStrip, ContextBadges } from './bar/ConclusionLine';
import { ChainPanel } from './bar/ChainPanel';
import { useOfferMany } from '../shell/commandBus';
import { showPlace } from '../shell/flash';
import { type Component, COMPONENT_KO, COMPONENTS, componentLayers, type Part, PART_KO, PARTS } from '../lib/components';
import { CARD_LANES, releaseSeg } from '../lib/trend';
import { FpDock, FpWindows } from './bar/FpWindow';
import { startFpSync } from '../lib/fpWindows';
import { OverlapView } from './bar/OverlapView';
import { visit } from '../lib/recent';
import { openFp } from '../lib/fpWindows';
import { FpAll } from './bar/FpAll';
import { EventRail, RailOptions } from './bar/EventRail';
import { eventLayers } from '../lib/events';
import { decisiveMarks, eventMarks, MARK_STYLE, stopLayers } from '../lib/marks';
import ScaleControl from './bar/ScaleControl';
import { choose, getSelection, lookedAt, setPointer, subscribePointer, subscribeSelection, usePointer, WIN_ID } from '../lib/link';

/** 색 options; s̄ and θ are their moving average (#12: "(n층 이동평균)", the profiles and ③ show layer values). */
/** Bottom band kept free for the one-line legend (10 px edge + 22 px badge + 4). */
const LEGEND_BAND = 36;

const colorLabels = (ma: number): [LayerColor, string][] => [['s', `간격 변화 Δ̄ (${ma}층 이동평균)`], ['t', '중심 이동 |t|'], ['theta', `회전 변위 (${ma}층 이동평균)`],
  ['residual', '잔차'], ['grade', '층 등급(A~E)'], ['margin', 'min 마진율(%)'], ['segment', '추세 구간']];

/** True while the window is wide enough for 3D | profiles side by side (else profiles go below). */
const num = (lo: number, hi: number) => (s: string) => { const v = Number(s); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null; };
const oneOf = <T extends string>(xs: readonly T[]) => (s: string) => (xs.includes(s as T) ? (s as T) : null);

function useWide(min = 1200): boolean {
  const q = `(min-width: ${min}px)`;
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [q]);
  return wide;
}

export default function BarView() {
  const params = useParams();
  const uid = params.uid ?? null; // /bar/u/:uid (segment uid) or legacy /bar/:eq/:bar
  const nav = useAppNav();
  const loc = useLocation();
  const [sp, setSp] = useSearchParams();
  const ui = useUI();
  const ds = useDatasetId();
  useEffect(() => { rememberScreen('bar', ds, loc.pathname + loc.search); saveScreen('bar', ds, loc.pathname + loc.search); }, [ds, loc.pathname, loc.search]);
  // view settings of this screen in the URL (reload / copied link = same view); kept across bars
  // 편차 확대: auto fit per bar unless the URL (old links too) or the control sets a number (PLAN I5)
  useUrlState('xy', ui.xyAuto ? 0 : ui.exaggeration, (v) => ui.set({ exaggeration: v, xyFitBar: null, xyAuto: false }), num(1, 500), 0);
  useUrlState('z', ui.zScale, (v) => ui.set({ zScale: v }), num(0.1, 20), 1);
  // a preset sets its azimuth; an az in the URL wins when the page opens (old links: view=side → 90°)
  useUrlState('view', ui.preset.name, (v) => {
    const az = new URLSearchParams(window.location.search).has('az') ? useUI.getState().az : null;
    ui.setPreset(v);
    if (az != null) ui.set({ az });
  }, oneOf(['front', 'side', 'top', 'iso'] as const), 'iso');
  // the analysis settings (lib/analysisSettings): URL → this browser → default, written back here
  useAnalysisSync({ parity: ui.parity, ghost: ui.ghost ? '1' : '0', coord: ui.coord, off: ui.offMode, section: ui.sectionMode, range: ui.rangeMode,
    az: String(ui.az), fpmode: ui.fpMode, fpoff: ui.fpOff, hidden: ui.hiddenDash ? '1' : '0' });
  const coordWas = useRef(ui.coord);
  // RC8 U-27: ③'s value kind opens here (보정값 → 보정값, Datum 상대값 → Datum 상대값; 측정값 is not on ④ — its own default)
  // unless the address names one; a kind chosen here is the one ③ takes back
  useEffect(() => {
    if (sp.get('coord')) return;
    const v = getSelection().value, c = v === 'actual' ? 'abs' : v === 'rel' ? 'rel' : null;
    if (c && c !== useUI.getState().coord) { coordWas.current = c; ui.set({ coord: c }); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const live = useUI.getState().coord; // (this render's ui.coord can be older than what the mount effect just set)
    if (ui.coord !== live || coordWas.current === live) return; // (the kind it opened in is no choice)
    coordWas.current = live;
    const v = ui.coord === 'abs' ? 'actual' : ui.coord === 'rel' ? 'rel' : null;
    if (getSelection().value !== v) choose({ value: v }); // (둘 다 has no ③ kind: the carried kind is let go — this browser's own mode stays)
  }, [ui.coord]);
  useUrlState('color', ui.layerColor, (v) => ui.set({ layerColor: v }), oneOf(['s', 't', 'theta', 'residual', 'grade', 'margin', 'segment'] as const), 's');
  const [hoverXY, setHoverXY] = useState<[number, number] | null>(null);
  const [yMap, setYMap] = useState<LayerYMap | null>(null);
  const [fitNonce, setFitNonce] = useState(0);
  const wide = useWide();
  const vp = useRef<HTMLDivElement>(null);
  const [vpW, setVpW] = useState(600);
  const [vpH, setVpH] = useState(600);
  useEffect(() => {
    const el = vp.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { setVpH(el.clientHeight); setVpW(el.clientWidth); });
    ro.observe(el);
    return () => ro.disconnect();
  });

  const [eqs] = useAsync(() => api.equipments(), []);
  const [detail, err, loading, retry] = useAsync(
    () => (!ui.viewReady ? new Promise<never>(() => {}) // reference / N not decided yet (URL → browser → dataset)
      : uid ? api.barByUid(uid, ui.ref, null, ui.parity)
        : api.bar(params.eq ?? '', Number(params.bar), ui.ref, null, null, ui.parity)),
    [uid, params.eq, params.bar, ui.ref, ui.parity, ui.viewReady]);
  // RC8 F · I15: a bar address of another dataset (a link kept from elsewhere, dataset= left out) — the dataset it is in
  const [home, setHome] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    setHome(null);
    if (!uid || !err || !/^404\b/.test(err)) return undefined;
    let live = true;
    void (async () => {
      const eq0 = uid.split('|')[0];
      for (const d of await api.datasets().catch(() => [])) {
        if (!live || d.id === currentDataset()) continue;
        const r = await apiGet<{ bars: { uid: string }[] }>(`/equipments/${encodeURIComponent(eq0)}/bars?dataset=${encodeURIComponent(d.id)}`).catch(() => null);
        if (r?.bars.some((b) => b.uid === uid)) { if (live) setHome({ id: d.id, name: d.name }); return; }
      }
    })();
    return () => { live = false; };
  }, [uid, err]);
  const eq = detail?.equip_id ?? params.eq ?? '';
  const product = detail?.product ?? null;
  const [list, listErr] = useAsync(() => (eq ? api.bars(eq, product) : new Promise<never>(() => {})), [eq, product]);
  // [◀ 이전 bar] [다음 bar ▶] / PageUp · PageDown: the roll's bars in bar order (NG · 미완 too); past an end, the next roll
  const [nb] = useAsync(() => (detail ? api.barNeighbors(detail.uid) : new Promise<never>(() => {})), [detail?.uid]);
  useEffect(() => { if (detail) visit('bar', `④ ${detail.equip_id} ${detail.label}`, barHref(detail.uid)); }, [detail?.uid]); // eslint-disable-line react-hooks/exhaustive-deps -- S4
  const rollIds = useMemo(() => [...new Set((list?.bars ?? []).map((b) => b.roll_id))], [list]);
  // RC8 묶음 A (U-8): the bar list in two groups — the rolls chosen (the set looked at, ③ · ⑤) first, then the others
  const lookRolls = (() => { const l = lookedAt(ds); return l && l.eq === eq && (!l.product || l.product === product) ? l.rolls : []; })();
  const barGroups = useMemo((): [string, NonNullable<typeof list>['bars']][] => {
    const bs = (list?.bars ?? []).filter((b) => b.usable);
    if (!lookRolls.length) return [['bar', bs]];
    const inSet = bs.filter((b) => lookRolls.includes(b.roll_id)), rest = bs.filter((b) => !lookRolls.includes(b.roll_id));
    return [[`고른 롤 ${lookRolls.length}개`, inSet], ...(rest.length ? [['다른 롤', rest] as [string, typeof bs]] : [])];
  }, [list, lookRolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    ui.set({ selectedLayer: null, hoverLayer: null, playing: false, playLayer: null, layerRange: [0, 100000] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, params.eq, params.bar]);

  useEffect(() => { if (detail) ui.set({ fpBar: detail.uid }); }, [detail?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  // RC6 7: ④'s bar · layer (range) → the separate windows' selection (when following)
  useEffect(() => {
    if (!detail || !ui.followWindows) return;
    const z = detail.layers.layer_idx, k = ui.selectedLayer;
    const whole = ui.layerRange[0] <= 0 && ui.layerRange[1] >= z.length - 1; // (RC7: the whole bar is no range)
    const rng: [number, number] | null = ui.sectionMode === 'range' && z.length && !whole
      ? [z[Math.max(0, Math.min(z.length - 1, ui.layerRange[0]))], z[Math.max(0, Math.min(z.length - 1, ui.layerRange[1]))]] : null;
    announceBarSel({ uid: detail.uid, layer: k != null && k < z.length ? z[k] : null, range: rng });
  }, [detail?.uid, ui.selectedLayer, ui.sectionMode, ui.layerRange[0], ui.layerRange[1], ui.followWindows]); // eslint-disable-line react-hooks/exhaustive-deps
  // RC6 MULTIWINDOW 2.2 · 4.4: another window's pointer on this bar's layer → that layer highlighted (the 3D moves its one
  // mark, ≤ 30 a second; the bar is never changed by a pointer); this window's own hover → the pointer for the others
  const fromLink = useRef<number | null>(null);
  useEffect(() => {
    if (!detail) return;
    const z = detail.layers.layer_idx, uid0 = detail.uid;
    let last = 0, timer: ReturnType<typeof setTimeout> | null = null, want: number | null | undefined, applying = false;
    const put = () => {
      timer = null; last = performance.now();
      const s = useUI.getState();
      if (want === undefined) return;
      applying = true; // (what comes from another window is never sent back as this window's own hover)
      try {
        if (want == null) { if (s.hoverLayer != null && s.hoverLayer === fromLink.current) s.set({ hoverLayer: null }); fromLink.current = null; }
        else if (s.hoverLayer !== want) { fromLink.current = want; s.set({ hoverLayer: want }); }
      } finally { applying = false; }
      want = undefined;
    };
    const offIn = subscribePointer((p) => {
      if (p.from === WIN_ID) return;
      if (p.uid === uid0 && p.layer != null) {
        let k = z.indexOf(p.layer);
        if (k < 0) { k = 0; while (k < z.length - 1 && z[k + 1] <= p.layer) k++; }
        want = k;
      } else want = null;
      const wait = 33 - (performance.now() - last);
      if (wait <= 0) put(); else if (!timer) timer = setTimeout(put, wait);
    });
    const offOut = useUI.subscribe((s, prev) => {
      if (applying || s.hoverLayer === prev.hoverLayer || s.hoverLayer === fromLink.current) return;
      fromLink.current = null;
      setPointer(s.hoverLayer == null ? null : uid0, s.hoverLayer == null ? null : z[s.hoverLayer] ?? null);
    });
    return () => { offIn(); offOut(); if (timer) clearTimeout(timer); };
  }, [detail?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const fpPlace = useUI((x) => x.fpPlace);
  useEffect(() => (fpPlace === 'detach' ? startFpSync('main') : undefined), [fpPlace]); // rc4 10: the detached FP window follows ④
  // RC7 2-1 · 2-2: ④'s layer · range (the 3D, the layer components, the trend band) is the one selection — written when
  // the person changes it here (after the address was applied; what came from the selection equals it and is not sent
  // back), and a choice for this bar made elsewhere becomes the layer · range here
  useEffect(() => {
    if (!detail || synced.current !== detail.uid) return;
    const z = detail.layers.layer_idx, k = ui.selectedLayer;
    const layer = k != null && k < z.length ? z[k] : null;
    const whole = ui.layerRange[0] <= 0 && ui.layerRange[1] >= z.length - 1; // (the range mode over the whole bar is no span — it was sent as one)
    const rng: [number, number] | null = ui.sectionMode === 'range' && z.length && !whole
      ? [z[Math.max(0, Math.min(z.length - 1, ui.layerRange[0]))], z[Math.max(0, Math.min(z.length - 1, ui.layerRange[1]))]] : null;
    const cur = getSelection();
    const same = cur.uid === detail.uid && cur.layer === layer && (cur.span?.layers ?? null)?.join('-') === rng?.join('-');
    if (!same && (layer != null || rng != null || cur.uid === detail.uid)) choose({ roll: detail.roll_id, uid: detail.uid, layer, span: rng ? { bars: null, layers: rng } : null });
  }, [detail?.uid, ui.selectedLayer, ui.sectionMode, ui.layerRange[0], ui.layerRange[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (!detail ? undefined : subscribeSelection(() => {
    const s0 = getSelection(), z = detail.layers.layer_idx;
    if (!s0.uid || !z.length) return;
    if (s0.uid.replace(/\|S\d+$/, '') !== detail.uid.replace(/\|S\d+$/, '')) {  // another bar chosen in another window: ④ goes there (⇄ 창 따라가기)
      if (s0.from !== WIN_ID && useUI.getState().followWindows && s0.uid.startsWith(`${detail.equip_id}|`)) {
        const qq = new URLSearchParams();
        if (s0.layer != null) qq.set('layer', String(s0.layer));
        if (s0.span?.layers) qq.set('range', `${s0.span.layers[0]}-${s0.span.layers[1]}`); // (a span on that bar: its range — RC7 2-2)
        nav(`${barHref(s0.uid)}${qq.size ? `?${qq}` : ''}`);
      }
      return;
    }
    const near = (v: number) => z.reduce((b, x, j) => (Math.abs(x - v) < Math.abs(z[b] - v) ? j : b), 0);
    const patch: Record<string, unknown> = {};
    if (s0.span?.layers) { const a = near(s0.span.layers[0]), b = near(s0.span.layers[1]); patch.sectionMode = 'range'; patch.layerRange = [Math.min(a, b), Math.max(a, b)]; }
    else if (useUI.getState().sectionMode === 'range') patch.layerRange = [0, z.length - 1]; // (a point chosen: the span goes — one selection)
    patch.selectedLayer = s0.layer != null ? near(s0.layer) : null;
    useUI.getState().set(patch as never);
  })), [detail?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  // ?layer=N ↔ selected layer k (also from the ③ layer heatmap). The URL is applied once per bar
  // (synced = uid it was applied for); only after that does k write back to the URL.
  const wantLayer = sp.get('layer');
  const synced = useRef<string | null>(null);
  const asked = useRef<{ uid: string; want: number; got: number } | null>(null); // (prerelease RB8: an NG piece's 97 stuck to the bars after it)
  useEffect(() => {
    if (!detail || (uid && detail.uid !== uid) || synced.current === detail.uid) return;
    synced.current = detail.uid;
    const z = detail.layers.layer_idx;
    if (wantLayer != null) {  // the same layer number as on the previous bar; a bar without it gets the nearest layer
      const want = Number(wantLayer);
      let i = z.indexOf(want);
      if (i < 0 && z.length && Number.isFinite(want)) i = z.reduce((b, v, j) => (Math.abs(v - want) < Math.abs(z[b] - want) ? j : b), 0);
      if (i >= 0) ui.set({ selectedLayer: i });
      asked.current = i >= 0 && z[i] !== want ? { uid: detail.uid, want, got: z[i] } : null; // (the nearest, not the asked one)
    }
    // (rc4: range= and fp= apply without layer= too — ③'s run chart links "…?events=1&fp=FP3")
    // ?range=a-b (③ FP run chart's selection): the layer range mode over those layers
    const rm = /^(\d+)-(\d+)$/.exec(sp.get('range') ?? '');
    if (rm && z.length) {
      const near = (v: number) => z.reduce((b, x, j) => (Math.abs(x - v) < Math.abs(z[b] - v) ? j : b), 0);
      const a = near(Number(rm[1])), b = near(Number(rm[2]));
      ui.set({ sectionMode: 'range', layerRange: [Math.min(a, b), Math.max(a, b)] });
    }
    // ?fp=FP1[,FP3] (③ FP run chart's point): those cameras' FP chart windows open — only with ④'s own FP charts on (RC7 5-3:
    // off at first; ③ is where the run of that camera is)
    if (useUI.getState().barFp) (sp.get('fp') ?? '').split(',').filter((c) => /^FP\d+$/.test(c) && (detail.cams == null || Number(c.slice(2)) <= detail.cams.n)).forEach(openFp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, wantLayer]);
  // parity view (D2 2.8): the shown layers; a hidden selected layer moves to the nearest shown one (a tie: the lower)
  const vis = useMemo(() => (detail ? visibleIdx(oddArray(detail.layers), ui.parity) : []), [detail, ui.parity]);
  const shownLayers = useMemo(() => {
    if (!detail || ui.parity === 'all') return null;
    const m = new Array<boolean>(detail.layers.layer_idx.length).fill(false);
    vis.forEach((i) => { m[i] = true; });
    return m;
  }, [detail, ui.parity, vis]);
  const ghost = ui.ghost && ui.parity !== 'all';
  useEffect(() => {
    if (!detail || !shownLayers) return;
    const s = useUI.getState();
    const snap = (i: number | null) => (i == null || shownLayers[i] ? i : nearestVisible(vis, i, detail.layers.layer_idx));
    const sel = snap(s.selectedLayer), hov = snap(s.hoverLayer), play = snap(s.playLayer);
    if (sel !== s.selectedLayer || hov !== s.hoverLayer || play !== s.playLayer) s.set({ selectedLayer: sel, hoverLayer: hov, playLayer: play });
  }, [detail, shownLayers, vis, ui.selectedLayer, ui.hoverLayer]);
  const k = ui.selectedLayer;
  useEffect(() => {
    // not while the previous bar is still on screen (its reset k must not erase the next bar's ?layer=)
    if (!detail || synced.current !== detail.uid || (uid && detail.uid !== uid)) return;
    const num = k != null && k < detail.layers.layer_idx.length ? String(detail.layers.layer_idx[k]) : null;
    const cur = new URLSearchParams(window.location.search);
    if (num === cur.get('layer')) return;
    if (num == null) cur.delete('layer'); else cur.set('layer', num);
    setSp(cur, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, detail]);

  const n = detail?.layers.layer_idx.length ?? 0;
  // playback cards: the backend's indices of the first k layers, the same estimator as the static cards
  // (at the last layer they are the static values)
  const [prefix] = useAsync(() => (detail ? api.barPrefix(detail.uid, null) : new Promise<never>(() => {})), [detail?.uid]);
  // A9 + the cause panel: the bar's grade-change cause (DB bars; null otherwise)
  const [cause] = useAsync(() => (detail?.margin ? api.marginCause(detail.uid, null) : Promise.resolve(null)), [detail?.uid, !!detail?.margin]);
  // B2 · B3: the stored trend segments and events (every bar); [분석 표시] on from ③ (events=1) or the toggle
  useEffect(() => {  // S3: this bar is what the viewer looks at now (③ · ② follow it)
    if (detail && ds) saveTarget({ dataset: ds, equip: detail.equip_id, product: detail.product, roll: detail.roll_id, uid: detail.uid, label: detail.label });
    // RC8 묶음 A: and the bar looked at (the menu's ③ · ⑤ and the other windows follow) — opening a bar is the person's act;
    // a selection already on it (its layer from ③) is kept
    if (detail && getSelection().uid?.replace(/\|S\d+$/, '') !== detail.uid.replace(/\|S\d+$/, '')) {
      // (with what ④ shows now — the address's layer= · range= applied above: taken back below, it changes nothing)
      const st = useUI.getState(), z = detail.layers.layer_idx, k = st.selectedLayer;
      const rng: [number, number] | null = st.sectionMode === 'range' && z.length ? [z[st.layerRange[0]], z[st.layerRange[1]]] : null;
      choose({ roll: detail.roll_id, uid: detail.uid, layer: k != null && k < z.length ? z[k] : null, span: rng ? { bars: null, layers: rng } : null });
    }
  }, [detail, ds]);
  const [profTab, setProfTab] = useSessionState<'layer' | 'fp'>('bar', 'profTab', 'layer'); // W8
  // v0.7.0 G2: the ribbon's Bar 분석 buttons are these same controls ([프로파일 접기], the profile tabs, [원인 ▾], [모두 열기])
  const uiBar = { profFold: useUI((st) => st.profFold), causeOpen: useUI((st) => st.causeOpen), barFp: useUI((st) => st.barFp) };
  const fold = (v: boolean) => { useUI.getState().set({ profFold: v }); store('ui.profFold', v ? '1' : null); };
  const noBar = detail ? null : 'bar 를 연 뒤에 씁니다';
  useOfferMany({
    'bar.3d': { run: () => fold(!useUI.getState().profFold), on: uiBar.profFold, off: noBar },
    'bar.layers': { run: () => { fold(false); setProfTab('layer'); }, on: !uiBar.profFold && (profTab === 'layer' || !uiBar.barFp), off: noBar },
    'bar.index': { run: () => showPlace(document.querySelector('aside.bar-side')), off: noBar },
    'bar.water': { run: () => useUI.getState().set({ causeOpen: !useUI.getState().causeOpen }), on: uiBar.causeOpen && !!detail?.margin,
      off: noBar ?? (detail?.margin ? null : '설계 마진이 없는 자료 — 요인 폭포를 그릴 수 없습니다') },
    'bar.fp': { run: () => (detail?.cams?.points ?? []).forEach((p) => openFp(p.channel)),
      off: noBar ?? (!uiBar.barFp ? '[3D 표시 ▾] 에서 "④ 의 FP 차트"를 켠 뒤에 씁니다' : (detail?.cams?.points ?? []).length ? null : '카메라 자료가 없습니다') },
  });
  // K1: the bar's result bundle (segments, events, decisive layers … in one answer)
  const [res] = useAsync(() => (detail ? api.results(detail.uid).catch(() => null) : Promise.resolve(null)), [detail?.uid]);
  const segs = res;
  // K3 · K4: the roll's and equipment's knowledge about this bar (badges, cards, rail) — after the bar itself
  const [ctx] = useAsync(() => (detail ? api.context(detail.uid).catch(() => null) : Promise.resolve(null)), [detail?.uid]);
  // T4 색 = 구간: the lane of the chosen segment (else the index card's first lane, else 경사 MD)
  const segLane = ui.selSeg?.metric ?? (ui.storyIndex ? CARD_LANES[ui.storyIndex]?.[0] : undefined) ?? 'tilt_md';
  const colorSpec = useMemo(() => (!detail ? null
    : ui.layerColor === 'grade' || ui.layerColor === 'margin' ? qualityColors(detail, ui.layerColor)
      : ui.layerColor === 'segment' ? segmentSpec(segs?.segments ?? [], segLane, detail.layers.layer_idx)
        : colorValues(detail.layers, ui.layerColor, ui.ma, ui.rangeMode, shownLayers)),
  [detail, ui.layerColor, ui.ma, ui.rangeMode, shownLayers, segs, segLane]);
  useEffect(() => {  // T3: a chosen segment belongs to its bar — let go (the layer display back) on another bar
    const s = useUI.getState().selSeg;
    if (s) ui.set(releaseSeg(s));
    if (useUI.getState().explain) ui.set({ explain: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail?.uid]);
  const dec = res?.decisive ?? null;
  useEffect(() => { if (sp.get('events') === '1') ui.set({ showAnalysis: true }); }, [sp.get('events')]); // eslint-disable-line react-hooks/exhaustive-deps
  const cum = useMemo(() => cumulativeFromPrefix(prefix ?? null, n), [prefix, n]);
  const onYMap = useCallback((m: LayerYMap) => setYMap(m), []);
  // camera OFF for the bar (lib/camoff): only the 3D drawing follows the mode
  const hasOff = !!detail?.nominal.cameras?.points.some((p) => p.off);
  const offCorner = detail ? offCornerIdx(detail.nominal).length > 0 : false;
  const shown = useMemo(() => (!detail || ui.offMode === 'est' ? detail
    : { ...detail, layers: offDisplay(detail.layers, detail.nominal, detail.cams, ui.offMode, ui.exaggeration) }), [detail, ui.offMode, ui.exaggeration]);
  // X2 3D 성분 보기: the corners drawn with the chosen layer components only (none = the bar as measured)
  const shown3d = useMemo(() => {
    const base = shown ?? detail;
    return !base || (!ui.comp3d.length && ui.comp3dPart === 'both') ? base
      : { ...base, layers: componentLayers(base.layers, cornerArms(base.nominal), ui.comp3d as Component[], ui.comp3dPart as Part, segs?.segments) };
  }, [shown, detail, ui.comp3d, ui.comp3dPart, segs]);
  const renderer = rendererName();
  const software = isSoftwareRenderer(renderer);
  const light = lightMode(ui.gfx, renderer);
  // PLAN I4: the 3D never draws the camera offsets (Datum absolutes, mm against µm deviations) in any coordinate
  // mode — always the display design square + deviation × magnification; actual coordinates in the tables / labels
  const parity = null;
  const autoX = useMemo(() => (detail ? autoExaggeration(maxDeviation(detail.layers.d), 2 * Math.max(...cornerArms(detail.nominal).map((p) => Math.abs(p[0])))) : null), [detail]);
  useEffect(() => { if (ui.xyAuto && autoX != null && autoX !== ui.exaggeration) ui.set({ exaggeration: autoX }); }, [ui.xyAuto, autoX]); // eslint-disable-line react-hooks/exhaustive-deps

  // camera lines (D2 2.9): the bar's cameras (DB layout, else the engine corners) and the middle cameras' points
  const cams = useMemo(() => {
    if (!detail) return [];
    const pts = detail.nominal.cameras
      ? detail.nominal.cameras.points.map((p) => ({ channel: p.channel, pos: p.pos, xy: p.xy_um as [number, number], off: p.off }))
      : (detail.nominal.corners ?? []).map((c) => ({ channel: c.channel, pos: c.corner, xy: c.xy_um as [number, number] }));
    return camsOf(pts);
  }, [detail]);
  const midPts = useMemo(() => (detail ? middlePoints(detail, ui.exaggeration, ui.offMode, false) : {}), [detail, ui.exaggeration, ui.offMode]);
  const [view, setView] = useState<ViewState | null>(null);
  const onView = useCallback((v: ViewState) => setView(v), []);
  const viewShown = view ? { ...view, frontLabel: cams.filter((c) => view.front.includes(c.pos)).map((c) => c.channel).join('·') } : null;

  const hover = ui.hoverLayer;
  const L = detail?.layers;
  // vertical fit margins: keep every layer inside the profiles' plot band (3D and profiles share layer heights)
  // top: the profiles' plot top; bottom: the legend (one line, 10 px from the edge) — the overlays stay clear of the bar
  const padPx: [number, number] = [Math.max(vpH * 0.08, PROFILE_PLOT_TOP + 2), Math.max(vpH * 0.06, PROFILE_PLOT_BOTTOM + 8, LEGEND_BAND)];
  // another bar keeps this screen's settings (scale, view, reference, MA …) and the layer number k
  const nextBarHref = (next: string) => {
    const q = new URLSearchParams(window.location.search);
    let num = detail && k != null && k < detail.layers.layer_idx.length ? detail.layers.layer_idx[k] : null;
    if (num != null && asked.current && detail && asked.current.uid === detail.uid && asked.current.got === num) num = asked.current.want; // (not moved here: the layer asked for goes on)
    if (num == null) q.delete('layer'); else q.set('layer', String(num));
    const t = q.toString();
    return `${barHref(next)}${t ? `?${t}` : ''}`;
  };

  // RC6 7 "Bar 보기에서 차례로 보기": 이전 · 다음 (and PageUp · PageDown) go within the chosen bars
  const chainList = useUI((x) => x.barChain);
  const chainAt = chainList && detail ? chainList.indexOf(detail.uid) : -1;
  const chainStep = (dir: -1 | 1) => { const u = chainList?.[chainAt + dir]; if (u) nav(nextBarHref(u)); };
  const step = (s: BarStep | null | undefined) => {
    if (chainAt >= 0 && s) { chainStep(s === nb?.prev ? -1 : 1); return; }
    if (!s) return;
    nav(nextBarHref(s.uid));
    if (s.crosses_roll) ui.notify(`롤 경계를 넘었습니다 → 롤 ${rollLabel(s.roll_id, rollIds)} 의 ${s.label}`);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName)) return;
      // Q / E: ⟲ ⟳ 90° about the layer axis (D2 2.9); ↑ / ↓ layers and PageUp / PageDown bars stay as they are
      if ((e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        ui.set({ rotate: { step: e.key.toLowerCase() === 'e' ? 1 : -1, nonce: Date.now() } });
        return;
      }
      if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
      e.preventDefault();
      step(e.key === 'PageUp' ? nb?.prev : nb?.next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const stepTitle = (s: BarStep | null | undefined, dir: string) => (!s ? `${dir} bar 없음` : `${s.label}${s.status === 'ng' ? ' (NG·미완)' : ''}${s.crosses_roll ? ` — 롤 ${rollLabel(s.roll_id, rollIds)} 로 넘어감` : ''} (${dir === '이전' ? 'PageUp' : 'PageDown'})`);

  const crumbs = (
    <>
      <label htmlFor="eq">설비</label>
      <select id="eq" className="select" value={eq} onChange={(e) => nav(`/roll/${encodeURIComponent(e.target.value)}`)}>
        {(eqs ?? [{ equip_id: eq }]).map((e) => <option key={e.equip_id}>{e.equip_id}</option>)}
      </select>
      {product && <span className="chip">{product}</span>}
      <label htmlFor="bar">Bar</label>
      {detail && nb && nb.uid === detail.uid && (
        <span className="small muted" data-testid="bar-pos" title={`롤 ${rollLabel(detail.roll_id, rollIds)} 안의 ${nb.index}번째 / ${nb.n} · ${detail.epoch_id}`}>{nb.index}/{nb.n}</span>
      )}
      <button type="button" className="btn sm" data-testid="bar-prev" aria-label="이전 bar" disabled={chainAt >= 0 ? chainAt === 0 : !nb?.prev} onClick={() => step(nb?.prev)} title={stepTitle(nb?.prev, '이전')}>◀ 이전</button>
      <select id="bar" className="select" value={detail?.uid ?? ''} onChange={(e) => nav(nextBarHref(e.target.value))} style={{ maxWidth: 260 }}>
        {barGroups.map(([g, bars]) => (<optgroup key={g} label={g}>{bars.map((b) => (
          <option key={b.uid} value={b.uid}>
            {b.label}{b.start_time ? ` · ${b.start_time.slice(5, 16).replace('T', ' ')}` : ''} · {rollLabel(b.roll_id, rollIds)} · {b.status === 'ng' ? 'NG·미완' : shapeName(b.shape_label, b.shape_kinds)}{b.layer_mismatch ? ` · ${b.n_layers}층` : ''}{b.measurement_suspect ? ' · 측정의심' : ''}
          </option>
        ))}</optgroup>))}
      </select>
      <button type="button" className="btn sm" data-testid="bar-next" aria-label="다음 bar" disabled={chainAt >= 0 ? chainAt === (chainList?.length ?? 0) - 1 : !nb?.next} onClick={() => step(nb?.next)} title={stepTitle(nb?.next, '다음')}>다음 ▶</button>
      {detail && <PointerChip uid={detail.uid} />}
      {detail?.dummy ? ( // (U-133 · review S5-5 Q7 · S5-11 §4: the old frame numbers the product layers from 1 — said on the bar's head)
        <span className="chip warn" data-testid="bar-dummy" title={`이 bar 는 처음 ${detail.dummy} 층이 더미(ADDITIONAL_DATUM)입니다 — 분석에서 뺐고, 이 화면의 층 번호는 제품 층부터 1 입니다(현장의 층 번호 = 여기 번호 + ${detail.dummy})`}>
          더미 {detail.dummy} 층 · 층 번호는 제품 층부터</span>) : null}
      <span hidden data-testid="bar-hover-layer" data-k={ui.hoverLayer ?? ''} data-layer={ui.hoverLayer != null ? detail?.layers.layer_idx[ui.hoverLayer] ?? '' : ''} />
      <span hidden data-testid="bar-sel-layer" data-layer={ui.selectedLayer != null ? detail?.layers.layer_idx[ui.selectedLayer] ?? '' : ''}
        data-range={ui.sectionMode === 'range' && detail ? `${detail.layers.layer_idx[ui.layerRange[0]] ?? ''}-${detail.layers.layer_idx[ui.layerRange[1]] ?? ''}` : ''} />
      {chainAt >= 0 && chainList && <span className="chip accent" data-testid="bar-chain">선택한 {chainList.length}개 중 {chainAt + 1}번째
        <button type="button" className="btn sm" aria-label="차례로 보기 끝내기" onClick={() => ui.set({ barChain: null })}>✕</button></span>}
      <button type="button" className={`btn sm${ui.followWindows ? ' on' : ''}`} data-testid="follow-windows" aria-pressed={ui.followWindows}
        title="창 따라가기 — 별도 창(③ FP 연속 차트)에서 고른 점·구간을 ④ 가 따라가고, ④ 의 bar·층이 별도 창의 선택이 됨" onClick={() => ui.set({ followWindows: !ui.followWindows })}>⇄ 창 따라가기</button>
      {listErr && <span className="chip warn" title={listErr}>bar 목록 실패</span>}
      {eqs && !eqs.length && <span className="chip warn">활성 데이터셋 없음 · ① 에서 로드</span>}
      <button className="btn sm" data-testid="to-roll" onClick={() => {  // S3: ③ as it was left, on this bar
        const t = detail ? { dataset: ds ?? '', equip: detail.equip_id, product: detail.product, roll: detail.roll_id, uid: detail.uid, label: detail.label } : null;
        const l = lookedAt(ds), saved = screenUrl('roll', ds) ?? lastScreen('roll', ds);
        // RC8 묶음 A: ③ on the set looked at, with this bar (its roll outside the set: ③ says so and offers it — I8)
        const r = l && detail && l.eq === detail.equip_id && l.product === detail.product && l.rolls.length
          ? rollWithLook(saved, { ...l, uid: detail.uid, layer: l.uid === detail.uid ? l.layer : null }) : rollWithTarget(saved, t);
        setNotice(r.notice);
        nav(r.to ?? `/roll/${encodeURIComponent(eq)}${product ? `?product=${encodeURIComponent(product)}` : ''}`);
      }}>③ 롤 보기로</button>
    </>
  );

  return (
    <Shell crumbs={crumbs}>
      {!detail && <LoadState err={err} label="bar 데이터를 불러오는 중…" onRetry={retry} ways={home && uid ? [{ label: `이 bar 가 있는 데이터셋으로 (${home.name})`, to: `/bar/u/${encodeURIComponent(uid)}?dataset=${home.id}`, testid: 'way-home' }] : undefined} />}
      {detail && err && <LoadState err={err} onRetry={retry} compact />}
      {detail && colorSpec && cum && L && (
        <div className={`bar-page${wide ? '' : ' narrow'}`} data-testid="bar-page">
          <section className="panel bar-work" aria-label="Bar 3D 뷰">
            {/* what to look at (analysis settings) — one line at 1440 px */}
            <div className="row bar-tools" data-testid="bar-tools">
              <ParitySelect />
              <label className="small row" style={{ gap: 4 }} title={ui.parity === 'all' ? '홀수층·짝수층을 고르면 쓸 수 있습니다' : '다른 홀짝 층을 흐리게 함께 그림 (④ 3D·프로파일, 지수는 그대로)'}>
                <input type="checkbox" data-testid="ghost" checked={ghost} disabled={ui.parity === 'all'} onChange={(e) => ui.set({ ghost: e.target.checked })} /> {GHOST_LABEL}
              </label>
              <RefSelect compact coord chip={false} />
              <select className="select sm" aria-label="색" value={ui.layerColor} onChange={(e) => ui.set({ layerColor: e.target.value as LayerColor })}>
                {colorLabels(ui.ma).map(([c, l]) => <option key={c} value={c}>색 = {l}</option>)}
              </select>
              <RangeSelect id="bar-range" short disabled={ui.layerColor === 'grade' || ui.layerColor === 'margin' || ui.layerColor === 'segment'}
                autoNote="이 bar p2–p98" fixedNote="표시 범위 표" />
            </div>
            {/* how to look at it (3D view) — its own thin row, never over the canvas */}
            <ViewHead title={<>{detail.label}{detail.status === 'ng' ? ' (NG — 진단용)' : ''}</>}
              sub={<>{shapeName(detail.shape_label, detail.shape_kinds)} · {n}층{loading ? ' · 갱신 중…' : ''} <ContextBadges ctx={ctx ?? null} /> <ConclusionButton detail={detail} /></>}
              view={viewShown} onFit={() => setFitNonce((v) => v + 1)}>
              <span className="row play-ctl" style={{ gap: 4 }}>
                <button className="btn primary sm" onClick={() => {
                  if (ui.playing) ui.set({ playing: false });
                  else ui.set({ playing: true, playLayer: ui.playLayer == null || ui.playLayer >= vis[vis.length - 1] ? vis[0] : ui.playLayer });
                }}>{ui.playing ? '❚❚' : '▶ 적층'}</button>
                <button className="btn sm" onClick={() => ui.set({ playing: false, playLayer: null })} disabled={ui.playLayer == null}>■</button>
                <select className="select sm" aria-label="재생 속도" value={ui.playSpeed} onChange={(e) => ui.set({ playSpeed: Number(e.target.value) })}>
                  {[30, 60, 120, 300].map((v) => <option key={v} value={v}>{v} 층/초{ui.parity === 'all' ? '' : ui.parity === 'odd' ? ' · 홀수층' : ' · 짝수층'}</option>)}
                </select>
                {ui.playLayer != null && <span className="badge accent">재생 {L.layer_idx[ui.playLayer]}층</span>}
              </span>
              <DisplayMenu hasOff={hasOff} light={light} renderer={renderer} onGfx={(m) => { ui.set({ gfx: m }); store('ui.gfx', m); }}
                fpCams={(detail?.cams?.points ?? []).map((p) => p.channel)} />
            </ViewHead>
            <div className="row bar-analysis-row" data-testid="bar-analysis-row">  {/* RC5 6.4: the conclusion, [분석 표시] and [원인] on one line */}
              <ConclusionStrip detail={detail} />
              <span className="row" style={{ gap: 6, marginLeft: 'auto', flex: 'none' }}>
                <button type="button" className={`btn sm${ui.showAnalysis ? ' on primary' : ''}`} data-testid="analysis-toggle" aria-pressed={ui.showAnalysis}
                  title="사건 띠의 사건 점(● 꺾임 ■ 계단 · 튐), 결정 층 ◆ 과 프로파일의 구간 적합선 — [ ] 로 이전·다음 사건·결정 층"
                  onClick={() => ui.set({ showAnalysis: !ui.showAnalysis })}>{ui.showAnalysis ? '☑' : '☐'} 분석 표시{segs ? ` · 사건 ${eventLayers(segs).length}${dec ? ` · 결정 층 ${new Set(dec.map((d) => d.layer)).size}` : ''}` : ''}</button>
                {ui.showAnalysis && dec && dec.length > 0 && (
                  <span className="small muted" data-testid="decisive-legend" title="MARGIN 갱신 층 · 교집합 변을 만든 층 · 경사·휨 영향 상위 층 — 띠 왼쪽 ◆ 에 마우스를 올리면 종류와 층">
                    <span style={{ color: MARK_STYLE.decisive.color }}>◆</span> 결정 층</span>)}
                {ui.showAnalysis && <RailOptions />}
                <button type="button" className={`btn sm${ui.causeOpen ? ' primary' : ''}`} data-testid="cause-toggle" aria-expanded={ui.causeOpen}
                  title="원인 패널 — 마진을 쓴 요인, Datum 진단, 추세 구간 (MARGIN 카드의 [원인] 과 같음)"
                  onClick={() => ui.set({ causeOpen: !ui.causeOpen })}>원인 {ui.causeOpen ? '▴' : '▾'}</button>
              </span>
            </div>

            {software && (
              <div className="small warn-txt gfx-banner" data-testid="gfx-banner" title={`WebGL 렌더러: ${renderer}`}>
                그래픽 가속이 꺼져 있어 3D 가 느릴 수 있습니다 — 브라우저 설정에서 '가능한 경우 그래픽 가속 사용'을 켜거나 Chrome 을 사용하세요
              </div>
            )}
            <div className={`bar-main${ui.profFold ? ' prof-folded' : ''}`} data-testid="bar-main" data-fold={ui.profFold ? 1 : 0}>
              <div ref={vp} className="viewport bar-3d" data-testid="bar-3d" data-y1={yMap?.y1.toFixed(1)} data-yn={yMap?.yN.toFixed(1)}
                data-drawn={shownLayers && !ghost ? vis.length : n} data-faint={shownLayers && ghost ? n - vis.length : 0}
                data-box-top={yMap?.boxTop?.toFixed(1)} data-box-bottom={yMap?.boxBottom?.toFixed(1)}
                data-box-left={yMap?.boxLeft?.toFixed(1)} data-box-right={yMap?.boxRight?.toFixed(1)}
                data-focus-cam={ui.focusCam ?? ''} data-gizmo={vpW >= GIZMO_MIN_W ? 1 : 0} data-az={view?.az} data-free={view?.free ? 1 : 0} data-cam-lines={view?.drawn.join(',') ?? ''} data-hidden-dash={ui.hiddenDash ? 1 : 0}>
                <Bar3D detail={shown3d ?? detail} colorSpec={colorSpec} exaggeration={ui.exaggeration} zScale={ui.zScale} interactive
                  onHoverXY={setHoverXY} parity={parity} onYMap={onYMap} fitNonce={fitNonce} padPx={wide ? padPx : undefined} shown={shownLayers} ghost={ghost} vis={vis}
                  cams={cams} midPts={midPts} onView={onView} />
                <BadgeRow>
                  <span className="badge accent" data-testid="scale-badge" title="3D = 표시용 설계 사각형 + 편차 × 확대 — 사각형 크기는 실제 규격과 무관, 편차 크기는 눈금자">편차 확대 ×{ui.exaggeration}{ui.xyAuto ? ' (자동)' : ''} · Z ×{ui.zScale}</span>
                  {ui.exaggeration === 1 && <span className="badge" data-testid="true-scale-note">실제 비율에서는 편차가 보이지 않음</span>}
                  {detail.size_mm
                    ? <span className="badge" data-testid="size-badge" title="config/equipment_sizes.yaml — ppm·µrad·면적 비율은 참고값">한 변 = {fmt(detail.size_mm, 0)} mm</span>
                    : <span className="badge muted" data-testid="size-chip" title="설비 규격(220·330·440 mm)이 지정되지 않음 — 모든 지수는 µm 로 정확하고, 지정하면 ppm·µrad 참고값이 함께 보임">규격 미지정 — µm 만 표시</span>}
                  {ui.perspective && ui.preset.name === 'iso' && <span className="badge" title="정면·측면은 항상 직교 — 층 높이 정렬은 직교에서만 정확">원근 (높이 정렬 근사)</span>}
                  {ui.coord !== 'rel' && <span className="badge" data-testid="abs-badge" title="카메라 오프셋(Datum 절대값, 수 mm)은 3D 에 그리지 않음 — 보정값은 층 상세 표·라벨에서">3D 는 설계 사각형 + 편차 (보정값은 표)</span>}
                  {offCorner && ui.offMode === 'zero' && <span className="badge warn" data-testid="off-zero-note">OFF 모서리가 설계 위치로 고정되어 실제 형상과 다를 수 있음</span>}
                  {offCorner && ui.offMode === 'raw' && <span className="badge warn" data-testid="off-raw-note">OFF 모서리 = DB 값 그대로(쓰레기값, 실척)</span>}
                  <AnalysisBadges screen="bar" off={hasOff} />
                  {detail.measurement_suspect && <span className="badge suspect">측정의심 층 포함</span>}
                  {detail.nominal.is_default && <span className="badge warn" title="pattern_nominal/default.json">기본 설계값</span>}
                  {detail.nominal.cameras && (
                    <span className="badge" data-testid="cam-badge" title="DB: 카메라 배치와 홀짝(AB) 적층 보정">
                      카메라 {detail.nominal.cameras.layout}대
                      {detail.nominal.cameras.points.some((p) => p.off) ? ` · ${detail.nominal.cameras.points.filter((p) => p.off).map((p) => p.channel).join(',')} OFF` : ''}
                      {detail.nominal.cameras.stacking === 'Y' ? ` · Y 적층 보정 ${fmt(detail.nominal.cameras.ab_stack[1], 0)} µm` : detail.nominal.cameras.stacking === 'X' ? ' · X 적층(DB 보정값)' : ''}
                    </span>
                  )}
                  {ui.gfx === 'auto' && light && <span className="badge" data-testid="gfx-auto">경량 (자동)</span>}
                </BadgeRow>
                <CamPanel cams={cams} view={view} uid={detail.uid} />
                <div className="overlay bl" data-testid="legend"><Legend spec={colorSpec} /></div>
                <div className="overlay br small muted hint-3d" data-testid="hint-3d" title="RC5 2.5: 3D 만 차트 조작 규칙의 예외">3D: 끌기 = 회전 · 휠 = 확대 · 오른쪽 끌기 = 이동</div>
                {hoverXY && hover != null && hover < n && (
                  <div className="tooltip" style={{ left: hoverXY[0], top: hoverXY[1] }}>
                    <b>층 {L.layer_idx[hover]}</b> ({isOdd(L, hover) ? '홀수층' : '짝수층'}{L.grade ? ` · LayerGrad ${L.grade[hover]}` : ''})<br />
                    t = ({fmt(L.tx[hover], 2)}, {fmt(L.ty[hover], 2)}) µm<br />
                    회전 변위 {fmt(L.rot[hover], 2)} µm · 간격 변화 Δx {fmt(L.dx[hover], 2)} · Δy {fmt(L.dy[hover], 2)} µm
                    {L.outlier_corner[hover] >= 0 && <><br />측정의심: {cornerLabel(detail.nominal, L.outlier_corner[hover])}</>}
                    {colorSpec.quality && <><br /><span data-testid="tip-quality">{qualityTip(colorSpec, hover)}</span></>}
                  </div>
                )}
              </div>
              <div className="bar-prof">
                <EventRail detail={detail} segs={segs ?? null} yMap={yMap} on={ui.showAnalysis} decisive={dec ?? null} recurring={ctx?.recurring ?? null} />
                {!ui.profFold && (profTab === 'layer' || !ui.barFp) && <LayerProfiles detail={detail} yMap={wide ? yMap : null} shown={shownLayers} ghost={ghost} segs={ui.showAnalysis ? segs ?? null : null} />}
                {!ui.profFold && profTab === 'fp' && ui.barFp && <FpAll detail={detail} />}
              </div>
            </div>

            <div className="bar-ctl">
              <LayerControl L={L} vis={vis} parity={ui.parity}
                ticks={ui.showAnalysis ? stopLayers([...eventMarks(segs), ...decisiveMarks(dec)]) : []} />  {/* K6: the same stops as the rail */}
              <MaInput />
              <ScaleControl thickness={detail.nominal.layer_thickness_um} />
                {/* E1: fold the profiles — the 3D takes the full width (1280 px screens); kept in this browser */}
                <button type="button" className="btn sm" data-testid="prof-fold" aria-pressed={ui.profFold}
                  title={ui.profFold ? '층 프로파일 펼치기' : '층 프로파일 접기 — 3D 를 전체 폭으로'}
                  onClick={() => { const v = !ui.profFold; ui.set({ profFold: v }); store('ui.profFold', v ? '1' : null); }}>
                  {ui.profFold ? '◂ 프로파일' : '프로파일 접기 ▸'}
                </button>
                {!ui.profFold && ui.barFp && (  // W8: the profile area shows the layer components or every camera's FP (RC7 5-3: only with [3D 표시 ▾] ④ 의 FP 차트)
                  <span className="seg" role="tablist" aria-label="프로파일" data-testid="prof-tabs">
                    {([['layer', '층 성분 (Layer)'], ['fp', 'FP 전체 (All FP)']] as const).map(([k, l]) => (
                      <button key={k} type="button" role="tab" aria-selected={profTab === k} className={profTab === k ? 'on' : ''}
                        data-testid={`prof-tab-${k}`} onClick={() => setProfTab(k)}>{l}</button>
                    ))}
                  </span>
                )}
              <span className="row" style={{ gap: 4 }}>
                <button type="button" className={`btn sm${ui.xyAuto ? ' on' : ''}`} data-testid="xy-auto" onClick={() => ui.set({ xyAuto: true, xyFitBar: null })} title="bar 마다 최대 편차가 사각형 폭의 약 15 % 가 되도록 편차 확대를 자동으로(기본)">자동 맞춤</button>
                <button type="button" className="btn sm" data-testid="xy-one" aria-label="편차 확대 ×1" title="실제 비율(×1): 반듯한 기둥 — 편차는 보이지 않음" disabled={ui.exaggeration === 1 && !ui.xyAuto} onClick={() => ui.set({ exaggeration: 1, xyAuto: false, xyFitBar: null })}>×1</button>
                <SaveViewDefault compact />
                <CompPicker />
              </span>
            </div>
            <FpDock detail={detail} />  {/* rc4 10 아래에 붙이기: the FP windows in a band under the profiles */}
          </section>

          <aside className="bar-side" aria-label="지수와 층 상세">
            {detail.margin && <div className="bar-side-top" data-testid="bar-side-top"><MarginCard detail={detail} /></div>}  {/* fix 27: always at the top */}
            <IndexCards detail={detail} cum={cum} head={ui.playLayer} cause={cause} baseline={ctx?.baseline ?? null} />
            <IndexStory detail={detail} />
            <ChainPanel detail={detail} />
            {ui.showAnalysis && <TrendTable detail={detail} segs={segs ?? null} />}
            <FpWindows detail={detail} />
            {ui.causeOpen && detail.margin && <CausePanel detail={detail} flow={ctx?.datum ?? null} onClose={() => ui.set({ causeOpen: false, focusCol: null, focusCam: null })} />}
            <LayerDetail detail={detail} cause={ui.causeOpen ? cause : null} />
            <Fold id="detail-indices" title="상세 지수 · 상면 겹침"><DetailIndices detail={detail} /><OverlapView detail={detail} />{/* B7 */}</Fold>
            <Fold id="parity-diff" title="홀/짝 분리 진단 (짝수층 − 홀수층)"><ParityDiff detail={detail} /></Fold>
          </aside>
        </div>
      )}
    </Shell>
  );
}

/** Camera lines of the 5 · 6 camera middle points (D2 2.9): design position + X · d per layer (µm); 보정값 adds the
 *  point's Datum. A camera OFF for the bar follows the OFF display: 추정 = the layer affine t + E·p, 0,0 = the design
 *  position, 측정값 = the DB values at true scale. */
function middlePoints(detail: BarDetail, X: number, off: OffMode, abs: boolean): Partial<Record<CamPos, Pt[]>> {
  const out: Partial<Record<CamPos, Pt[]>> = {};
  const L = detail.layers;
  for (const p of detail.cams?.points ?? []) {
    if (p.corner !== 'mid') continue;
    const [px, py] = p.design_xy;
    const pos: CamPos = px < 0 ? 'ML' : 'MR';
    out[pos] = L.layer_idx.map((_, k) => {
      const odd = isOdd(L, k);
      const dat = abs ? (odd ? p.datum_odd : p.datum_even) : [0, 0];
      const datum: Pt = [dat[0] ?? 0, dat[1] ?? 0];
      if (p.off) {
        if (off === 'zero') return [px, py];
        if (off === 'raw') return [px + (p.x[k] ?? 0), py + (p.y[k] ?? 0)];
        // d = t + M (ξ, η) at the normalised position (D2 2.10): m_xx = Δx/2, m_yy = Δy/2, m_yx / m_xy = (shear ± rot)/2
        const xi = px / (detail.nominal.a_um || 1), eta = py / (detail.nominal.b_um || 1);
        const dx = L.tx[k] + (L.dx[k] * xi + (L.shear[k] - L.rot[k]) * eta) / 2;
        const dy = L.ty[k] + ((L.rot[k] + L.shear[k]) * xi + L.dy[k] * eta) / 2;
        return [px + datum[0] + X * dx, py + datum[1] + X * dy];
      }
      return [px + datum[0] + X * (p.dx[k] ?? NaN), py + datum[1] + X * (p.dy[k] ?? NaN)];
    });
  }
  return out;
}

/** 3D tooltip line of the GRADE / 마진율 colour: the value, its source (DB / 계산) and meaning. */
function qualityTip(spec: ColorSpec, k: number): string {
  const q = spec.quality!;
  const src = q.src[k];
  if (q.kind === 'grade') return q.grades[k] && src ? `GRADE ${gradeMeaning(q.grades[k]!, src)}` : 'GRADE 값 없음';
  const v = spec.values[k];
  return Number.isFinite(v) ? `min 마진율 ${fmt(v, 2)} % (${src === 'db' ? 'DB' : '계산'})` : 'min 마진율 값 없음';
}

function Legend({ spec }: { spec: ColorSpec }) {
  const q = spec.quality;
  if (spec.segLegend) {  // T4: one colour per trend segment of the lane
    return (
      <span className="badge" style={{ gap: 6 }} data-testid="legend-segment">
        {spec.label}
        {spec.segLegend.length ? spec.segLegend.map((g) => (
          <span key={g.label} className="row" style={{ gap: 2 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: g.color, display: 'inline-block' }} />{g.label}</span>
        )) : <span className="muted">추세 구간 없음 (회색 = 유지)</span>}
      </span>
    );
  }
  if (q?.kind === 'grade') {
    return (
      <span className="badge" style={{ gap: 6 }} data-testid="legend-grade">
        GRADE
        {GRADES.map((g) => (
          <span key={g} className="row" style={{ gap: 2 }} title={g === 'E' ? E_LEGEND : undefined}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: GRADE_COLORS[g], display: 'inline-block' }} />{g === 'E' ? E_LEGEND : g}
          </span>
        ))}
        <span className="row" style={{ gap: 2 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: GRADE_COLORS.none, display: 'inline-block' }} />값 없음</span>
      </span>
    );
  }
  if (q?.kind === 'margin') {
    const [a, b, c] = q.limits ?? [97, 94, 90];
    const stops = Array.from({ length: 21 }, (_, i) => { const [r, g, bb] = marginRgb(i * 5, a, b, c); return `rgb(${r | 0},${g | 0},${bb | 0})`; });
    return (
      <span className="badge" style={{ gap: 6 }} data-testid="legend-margin">
        min 마진율
        <span style={{ position: 'relative', display: 'inline-block', width: 120, height: 10 }}>
          <span style={{ position: 'absolute', inset: 0, borderRadius: 3, background: `linear-gradient(90deg, ${stops.join(',')})` }} />
          {[c, b, a].map((x, i) => (
            <span key={i} data-testid="legend-band" title={`${'CBA'[i]} 하한 ${fmt(x, 0)} %`}
              style={{ position: 'absolute', left: `${x}%`, top: -2, bottom: -2, width: 1, background: '#1C1F24' }} />
          ))}
        </span>
        0…100 % · C {fmt(c, 0)} / B {fmt(b, 0)} / A {fmt(a, 0)}{q.limits ? '' : ' (하한 없음)'} · 0 % 미만 = 허용 상자 밖 · 회색 = 값 없음
      </span>
    );
  }
  const stops = Array.from({ length: 11 }, (_, i) => {
    const v = spec.diverging ? -spec.vmax + (2 * spec.vmax * i) / 10 : (spec.vmax * i) / 10;
    return cssColor(colorAt(spec, v));
  });
  return (
    <span className="badge legend-1" style={{ gap: 6 }} title={`${spec.label} — ${spec.note}`}>
      {spec.label}
      <span style={{ display: 'inline-block', width: 60, height: 8, borderRadius: 3, flex: '0 0 auto', background: `linear-gradient(90deg, ${stops.join(',')})` }} />
      {spec.diverging ? `−${fmt(spec.vmax, 0)}…+${fmt(spec.vmax, 0)} ${spec.unit}` : `0…${fmt(spec.vmax, 1)} ${spec.unit}`}
    </span>
  );
}

/** X2 3D 성분 보기: [전체] or one or more layer components (their sum drawn) — a small menu (the toolbar stays one line). */
function CompPicker() {
  const comp = useUI((s) => s.comp3d);
  const which = useUI((s) => s.comp3dPart) as Part;
  const set = useUI((s) => s.set);
  const toggle = (c: Component) => set({ comp3d: comp.includes(c) ? comp.filter((x) => x !== c) : [...comp, c] });
  const label = (comp.length ? comp.map((c) => COMPONENT_KO[c as Component].split(' ')[0]).join('+') : '전체') + (which === 'both' ? '' : ` · ${PART_KO[which]}`);
  const on = comp.length > 0 || which !== 'both';
  return (
    <details className="menu comp3d" data-testid="comp3d" data-comp={comp.join(',')} data-part={which} title="3D 를 층 성분만으로 다시 그림 — 모든 성분의 합 = 전체, 추세 + 흔들림 = 성분">
      <summary className={`btn sm${on ? ' primary' : ''}`}>성분: {label} ▾</summary>
      <div className="menu-pop">
        <button type="button" className={`btn sm${on ? '' : ' primary'}`} data-testid="comp3d-all" onClick={() => set({ comp3d: [], comp3dPart: 'both' })}>전체 (측정 그대로)</button>
        <span className="seg" role="group" aria-label="추세 · 흔들림">
          {PARTS.map((p) => <button key={p} type="button" className={which === p ? 'on' : ''} data-testid={`comp3d-part-${p}`} title={p === 'trend' ? '추세 구간마다 맞춘 직선' : p === 'jitter' ? '성분 − 추세' : undefined}
            onClick={() => set({ comp3dPart: p })}>{PART_KO[p]}</button>)}
        </span>
        {COMPONENTS.map((c) => (
          <label key={c} className="row small" style={{ gap: 4 }}>
            <input type="checkbox" data-testid={`comp3d-${c}`} checked={comp.includes(c)} onChange={() => toggle(c)} />{COMPONENT_KO[c]}
          </label>))}
      </div>
    </details>
  );
}

/** RC6 MULTIWINDOW 2.2: another window points at another bar → a chip only (④ never follows a pointer); [열기] opens it. */
function PointerChip({ uid }: { uid: string }) {
  const other = usePointer((p) => (p.from !== WIN_ID && p.uid && p.uid !== uid ? p.uid : ''));
  const nav = useAppNav();
  if (!other) return null;
  return (
    <span className="chip small" data-testid="bar-pointer-chip" data-uid={other}>가리키는 곳: {other.split('|')[3] ?? other}
      <button type="button" className="btn sm" style={{ marginLeft: 4 }} data-testid="bar-pointer-open" onClick={() => nav(barHref(other))}>열기</button></span>
  );
}
