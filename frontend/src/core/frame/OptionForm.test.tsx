// Stage 4 step 12 (UI_05 Q7): the detail pane's option tab — the options the kind places there, grouped by whose they
// are; a number is kept only when it is a value the option takes; a list is off with where it is set (U-46).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { registerTerms } from '../terms';
import type { OptionDef } from '../windows/kind';
import { OptionForm } from './OptionForm';
import { numberOk } from './optionValue';

registerTerms({ 'test.of.a': '가', 'test.of.b': '나', 'test.of.c': '다', 'test.of.d': '라', 'test.of.e': '마', 'test.of.x': '엑스', 'test.of.y': '와이' }, 'test');
const O: OptionDef[] = [
  { key: 'a', term: 'test.of.a', scope: 'window', type: 'flag', initial: true, place: { detail: true } },
  { key: 'b', term: 'test.of.b', scope: 'kind', type: 'pick', values: [{ id: 'x', term: 'test.of.x' }, { id: 'y', term: 'test.of.y' }], initial: 'x', place: { detail: true } },
  { key: 'c', term: 'test.of.c', scope: 'kind', type: 'number', min: 5, max: 101, step: 2, initial: 31, place: { detail: true } },
  { key: 'd', term: 'test.of.d', scope: 'app', type: 'list', initial: null, place: { detail: true } },
  { key: 'e', term: 'test.of.e', scope: 'window', type: 'flag', initial: true, place: { ribbon: true } },
];
const R: OptionDef[] = [
  { key: 'r', term: 'test.of.a', scope: 'window', type: 'range', initial: null, place: { detail: true }, parse: (x) => (x ? { v: x } : { why: 'test.of.b' }), text: String, presets: [{ term: 'test.of.c', value: '1-2' }] },
  { key: 'l', term: 'test.of.b', scope: 'window', type: 'list', initial: null, place: { detail: true }, choices: [{ id: 'x', term: 'test.of.x' }, { id: 'y', term: 'test.of.y' }] },
];

describe('the option tab (step 12)', () => {
  const html = renderToStaticMarkup(<OptionForm options={O} value={{ a: true, b: 'y', c: 31 }} set={() => {}} />);
  it('the options placed in the detail pane only, grouped by whose they are (in that order)', () => {
    expect([...html.matchAll(/data-opt-row="(\w+)"/g)].map((m) => m[1])).toEqual(['a', 'b', 'c', 'd']);
    expect([...html.matchAll(/data-scope="(\w+)"/g)].map((m) => m[1])).toEqual(['window', 'kind', 'app']);
    expect(html).toContain('이 창만'); expect(html).toContain('같은 종류의 창 모두');
  });
  it('the values as they are: the check box · the pick\'s value pressed · the number', () => {
    expect(html).toMatch(/type="checkbox" data-opt="a" checked=""/);
    expect(html).toMatch(/aria-pressed="true"[^>]*data-opt="b.y"/);
    expect(html).toMatch(/value="31"/);
  });
  it('a list: off, with where it is set (U-46)', () => {
    expect(html).toMatch(/data-tip-off="[^"]+"[^>]*aria-disabled="true"/);
  });
  it('a number is kept only when the option takes it (within · on the step from min)', () => {
    const c = O[2];
    expect(['31', '5', '101', '7'].map((x) => numberOk(c, x))).toEqual([true, true, true, true]);
    expect(['6', '3', '103', '', 'x'].map((x) => numberOk(c, x))).toEqual([false, false, false, false, false]);
  });
  it('S4-50: a range is a field with its presets (the one in use pressed) and [풀기] · a list is a check box each and [모두]', () => {
    const h = renderToStaticMarkup(<OptionForm options={R} value={{ r: '1-2', l: ['y'] }} set={() => {}} />);
    expect(h).toMatch(/data-opt="r"[^>]*value="1-2"|value="1-2"[^>]*data-opt="r"/);
    expect(h).toMatch(/aria-pressed="true"[^>]*data-opt="r.preset"/);
    expect(h).toContain('data-opt="r.clear"');
    expect([...h.matchAll(/type="checkbox"[^>]*data-opt="l\.(\w)"( checked="")?/g)].map((m) => `${m[1]}${m[2] ? '*' : ''}`)).toEqual(['x', 'y*']);
    expect(h).toMatch(/aria-pressed="false"[^>]*data-opt="l.all"/);
  });
});
