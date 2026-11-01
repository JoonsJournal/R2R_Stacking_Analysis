import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api';
import { Placeholder } from './components/Shell';
import { useAsync } from './hooks';
import { useUI } from './store';
import { LoadModal } from './views/LoadModal';
import LoadView from './views/LoadView';
import RollView from './views/RollView';

const BarView = lazy(() => import('./views/BarView'));

/** First equipment of the active dataset (or ① when there is no data yet). */
function FirstEquipment({ to }: { to: 'roll' | 'bar' }) {
  const [eqs, err] = useAsync(() => api.equipments(), []);
  if (err) return <Navigate to="/data" replace />;
  if (!eqs) return <div className="empty">불러오는 중…</div>;
  if (!eqs.length) return <Navigate to="/data" replace />;
  return <Navigate to={to === 'roll' ? `/roll/${encodeURIComponent(eqs[0].equip_id)}` : `/bar/${encodeURIComponent(eqs[0].equip_id)}/${eqs[0].bar_from}`} replace />;
}

export default function App() {
  const version = useUI((s) => s.dsVersion);
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="empty">불러오는 중…</div>}>
        <Routes key={version}>
          <Route path="/" element={<FirstEquipment to="roll" />} />
          <Route path="/data" element={<LoadView />} />
          <Route path="/bar" element={<FirstEquipment to="bar" />} />
          <Route path="/bar/u/:uid" element={<BarView />} />
          <Route path="/bar/:eq/:bar" element={<BarView />} />
          <Route path="/roll" element={<FirstEquipment to="roll" />} />
          <Route path="/roll/:eq" element={<RollView />} />
          <Route path="/compare" element={<Placeholder title="④ 설비 비교" note="분산 분해 · 설비 지문 · 박스플롯 격자 (설계서 8.5)" />} />
          <Route path="/cause" element={<Placeholder title="⑤ 원인 탐색" note="설비 파라미터 정렬 · SHAP · 가설 카드 (설계서 8.6)" />} />
          <Route path="/monitor" element={<Placeholder title="⑥ 모니터링" note="설비 타일 · 알람 (설계서 8.7)" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <LoadModal />
    </BrowserRouter>
  );
}
