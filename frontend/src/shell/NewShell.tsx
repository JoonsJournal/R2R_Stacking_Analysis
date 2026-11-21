// v0.7.0 new frame (docs/V070_PLAN.md 2 · docs/v070/V070_06 1장): title bar · ribbon · explorer | document · status bar.
// It only wraps the screens: the addresses, the one selection (lib/link · lib/viewState) and every in-screen tool stay
// as in v0.6 (plan 2.1 · 2.3). G0: the skeleton — later bundles fill the ribbon (G2), the explorer (G3), the tabs (G4)
// and the status bar (G5).
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { appSettings } from '../lib/appSettings';
import { setShellMode } from '../lib/shellMode';
import { setNotice } from '../lib/viewState';
import { useScreenRoute } from '../lib/screenRoute';
import { DatasetSwitch } from '../components/DatasetSwitch';
import { StatusBar } from '../components/StatusBar';
import { Icon } from '../icons/Icon';
import { screenDomain } from './domain';
import './shell.css';

const SCREENS = [
  { to: '/data', label: '데이터' },
  { to: '/equipment', label: '설비 분석' },
  { to: '/roll', label: '롤 분석' },
  { to: '/bar', label: 'Bar 분석' },
  { to: '/cause', label: '원인 분석' },
];

export function NewShell({ crumbs, right, children }: { crumbs?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const loc = useLocation();
  const navigate = useNavigate();
  const routeTo = useScreenRoute();
  const go = (to: string) => {
    const r = routeTo(to);
    setNotice(r.notice);
    navigate(r.to);
  };
  return (
    <div className="app nshell" data-shell="new" data-dom={screenDomain(loc.pathname)}>
      <header className="ns-title">
        <div className="ns-brand" title={appSettings().app_tagline || undefined}><Icon name="a-mark" size={20} /><span data-testid="app-name">{appSettings().app_name || 'Sherlock BARo ANDA'}</span></div>
        <span className="ns-dev">개발 버전</span>
        <span className="ns-fill" />
        <button type="button" className="ns-tbtn" data-testid="shell-to-old" title="v0.6 의 옛 틀로 돌아갑니다 — 이 브라우저에 기억 (주소 끝의 ?shell=new 로 다시 새 틀)"
          onClick={() => setShellMode('old')}>옛 틀</button>
      </header>
      <nav className="ns-ribbon-tabs" aria-label="리본 탭">
        {SCREENS.map((s) => (
          <button key={s.to} type="button" className={loc.pathname.startsWith(s.to) ? 'on' : ''} onClick={() => go(s.to)}>{s.label}</button>
        ))}
      </nav>
      <div className="ns-body">
        <main className="ns-doc">
          <div className="ns-screenbar">
            <div className="crumbs">{crumbs}</div>
            {right}
            <DatasetSwitch />
          </div>
          <div className="main" data-zoom-guard={/^\/(roll|bar|roll-fp|fp-window)/.test(loc.pathname) ? 1 : undefined}>{children}</div>
        </main>
      </div>
      <footer className="ns-status"><StatusBar /></footer>
    </div>
  );
}
