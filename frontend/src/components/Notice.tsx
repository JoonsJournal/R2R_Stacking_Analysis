// Notices (toasts) and the in-page confirm dialog (no browser confirm(): it blocks the page).
import { useEffect } from 'react';
import { useUI } from '../store';

export function Toasts() {
  const notices = useUI((s) => s.notices);
  const set = useUI((s) => s.set);
  useEffect(() => {
    if (!notices.length) return;
    const t = setTimeout(() => set({ notices: notices.slice(1) }), 8000);
    return () => clearTimeout(t);
  }, [notices, set]);
  if (!notices.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {notices.map((n) => (
        <div key={n.id} className="toast" role="status" data-testid="toast">
          <span style={{ flex: 1 }}>{n.text}</span>
          <button type="button" className="btn sm" aria-label="닫기" onClick={() => set({ notices: notices.filter((x) => x.id !== n.id) })}>✕</button>
        </div>
      ))}
    </div>
  );
}

/** Shared-data change: every viewer of the dataset is affected, so the dialog says so. */
export function ConfirmDialog({ title, body, confirm, danger, onConfirm, onCancel,
  warning = '다른 사용자에게도 적용됩니다 — 이 서버에 접속한 모든 사람이 같은 데이터를 봅니다.' }: {
  title: string; body?: string; confirm: string; danger?: boolean; onConfirm: () => void; onCancel: () => void; warning?: string;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onCancel]);
  return (
    <div className="confirm-back" onClick={onCancel}>
      <div className="confirm" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <b>{title}</b>
        {body && <div className="small">{body}</div>}
        <div className="warn-line small">{warning}</div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn sm" onClick={onCancel}>취소</button>
          <button type="button" className={`btn sm ${danger ? 'danger' : 'primary'}`} onClick={onConfirm} autoFocus>{confirm}</button>
        </div>
      </div>
    </div>
  );
}
