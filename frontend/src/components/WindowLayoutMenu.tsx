// RC6 7-4 [창 배치 ▾] (RC6_MULTIWINDOW 7): open the remembered separate windows again, keep the current layout under one of
// two names, open a kept one. A blocked popup and more than five windows each get one line.
import { useState } from 'react';
import { MAX_QUIET, openLayout, remembered, saveSlot, slotName } from '../lib/windowLayout';

export function WindowLayoutMenu() {
  const [note, setNote] = useState<string | null>(null);
  const [, bump] = useState(0);
  const now = remembered();
  const open = (slot?: 1 | 2) => {
    const n = remembered(slot).length;
    if (!n) { setNote('기억한 창이 없습니다 — 별도 창을 열었다 닫으면 그 자리 · 크기 · 보던 화면을 기억합니다'); return; }
    const r = openLayout(slot);
    setNote([r.blocked ? `${r.blocked}개를 브라우저가 막았습니다 — 주소 줄 오른쪽에서 이 사이트의 팝업을 허용해 주세요` : `창 ${r.opened}개를 열었습니다`,
      r.total > MAX_QUIET ? `창이 ${r.total}개 — 창마다 데이터를 따로 들고 있어 메모리를 더 씁니다` : ''].filter(Boolean).join(' · '));
  };
  return (
    <details className="menu-inline" data-testid="layout-menu" onToggle={() => bump((x) => x + 1)}>
      <summary className="btn sm" data-testid="layout-open-menu" title="창 배치 — 별도 창들의 자리 · 크기 · 보던 화면">창 배치 ▾</summary>
      <div className="menu-pop small" style={{ position: 'absolute', right: 8, zIndex: 40, background: 'var(--panel, #fff)', border: '1px solid var(--border)', padding: 8, minWidth: 300 }}>
        <button type="button" className="btn sm" data-testid="layout-open" onClick={() => open()}>창 배치 열기 (기억한 창 {now.length}개)</button>
        {([1, 2] as const).map((n) => (
          <div key={n} className="row" style={{ gap: 6, marginTop: 6 }}>
            <button type="button" className="btn sm" data-testid={`layout-open-${n}`} disabled={!remembered(n).length} onClick={() => open(n)}>{slotName(n)} 열기 ({remembered(n).length})</button>
            <button type="button" className="btn sm" data-testid={`layout-save-${n}`} disabled={!now.length}
              onClick={() => { const k = saveSlot(n, slotName(n)); setNote(`지금의 창 ${k}개를 "${slotName(n)}" 으로 기억했습니다`); bump((x) => x + 1); }}>지금을 "{slotName(n)}" 으로</button>
          </div>))}
        {note && <div data-testid="layout-note" style={{ marginTop: 6 }}>{note}</div>}
        <div className="muted" style={{ marginTop: 6 }}>다른 모니터의 자리는 브라우저가 허락할 때만 그대로 열립니다 — 아니면 본 창 옆에 열리니 한 번 옮겨 주세요</div>
      </div>
    </details>
  );
}
