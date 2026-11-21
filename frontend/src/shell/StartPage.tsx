// v0.7.0 H7 (docs/v070/V070_06 5장 · V070_10 5장): "시작" — the four analyses as big buttons with one line each, 모니터링 greyed
// "준비 중", and the places looked at last (lib/recent). Lies over the screen; Esc or a choice closes it.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon, type IconName } from '../icons/Icon';
import { recent } from '../lib/recent';
import type { CmdCtx } from './cmdCore';
import { startPanel, useStartPanel } from './startPanel';

const CARDS: { to: '/equipment' | '/roll' | '/bar' | '/cause'; dom: string; icon: IconName; name: string; line: string }[] = [
  { to: '/equipment', dom: 'eq', icon: 'a-timeline', name: '설비 분석', line: '설비마다 bar 가 쌓인 때 · 설비 비교 · 품질 보고서' },
  { to: '/roll', dom: 'ro', icon: 'a-fprun', name: '롤 분석', line: '롤 매트릭스 · FP 연속 차트 · 롤 경향 · Datum · 층 히트맵 · 진단' },
  { to: '/bar', dom: 'ba', icon: 'a-3d', name: 'Bar 분석', line: 'bar 하나의 3D · 층 성분 · 형상 지수 · 요인 폭포 · FP 창' },
  { to: '/cause', dom: 'ca', icon: 'a-verdict', name: '원인 분석', line: '설비 쪽인지 롤 쪽인지 — 판정 · 후보 · 설비 대 롤 표' },
];

export function StartPage({ ctx }: { ctx: CmdCtx }) {
  const shown = useStartPanel();
  const loc = useLocation();
  useEffect(() => { startPanel.screen(loc.pathname); }, [loc.pathname]);
  useEffect(() => {
    if (!shown) return undefined;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') startPanel.close(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [shown]);
  if (!shown) return null;
  const places = recent();
  return (
    <div className="ns-start" data-testid="start" role="dialog" aria-label="시작">
      <div className="st-head"><b>시작</b><span className="grow" />
        <button type="button" className="ib" aria-label="시작 닫기" title="닫기 (Esc)" data-testid="start-close" onClick={() => startPanel.close()}><Icon name="x" size={12} /></button></div>
      <div className="st-cards">
        {CARDS.map((c) => (
          <button key={c.to} type="button" className="st-card" data-dom={c.dom} data-testid={`start-${c.dom}`} onClick={() => { startPanel.close(); ctx.screen(c.to); }}>
            <Icon name={c.icon} size={48} /><b>{c.name}</b><span>{c.line}</span>
          </button>))}
        <div className="st-card off" aria-disabled title="설비의 지금 상태를 지켜보는 화면입니다. 다음 판에서 엽니다." data-testid="start-mon">
          <Icon name="a-monitor" size={48} /><b>모니터링 <span className="soon">준비 중</span></b><span>설비의 지금 상태를 지켜봄 — 다음 판에서</span></div>
      </div>
      <div className="st-recent">
        <b>최근에 본 것</b>
        {places.length ? places.map((p) => (
          <button key={p.href} type="button" data-testid="start-recent" onClick={() => { startPanel.close(); ctx.go(p.href); }}>
            <Icon name={p.kind === 'bar' ? 'o-ba' : p.kind === 'roll' ? 'o-ro' : 'o-eq'} size={16} />{p.label}<span className="i3">{new Date(p.at).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
          </button>)) : <span className="st-none">아직 없습니다 — 탐색기에서 고르거나 위의 분석을 여세요</span>}
      </div>
    </div>
  );
}
