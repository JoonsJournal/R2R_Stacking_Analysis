import { type ReactNode, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api, type DatasetInfo } from '../api';
import { FORMAT_KO, period } from '../lib/format';
import { useUI } from '../store';

const STEPS = [
  { n: 1, label: '데이터 로드', to: '/data' },
  { n: 2, label: '롤 보기', to: '/roll' },
  { n: 3, label: 'Bar 보기 (3D)', to: '/bar' },
  { n: 4, label: '설비 비교', to: '/compare' },
  { n: 5, label: '원인 탐색', to: '/cause' },
  { n: 6, label: '모니터링', to: '/monitor' },
];

/** Active dataset (name · format · bars · period) with a switcher. */
function DatasetSwitch() {
  const version = useUI((s) => s.dsVersion);
  const bump = useUI((s) => s.bumpDataset);
  const nav = useNavigate();
  const [list, setList] = useState<DatasetInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.datasets().then(setList, () => setList([])); }, [version]);
  const active = list?.find((d) => d.active);
  if (!list) return <span className="chip">데이터셋 …</span>;
  if (!list.length) return <span className="chip">데이터셋 없음 · ① 에서 로드</span>;
  return (
    <span className="row" style={{ gap: 6 }} title={active ? `${FORMAT_KO[active.format] ?? active.format} · 파일 ${active.n_files}개` : ''}>
      <label htmlFor="ds" className="small">데이터셋</label>
      <select id="ds" className="select sm" value={active?.id ?? ''} disabled={busy} style={{ maxWidth: 360 }}
        onChange={async (e) => {
          setBusy(true);
          try {
            await api.activate(e.target.value);
            bump();
            nav('/roll');
          } finally { setBusy(false); }
        }}>
        {list.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name} · {FORMAT_KO[d.format] ?? d.format} · bar {d.n_bars} · {period(d.period)}
          </option>
        ))}
      </select>
      {busy && <span className="small muted">전환 중…</span>}
    </span>
  );
}

export function Shell({ crumbs, right, children }: { crumbs?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const loc = useLocation();
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">R2R Bar Shape Analyzer</div>
        <div className="crumbs">{crumbs}</div>
        {right}
        <DatasetSwitch />
      </header>
      <div className="body">
        <nav className="nav" aria-label="분석 단계">
          <div className="title">분석 단계</div>
          {STEPS.map((s) => (
            <NavLink key={s.n} to={s.to} title={s.label} className={() => (loc.pathname.startsWith(s.to) ? 'active' : '')}>
              <span className="num">{s.n}</span>
              {s.label}
            </NavLink>
          ))}
          <div className="nav-foot">② 롤 보기 = 로드 완료 후 기본 진입 화면</div>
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
