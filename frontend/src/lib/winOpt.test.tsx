// Step 4: the chart's options and view through one hook each — with no host (the old frame) exactly what it read before
// (its session state · its own pair · the app's one store); with a window host (the 2판 frame) the host's values, and the
// app's store is not read.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useUI } from '../store';
import { useWinOpt, useWinOptOr, WinOptContext, type WinOptHost } from './winOpt';
import { useWinView, WinViewContext, type WinView } from './winView';

function Probe() {
  const [value] = useWinOpt('roll', 'fprun.value', 'actual');
  const [ma] = useWinOptOr('fprun.ma', [31, () => {}]);
  const V = useWinView();
  return <i>{`${value}|${ma}|${V.parity}|${V.zoom ? V.zoom.join('-') : 'none'}|${V.fpMark}|${V.hosted}`}</i>;
}
const host: WinOptHost = { get: (k) => ({ 'fprun.value': 'rel', 'fprun.ma': 51 } as Record<string, unknown>)[k], set: () => {} };
const view = { parity: 'odd', paritySplit: false, axisMode: 'layers', fpMark: 'line', fpJoinAll: false, zoom: [2, 5], playing: 'stopped',
  setParity: () => {}, setParitySplit: () => {}, setZoom: () => {}, setFpMark: () => {}, setFpJoinAll: () => {}, now: () => ({ zoom: [2, 5], playing: 'stopped' }), dataset: 'ds1', hosted: true } as WinView;

describe('a window\'s options and view from outside (step 4)', () => {
  it('no host: the old frame\'s own values — its first values; the view is the app\'s store (read and written)', () => {
    let V: WinView | null = null;
    function Grab() { V = useWinView(); return null; }
    expect(renderToStaticMarkup(<Probe />)).toMatch(/^<i>actual\|31\|.*\|false<\/i>$/);
    renderToStaticMarkup(<Grab />);
    V!.setZoom([1, 3]); V!.setParity('even'); V!.setParitySplit(true);
    const s = useUI.getState();
    expect([s.rollZoom, s.parity, s.paritySplit]).toEqual([[1, 3], 'even', true]);
    useUI.getState().set({ animState: 'paused' });
    expect(V!.now()).toEqual({ zoom: [1, 3], playing: 'paused' });
    expect(V!.dataset).toBeNull();
  });
  it('a host: the window\'s values — not the app\'s store', () => {
    const html = renderToStaticMarkup(<WinOptContext.Provider value={host}><WinViewContext.Provider value={view}><Probe /></WinViewContext.Provider></WinOptContext.Provider>);
    expect(html).toBe('<i>rel|51|odd|2-5|line|true</i>');
  });
  it('a host that has no value for a key: the first value', () => {
    const none: WinOptHost = { get: () => undefined, set: () => {} };
    expect(renderToStaticMarkup(<WinOptContext.Provider value={none}><Probe /></WinOptContext.Provider>)).toContain('<i>actual|31|');
  });
});
