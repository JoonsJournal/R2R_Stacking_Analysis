// U-212 (검토 S8-19a §2-4 · §2-5 · §3): the '돌려 보기' row — each camera its four (pressed = its angle) · '넷 모두' · the marks
// (data-degs · data-cams · data-deg only with one angle) · the head names each camera's angle · a rule per angle · 만약 보기 for one camera only.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TurnBar, TurnHead } from './TurnBar';

const w = (_k: string, _s: Record<string, string | number>, f: string) => f;
const attr = (h: string, testid: string, name: string) => { const m = h.match(new RegExp(`<[^>]*data-testid="${testid}"[^>]*>`)); const a = m?.[0].match(new RegExp(` ${name}="([^"]*)"`)); return a ? a[1] : null; };
const pressed = (h: string, testid: string) => attr(h, testid, 'aria-pressed');

describe('U-212 — TurnBar · TurnHead', () => {
  it('a mixed value: each camera its angle pressed · the marks · no data-deg', () => {
    const h = renderToStaticMarkup(<TurnBar turn={{ degs: { FP1: 180, FP3: 90 } }} set={() => {}} w={w} />);
    expect(attr(h, 'turn-bar', 'data-degs')).toBe('FP1:180,FP3:90');
    expect(attr(h, 'turn-bar', 'data-cams')).toBe('FP1,FP3');
    expect(attr(h, 'turn-bar', 'data-deg')).toBeNull();
    expect(pressed(h, 'turn-deg-FP1-180')).toBe('true'); expect(pressed(h, 'turn-deg-FP1-90')).toBe('false');
    expect(pressed(h, 'turn-deg-FP2-0')).toBe('true'); expect(pressed(h, 'turn-deg-FP3-90')).toBe('true');
    for (const g of [0, 90, 180, 270]) expect(pressed(h, `turn-all-${g}`)).toBe('false'); // (the four not at one angle)
    expect(h).not.toContain('turn-why');
  });

  it("one angle: data-deg written · '넷 모두' pressed when the four share it · none: data-deg 0 and '끔' pressed", () => {
    const one = renderToStaticMarkup(<TurnBar turn={{ degs: { FP1: 90, FP2: 90, FP3: 90, FP4: 90 } }} set={() => {}} w={w} />);
    expect(attr(one, 'turn-bar', 'data-deg')).toBe('90'); expect(pressed(one, 'turn-all-90')).toBe('true');
    const none = renderToStaticMarkup(<TurnBar turn={{ degs: {} }} set={() => {}} w={w} />);
    expect(attr(none, 'turn-bar', 'data-deg')).toBe('0'); expect(attr(none, 'turn-bar', 'data-degs')).toBe(''); expect(pressed(none, 'turn-all-0')).toBe('true');
  });

  it('the mirror on: every angle off with the reason · 끔 still pressable', () => {
    const h = renderToStaticMarkup(<TurnBar turn={{ degs: {} }} set={() => {}} w={w} off="거울" />);
    expect(attr(h, 'turn-deg-FP2-90', 'disabled')).not.toBeNull(); expect(attr(h, 'turn-all-180', 'disabled')).not.toBeNull();
    expect(attr(h, 'turn-deg-FP2-0', 'disabled')).toBeNull();
    expect(h).toContain('data-testid="turn-why"');
  });

  it('the head: each camera its angle · a rule per angle in use · 만약 보기 only with one camera', () => {
    const h = renderToStaticMarkup(<TurnHead turn={{ degs: { FP3: 90, FP1: 180, FP2: 270 } }} off={() => {}} w={w} whatif={() => {}} />);
    expect(h).toContain('돌려 보기 — FP1 180° · FP2 270° · FP3 90° · 보이기만(판정 · 등급 그대로)');
    for (const g of [90, 180, 270]) expect(h).toContain(`data-testid="turn-rule-${g}"`);
    expect(attr(h, 'turn-whatif', 'disabled')).not.toBeNull();
    expect(attr(h, 'turn-whatif', 'title')).toBe('만약 보기는 카메라 하나씩 — 하나만 돌리세요');
    const one = renderToStaticMarkup(<TurnHead turn={{ degs: { FP3: 90 } }} off={() => {}} w={w} whatif={() => {}} />);
    expect(one).toContain('돌려 보기 — FP3 90° · 보이기만'); expect(attr(one, 'turn-whatif', 'disabled')).toBeNull();
    expect(one).not.toContain('turn-rule-180');
    expect(renderToStaticMarkup(<TurnHead turn={{ degs: {} }} off={() => {}} w={w} />)).toBe('');
  });
});
