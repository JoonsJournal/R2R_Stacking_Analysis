import { describe, expect, it } from 'vitest';
import { copyText } from './copy';
import { fileName, namePart, newId, stamp } from './names';
import { memoryRaw, openStore, placeOf } from './store';

describe('the storage face', () => {
  it('names its place by app and shape, and refuses bad names', () => {
    expect(placeOf('app', 1)).toBe('anda.app.ws1.');
    expect(() => placeOf('App', 1)).toThrow();
    expect(() => placeOf('a b', 1)).toThrow();
    expect(() => placeOf('app', 0)).toThrow();
  });
  it('keeps the later act: an older write does not overwrite a newer one', () => {
    const s = openStore('app', 1, memoryRaw());
    expect(s.put('k', 'new', 200, 'w2')).toBe('written');
    expect(s.put('k', 'old', 100, 'w1')).toBe('older');
    expect(s.read('k')).toEqual({ at: 200, by: 'w2', value: 'new' });
  });
  it('on the same time the window id later in character order wins — the bus order (review S3-1)', () => {
    const a = openStore('app', 1, memoryRaw()), b = openStore('app', 1, memoryRaw());
    // the same two acts arriving in opposite orders reach the same answer
    a.put('k', 'from w1', 200, 'w1'); a.put('k', 'from w2', 200, 'w2');
    b.put('k', 'from w2', 200, 'w2'); b.put('k', 'from w1', 200, 'w1');
    expect(a.read('k')?.value).toBe('from w2');
    expect(b.read('k')?.value).toBe('from w2');
    expect(b.put('k', 'from w1', 200, 'w1')).toBe('older');
    expect(b.put('k', 'again', 200, 'w2')).toBe('written'); // the same act again changes nothing harmful
  });
  it('removes by a tombstone that a lagging window cannot undo', () => {
    const s = openStore('app', 1, memoryRaw());
    s.put('k', 1, 100, 'w1');
    expect(s.gone('k', 150, 'w2')).toBe('written');
    expect(s.put('k', 2, 120, 'w1')).toBe('older');
    expect(s.read('k')).toEqual({ at: 150, by: 'w2', gone: true });
  });
  it("never touches another app's or another shape's keys", () => {
    const raw = memoryRaw();
    raw.setItem('anda.other.ws1.k', JSON.stringify({ at: 1, by: 'x', value: 1 }));
    raw.setItem('anda.app.ws2.k', JSON.stringify({ at: 1, by: 'x', value: 1 }));
    raw.setItem('other.frame.key', '{}');
    const s = openStore('app', 1, raw);
    s.put('k', 1, 5, 'w');
    expect(s.keys()).toEqual(['k']);
    expect(s.sweep(() => true)).toEqual(['k']);
    expect([raw.getItem('anda.other.ws1.k'), raw.getItem('anda.app.ws2.k'), raw.getItem('other.frame.key')].every((v) => v !== null)).toBe(true);
  });
  it('reads a broken record as nothing, and counts its bytes', () => {
    const raw = memoryRaw();
    raw.setItem('anda.app.ws1.bad', '{not json');
    const s = openStore('app', 1, raw);
    expect(s.read('bad')).toBeNull();
    s.put('k', 'v', 1, 'w');
    expect(s.size()).toBeGreaterThan(0);
  });
  it('lives without a browser store (a private window): ok is false, writes stay in memory', () => {
    const s = openStore('app', 1, null);
    expect(s.ok).toBe(false);
    expect(s.put('k', 1, 1, 'w')).toBe('written');
    expect(s.read('k')?.value).toBe(1);
  });
  it('a full store says so — apart from "a later act is kept" (review S3-2)', () => {
    const raw = memoryRaw();
    raw.setItem = () => { throw new Error('QuotaExceededError'); };
    expect(openStore('app', 1, raw).put('k', 1, 1, 'w')).toBe('full');
  });
});

describe('copying text', () => {
  it('uses the clipboard in a secure context', async () => {
    let got = '';
    expect(await copyText('a', { secure: true, clipboard: { writeText: async (t) => { got = t; } } })).toEqual({ ok: true, how: 'clipboard' });
    expect(got).toBe('a');
  });
  it('never calls the clipboard outside a secure context, and says when nothing could be done', async () => {
    let called = false;
    const r = await copyText('a', { secure: false, clipboard: { writeText: async () => { called = true; } } });
    expect(called).toBe(false);
    expect(r).toEqual({ ok: false, how: 'none', reason: 'no-document' });
  });
  it('the old way: a hidden text area and execCommand, the result told', async () => {
    const made: string[] = [];
    let removed = 0, focused = 0;
    const button = { focus: () => { focused++; } };
    const doc = {
      body: { appendChild: (n: { value: string }) => { made.push(n.value); }, removeChild: () => { removed++; } },
      activeElement: button,
      createElement: () => ({ value: '', style: {}, setAttribute() {}, select() {} }),
      getSelection: () => null,
      execCommand: (c: string) => c === 'copy',
    } as unknown as Document;
    expect(await copyText('b', { secure: false, doc })).toEqual({ ok: true, how: 'old-way' });
    expect([made, removed]).toEqual([['b'], 1]);
    expect(focused).toBe(1); // the focus goes back where it was (review S3-3)
    const blocked = { ...doc, execCommand: () => false } as unknown as Document;
    expect(await copyText('b', { secure: false, doc: blocked })).toEqual({ ok: false, how: 'old-way', reason: 'blocked' });
  });
});

describe('names', () => {
  it('file names: no character Windows refuses, spaces as _, a time stamp', () => {
    const at = new Date(2026, 10, 22, 9, 5);
    expect(stamp(at)).toBe('20261122_0905');
    expect(fileName({ term: '연속 차트', target: 'A/B: C?', at, ext: '.xlsx' })).toBe('연속_차트_A_B_C_20261122_0905.xlsx');
    expect(namePart('  ..con  ')).toBe('con_');
    expect(namePart('x'.repeat(100)).length).toBe(48);
    expect(() => fileName({ term: 't', at, ext: 'x y' })).toThrow();
  });
  it('ids: time + random, no crypto', () => {
    const a = newId(1000, () => 0.5), b = newId(1000, () => 0.25);
    expect(a).toBe(`${(1000).toString(36)}iiiiii`);
    expect(a).not.toBe(b);
    expect(newId()).toMatch(/^[0-9a-z]{12,}$/);
  });
});
