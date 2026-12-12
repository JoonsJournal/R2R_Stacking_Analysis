import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import './terms';
import { LoadSay } from './LoadSay';

// 대조표 재대조 A66 ~ A70 (12/12): a 404 · 409 says asking again gives the same and offers the ways elsewhere (no [다시 시도]);
// another failure offers [다시 시도] and no ways; a request cancelled reads as cancelled, not as a failure.
const html = (err: string | null) => renderToStaticMarkup(createElement(LoadSay, { err, label: '읽는 중', retry: () => {} }));

describe('LoadSay', () => {
  it('404 · 409: the same again — the ways, no retry', () => {
    for (const e of ['404 데이터셋 없음', '409 받는 중']) {
      const h = html(e);
      expect(h).toContain('다시 해도 같습니다');
      expect(h).toContain('load-say-way');
      expect(h).toContain('load-say-explorer');
      expect(h).not.toContain('load-say-retry');
      expect(h).toContain('불러오기 실패');
    }
  });
  it('another failure: retry, no ways', () => {
    const h = html('500 서버 오류');
    expect(h).toContain('load-say-retry');
    expect(h).not.toContain('load-say-way');
  });
  it('a cancelled request is said as cancelled', () => {
    const h = html('취소됨 (사용자)');
    expect(h).toContain('load-say-cancelled');
    expect(h).not.toContain('불러오기 실패');
  });
});
