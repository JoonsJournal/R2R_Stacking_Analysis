// v0.7.0 new frame (docs/V070_PLAN.md 2 · docs/v070/V070_06 1장): title bar · ribbon · explorer | document · status bar.
// It only wraps the screens: the addresses, the one selection (lib/link · lib/viewState) and every in-screen tool stay
// as in v0.6 (plan 2.1 · 2.3). G2: title bar + ribbon (commands.ts); later bundles add the explorer (G3), the document
// tabs (G4) and the status bar (G5).
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDatasetId } from '../api';
import { withSticky } from '../lib/nav';
import { useScreenRoute } from '../lib/screenRoute';
import { setNotice } from '../lib/viewState';
import { DatasetSwitch } from '../components/DatasetSwitch';
import { StatusLine } from './StatusLine';
import { WindowLayoutMenu } from '../components/WindowLayoutMenu';
import { screenDomain } from './domain';
import { type CmdCtx, ribbonTabFor } from './commands';
import { Ribbon } from './Ribbon';
import { DocTabs } from './DocTabBar';
import { DetailPane } from './DetailPane';
import { FrameTip } from './FrameTip';
import { DbWindow } from './DbWindow';
import { StartPage } from './StartPage';
import { present } from './present';
import { browserMenuWanted, frameMenu } from './menus';
import { Explorer } from './Explorer';
import { useExplorerShown } from './explorerShown';
import { TitleBar } from './TitleBar';
import { HelpPanel, type PanelKind } from './HelpPanel';
import './shell.css';
import { useTheme } from '../lib/theme';

export function NewShell({ crumbs, right, children }: { crumbs?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const th = useTheme();
  const loc = useLocation();
  const navigate = useNavigate();
  const routeTo = useScreenRoute();
  const ds = useDatasetId();
  const exShown = useExplorerShown();
  useEffect(() => { // H7: Esc leaves 발표 보기 (the screens still get their Esc)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && present.on()) present.set(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  // R4-1: the height the screen can show — ③'s window layouts fill it (the window group, not the whole page)
  const scrollBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollBox.current;
    if (!el) return undefined;
    const set = () => el.style.setProperty('--ns-body-h', `${el.clientHeight}px`);
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [tab, setTab] = useState(() => ribbonTabFor(loc.pathname));
  const [panel, setPanel] = useState<PanelKind | null>(null);
  // the ribbon tab follows the screen when the screen changes (never a selection inside it — V070_04 1장)
  const lastScreen = useRef(screenDomain(loc.pathname));
  useEffect(() => {
    const d = screenDomain(loc.pathname);
    if (d !== lastScreen.current) { lastScreen.current = d; setTab(ribbonTabFor(loc.pathname)); }
  }, [loc.pathname]);
  const ctx: CmdCtx = useMemo(() => ({
    path: loc.pathname,
    sp: new URLSearchParams(loc.search),
    ds,
    screen: (to) => { const r = routeTo(to); setNotice(r.notice); navigate(r.to); },
    screenHref: (to) => routeTo(to).to,
    go: (to) => navigate(withSticky(to)),
    setParams: (p, replace) => {
      const sp = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(p)) { if (v == null) sp.delete(k); else sp.set(k, v); }
      navigate({ pathname: window.location.pathname, search: `?${sp}` }, { replace });
    },
    panel: setPanel,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [loc.pathname, loc.search, ds]);
  return (
    <div className="app nshell" data-shell="new" data-dom={screenDomain(loc.pathname)}
      onContextMenu={(e) => { // H2: our menu everywhere in the new frame (a place with its own menu has opened it already)
        if (e.defaultPrevented || browserMenuWanted(e.target)) return;
        e.preventDefault();
        frameMenu(e, ({ eq: '설비 분석', ro: '롤 분석', ba: 'Bar 분석', ca: '원인 분석', no: '화면' } as Record<string, string>)[screenDomain(loc.pathname)]);
      }}>
      <TitleBar ctx={ctx} onHelp={() => setPanel('help')} onSettings={() => setPanel('settings')} />
      <Ribbon ctx={ctx} tab={tab} setTab={setTab} />
      <div className="ns-body">
        {exShown && <Explorer ctx={ctx} />}
        <main className="ns-doc">
          <DocTabs ctx={ctx} />
          <StartPage ctx={ctx} />
          <div className="ns-scroll" ref={scrollBox} key={th /* (H5: the canvases draw again in the new theme) */}>
            <div className="ns-screenbar">
              <div className="crumbs">{crumbs}</div>
              {right}
              <WindowLayoutMenu />
              <DatasetSwitch />
            </div>
            <div className="main" data-zoom-guard={/^\/(roll|bar|roll-fp|fp-window)/.test(loc.pathname) ? 1 : undefined}>{children}</div>
          </div>
        </main>
        <DetailPane ctx={ctx} />
      </div>
      <footer className="ns-status"><StatusLine /></footer>
      <FrameTip />
      <DbWindow />
      {panel && <HelpPanel which={panel} onClose={() => setPanel(null)} />}
    </div>
  );
}
