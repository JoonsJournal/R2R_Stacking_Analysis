// 5단계 차례 1 (UI_04 R-6): a window's tool row never drops a tool — past the tenth, the rest go in one ⋯ list.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WindowBox, type Button } from './parts';

const tools = (n: number): Button[] => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, icon: 'fit', term: 'core.cmd.open', run: () => {} }));
const box = (n: number) => renderToStaticMarkup(<WindowBox icon="fit" name="w" active summary="" count={1} tools={tools(n)} state={{ k: 'ok' }} />);

describe('the tool row (UI_04 R-6)', () => {
  it('ten or fewer: all drawn, no ⋯', () => {
    const h = box(10);
    expect((h.match(/data-cmd="t\d+"/g) ?? []).length).toBe(10);
    expect(h).not.toContain('win.toolsMore');
  });
  it('twelve: ten drawn and a ⋯ list for the other two (none dropped)', () => {
    const h = box(12);
    expect((h.match(/data-cmd="t\d+"/g) ?? []).length).toBe(10);
    expect(h).toContain('data-cmd="win.toolsMore"');
  });
});
