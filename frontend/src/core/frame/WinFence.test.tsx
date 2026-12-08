// 검토 S7-141: the window's error fence — the error kept as the fence's state, its window said · [다시] lets it draw again.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WinFence } from './WinFence';
import '../terms';

describe('WinFence', () => {
  it('keeps the error and draws only that window as fenced', () => {
    expect(WinFence.getDerivedStateFromError(new Error('boom'))).toEqual({ err: 'boom' });
    const f = new WinFence({ name: 'w1', children: <b>ok</b> });
    expect(renderToStaticMarkup(<>{f.render()}</>)).toBe('<b>ok</b>');
    f.state = { err: 'boom' };
    const html = renderToStaticMarkup(<>{f.render()}</>);
    expect(html).toContain('data-testid="win-fence"');
    expect(html).toContain('data-win="w1"');
    expect(html).toContain('boom');
  });
});
