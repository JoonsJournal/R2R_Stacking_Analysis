// The bus over a fake channel (docs/v070/arch/ARCH_03 6.3 – 6.5 · ARCH_01 6.5 · V070_S3 K4): six windows, late
// messages, crossings, a late window catching up without waiting, presence, another build.
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { fakeHub } from '../testkit/bus';
import { K, openWs, value, type Ws } from '../ws/model';
import { ABSENT_AFTER, FORGET_AFTER, HERE_EVERY, openSync, type Sync, type SyncOn } from './bus';
import type { Build, Msg } from './types';

const BUILD: Build = { name: 'b-1', made: 100, shape: 1 };

/** A browser window: its own replica, clock and bus end. `t` is the shared wall time of the test. */
function world() {
  const hub = fakeHub();
  let t = 1000;
  const wins: { id: string; ws: Ws; sync: Sync; seen: string[][]; log: SyncOn }[] = [];
  const open = (id: string, opt: { build?: Build; on?: SyncOn } = {}) => {
    const ws = openWs(id, null, new Map(), makeClock(() => t));
    const seen: string[][] = [];
    const on: SyncOn = { model: (k) => seen.push(k), ...opt.on };
    const sync = openSync({ me: id, here: { build: opt.build ?? BUILD, frame: true }, ws, channel: hub.open(), now: () => t, on });
    const w = { id, ws, sync, seen, log: on };
    wins.push(w);
    return w;
  };
  return { hub, wins, open, at: (x: number) => { t = x; }, get t() { return t; } };
}
const same = (ws: Ws[], key: string) => ws.map((w) => value(w.model, key));

describe('six windows — every replica ends the same (ARCH_03 6.4)', () => {
  it('one acts, five follow; the receivers never send it again', () => {
    const w = world();
    const all = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => w.open(id));
    w.hub.flush();
    const before = w.hub.posted.length;
    all[0].sync.act([{ key: K.groupTarget('g'), value: 's1' }]);
    w.hub.flush();
    expect(same(all.map((x) => x.ws), K.groupTarget('g'))).toEqual(Array(6).fill('s1'));
    expect(w.hub.posted.length - before).toBe(1); // only the act — nothing echoed
  });

  it('all six act on different keys at once: all keep all six', () => {
    const w = world();
    const all = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => w.open(id));
    w.hub.flush();
    all.forEach((x, i) => x.sync.act([{ key: K.groupView('g', `o${i}`), value: i }]));
    w.hub.flush('lifo');
    for (const x of all) expect([0, 1, 2, 3, 4, 5].map((i) => value(x.ws.model, K.groupView('g', `o${i}`)))).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('late messages and crossings (ARCH_03 6.4)', () => {
  it('the second act arriving before the first: the second stays', () => {
    const w = world();
    const [a, b] = [w.open('a'), w.open('b')];
    w.hub.flush();
    a.sync.act([{ key: K.root(), value: 'r1' }]);
    w.at(1001);
    a.sync.act([{ key: K.root(), value: 'r2' }]);
    w.hub.flush('lifo');
    expect(value(b.ws.model, K.root())).toBe('r2');
  });

  it('two windows set the same key at the same time: everyone keeps the same one', () => {
    const w = world();
    const all = ['a', 'b', 'c'].map((id) => w.open(id));
    w.hub.flush();
    all[0].sync.act([{ key: K.groupTarget('g'), value: 'from-a' }]);
    all[2].sync.act([{ key: K.groupTarget('g'), value: 'from-c' }]); // the same ms
    w.hub.flush('lifo');
    const got = same(all.map((x) => x.ws), K.groupTarget('g'));
    expect(new Set(got).size).toBe(1);
    expect(got[0]).toBe('from-c'); // the same at: the later window id wins, in every window
  });

  it('a removal and a late value: the removal is not undone by the older value', () => {
    const w = world();
    const [a, b] = [w.open('a'), w.open('b')];
    w.hub.flush();
    a.sync.act([{ key: K.set('s'), value: { items: [] } }]);
    const late = w.hub.hold((m) => m.t === 'set');
    w.at(1005);
    a.sync.act([{ key: K.set('s'), gone: true }]);
    w.hub.flush();
    w.hub.give(late);
    expect(b.ws.model.get(K.set('s'))?.gone).toBe(true);
  });

  it('signals: an older pointer after a newer one is dropped', () => {
    const w = world();
    const got: unknown[] = [];
    w.open('a');
    const b = w.open('b', { on: { signal: (_t, _k, body) => got.push(body) } });
    w.hub.flush();
    w.wins[0].sync.signal('ptr', 'g', 1);
    w.wins[0].sync.signal('ptr', 'g', 2);
    w.hub.flush('lifo');
    expect(got).toEqual([2]);
    expect(b.ws.model.size).toBe(0); // signals never enter the model
  });
});

describe('a late window catches up without waiting (ARCH_01 6.5)', () => {
  it('hello → have from all → need to one per key → the bodies', () => {
    const w = world();
    const old = ['a', 'b', 'c', 'd', 'e'].map((id) => w.open(id));
    w.hub.flush();
    old[0].sync.act([{ key: K.groupTarget('g'), value: 's1' }, { key: K.root(), value: 'r1' }]);
    w.hub.flush();
    const f = w.open('f');
    w.hub.flush();
    expect(value(f.ws.model, K.groupTarget('g'))).toBe('s1');
    expect(value(f.ws.model, K.root())).toBe('r1');
    // five holders answered `have`; the bodies were asked once — from one holder, not five
    const needs = w.hub.posted.filter((m) => m.t === 'need' && m.from === 'f');
    expect(needs.flatMap((m) => m.body as string[]).sort()).toEqual([K.groupTarget('g'), K.root()].sort());
  });

  it('the new window acted before a `have` came: its own later act is kept', () => {
    const w = world();
    const a = w.open('a');
    w.hub.flush();
    a.sync.act([{ key: K.root(), value: 'old' }]);
    w.hub.flush();
    w.at(2000);
    const f = w.open('f');
    const late = w.hub.hold((m) => m.t === 'have'); // a's answer is slow
    f.sync.act([{ key: K.root(), value: 'mine' }]);
    w.hub.flush();
    w.hub.give(late);
    w.hub.flush();
    expect(value(f.ws.model, K.root())).toBe('mine');
    expect(value(a.ws.model, K.root())).toBe('mine');
  });
});

describe('presence (ARCH_03 6.5 · review S2-12 ③)', () => {
  it('absent after 7 s removes nothing; the window in use is left empty, not chosen', () => {
    const w = world();
    const peersSeen: number[] = [];
    const focusSeen: (string | null)[] = [];
    const a = w.open('a', { on: { peers: (p) => peersSeen.push([...p.values()].filter((x) => x.absent).length), focus: (id) => focusSeen.push(id) } });
    const b = w.open('b');
    w.hub.flush();
    b.sync.act([{ key: K.groupTarget('g'), value: 's1' }]);
    b.sync.focus('win-3');
    w.hub.flush();
    expect(a.sync.focused).toBe('win-3');
    for (let s = HERE_EVERY; s <= ABSENT_AFTER + HERE_EVERY; s += HERE_EVERY) { w.at(1000 + s); a.sync.tick(); w.hub.flush(); } // b's timer is frozen
    expect(a.sync.peers.get('b')?.absent).toBe(true);
    expect(value(a.ws.model, K.groupTarget('g'))).toBe('s1'); // nothing removed
    expect(a.sync.focused).toBeNull();
    expect(focusSeen[focusSeen.length - 1]).toBeNull();
    // b wakes: its own timer sees the gap and catches up
    b.sync.tick();
    w.hub.flush();
    expect(a.sync.peers.get('b')?.absent).toBe(false);
    expect(w.hub.posted.filter((m) => m.from === 'b' && m.t === 'hello').length).toBe(2); // start + wake
  });

  it('bye takes the window off the list', () => {
    const w = world();
    const [a, b] = [w.open('a'), w.open('b')];
    w.hub.flush();
    expect(a.sync.peers.has('b')).toBe(true);
    b.sync.close();
    w.hub.flush();
    expect(a.sync.peers.has('b')).toBe(false);
  });
});

describe('another build (ARCH_03 6.3 S2-8)', () => {
  it('nothing is taken from another build; the older one of the same shape stops writing', () => {
    const w = world();
    const readOnly: string[] = [];
    const old = w.open('old', { build: { name: 'b-1', made: 100, shape: 1 }, on: { readOnly: (p) => readOnly.push(p.build.name) } });
    const neu = w.open('new', { build: { name: 'b-2', made: 200, shape: 1 } });
    w.hub.flush();
    expect(old.sync.peers.get('new')?.other).toBe(true);
    expect(old.ws.writable).toBe(false);
    expect(readOnly).toEqual(['b-2']);
    expect(neu.ws.writable).toBe(true); // the newer one keeps writing
    neu.sync.act([{ key: K.root(), value: 'r' }]);
    old.sync.act([{ key: K.app('x'), value: 1 }]);
    w.hub.flush();
    expect(value(old.ws.model, K.root())).toBeUndefined();
    expect(value(neu.ws.model, K.app('x'))).toBeUndefined();
  });

  it('another shape: no storage shared — both keep writing', () => {
    const w = world();
    const a = w.open('a', { build: { name: 'b-1', made: 100, shape: 1 } });
    w.open('b', { build: { name: 'b-2', made: 200, shape: 2 } });
    w.hub.flush();
    expect(a.ws.writable).toBe(true);
  });
});

describe('hidden · reload · ask', () => {
  it('a hidden window merges but tells once when shown; signals: the last only', () => {
    const w = world();
    const got: unknown[] = [];
    const a = w.open('a');
    const b = w.open('b', { on: { signal: (_t, _k, body) => got.push(body) } });
    w.hub.flush();
    b.sync.hidden(true);
    a.sync.act([{ key: K.root(), value: 'r1' }]);
    a.sync.act([{ key: K.app('x'), value: 1 }]);
    a.sync.signal('ptr', 'g', 1);
    a.sync.signal('ptr', 'g', 2);
    w.hub.flush();
    expect(value(b.ws.model, K.root())).toBe('r1'); // merged
    expect(b.seen).toEqual([]);
    expect(got).toEqual([]);
    b.sync.hidden(false);
    expect(b.seen).toEqual([[K.root(), K.app('x')]]);
    expect(got).toEqual([2]);
  });

  it('reload is passed on with its time', () => {
    const w = world();
    const got: number[] = [];
    const a = w.open('a');
    w.open('b', { on: { reload: (at) => got.push(at) } });
    w.hub.flush();
    a.sync.reload(4242);
    w.hub.flush();
    expect(got).toEqual([4242]);
  });

  it('ask: the answer comes back; without one it is null in time', async () => {
    const hub = fakeHub();
    let fire: (() => void) | null = null;
    const after = (_ms: number, fn: () => void) => { fire = fn; return () => {}; };
    const mk = (id: string, ask?: SyncOn['ask']) => openSync({ me: id, here: { build: BUILD, frame: true }, ws: openWs(id, null), channel: hub.open(), after, on: { ask } });
    const a = mk('a');
    mk('b', (body) => (body === 'size?' ? { w: 640 } : undefined));
    hub.flush();
    const p = a.ask('b', 'size?');
    hub.flush();
    await expect(p).resolves.toEqual({ w: 640 });
    const q = a.ask('b', 'unknown');
    hub.flush();
    (fire as unknown as () => void)();
    await expect(q).resolves.toBeNull();
  });

  it('an envelope of an unknown version is dropped', () => {
    const w = world();
    const a = w.open('a');
    w.hub.flush();
    const raw = w.hub.open();
    raw.post({ v: 1, t: 'here', from: 'x', seq: 0, body: { build: BUILD, frame: false } } as Msg); // met — only the version is wrong
    raw.post({ v: 99, t: 'ws', from: 'x', seq: 1, key: K.root(), at: 5000, body: { by: 'x', value: 'bad' } } as Msg);
    w.hub.flush();
    expect(value(a.ws.model, K.root())).toBeUndefined();
  });
});

describe('review S3-41 · S3-42 and the small ones (REVIEW_S3_7)', () => {
  it('S3-41: what was asked from a window that left is asked again on the next hello', () => {
    const w = world();
    const [a, b] = [w.open('a'), w.open('b')];
    w.hub.flush();
    a.sync.act([{ key: K.root(), value: 'r1' }]);
    w.hub.flush();
    const f = w.open('f');
    // one message at a time; every body sent to f is lost (its holder closes before it arrives)
    while (w.hub.waiting) { w.hub.hold((m) => m.to === 'f' && m.t === 'ws'); w.hub.flush('fifo', 1); }
    expect(value(f.ws.model, K.root())).toBeUndefined();
    const asked = w.hub.posted.filter((m) => m.from === 'f' && m.t === 'need').map((m) => m.to);
    expect(asked.length).toBe(1); // asked one holder only
    w.wins.find((x) => x.id === asked[0])!.sync.close();
    w.hub.flush();
    f.sync.hello(); // a new round: asked again, from the one left
    w.hub.flush();
    expect(value(f.ws.model, K.root())).toBe('r1');
    expect([a.id, b.id]).toContain(asked[0]);
  });

  it('S3-42: a window not met yet — its model messages and signals are not taken; once met, have / need bring it', () => {
    const w = world();
    const got: unknown[] = [];
    const a = w.open('a', { on: { signal: (_t, _k, body) => got.push(body) } });
    w.hub.flush();
    const raw = w.hub.open(); // a window whose `here` has not come
    raw.post({ v: 1, t: 'ws', from: 'z', seq: 1, key: K.root(), at: 9000, body: { by: 'z', value: 'early' } } as Msg);
    raw.post({ v: 1, t: 'ptr', from: 'z', seq: 2, key: 'g', body: 1 } as Msg);
    w.hub.flush();
    expect(value(a.ws.model, K.root())).toBeUndefined();
    expect(got).toEqual([]);
  });

  it('a model message without key or time is dropped (not trusted)', () => {
    const w = world();
    const a = w.open('a');
    const raw = w.hub.open();
    raw.post({ v: 1, t: 'here', from: 'x', seq: 0, body: { build: BUILD, frame: false } } as Msg);
    raw.post({ v: 1, t: 'ws', from: 'x', seq: 1, key: K.root(), body: { by: 'x', value: 'no-time' } } as Msg);
    raw.post({ v: 1, t: 'ws', from: 'x', seq: 2, at: 5, body: { by: 'x', value: 'no-key' } } as Msg);
    w.hub.flush();
    expect(a.ws.model.size).toBe(0);
  });

  it('a window gone without bye leaves the list after an hour — the model keeps everything', () => {
    const w = world();
    const a = w.open('a');
    const b = w.open('b');
    w.hub.flush();
    b.sync.act([{ key: K.root(), value: 'r' }]);
    w.hub.flush();
    for (let s = 0; s <= FORGET_AFTER + HERE_EVERY; s += HERE_EVERY) { w.at(1000 + s); a.sync.tick(); } // b is silent
    expect(a.sync.peers.has('b')).toBe(false);
    expect(value(a.ws.model, K.root())).toBe('r');
  });
});

describe('a duplicated tab carries the same id (review S4-6)', () => {
  it('two pages with one id: the later-born one takes a new id and both hear each other', () => {
    const hub = fakeHub();
    let t = 1000;
    const renamed: string[] = [];
    const mk = (born: number, token: string) => {
      const ws = openWs('same', null, new Map(), makeClock(() => t++));
      const sync = openSync({ me: 'same', ws, channel: hub.open(), now: () => t, here: { build: BUILD, frame: true, page: { token, born } },
        newId: () => `fresh-${token}`, on: { renamed: (id) => renamed.push(id) } });
      return { ws, sync };
    };
    const first = mk(100, 'p1');
    const copy = mk(200, 'p2'); // the duplicate: born later
    hub.flush();
    expect(renamed).toEqual(['fresh-p2']); // only the later one renames
    expect(copy.sync.me).toBe('fresh-p2');
    expect(first.sync.me).toBe('same');
    first.sync.act([{ key: K.root(), value: 'r1' }]);
    hub.flush();
    expect(value(copy.ws.model, K.root())).toBe('r1'); // heard (before the fix it was dropped as "my own")
    copy.sync.act([{ key: K.app('x'), value: 1 }]);
    hub.flush();
    expect(value(first.ws.model, K.app('x'))).toBe(1);
    expect(copy.ws.model.get(K.app('x'))?.by).toBe('fresh-p2'); // its acts carry the new id
  });
});
