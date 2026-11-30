import { useWinHost } from '../lib/winStore';
import type { ReactNode } from 'react';
import { RecentMenu } from './RecentMenu';
import { ChangelogButton } from './Changelog';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { setNotice } from '../lib/viewState';
import { appSettings } from '../lib/appSettings';
import { useScreenRoute } from '../lib/screenRoute';
import { DatasetSwitch } from './DatasetSwitch';
import { StatusBar } from './StatusBar';
import { WindowLayoutMenu } from './WindowLayoutMenu';
import { useShellMode } from '../lib/shellMode';
import { NewShell } from '../shell/NewShell';

const STEPS = [
  { n: 1, label: '데이터 로드', to: '/data' },
  { n: 2, label: '적층 설비 보기', to: '/equipment' },
  { n: 3, label: '롤 보기', to: '/roll' },
  { n: 4, label: 'Bar 보기 (3D)', to: '/bar' },
  { n: 5, label: '원인 분석', to: '/cause' }, // (RC6 D25: 원인 탐색 → 원인 분석)
  { n: 6, label: '모니터링', to: '/monitor' },
];

function OldShell({ crumbs, right, children }: { crumbs?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const loc = useLocation();
  const routeTo = useScreenRoute();
  const navigate = useNavigate();
  const href = (to: string) => routeTo(to).to;
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" data-testid="app-name" title={appSettings().app_tagline || undefined}>{appSettings().app_name || 'Sherlock BARo ANDA'}</div>
        <div className="crumbs">{crumbs}</div>
        {right}
        <ChangelogButton />
        <WindowLayoutMenu />{/* RC6 7-4 */}
        <DatasetSwitch />
      </header>
      <div className="body">
        <nav className="nav" aria-label="분석 단계">
          <div className="title">분석 단계</div>
          {STEPS.map((s) => (
            <NavLink key={s.n} to={href(s.to)} title={s.label} className={() => (loc.pathname.startsWith(s.to) ? 'active' : '')}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // a new tab: the address as drawn
                e.preventDefault();
                const r = routeTo(s.to);
                setNotice(r.notice);
                navigate(r.to);
              }}>
              <span className="num">{s.n}</span>
              {s.label}
            </NavLink>
          ))}
          <StatusBar />
          <RecentMenu />
          <div className="nav-foot">로드 후: 설비 1대 → ③ 롤 보기, 여러 대 → ② 적층 설비 보기 (로드 창에서 "항상 ③")</div>
        </nav>
        <main className="main" data-zoom-guard={/^\/(roll|bar|roll-fp|fp-window)/.test(loc.pathname) ? 1 : undefined}>{children}</main>
      </div>
    </div>
  );
}

/** v0.7.0 (plan 2.2): every screen is wrapped by one frame — the new one, or the old one by `?shell=old`. */
export function Shell(props: { crumbs?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const mode = useShellMode();
  // (7단계 차례 3: a screen drawn inside a 2판 window — the window is its frame; no shell of its own)
  if (useWinHost()) return <>{props.children}</>;
  return mode === 'old' ? <OldShell {...props} /> : <NewShell {...props} />;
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
