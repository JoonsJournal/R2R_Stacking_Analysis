// v0.7.0 H4 (docs/v070/V070_09 1장): the DB connection window — ①'s DB load itself (site · range · preview · load · cancel ·
// margin check, U-50: nothing new) in a window with its steps on the left (1 연결 · 2 범위 · 3 받기) and the connection state
// at the bottom left — the only place it is shown (00 M-5). Site names only: no address · database · table (09 1.2).
import { useEffect } from 'react';
import { Icon } from '../icons/Icon';
import { StatusBar } from '../components/StatusBar';
import DbLoad from '../views/DbLoad';
import { useUI } from '../store';
import { dbWindow, useDbWindow } from './dbWindowState';

export function DbWindow() {
  const open = useDbWindow();
  const job = useUI((s) => s.jobSnap);
  const pv = useUI((s) => s.previewSnap);
  const site = useUI((s) => s.dbSite);
  useEffect(() => {
    if (!open) return undefined;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-back:not(.ns-dbwin)')) dbWindow.close(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!open) return null;
  const loading = !!job && ['running', 'queued', 'cancelling', 'done'].includes(job.status);
  const step = loading ? 3 : pv ? 2 : site ? 2 : 1;
  const steps = [['연결', '사이트를 고르면 연결을 확인'], ['범위', '설비 · 제품 모델 · 기간 → 조회 미리보기'], ['받기', '단계마다 진행 · 남은 시간 · 취소 — 창을 닫아도 계속']];
  return (
    <div className="modal-back ns-dbwin" role="dialog" aria-label="DB 연결" data-testid="db-window" onClick={(e) => { if (e.target === e.currentTarget) dbWindow.close(); }}>
      <div className="dbw">
        <aside className="dbw-rail">
          <b className="dbw-title"><Icon name="a-dbin" size={20} />DB 연결</b>
          <ol>{steps.map(([n, l], i) => (
            <li key={n} className={i + 1 === step ? 'on' : i + 1 < step ? 'done' : ''} data-testid={`db-step-${i + 1}`}><span className="no">{i + 1}</span><span><b>{n}</b><br /><span className="sub">{l}</span></span></li>))}</ol>
          <div className="dbw-conn" data-testid="db-window-conn"><StatusBar /></div>
        </aside>
        <section className="dbw-body">
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="ib" aria-label="DB 연결 창 닫기" data-testid="db-window-close" title="닫기 (Esc) — 받는 중이면 계속 받고 상태 줄에 보임" onClick={() => dbWindow.close()}><Icon name="x" size={12} /></button>
          </div>
          <DbLoad />
        </section>
      </div>
    </div>
  );
}
