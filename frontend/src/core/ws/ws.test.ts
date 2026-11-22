// The workspace model on the invented process (core/testkit — 지어낸 보기): ARCH_01 6.3 – 6.7 · ARCH_시험 M-1 – M-3.
import { describe, expect, it } from 'vitest';
import { memoryRaw, openStore } from '../platform';
import { act } from '../targets/act';
import { makeTree, ref } from '../testkit/process';
import { load } from './load';
import { busKind, K, needed, openWs, value } from './model';
import sample from './samples/shape-1.json';
import { targetChanges, targetsOf, view } from './view';

const APP = 'test-app';

describe('apply · receive — the acting window writes, the receiver only merges (ARCH_01 6.3 · 6.4)', () => {
  it('apply stamps, writes to storage and returns the bus message; receive does not write', () => {
    const raw = memoryRaw();
    const a = openWs('wa', openStore(APP, 1, raw)), b = openWs('wb', openStore(APP, 1, raw));
    const sent = a.apply([{ key: K.app('theme'), value: 'light' }], 10);
    expect(sent).toEqual([{ key: 'app.theme', value: 'light', at: 10, by: 'wa' }]);
    expect(openStore(APP, 1, raw).read('app.theme')).toEqual({ at: 10, by: 'wa', value: 'light' });
    const before = raw.length;
    expect(b.receive(sent)).toEqual(['app.theme']);
    expect(raw.length).toBe(before);
    expect(value(b.model, 'app.theme')).toBe('light');
  });
  it('two replicas reach the same answer whatever order the acts arrive in (M-1, live windows)', () => {
    const a = openWs('wa', null), b = openWs('wb', null);
    const x = a.apply([{ key: K.groupView('g', 'zoom'), value: 2 }], 100);
    const y = b.apply([{ key: K.groupView('g', 'zoom'), value: 3 }], 101);
    a.receive(y); b.receive(x);
    expect([value(a.model, 'group.g.view.zoom'), value(b.model, 'group.g.view.zoom')]).toEqual([3, 3]);
    // the same time: the window id later in character order (the bus order)
    const c = openWs('wa', null), d = openWs('wb', null);
    const p = c.apply([{ key: 'app.k', value: 'from wa' }], 5), q = d.apply([{ key: 'app.k', value: 'from wb' }], 5);
    c.receive(q); d.receive(p);
    expect([value(c.model, 'app.k'), value(d.model, 'app.k')]).toEqual(['from wb', 'from wb']);
  });
  it('storage keeps the later act even when the earlier one is written after it (S2-19: only a true interleave is left open)', () => {
    const raw = memoryRaw();
    const a = openWs('wa', openStore(APP, 1, raw)), b = openWs('wb', openStore(APP, 1, raw));
    b.apply([{ key: 'app.k', value: 'later' }], 101);
    a.apply([{ key: 'app.k', value: 'earlier' }], 100);
    expect(openStore(APP, 1, raw).read('app.k')?.value).toBe('later');
  });
  it('a tombstone is not undone by a lagging replica', () => {
    const a = openWs('wa', null), b = openWs('wb', null);
    const made = a.apply([{ key: K.win('w1'), value: { kind: 'line' } }], 10);
    b.receive(made);
    const closed = a.apply([{ key: K.win('w1'), gone: true }], 20);
    a.receive(b.apply([{ key: K.win('w1'), value: { kind: 'line', group: 'g' } }], 15)); // b had not seen the close
    b.receive(closed);
    expect([value(a.model, 'win.w1'), value(b.model, 'win.w1')]).toEqual([undefined, undefined]);
  });
  it('an older build sharing the storage stops writing (read only) but still follows the bus', () => {
    const raw = memoryRaw();
    const a = openWs('wa', openStore(APP, 1, raw));
    a.writable = false;
    expect(a.apply([{ key: 'app.k', value: 1 }], 1).length).toBe(1);
    expect(openStore(APP, 1, raw).read('app.k')).toBeNull();
  });
  it('need: the keys where the other side holds a later act', () => {
    const a = openWs('wa', null), b = openWs('wb', null);
    a.apply([{ key: 'app.x', value: 1 }, { key: 'app.y', value: 1 }], 10);
    b.apply([{ key: 'app.x', value: 2 }], 20);
    expect(needed(a.model, b.heads())).toEqual(['app.x']);
    expect(needed(b.model, a.heads())).toEqual(['app.y']);
  });
  it('keys travel in the bus kind of their family', () => {
    expect(['set.s1', 'back.g', 'group.g.target', 'win.w1.opt', 'host.h1', 'app.theme', 'kind.k.opt.o'].map(busKind)).toEqual(['set', 'set', 'grp', 'win', 'ws', 'ws', 'ws']);
  });
});

describe('start without waiting · shapes (ARCH_01 6.5 · 6.6 · ARCH_시험 M-3)', () => {
  const putAll = (raw: ReturnType<typeof memoryRaw>, shape: number, entries: Record<string, unknown>) => {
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
    expect(l.from).toBe('own');
    const w = view(l.model);
    expect([w.app.theme, w.root, w.sets.s1.members[0].id, w.groups.g1.target, w.windows.w1.kind, w.windows.w1.opt, w.kinds.line, w.hosts.h1.frame])
      .toEqual(['dark', 'st1', 'A', 's1', 'line', { smooth: true }, { smooth: false }, true]);
    expect(value(l.model, 'future.thing')).toEqual({ kept: 'as it is' });
  });
  it('a newer shape copies up from the older place without changing it; an older shape never reads a newer place', () => {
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
    expect(l2.from).toEqual({ copiedFrom: 1 });
    expect(value(l2.model, 'app.look')).toBe('dark');
    expect(openStore(APP, 2, raw).read('app.look')?.value).toBe('dark');
    expect(openStore(APP, 1, raw).keys().sort()).toEqual(before); // the old place is untouched
    const l1 = load(APP, 1, {}, { raw });
    expect(value(l1.model, 'app.look')).toBeUndefined(); // shape 1 does not see shape 2's place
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
});

describe('the bridge to core/targets — sets, steps back and targets under their own keys', () => {
  it('an act becomes only the changed keys; applied and viewed back it is the same', () => {
    const tree = makeTree();
    const a = openWs('wa', null);
    a.apply([
      { key: K.set('s1'), value: { id: 's1', origin: { how: 'explorer' }, members: [ref('shelf', 'A'), ref('shelf', 'B')], cur: null, span: null, fence: {}, kept: false, at: 0, by: 'wa' } },
      { key: K.groupTarget('g'), value: 's1' },
    ], 1);
    const before = targetsOf(view(a.model));
    const r = act(before, 'g', { op: 'replace', refs: [ref('shelf', 'C')] }, { at: 2, by: 'wa', newId: () => 'x', tree });
    const ch = targetChanges(before, r.model);
    expect(ch.map((c) => c.key).sort()).toEqual(['back.g', 'set.s1']);
    a.apply(ch, 2);
    const after = targetsOf(view(a.model));
    expect(after.sets.s1.members.map((m) => m.id)).toEqual(['C']);
    expect(after.groups.g.back[0].members.map((m) => m.id)).toEqual(['A', 'B']);
  });
});
