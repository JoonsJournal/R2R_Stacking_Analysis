import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

const STEPS = [
  { n: 1, label: '데이터 로드', to: '/data' },
  { n: 2, label: 'Bar 보기 (3D)', to: '/bar' },
  { n: 3, label: '롤 보기', to: '/roll' },
  { n: 4, label: '설비 비교', to: '/compare' },
  { n: 5, label: '원인 탐색', to: '/cause' },
  { n: 6, label: '모니터링', to: '/monitor' },
];

export function Shell({ crumbs, right, children }: { crumbs?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const loc = useLocation();
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">R2R Bar Shape Analyzer</div>
        <div className="crumbs">{crumbs}</div>
        {right}
        <span className="chip">합성 데이터</span>
      </header>
      <div className="body">
        <nav className="nav" aria-label="분석 단계">
          <div className="title">분석 단계</div>
          {STEPS.map((s) => (
            <NavLink key={s.n} to={s.to} className={() => (loc.pathname.startsWith(s.to) ? 'active' : '')}>
              <span className="num">{s.n}</span>
              {s.label}
            </NavLink>
          ))}
        </nav>
        <main className="main">{children}</main>
      </div>
    </div>
  );
}

export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <Shell>
      <section className="panel">
        <div className="panel-title">{title}</div>
        <div className="empty">
          <div>이 화면은 다음 단계에서 구현됩니다.</div>
          <div className="small">{note}</div>
        </div>
      </section>
    </Shell>
  );
}
