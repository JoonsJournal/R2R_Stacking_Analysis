// The workspace model on the invented process (core/testkit — 지어낸 보기): ARCH_01 6.3 – 6.7 · ARCH_시험 M-1 – M-3
// · review S3-22 – S3-26.
import { describe, expect, it } from 'vitest';
import { makeClock, memoryRaw, openStore, type Raw } from '../platform';
import { act } from '../targets/act';
import { keyOf, parseKey } from '../targets/types';
import { makeTree, ref } from '../testkit/process';
import { load, SHAPE_MARK } from './load';
import { busKind, K, needed, openWs, value } from './model';
import sample from './samples/shape-1.json';
import fileSample from './samples/file-2.json';
import { fromFile, openChanges } from './file';
import { allOf, shownTab } from './place';
import { boardsToTabs } from './up';
import { targetChanges, targetsOf, view } from './view';

const APP = 'test-app';
/** A clock that reads a time we set. */
const fixed = () => { let t = 0; const c = makeClock(() => t); return { c, at: (x: number) => { t = x; } }; };

describe('apply · receive — the acting window writes, the receiver only merges (ARCH_01 6.3 · 6.4)', () => {
  it('apply stamps, writes to storage and returns the bus message; receive does not write', () => {
    const raw = memoryRaw();
    const ca = fixed(); ca.at(10);
    const a = openWs('wa', openStore(APP, 1, raw), new Map(), ca.c), b = openWs('wb', openStore(APP, 1, raw));
    const { sent, unsaved } = a.apply([{ key: K.app('theme'), value: 'light' }]);
    expect([sent, unsaved]).toEqual([[{ key: 'app.theme', value: 'light', at: 10, by: 'wa' }], []]);
    expect(openStore(APP, 1, raw).read('app.theme')).toEqual({ at: 10, by: 'wa', value: 'light' });
    const before = raw.length;
    expect(b.receive(sent)).toEqual(['app.theme']);
    expect(raw.length).toBe(before);
    expect(value(b.model, 'app.theme')).toBe('light');
  });
  it('two replicas reach the same answer whatever order the acts arrive in (M-1, live windows)', () => {
    const ca = fixed(), cb = fixed();
    const a = openWs('wa', null, new Map(), ca.c), b = openWs('wb', null, new Map(), cb.c);
    ca.at(100); cb.at(101);
    const x = a.apply([{ key: K.groupView('g', 'zoom'), value: 2 }]).sent;
    const y = b.apply([{ key: K.groupView('g', 'zoom'), value: 3 }]).sent;
    a.receive(y); b.receive(x);
    expect([value(a.model, 'group.g.view.zoom'), value(b.model, 'group.g.view.zoom')]).toEqual([3, 3]);
    // the same time: the window id later in character order (the bus order)
    const cc = fixed(), cd = fixed(); cc.at(5); cd.at(5);
    const c = openWs('wa', null, new Map(), cc.c), d = openWs('wb', null, new Map(), cd.c);
    const p = c.apply([{ key: 'app.k', value: 'from wa' }]).sent, q = d.apply([{ key: 'app.k', value: 'from wb' }]).sent;
    c.receive(q); d.receive(p);
    expect([value(c.model, 'app.k'), value(d.model, 'app.k')]).toEqual(['from wb', 'from wb']);
  });
  it('storage keeps the later act even when the earlier one is written after it (S2-19: only a true interleave is left open)', () => {
    const raw = memoryRaw();
    const ca = fixed(), cb = fixed(); ca.at(100); cb.at(101);
    const a = openWs('wa', openStore(APP, 1, raw), new Map(), ca.c), b = openWs('wb', openStore(APP, 1, raw), new Map(), cb.c);
    b.apply([{ key: 'app.k', value: 'later' }]);
    a.apply([{ key: 'app.k', value: 'earlier' }]);
    expect(openStore(APP, 1, raw).read('app.k')?.value).toBe('later');
  });
  it('a tombstone is not undone by a lagging replica', () => {
    const ca = fixed(), cb = fixed();
    const a = openWs('wa', null, new Map(), ca.c), b = openWs('wb', null, new Map(), cb.c);
    ca.at(10); b.receive(a.apply([{ key: K.win('w1'), value: { kind: 'line' } }]).sent);
    ca.at(20); const closed = a.apply([{ key: K.win('w1'), gone: true }]).sent;
    cb.at(15); a.receive(b.apply([{ key: K.win('w1'), value: { kind: 'line', group: 'g' } }]).sent); // b had not seen the close
    b.receive(closed);
    expect([value(a.model, 'win.w1'), value(b.model, 'win.w1')]).toEqual([undefined, undefined]);
  });
  it('need: the keys where the other side holds a later act', () => {
    const ca = fixed(), cb = fixed();
    const a = openWs('wa', null, new Map(), ca.c), b = openWs('wb', null, new Map(), cb.c);
    ca.at(10); a.apply([{ key: 'app.x', value: 1 }, { key: 'app.y', value: 1 }]);
    cb.at(20); b.apply([{ key: 'app.x', value: 2 }]);
    expect(needed(a.model, b.heads())).toEqual(['app.x']);
    expect(needed(b.model, a.heads())).toEqual(['app.y']);
  });
  it('keys travel in the bus kind of their family', () => {
    expect(['set.s1', 'back.g', 'group.g.target', 'win.w1.opt', 'host.h1', 'app.theme', 'kind.k.opt.o'].map(busKind)).toEqual(['set', 'set', 'grp', 'win', 'ws', 'ws', 'ws']);
  });
});

describe("this window's own acts are never swallowed (review S3-23)", () => {
  it('two acts on one key in the same millisecond: the second one counts', () => {
    const c = fixed(); c.at(50);
    const a = openWs('wa', null, new Map(), c.c);
    a.apply([{ key: K.groupPos('g', 'depth-cm'), value: 1 }]);
    const s = a.apply([{ key: K.groupPos('g', 'depth-cm'), value: 2 }]).sent;
    expect([value(a.model, 'group.g.pos.depth-cm'), s[0].at]).toEqual([2, 51]);
  });
  it('the PC clock set back: the next act still wins over the previous one', () => {
    const c = fixed(); c.at(1000);
    const a = openWs('wa', null, new Map(), c.c);
    a.apply([{ key: 'app.k', value: 'before' }]);
    c.at(10); // the clock went back
    a.apply([{ key: 'app.k', value: 'after' }]);
    expect(value(a.model, 'app.k')).toBe('after');
  });
  it('a key stamped far ahead (another PC with a fast clock) is still changed by a click here', () => {
    const c = fixed(); c.at(100);
    const a = openWs('wa', null, new Map(), c.c);
    a.receive([{ key: 'app.k', value: 'ahead', at: 9_000_000, by: 'wz' }]);
    const s = a.apply([{ key: 'app.k', value: 'mine' }]).sent;
    expect([value(a.model, 'app.k'), s[0].at > 9_000_000]).toEqual(['mine', true]);
  });
});

describe('storage full — said, not silent (review S3-22)', () => {
  const full = (): Raw => { const r = memoryRaw(); r.setItem = () => { throw new Error('QuotaExceededError'); }; return r; };
  it('apply names the keys it could not keep; the replica and the bus still change', () => {
    const a = openWs('wa', openStore(APP, 1, full()));
    const r = a.apply([{ key: 'app.k', value: 1 }, { key: 'app.j', gone: true }]);
    expect([r.unsaved, r.sent.length, value(a.model, 'app.k')]).toEqual([['app.k', 'app.j'], 2, 1]);
  });
  it('an older build sharing the storage stops writing — decided by load (review S3-25), not by hand', () => {
    const raw = memoryRaw();
    openStore(APP, 2, raw).put('app.theme', 'dark', 1, 'w9'); // a newer build ran in this browser
    const l = load(APP, 1, {}, { raw });
    expect(l.newer).toBe(true);
    const a = openWs('wa', l.store, l.model);
    a.writable = !l.newer;
    a.apply([{ key: 'app.k', value: 1 }]);
    expect(openStore(APP, 1, raw).read('app.k')).toBeNull();
    expect(load(APP, 2, {}, { raw }).newer).toBe(false);
  });
});

describe('ids with a dot or a slash (review S3-24)', () => {
  it('a root from a file name keeps its keys apart', () => {
    const c = fixed(); c.at(1);
    const a = openWs('wa', null, new Map(), c.c);
    a.apply([{ key: K.rootOpt('day.2026-01-01.csv', 'ma'), value: 5 }, { key: K.rootOpt('day', '2026-01-01.csv'), value: 9 }]);
    const w = view(a.model);
    expect(w.roots['day.2026-01-01.csv']).toEqual({ ma: 5 });
    expect(w.roots.day).toEqual({ '2026-01-01.csv': 9 });
  });
  it("a pointer's key survives '/' and ':' in the root", () => {
    const r = { root: 'a/b:c.csv', kind: 'shelf', id: 'A:1' };
    expect(parseKey(keyOf(r))).toEqual(r);
    expect(keyOf(r)).not.toBe(keyOf({ root: 'a', kind: 'b:c.csv/shelf', id: 'A:1' }));
  });
});

describe('start without waiting · shapes (ARCH_01 6.5 · 6.6 · ARCH_시험 M-3)', () => {
  const putAll = (raw: Raw, shape: number, entries: Record<string, unknown>) => {
    const s = openStore(APP, shape, raw);
    for (const [k, e] of Object.entries(entries)) {
      if (k.startsWith('_')) continue;
      const r = e as { at: number; by: string; value?: unknown; gone?: true };
      if (r.gone) s.gone(k, r.at, r.by); else s.put(k, r.value, r.at, r.by);
    }
  };
  it('the stored sample of shape 1 is read whole — unknown keys kept, not dropped (M-3)', () => {
    const raw = memoryRaw();
    putAll(raw, 1, sample);
    const l = load(APP, 1, {}, { raw });
    expect([l.from, l.newer]).toEqual(['own', false]);
    const w = view(l.model);
    expect([w.app.theme, w.root, w.sets.s1.members[0].id, w.groups.g1.target, w.windows.w1.kind, w.windows.w1.opt, w.kinds.line, w.hosts.h1.frame])
      .toEqual(['dark', 'st1', 'A', 's1', 'line', { smooth: true }, { smooth: false }, true]);
    expect(value(l.model, 'future.thing')).toEqual({ kept: 'as it is' });
  });
  it('a newer shape copies up from the older place without changing it, and marks that it did', () => {
    const raw = memoryRaw();
    putAll(raw, 1, sample);
    const up1 = (m: Map<string, { at: number; by: string; value?: unknown; gone?: true }>) => {
      const out = new Map(m);
      const t = out.get('app.theme');
      if (t) out.set('app.look', { ...t }); // shape 2 renamed a key (invented)
      out.delete('app.theme');
      return out;
    };
    const before = openStore(APP, 1, raw).keys().sort();
    const l2 = load(APP, 2, { 1: up1 }, { raw });
    expect([l2.from, value(l2.model, 'app.look'), openStore(APP, 2, raw).read(SHAPE_MARK)?.value]).toEqual([{ copiedFrom: 1 }, 'dark', { shape: 2, copiedFrom: 1 }]);
    expect(openStore(APP, 1, raw).keys().sort()).toEqual(before); // the old place is untouched
    expect(value(load(APP, 1, {}, { raw }).model, 'app.look')).toBeUndefined(); // shape 1 does not see shape 2's place
  });
  it('a place swept bare is not copied up again (the mark stays)', () => {
    const raw = memoryRaw();
    putAll(raw, 1, sample);
    load(APP, 2, { 1: (m) => m }, { raw });
    const s2 = openStore(APP, 2, raw);
    s2.sweep((k) => k !== SHAPE_MARK); // everything but the mark is gone (e.g. tombstones swept)
    expect(load(APP, 2, { 1: (m) => m }, { raw }).from).toBe('own');
  });
  it('a missing step up is an error, not a silent empty workspace', () => {
    const raw = memoryRaw();
    putAll(raw, 1, sample);
    expect(() => load(APP, 3, { 1: (m) => m }, { raw })).toThrow(/shape 2 to 3/);
  });
  it('old tombstones are swept on start; recent ones stay', () => {
    const raw = memoryRaw();
    const s = openStore(APP, 1, raw);
    s.gone('win.old', 1000, 'w'); s.gone('win.new', 9000, 'w'); s.put('app.k', 1, 1000, 'w');
    const l = load(APP, 1, {}, { raw, now: 10000, keepTombsMs: 5000 });
    expect([l.swept, [...l.model.keys()].sort()]).toEqual([['win.old'], ['app.k', 'win.new']]);
  });
  it('a private window (no storage): starts empty and lives on the bus', () => {
    const l = load(APP, 1, {}, { raw: null });
    expect([l.store.ok, l.from]).toEqual([false, 'empty']);
  });
  it('the workspace file rc9 wrote (shape 2) opens whole — its windows · places · options · picks · separate window (M-3 · G9 §3)', () => {
    let n = 0;
    const r = fromFile(JSON.stringify(fileSample), { shape: 2, ups: { 1: boardsToTabs }, host: 'hX', newId: () => `n${++n}`, app: APP, keep: ['g1'] });
    if (r.err) throw new Error(r.err);
    const ws = openWs('wX', null);
    ws.apply(openChanges(ws.model, r, 'hX'));
    const w = view(ws.model), ids = allOf(w, 'hX');
    expect([ids.map((id) => w.windows[id].kind), ids.map((id) => w.windows[id].place?.at), shownTab(w, 'hX')]).toEqual([['line', 'grid', 'line', 'grid'], ['tab', 'float', 'tab', 'tab'], 'n1']);
    expect([w.windows.n1.opt, w.windows.n1.own, w.windows.n2.place?.rect, w.windows.n3.view?.v]).toEqual([{ smooth: true }, { zoom: 4 }, { x: 40, y: 30, w: 500, h: 360 }, { y: [0, 2] }]);
    expect([w.root, w.roots.st1, w.groups.g1.target, w.sets.s1.members.map((m) => m.id), w.groups.g1.pos, w.kinds.line]).toEqual(['st1', { unit: 'cm' }, 's1', ['A', 'A1'], { box: 'A1' }, { smooth: false }]);
    expect([r.roots, r.outs]).toEqual([[{ id: 'st1', stamp: '2026-12-17T09:00:00' }], [{ at: { x: 1600, y: 40, w: 800, h: 600 }, wins: ['n4'], tab: 'n4' }]]);
  });
});

describe('the bridge to core/targets — sets, steps back and targets under their own keys', () => {
  it('an act becomes only the changed keys; applied and viewed back it is the same', () => {
    const tree = makeTree();
    const a = openWs('wa', null);
    a.apply([
      { key: K.set('s1'), value: { id: 's1', origin: { how: 'explorer' }, members: [ref('shelf', 'A'), ref('shelf', 'B')], cur: null, span: null, fence: {}, kept: false, at: 0, by: 'wa' } },
      { key: K.groupTarget('g'), value: 's1' },
    ]);
    const before = targetsOf(view(a.model));
    const r = act(before, 'g', { op: 'replace', refs: [ref('shelf', 'C')] }, { at: 2, by: 'wa', newId: () => 'x', tree });
    const ch = targetChanges(before, r.model);
    expect(ch.map((c) => c.key).sort()).toEqual(['back.g', 'set.s1']);
    a.apply(ch);
    const after = targetsOf(view(a.model));
    expect(after.sets.s1.members.map((m) => m.id)).toEqual(['C']);
    expect(after.groups.g.back[0].members.map((m) => m.id)).toEqual(['A', 'B']);
  });
  it('a sync group that is gone takes its target and its step back with it (review S3-26)', () => {
    const before = { sets: {}, groups: { g: { target: 's1', back: [] } } };
    expect(targetChanges(before, { sets: {}, groups: {} })).toEqual([{ key: 'group.g.target', gone: true }, { key: 'back.g', gone: true }]);
  });
});

describe('small things from K3 (review S3-5 §3 · UI_05 Q3)', () => {
  it('shapesOf takes every regex character of the app name as itself', async () => {
    const { shapesOf } = await import('../platform');
    const raw = memoryRaw();
    raw.setItem('anda.a.b+c.ws2.x', '{}');   // the app 'a.b+c'
    raw.setItem('anda.aXb+c.ws3.x', '{}');   // '.' must not match any character
    raw.setItem('anda.a.bbc.ws4.x', '{}');   // '+' must not mean "one or more"
    expect(shapesOf('a.b+c', raw)).toEqual([2]);
  });
  it('an app option is one key each and comes out under appOpt', () => {
    const m = new Map([[K.appOpt('chart.mark'), { at: 1, by: 'w', value: true }], [K.app('newFrameGroup'), { at: 1, by: 'w', value: 'own' }]]);
    expect(K.appOpt('chart.mark')).toBe('app.opt.chart%2Emark');
    const w = view(m);
    expect(w.appOpt).toEqual({ 'chart.mark': true });
    expect(w.app).toEqual({ newFrameGroup: 'own' });
  });
});
