import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Placeholder } from './components/Shell';
import RollView from './views/RollView';

const BarView = lazy(() => import('./views/BarView'));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="empty">불러오는 중…</div>}>
        <Routes>
          <Route path="/" element={<Navigate to="/roll/EQ03" replace />} />
          <Route path="/data" element={<Placeholder title="① 데이터 로드" note="CSV 업로드·재스캔(POST /datasets/scan)·데이터 품질 요약" />} />
          <Route path="/bar" element={<Navigate to="/bar/EQ03/44" replace />} />
          <Route path="/bar/:eq/:bar" element={<BarView />} />
          <Route path="/roll" element={<Navigate to="/roll/EQ03" replace />} />
          <Route path="/roll/:eq" element={<RollView />} />
          <Route path="/compare" element={<Placeholder title="④ 설비 비교" note="분산 분해 · 설비 지문 · 박스플롯 격자 (설계서 8.5)" />} />
          <Route path="/cause" element={<Placeholder title="⑤ 원인 탐색" note="설비 파라미터 정렬 · SHAP · 가설 카드 (설계서 8.6)" />} />
          <Route path="/monitor" element={<Placeholder title="⑥ 모니터링" note="설비 타일 · 알람 (설계서 8.7)" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
