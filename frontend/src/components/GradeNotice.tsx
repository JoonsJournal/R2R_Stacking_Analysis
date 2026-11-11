// One-time chip (PLAN H5): the default colour index of ② ③ became the Grade quality. Dismissed once per browser.
import { useState } from 'react';
import { store, stored } from '../lib/browserStore';

const KEY = 'r2r.notice.gradeDefault';

export function GradeNotice() {
  const [open, setOpen] = useState(() => stored(KEY) !== '1');
  if (!open) return null;
  return (
    <span className="chip info" data-testid="grade-notice">
      기본 색이 Grade 품질(최종 등급)로 바뀌었습니다 — 형상 지수는 지수 선택의 "형상" 묶음에 있습니다
      <button type="button" className="btn sm" aria-label="안내 닫기" onClick={() => { store(KEY, '1'); setOpen(false); }}>✕</button>
    </span>
  );
}
