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
  it('two fences side by side: one fails, the other still draws · [다시] lets the failed one draw again (검토 S7-143)', () => {
    const a = new WinFence({ name: 'a', children: <i>a</i> }), b = new WinFence({ name: 'b', children: <i>b</i> });
    a.state = WinFence.getDerivedStateFromError(new Error('x'));
    expect(renderToStaticMarkup(<>{a.render()}{b.render()}</>)).toMatch(/data-win="a".*<i>b<\/i>/);
    let next: { err: string | null } | null = null;
    a.setState = ((u: { err: string | null }) => { next = u; }) as typeof a.setState;
    const retry = (a.render() as { props: { children: { props: { onClick?: () => void } }[] } }).props.children.find((c) => c?.props?.onClick);
    retry?.props.onClick?.();
    expect(next).toEqual({ err: null });
    a.state = next!;
    expect(renderToStaticMarkup(<>{a.render()}</>)).toBe('<i>a</i>');
  });
});
