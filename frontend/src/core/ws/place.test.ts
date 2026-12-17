// rc5 #1 창과 탭 (S9a §1 · §2 · 검토 S7-63): a tab = one window — open · the same analysis again · close (with what only it
// used) · order · arrange · side by side · another frame · a copy — on the model, through `apply`; and two replicas merged
// key by key never lose a window nor put one in two places (§1-3). The invented process only (L-4).
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { allOf, hasRoom, moveAllHost, putHostAt, SEP_MAX, sepHit, sepHosts, seenOf, arrange, arrangeThese, arrangedOf, arrOf, cloneFrame, cloneWindow, closeOthers, closeWindow, floatsOf, front, frontOf, minimize, minsOf, moveHost, openSide, openWindow, pickTab, pinWindow, raise, reorder, restore, setCuts, setRect, shownTab, tabsOf, toFloat, toTab, unarrange } from './place';
import { K, openWs, type Envelope } from './model';
import { view } from './view';
import { ref } from '../testkit/process';
import type { TargetSet } from '../targets/types';

const H = 'h1';
function frame(by = 'w1', start = 1) {
  let t = start;
  const ws = openWs(by, null, new Map(), makeClock(() => t++));
  let n = 0;
  const open = (kind = 'chart', group = 'g1') => { const r = openWindow(view(ws.model), { host: H, kind, group, win: `${by}-${++n}` }); ws.apply(r.changes); return r.win; };
  return { ws, open, w: () => view(ws.model), act: (c: ReturnType<typeof closeWindow>) => ws.apply(c) };
}
const set = (id: string, how: TargetSet['origin']['how'] = 'side'): TargetSet => ({ id, origin: { how }, members: [ref('shelf', id)], cur: null, span: null, fence: {}, kept: true, at: 0, by: '' });

describe('a tab = one window', () => {
  it('a window opens as a tab right of the one shown, and is shown; its place is its own key (not in the head)', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    f.act(pickTab(f.w(), { host: H, win: a }));
    const c = f.open('trend');
    expect(tabsOf(f.w(), H)).toEqual([a, c, b]);
    expect(shownTab(f.w(), H)).toBe(c);
    expect(f.ws.model.get(K.win(c))!.value).toEqual({ kind: 'trend', group: 'g1', binding: { set: 'follow', pick: 'all' } });
    expect(f.w().windows[c].place).toMatchObject({ host: H, at: 'tab' });
  });
  it('U-172 ②: the same analysis again — the open window of the kind following the pick (the one in use first); a bound one is not taken', () => {
    const f = frame();
    const a = f.open('chart'), b = f.open('trend'), c = f.open('chart');
    expect(frontOf(f.w(), { host: H, kind: 'chart' })).toBe(a);
    expect(frontOf(f.w(), { host: H, kind: 'chart', focused: c })).toBe(c);
    expect(frontOf(f.w(), { host: H, kind: 'none' })).toBeNull();
    f.act(pinWindow(f.w(), { win: a, set: set('P', 'pin') }));
    expect(frontOf(f.w(), { host: H, kind: 'chart' })).toBe(c);
    f.act(front(f.w(), { host: H, win: b }));
    expect(shownTab(f.w(), H)).toBe(b);
  });
  it('대조표 X7: unpinned with back — the window is bound to that set again (a compare part), not follow; the pin set is gone', () => {
    const f = frame();
    const a = f.open('chart');
    f.act(pinWindow(f.w(), { win: a, set: set('P', 'pin') }));
    expect(f.w().windows[a].binding?.set).toBe('P');
    f.act(pinWindow(f.w(), { win: a, set: null, back: 'S1' }));
    expect(f.w().windows[a].binding?.set).toBe('S1');
    expect(f.w().sets.P).toBeUndefined();
    f.act(pinWindow(f.w(), { win: a, set: null }));
    expect(f.w().windows[a].binding?.set).toBe('follow');
  });
  it('the tab shown is read, never written while reading: a stale one (a window gone) shows the last tab', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    f.ws.apply([{ key: K.hostTab(H), value: 'gone' }]);
    expect(shownTab(f.w(), H)).toBe(b);
    void a;
  });
});

describe('closing', () => {
  it('a window: head · options · view · own values · place go; the tab shown moves to its right neighbour, else its left', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    f.ws.apply([{ key: K.winOpt(b), value: { x: 1 } }, { key: K.winOwn(b, 'sel'), value: 2 }]);
    f.act(pickTab(f.w(), { host: H, win: b }));
    const ch = closeWindow(f.w(), { host: H, win: b });
    expect(ch.filter((x) => x.gone).map((x) => x.key).sort()).toEqual([K.win(b), K.winOpt(b), K.winOwn(b, 'sel'), K.winPlace(b), K.winView(b)].sort());
    f.act(ch);
    expect([tabsOf(f.w(), H), shownTab(f.w(), H)]).toEqual([[a, c], c]);
    f.act(closeWindow(f.w(), { host: H, win: c }));
    expect(shownTab(f.w(), H)).toBe(a);
  });
  it('S9a §1-2: the sets and the sync groups only the closed windows used go with them (never `keep`); a shared one stays', () => {
    const f = frame();
    const keep = f.open('chart', 'g1');
    f.act(openSide(f.w(), { host: H, kind: 'chart', group: 'gs', sets: [set('S1'), set('S2')], wins: ['x1', 'x2'] }));
    f.ws.apply([{ key: K.groupTarget('gs'), value: 'S1' }, { key: K.groupView('gs', 'zoom'), value: 2 }, { key: K.groupTarget('g1'), value: 'E' }]);
    const one = closeWindow(f.w(), { host: H, win: 'x1', keep: ['g1'] });
    expect(one.filter((x) => x.gone).map((x) => x.key)).toContain(K.set('S1'));
    expect(one.map((x) => x.key)).not.toContain(K.groupTarget('gs')); // (x2 still uses the group)
    f.act(one);
    const two = closeWindow(f.w(), { host: H, win: 'x2', keep: ['g1'] });
    expect(two.filter((x) => x.gone).map((x) => x.key)).toEqual(expect.arrayContaining([K.set('S2'), K.groupTarget('gs'), K.groupView('gs', 'zoom'), K.hostArr(H)]));
    f.act(two);
    expect(closeWindow(f.w(), { host: H, win: keep, keep: ['g1'] }).map((x) => x.key)).not.toContain(K.groupTarget('g1'));
  });
  it('다른 창 모두 닫기 — every window but the one', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    f.act(closeOthers(f.w(), { host: H, win: b }));
    expect([allOf(f.w(), H), shownTab(f.w(), H)]).toEqual([[b], b]);
    void a; void c;
  });
});

describe('order · float · minimize', () => {
  it('a tab dragged: only its own key is written — before another, at the end, first', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    const r = reorder(f.w(), { host: H, win: c, before: a });
    expect(r.map((x) => x.key)).toEqual([K.winPlace(c)]);
    f.act(r);
    expect(tabsOf(f.w(), H)).toEqual([c, a, b]);
    f.act(reorder(f.w(), { host: H, win: c, before: null }));
    expect(tabsOf(f.w(), H)).toEqual([a, b, c]);
    f.act(reorder(f.w(), { host: H, win: b, before: c }));
    expect(tabsOf(f.w(), H)).toEqual([a, b, c]);
  });
  it('a gap too narrow: the row is numbered again in the same act', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    for (let i = 0; i < 40; i++) f.act(pickTab(f.w(), { host: H, win: a })), f.open();
    const tabs = tabsOf(f.w(), H);
    expect(tabs.length).toBe(42);
    expect(new Set(tabs.map((id) => f.w().windows[id].place!.ord)).size).toBe(42);
    expect(tabs.slice(-1)[0]).toBe(b);
  });
  it('a tab floats (in front) and comes back; minimized and restored to what it was', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    f.act(toFloat(f.w(), { host: H, win: b, rect: { x: 10, y: 10, w: 400, h: 300 } }));
    expect([tabsOf(f.w(), H), floatsOf(f.w(), H), shownTab(f.w(), H)]).toEqual([[a], [b], a]);
    const c = f.open();
    f.act(toFloat(f.w(), { host: H, win: c }));
    expect(floatsOf(f.w(), H)).toEqual([b, c]);
    f.act(raise(f.w(), { host: H, win: b }));
    expect(floatsOf(f.w(), H)).toEqual([c, b]);
    f.act(minimize(f.w(), { host: H, win: b }));
    expect([minsOf(f.w(), H), floatsOf(f.w(), H)]).toEqual([[b], [c]]);
    f.act(restore(f.w(), { host: H, win: b }));
    expect(floatsOf(f.w(), H).slice(-1)[0]).toBe(b);
    f.act(toTab(f.w(), { host: H, win: b }));
    expect([tabsOf(f.w(), H), shownTab(f.w(), H), f.w().windows[b].place!.rect]).toEqual([[a, b], b, { x: 10, y: 10, w: 400, h: 300 }]);
    f.act(minimize(f.w(), { host: H, win: b }));
    expect(shownTab(f.w(), H)).toBe(a);
    f.act(restore(f.w(), { host: H, win: b }));
    expect(shownTab(f.w(), H)).toBe(b);
  });
});

describe('the window in sight (S7-73 §2 ①)', () => {
  it('none: null · tabs: the tab shown · arranged: the first arranged one', () => {
    const f = frame();
    expect(seenOf(f.w(), H)).toBeNull();
    const a = f.open(), b = f.open(), c = f.open();
    f.act(pickTab(f.w(), { host: H, win: b }));
    expect(seenOf(f.w(), H)).toBe(b);
    f.act(arrange(f.w(), { host: H, how: 'side', max: 2 }).changes);
    expect(seenOf(f.w(), H)).toBe(arrangedOf(f.w(), H)[0]);
    expect([a, b]).toContain(seenOf(f.w(), H));
    expect(c).not.toBe(seenOf(f.w(), H));
  });
});

describe('arrangement · side by side', () => {
  it('창 배열: the shown tab first, then the rest in order, up to `max` — the rest stay tabs; 모두 탭으로 brings them back', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    f.act(pickTab(f.w(), { host: H, win: b }));
    const r = arrange(f.w(), { host: H, how: 'side', max: 2 });
    expect(r.left).toBe(1);
    f.act(r.changes);
    expect([arrOf(f.w(), H)?.how, arrangedOf(f.w(), H), tabsOf(f.w(), H)]).toEqual(['side', [a, b], [c]]);
    const d = f.open(); // (arranged: a new window takes a cell while there is room)
    expect(arrangedOf(f.w(), H)).toEqual([a, b, d]);
    f.act(setCuts(f.w(), { host: H, cols: [0.5, 0.25, 0.25] }));
    expect(arrOf(f.w(), H)?.cols).toEqual([0.5, 0.25, 0.25]);
    f.act(unarrange(f.w(), { host: H }));
    expect([arrOf(f.w(), H), arrangedOf(f.w(), H), tabsOf(f.w(), H)]).toEqual([null, [], [a, b, c, d]]);
  });
  it('a tab pressed while arranged joins the arrangement — no room: it floats in front', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    f.act(arrange(f.w(), { host: H, how: 'side', max: 2 }).changes);
    const left = tabsOf(f.w(), H)[0];
    f.act(pickTab(f.w(), { host: H, win: left, room: 3 }));
    expect(arrangedOf(f.w(), H)).toContain(left);
    f.act(unarrange(f.w(), { host: H }));
    f.act(arrange(f.w(), { host: H, how: 'side', max: 2 }).changes);
    const left2 = tabsOf(f.w(), H)[0];
    f.act(pickTab(f.w(), { host: H, win: left2, room: 2 }));
    expect([arrangedOf(f.w(), H).length, floatsOf(f.w(), H)]).toEqual([2, [left2]]);
    void a; void b; void c;
  });
  it('S7-71 §3 ①: [나란히] — these two side by side; the others arranged before go back to tabs', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    f.act(arrange(f.w(), { host: H, how: 'tile', max: 2 }).changes);
    f.act(arrangeThese(f.w(), { host: H, wins: [c, a], how: 'side' }));
    expect([arrOf(f.w(), H)?.how, arrangedOf(f.w(), H), tabsOf(f.w(), H)]).toEqual(['side', [c, a], [b]]);
  });
  it('S7-71 §2 b: arranged again with fewer cells — the rest go back to tabs', () => {
    const f = frame();
    const ids = [f.open(), f.open(), f.open(), f.open()];
    f.act(arrange(f.w(), { host: H, how: 'side' }).changes);
    f.act(arrange(f.w(), { host: H, how: 'stack', max: 3 }).changes);
    expect([arrangedOf(f.w(), H).length, tabsOf(f.w(), H).length]).toEqual([3, 1]);
    void ids;
  });
  it('a window of the arrangement moved by hand leaves it; the last one out ends it', () => {
    const f = frame();
    const a = f.open();
    f.act(arrange(f.w(), { host: H, how: 'tile' }).changes);
    const ch = setRect(f.w(), { host: H, win: a, rect: { x: 0, y: 0, w: 300, h: 200 } });
    expect(ch.map((x) => x.key)).toEqual([K.winPlace(a), K.hostArr(H)]);
    f.act(ch);
    expect([floatsOf(f.w(), H), arrOf(f.w(), H)]).toEqual([[a], null]);
  });
  it('rc5 #2: another analysis split by the same groups — one row more: columns = groups · rows = analyses', () => {
    const f = frame();
    f.act(openSide(f.w(), { host: H, kind: 'chart', group: 'g1x', sets: [set('A'), set('B')], wins: ['a1', 'b1'] }));
    f.act(openSide(f.w(), { host: H, kind: 'trend', group: 'g2x', sets: [{ ...set('A'), id: 'A2' }, { ...set('B'), id: 'B2' }], wins: ['a2', 'b2'] }));
    expect([arrOf(f.w(), H), arrangedOf(f.w(), H)]).toEqual([{ how: 'tile', across: 2 }, ['a1', 'b1', 'a2', 'b2']]);
    f.act(openSide(f.w(), { host: H, kind: 'heat', group: 'g3x', sets: [set('C'), set('D')], wins: ['c3', 'd3'] })); // (other groups: the rows go back to tabs)
    expect([arrOf(f.w(), H)?.how, arrangedOf(f.w(), H), tabsOf(f.w(), H)]).toEqual(['side', ['c3', 'd3'], ['a1', 'b1', 'a2', 'b2']]);
  });
  it('S7-63 Q2: side by side — these windows arranged, the arrangement before goes back to tabs (one act)', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    f.act(arrange(f.w(), { host: H, how: 'tile' }).changes);
    const ch = openSide(f.w(), { host: H, kind: 'chart', group: 'gx', sets: [set('A'), set('B'), set('C')], wins: ['x1', 'x2', 'x3'], link: { sel: false } });
    f.act(ch);
    expect([arrOf(f.w(), H)?.how, arrangedOf(f.w(), H), tabsOf(f.w(), H)]).toEqual(['side', ['x1', 'x2', 'x3'], [a, b]]);
    expect(f.w().windows.x2).toMatchObject({ group: 'gx', binding: { set: 'B', pick: 'all' }, link: { sel: false } });
    expect(openSide(f.w(), { host: H, kind: 'chart', group: 'gy', sets: ['1', '2', '3', '4', '5'].map((x) => set(x)), wins: ['1', '2', '3', '4', '5'] })).toEqual([]); // (four at most)
  });
});

describe('frames', () => {
  it('a window to another frame: the end of its row there, shown there; this frame shows a neighbour', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    f.act(moveHost(f.w(), { win: b, to: 'h2' }));
    expect([tabsOf(f.w(), H), tabsOf(f.w(), 'h2'), shownTab(f.w(), H), shownTab(f.w(), 'h2')]).toEqual([[a], [b], a, b]);
    expect(moveHost(f.w(), { win: b, to: 'h2' })).toEqual([]);
  });
  it('a duplicated browser tab: its windows copied under new ids (options · view · own values · the tab shown · the arrangement)', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    f.ws.apply([{ key: K.winOpt(a), value: { x: 1 } }, { key: K.winOwn(a, 'k'), value: 3 }]);
    f.act(pickTab(f.w(), { host: H, win: a }));
    let n = 0;
    f.act(cloneFrame(f.w(), { from: H, to: 'h2', newId: () => `c${++n}` }));
    expect([tabsOf(f.w(), 'h2'), shownTab(f.w(), 'h2'), f.w().windows.c1.opt, f.w().windows.c1.own]).toEqual([['c1', 'c2'], 'c1', { x: 1 }, { k: 3 }]);
    expect(tabsOf(f.w(), H)).toEqual([a, b]);
  });
  it('새 창으로 복제: a copy right of the one in use, shown, with its options', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    f.ws.apply([{ key: K.winOpt(a), value: { x: 2 } }]);
    f.act(pickTab(f.w(), { host: H, win: a }));
    f.act(cloneWindow(f.w(), { host: H, win: a, to: 'cp' }));
    expect([tabsOf(f.w(), H), shownTab(f.w(), H), f.w().windows.cp.opt, f.w().windows.cp.kind]).toEqual([[a, 'cp', b], 'cp', { x: 2 }, 'chart']);
  });
  it('📌 writes the head only — a move at the same time (another browser window) is not overwritten', () => {
    const f = frame();
    const a = f.open();
    const pin = pinWindow(f.w(), { win: a, set: set('P', 'pin') });
    expect(pin.map((x) => x.key)).toEqual([K.set('P'), K.win(a)]);
    f.act(pin);
    expect(f.w().windows[a].place).toMatchObject({ host: H, at: 'tab' });
  });
});

describe('two browser windows merged key by key never lose a window nor put one in two places (S9a §1-3) — seeded acts', () => {
  const rand = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const step = (f: ReturnType<typeof frame>, r: () => number, n: { i: number }) => {
    const w = f.w(), wins = allOf(w, H), pickOne = () => wins[Math.floor(r() * wins.length)];
    const x = r();
    if (x < 0.25 || !wins.length) return f.open();
    if (x < 0.35) return f.act(closeWindow(w, { host: H, win: pickOne() }));
    if (x < 0.5) return f.act(reorder(w, { host: H, win: pickOne(), before: r() < 0.3 ? null : pickOne() }));
    if (x < 0.6) return f.act(toFloat(w, { host: H, win: pickOne() }));
    if (x < 0.68) return f.act(toTab(w, { host: H, win: pickOne() }));
    if (x < 0.75) return f.act(minimize(w, { host: H, win: pickOne() }));
    if (x < 0.8) return f.act(restore(w, { host: H, win: pickOne() }));
    if (x < 0.86) return f.act(arrange(w, { host: H, how: (['side', 'tile', 'stack'] as const)[Math.floor(r() * 3)], max: 1 + Math.floor(r() * 5) }).changes);
    if (x < 0.9) return f.act(unarrange(w, { host: H }));
    if (x < 0.95) return f.act(pickTab(w, { host: H, win: pickOne() }));
    return f.act(moveHost(w, { win: pickOne(), to: r() < 0.5 ? H : `h${++n.i % 3}` }));
  };
  const once = (f: ReturnType<typeof frame>) => {
    const w = f.w(), bad: string[] = [];
    const places = new Map<string, number>();
    for (const h of new Set(Object.values(w.windows).map((x) => x.place?.host).filter((x): x is string => !!x))) {
      for (const id of [...tabsOf(w, h), ...arrangedOf(w, h), ...floatsOf(w, h), ...minsOf(w, h)]) places.set(id, (places.get(id) ?? 0) + 1);
    }
    for (const id of Object.keys(w.windows)) if (places.get(id) !== 1) bad.push(`${id} drawn ${places.get(id) ?? 0} times (${JSON.stringify(w.windows[id].place)})`);
    return bad;
  };
  for (const seed of [1, 7, 42, 2026]) {
    it(`seed ${seed}: two replicas act apart, then trade what they sent — each window once, in one frame`, () => {
      const r = rand(seed), n = { i: 0 };
      const A = frame('wa', 1), B = frame('wb', 2);
      const sentA: Envelope[] = [], sentB: Envelope[] = [];
      const wrap = (f: ReturnType<typeof frame>, out: Envelope[]) => { const apply = f.ws.apply.bind(f.ws); f.ws.apply = (c) => { const x = apply(c); out.push(...x.sent); return x; }; };
      wrap(A, sentA); wrap(B, sentB);
      for (let round = 0; round < 12; round++) {
        for (let k = 0; k < 15; k++) { step(A, r, n); step(B, r, n); }
        B.ws.receive(sentA.splice(0)); A.ws.receive(sentB.splice(0));
        const badA = once(A), badB = once(B);
        if (badA.length || badB.length) throw new Error(`seed ${seed} round ${round}: ${[...badA, ...badB].join(' · ')}`);
        expect(JSON.stringify([...A.ws.model].sort())).toBe(JSON.stringify([...B.ws.model].sort()));
      }
    });
  }
});

describe('G9 §1 별도 창의 탭 여럿 (sepTabs)', () => {
  const S = 'hs', T = 'ht';
  const at = (f: ReturnType<typeof frame>, h: string, r: { x: number; y: number; w: number; h: number }) => f.act(putHostAt(f.w(), { host: h, at: r }));
  it('a separate host holds several windows: each a tab in the order moved there, the last moved shown; the main window keeps the rest', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open(), d = f.open();
    f.act(moveHost(f.w(), { win: b, to: S }));
    f.act(moveHost(f.w(), { win: d, to: S }));
    f.act(moveHost(f.w(), { win: a, to: S }));
    expect([tabsOf(f.w(), S), shownTab(f.w(), S), tabsOf(f.w(), H)]).toEqual([[b, d, a], a, [c]]);
    expect(allOf(f.w(), S).every((id) => f.w().windows[id].place?.host === S)).toBe(true);
  });
  it('[본창으로] one tab: the end of the main row, shown there; the separate window shows a neighbour', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    for (const x of [a, b]) f.act(moveHost(f.w(), { win: x, to: S }));
    f.act(moveHost(f.w(), { win: b, to: H }));
    expect([tabsOf(f.w(), S), shownTab(f.w(), S), tabsOf(f.w(), H), shownTab(f.w(), H)]).toEqual([[a], a, [c, b], b]);
  });
  it('the screen rect is written only when it differs; the listed separate windows are those with a rect and a window', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open();
    expect(putHostAt(f.w(), { host: S, at: { x: 10, y: 20, w: 800, h: 600 } })).toHaveLength(1);
    at(f, S, { x: 10, y: 20, w: 800, h: 600 });
    expect(putHostAt(f.w(), { host: S, at: { x: 10.2, y: 20, w: 800, h: 600 } })).toEqual([]);
    expect(putHostAt(f.w(), { host: S, at: { x: 11, y: 20, w: 800, h: 600 } })).toHaveLength(1);
    at(f, T, { x: 1000, y: 0, w: 400, h: 300 });
    expect(sepHosts(f.w(), H)).toEqual([]); // (a rect but no window yet)
    f.act(moveHost(f.w(), { win: a, to: S })); f.act(moveHost(f.w(), { win: b, to: S })); f.act(moveHost(f.w(), { win: c, to: T }));
    expect(sepHosts(f.w(), H)).toEqual([{ host: S, first: a, n: 2, at: { x: 10, y: 20, w: 800, h: 600 } }, { host: T, first: c, n: 1, at: { x: 1000, y: 0, w: 400, h: 300 } }]);
    expect(sepHosts(f.w(), S).map((x) => x.host)).toEqual([T]); // (a separate window does not list itself)
  });
  it('a drop inside a separate window\'s rect: that host — outside every rect, on its own rect, a rect with no window: none', () => {
    const f = frame();
    const a = f.open(), b = f.open();
    at(f, S, { x: 100, y: 100, w: 400, h: 300 }); at(f, T, { x: 600, y: 100, w: 400, h: 300 });
    f.act(moveHost(f.w(), { win: a, to: S })); f.act(moveHost(f.w(), { win: b, to: T }));
    expect(sepHit(f.w(), { me: H, sx: 100, sy: 100 })).toBe(S);
    expect(sepHit(f.w(), { me: H, sx: 499, sy: 399 })).toBe(S);
    expect(sepHit(f.w(), { me: H, sx: 500, sy: 200 })).toBeNull();
    expect(sepHit(f.w(), { me: H, sx: 700, sy: 200 })).toBe(T);
    expect(sepHit(f.w(), { me: T, sx: 700, sy: 200 })).toBeNull();
    expect(sepHit(f.w(), { me: T, sx: 200, sy: 200 })).toBe(S);
    f.act(moveHost(f.w(), { win: b, to: H }));
    expect(sepHit(f.w(), { me: H, sx: 700, sy: 200 })).toBeNull();
    f.ws.apply([{ key: K.hostAt('hx'), value: { x: 0, y: 0, w: 'big' } }]);
    expect(sepHosts(f.w(), H).map((x) => x.host)).toEqual([S]);
  });
  it(`a separate window holds ${SEP_MAX} windows at most`, () => {
    const f = frame();
    const wins = Array.from({ length: SEP_MAX + 1 }, () => f.open());
    for (const x of wins.slice(0, SEP_MAX - 1)) f.act(moveHost(f.w(), { win: x, to: S }));
    expect(hasRoom(f.w(), S)).toBe(true);
    f.act(moveHost(f.w(), { win: wins[SEP_MAX - 1], to: S }));
    expect([allOf(f.w(), S).length, hasRoom(f.w(), S), hasRoom(f.w(), H)]).toEqual([SEP_MAX, false, true]);
  });
  it('the browser\'s ✕: every tab to the end of the main row in its order, the one shown there shown; its tab · rect go', () => {
    const f = frame();
    const a = f.open(), b = f.open(), c = f.open(), d = f.open(), e = f.open();
    at(f, S, { x: 0, y: 0, w: 500, h: 400 });
    for (const x of [d, a, c]) f.act(moveHost(f.w(), { win: x, to: S }));
    f.act(reorder(f.w(), { host: S, win: c, before: d })); // (the separate window's row: c d a)
    f.act(pickTab(f.w(), { host: S, win: d }));
    f.act(moveAllHost(f.w(), { from: S, to: H }));
    expect([tabsOf(f.w(), H), shownTab(f.w(), H), allOf(f.w(), S), f.w().hosts[S]?.tab, f.w().hosts[S]?.at ?? null]).toEqual([[b, e, c, d, a], d, [], undefined, null]);
    expect(sepHosts(f.w(), H)).toEqual([]);
    expect(moveAllHost(f.w(), { from: H, to: H })).toEqual([]);
  });
  it('two replicas move the same tab at once (to the separate window · home · another frame): one window, one place', () => {
    const A = frame('wa', 1), B = frame('wb', 2);
    const a = A.open(), b = A.open();
    B.ws.receive([...A.ws.model].map(([key, e]) => ({ key, ...e } as Envelope)));
    const sa = A.ws.apply(moveHost(A.w(), { win: a, to: S })).sent;
    const sb = B.ws.apply(moveAllHost(B.w(), { from: H, to: T })).sent;
    A.ws.receive(sb); B.ws.receive(sa);
    for (const f of [A, B]) {
      const w = f.w(), seen = [H, S, T].flatMap((h) => allOf(w, h));
      expect(seen.sort()).toEqual([a, b].sort());
    }
    expect(JSON.stringify([...A.ws.model].sort())).toBe(JSON.stringify([...B.ws.model].sort()));
  });
});
