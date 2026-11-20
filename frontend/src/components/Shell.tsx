import type { ReactNode } from 'react';
import { RecentMenu } from './RecentMenu';
import { ChangelogButton } from './Changelog';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api, useDatasetId } from '../api';
import { useAsync } from '../hooks';
import { lastScreen, useAppNav, withSticky } from '../lib/nav';
import { barWithLook, barWithTarget, causeWithLook, followOn, type FollowNotice, loadTarget, rollWithLook, rollWithTarget, screenUrl, setNotice } from '../lib/viewState';
import { lookedAt } from '../lib/link';
import { pickForSidebar, rollHref } from '../lib/pick';
import { FORMAT_KO, period } from '../lib/format';
import { appSettings } from '../lib/appSettings';
import { useUI } from '../store';
import { StatusBar } from './StatusBar';
import { WindowLayoutMenu } from './WindowLayoutMenu';

const STEPS = [
  { n: 1, label: '데이터 로드', to: '/data' },
  { n: 2, label: '적층 설비 보기', to: '/equipment' },
  { n: 3, label: '롤 보기', to: '/roll' },
  { n: 4, label: 'Bar 보기 (3D)', to: '/bar' },
  { n: 5, label: '원인 분석', to: '/cause' }, // (RC6 D25: 원인 탐색 → 원인 분석)
  { n: 6, label: '모니터링', to: '/monitor' },
];

/** This viewer's dataset (name · format · bars · period) with a switcher — the choice is per browser. */
function DatasetSwitch() {
  const version = useUI((s) => s.dsVersion);
  const current = useDatasetId();
  const nav = useAppNav();
  const [list, err, , retry] = useAsync(() => api.datasets(), [version]);
  const mine = list?.find((d) => d.id === current);
  if (err) return <span className="chip warn" title={err}>데이터셋 목록 실패 <button type="button" className="btn sm" onClick={retry}>다시 시도</button></span>;
  if (!list) return <span className="chip">데이터셋 …</span>;
  if (!list.length) return <span className="chip warn" data-testid="no-dataset">활성 데이터셋 없음 · ① 에서 로드</span>;
  return (
    <span className="row" style={{ gap: 6 }} title={mine ? `${FORMAT_KO[mine.format] ?? mine.format} · ${mine.source === 'db' ? `DB ${mine.site} · 시각 = ${mine.tz ?? '사이트'} 현지 · bar ${mine.n_files}개` : `파일 ${mine.n_files}개`} — 이 브라우저에서만 바뀝니다` : ''}>
      <label htmlFor="ds" className="small">데이터셋</label>
      <select id="ds" className="select sm" value={current ?? ''} style={{ maxWidth: 360 }}
        onChange={(e) => nav(`/roll?dataset=${encodeURIComponent(e.target.value)}`)}>
        {list.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name} · {FORMAT_KO[d.format] ?? d.format} · bar {d.n_bars} · {period(d.period)}
          </option>
        ))}
      </select>
      {mine?.notice && (
        <span className="chip warn" data-testid="storage-notice" title={mine.notice}>이전 형식으로 열림</span>
      )}
      {mine?.needs_reload && (
        <span className="chip warn" data-testid="needs-reload" title="rc5 계산 규칙(홀짝 열·측정값·Datum N=20 저장 지수) 이전에 로드한 DB 데이터셋입니다. ① 에서 같은 기간을 새 데이터셋으로 다시 로드하세요 — 서버 캐시가 있으면 재로드는 DB 를 다시 읽지 않습니다">
          다시 로드 필요
        </span>
      )}
    </span>
  );
}

export function Shell({ crumbs, right, children }: { crumbs?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const loc = useLocation();
  const ds = useDatasetId();
  const rollPick = useUI((s) => s.rollPick);
  // ③ in the sidebar = the rolls picked in ② (else the last pick of this dataset), like [③ 롤 보기로 비교];
  // without any pick ③ / ④ return to the last equipment · model · bar of this dataset
  // S1 · S2 · S3 (common 1장): a screen opens in its last state (this browser tab), ③ and ④ following the bar /
  // roll the viewer looked at last (setting "따라가기", on by default)
  // (worked out when clicked: ④ saves what it shows after this bar was drawn)
  // RC8 묶음 A (U-8): the set looked at (lib/link — the rolls chosen on any screen, the bar · layer chosen in any view or
  // window) decides ③ ④ ⑤; each screen keeps only its own settings (tab, metric …) from its last address
  const routeTo = (to: string): { to: string; notice: FollowNotice | null } => {
    const target = loadTarget(ds), look = followOn() ? lookedAt(ds) : null; // (따라가기 off: each screen as it was left)
    if (to === '/roll') {
      const saved = screenUrl('roll', ds) ?? lastScreen('roll', ds) ?? rollHref(pickForSidebar(ds, rollPick));
      const r = look ? rollWithLook(saved, look) : rollWithTarget(saved, target);
      return { to: withSticky(r.to || to), notice: r.notice };
    }
    if (to === '/bar') {
      const saved = screenUrl('bar', ds) ?? lastScreen('bar', ds);
      return { to: withSticky((look?.uid ? barWithLook(saved, look) : barWithTarget(saved, target)) || to), notice: null };
    }
    if (to === '/cause') return { to: withSticky(causeWithLook(null, look) || to), notice: null };
    if (to === '/equipment') return { to: withSticky(screenUrl('timeline', ds) || to), notice: null };
    return { to: withSticky(to), notice: null };
  };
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
