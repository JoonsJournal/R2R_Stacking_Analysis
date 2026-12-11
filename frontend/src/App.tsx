import { SharedConfirmHost } from './lib/sharedSettings';
import { MainLink } from './components/MainLink';
import { ContextMenuHost } from './components/ContextMenu';
import { type ReactNode, lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, setApiDataset, useDatasetId } from './api';
import { LoadState } from './components/LoadState';
import { Toasts } from './components/Notice';
import { ViewSettingsSync } from './components/ViewSettings';
import { setAppSettings } from './lib/appSettings';
import { Placeholder } from './components/Shell';
import { useAsync } from './hooks';
import { store, stored, withSticky } from './lib/nav';
import { useUI } from './store';
import { LoadModal } from './views/LoadModal';
import LoadView from './views/LoadView';
import RollView from './views/RollView';
import TimelineView from './views/timeline/TimelineView';

const BarView = lazy(() => import('./views/BarView'));
const FpDetached = lazy(() => import('./views/bar/FpDetached'));
const FprunDetached = lazy(() => import('./views/roll/FprunDetached'));
const ChartDetached = lazy(() => import('./views/roll/ChartDetached'));
const AnimWindow = lazy(() => import('./views/roll/AnimWindow')); // RC6 5-1 애니메이션
const CauseView = lazy(() => import('./views/CauseView'));

/** First equipment of the viewer's dataset (or ① when there is no data yet). */
function FirstEquipment({ to }: { to: 'roll' | 'bar' }) {
  const ds = useDatasetId();
  const [eqs, err, , retry] = useAsync(() => (ds ? api.equipments() : Promise.resolve([])), [ds]);
  if (err) return <LoadState err={err} onRetry={retry} />;
  if (!eqs) return <LoadState err={null} />;
  if (!eqs.length) return <Navigate to={withSticky('/data')} replace />;
  return <Navigate to={withSticky(to === 'roll' ? `/roll/${encodeURIComponent(eqs[0].equip_id)}` : `/bar/${encodeURIComponent(eqs[0].equip_id)}/${eqs[0].bar_from}`)} replace />;
}

/** Which dataset this viewer sees: URL ?dataset= → this browser's last choice → the server's
 *  first-visit default. The server keeps no "active" dataset, so another viewer's choice never
 *  changes this screen. The choice is written back to the URL (reload / copied link = same view). */
function DatasetGate({ children }: { children: ReactNode }) {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const loc = useLocation();
  const version = useUI((s) => s.dsVersion);
  const set = useUI((s) => s.set);
  const notify = useUI((s) => s.notify);
  const [list, err, loading, retry] = useAsync(() => api.datasets(), [version]);
  const want = sp.get('dataset');
  const ids = new Set((list ?? []).map((d) => d.id));
  const mine = stored('dataset');
  // a dataset just made (a load that finished a moment ago) may be missing from a list fetched just
  // before (the list stays the previous one while it is fetched again): ask once more before calling it gone
  const recheck = useRef<string | null>(null);
  const pending = !!list && !!want && !ids.has(want) && (loading || recheck.current !== want);
  const chosen = !list || pending ? null
    : want && ids.has(want) ? want
      : mine && ids.has(mine) ? mine
        : list.find((d) => d.default)?.id ?? list[list.length - 1]?.id ?? null;
  setApiDataset(chosen); // before the children render: their first query already names it

  useEffect(() => {
    if (!list) return;
    if (pending) {
      if (!loading) {
        recheck.current = want;
        retry();
      }
      return;
    }
    if (want && !ids.has(want)) notify(`주소의 데이터셋(${want})이 서버에 없습니다 — 삭제되었을 수 있습니다. ${chosen ? '다른 데이터셋을 엽니다.' : ''}`);
    set({ dataset: chosen });
    store('dataset', chosen);
    if (chosen && want !== chosen) {
      // v0.7.0 B-1: from the address as it is now — a child's <Navigate> (e.g. an unknown path → / → /equipment) may have
      // moved on since this render, and writing the render's own address back would undo that move (left on a blank /)
      const now = new URLSearchParams(window.location.search);
      if (now.get('dataset') !== chosen) {
        now.set('dataset', chosen);
        navigate({ pathname: window.location.pathname, search: `?${now}`, hash: window.location.hash }, { replace: true, state: window.history.state?.usr });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, loading, chosen, want, loc.pathname]);

  if (err) return <LoadState err={err} onRetry={retry} />;
  if (!list || pending) return <LoadState err={null} label="데이터셋 목록을 불러오는 중…" />;
  // remount every screen when the viewer switches dataset (no stale state from the previous one)
  return <div key={chosen ?? 'none'} style={{ display: 'contents' }}><ViewSettingsSync ds={chosen} />{children}</div>;
}

/** The analysis settings (GET /settings, lib/appSettings) before any screen: no screen has its own copy. */
function SettingsGate({ children }: { children: ReactNode }) {
  const [s, err, , retry] = useAsync(() => api.settings().then((v) => {
    setAppSettings(v);
    if (v.app_name) document.title = v.app_name; // PLAN N1: the browser tab
    return v;
  }), []);
  if (err) return <LoadState err={err} onRetry={retry} />;
  if (!s) return <LoadState err={null} label="분석 설정을 불러오는 중…" />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <SettingsGate>
      <DatasetGate>
        <Suspense fallback={<LoadState err={null} />}>
          <Routes>
            <Route path="/" element={<Navigate to={withSticky('/equipment')} replace />} />
            <Route path="/data" element={<LoadView />} />
            <Route path="/bar" element={<FirstEquipment to="bar" />} />
            <Route path="/bar/u/:uid" element={<BarView />} />
            <Route path="/fp-window" element={<FpDetached />} />
            <Route path="/roll-fp" element={<FprunDetached />} />
            <Route path="/roll-chart" element={<ChartDetached />} />
            <Route path="/roll-anim" element={<AnimWindow />} />
            <Route path="/bar/:eq/:bar" element={<BarView />} />
            <Route path="/roll" element={<FirstEquipment to="roll" />} />
            <Route path="/roll/:eq" element={<RollView />} />
            <Route path="/equipment" element={<TimelineView />} />
            <Route path="/cause" element={<CauseView />} />{/* RC6 6 ⑤ 원인 분석 (D25) */}
            <Route path="/monitor" element={<Placeholder title="⑥ 모니터링" note="설비 타일 · 알람 (설계서 8.7)" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ContextMenuHost />
          <MainLink />
        </Suspense>
      </DatasetGate>
      <LoadModal />
      <SharedConfirmHost />
      </SettingsGate>
      <Toasts />
    </BrowserRouter>
  );
}
