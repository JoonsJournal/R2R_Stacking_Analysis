// G9 §2 창 배치 (S8 rc9 걸음 0 §2 · §4): capture → apply gives the same kinds · places (± 2 px) · arrangement; a load with
// windows open closes none and one [되돌리기] puts them back; a 1920 layout on a 1366 body stays inside it with no head
// hidden; nine at most; the pairing order. The invented process only (L-4).
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { applyLayout, before, capture, dropLayout, floatMin, hiddenHeads, LAYOUT_MAX, layoutKey, layoutNamed, layoutsOf, renameLayout, saveLayout, type Layout } from './layout';
import { allOf, arrange, arrOf, closeWindows, minimize, moveHost, openWindow, pinWindow, putHostAt, setRect, shownTab, tabsOf, toFloat, type PlaceOf } from './place';
import { K, openWs } from './model';
import { view } from './view';
import { ref } from '../testkit/process';

const H = 'h1', S = 'hs', G = 'g1';
function frame() {
  let t = 1, n = 0;
  const ws = openWs('w1', null, new Map(), makeClock(() => t++));
  const w = () => view(ws.model);
  const open = (kind = 'chart') => { const r = openWindow(w(), { host: H, kind, group: G, win: `w${++n}` }); ws.apply(r.changes); return r.win; };
  const newId = () => `n${++n}`;
  return { ws, w, open, newId, act: (c: Parameters<typeof ws.apply>[0]) => ws.apply(c) };
}
const B1920 = { w: 1600, h: 880 }, B1366 = { w: 1046, h: 520 };
const MIN: Record<string, { w: number; h: number }> = { chart: { w: 360, h: 220 }, trend: { w: 300, h: 160 }, grid: { w: 420, h: 260 } };
const min = (k: string) => MIN[k];
const placeOf = (f: ReturnType<typeof frame>, id: string) => f.w().windows[id].place as PlaceOf;
const near = (a: { x: number; y: number; w: number; h: number } | undefined, b: { x: number; y: number; w: number; h: number } | undefined) =>
  !!a && !!b && Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2 && Math.abs(a.w - b.w) <= 2 && Math.abs(a.h - b.h) <= 2;

/** Five windows: two tabs · two floating · one minimized. */
function five() {
  const f = frame();
  const a = f.open('chart'), b = f.open('trend'), c = f.open('grid'), d = f.open('chart'), e = f.open('trend');
  f.act(toFloat(f.w(), { host: H, win: c, rect: { x: 100, y: 60, w: 600, h: 420 } }));
  f.act(toFloat(f.w(), { host: H, win: d, rect: { x: 760, y: 200, w: 640, h: 460 } }));
  f.act(minimize(f.w(), { host: H, win: e }));
  f.act([{ key: K.winOpt(c), value: { scale: 'log' } }]);
  return { f, a, b, c, d, e };
}

describe('G9 §2 창 배치 — capture and apply', () => {
  it('loaded into a taller body (an empty frame: no tab row · no minimized row yet) — the floats keep their px, not stretched', () => {
    const { f, c, d } = five();
    const rc = placeOf(f, c).rect, rd = placeOf(f, d).rect;
    const L = capture(f.w(), { host: H, body: B1920, name: 'x', at: 1 });
    expect(L.body).toEqual(B1920);
    f.act(closeWindows(f.w(), { host: H, wins: allOf(f.w(), H) }));
    const r = applyLayout(f.w(), { host: H, layout: L, body: { w: B1920.w, h: B1920.h + 70 }, group: G, newId: f.newId, min });
    f.act(r.changes);
    const fl = r.wins.map((id) => placeOf(f, id)).filter((p) => p.at === 'float').map((p) => p.rect);
    expect(near(fl[0], rc) && near(fl[1], rd)).toBe(true);
  });
  it('saved from five windows (tab 2 · floating 2 · minimized 1), all closed, loaded: the same kinds · places (± 2 px) · state, all new and following the group', () => {
    const { f, a, b, c, d, e } = five();
    const was = [a, b, c, d, e].map((id) => ({ kind: f.w().windows[id].kind, p: placeOf(f, id) }));
    const shown = shownTab(f.w(), H);
    const L = capture(f.w(), { host: H, body: B1920, name: '보통', at: 1 });
    expect(JSON.stringify(L)).not.toMatch(/"w\d"|binding|group/); // (no window id · no target · no group in it)
    f.act(closeWindows(f.w(), { host: H, wins: allOf(f.w(), H) }));
    expect(allOf(f.w(), H)).toEqual([]);
    const r = applyLayout(f.w(), { host: H, layout: L, body: B1920, group: G, newId: f.newId, min });
    f.act(r.changes);
    expect(r.opened).toEqual(r.wins);
    const now = r.wins.map((id) => ({ kind: f.w().windows[id].kind, p: placeOf(f, id) }));
    expect(now.map((x) => x.kind)).toEqual(was.map((x) => x.kind));
    expect(now.map((x) => x.p.at)).toEqual(was.map((x) => x.p.at));
    now.forEach((x, i) => { if (was[i].p.at === 'float') expect(near(x.p.rect, was[i].p.rect), `${i}`).toBe(true); });
    expect(placeOf(f, r.wins[4]).was).toBe('tab');
    expect(tabsOf(f.w(), H)).toEqual([r.wins[0], r.wins[1]]);
    expect(shownTab(f.w(), H)).toBe(r.wins[[a, b, c, d, e].indexOf(shown!)]);
    for (const id of r.wins) expect(f.w().windows[id]).toMatchObject({ group: G, binding: { set: 'follow', pick: 'all' } });
    expect(f.w().windows[r.wins[2]].opt).toEqual({ scale: 'log' }); // (a new window takes the layout's options)
  });
  it('the arrangement comes back: the same windows arranged, the same how and cuts', () => {
    const f = frame();
    f.open('chart'); f.open('trend'); f.open('grid');
    f.act(arrange(f.w(), { host: H, how: 'side' }).changes);
    f.act([{ key: K.hostArr(H), value: { how: 'side', cols: [0.3, 0.7] } }]);
    const L = capture(f.w(), { host: H, body: B1920, name: 'x', at: 1 });
    f.act(closeWindows(f.w(), { host: H, wins: allOf(f.w(), H) }));
    const r = applyLayout(f.w(), { host: H, layout: L, body: B1920, group: G, newId: f.newId, min });
    f.act(r.changes);
    expect(arrOf(f.w(), H)).toEqual({ how: 'side', cols: [0.3, 0.7] });
    expect(r.wins.map((id) => [f.w().windows[id].kind, placeOf(f, id).arr])).toEqual([['chart', true], ['trend', true], ['grid', true]]);
  });
  it('loaded with windows open: none closes — the same kinds are taken (target and 📌 kept), the rest go to the end of the tab row; [되돌리기] puts every place back', () => {
    const { f } = five();
    const L = capture(f.w(), { host: H, body: B1920, name: 'x', at: 1 });
    const g = frame();
    const p = g.open('trend'), q = g.open('chart'), x = g.open('other'), y = g.open('chart');
    g.act(pinWindow(g.w(), { win: q, set: { id: 'P', origin: { how: 'pin' }, members: [ref('shelf', 's1')], cur: null, span: null, fence: {}, kept: true, at: 0, by: '' } }));
    g.act(setRect(g.w(), { host: H, win: y, rect: { x: 5, y: 5, w: 400, h: 300 } }));
    const ids0 = allOf(g.w(), H), heads0 = ids0.map((id) => JSON.stringify(g.ws.model.get(K.win(id))!.value)), opt0 = ids0.map((id) => g.w().windows[id].opt);
    const places0 = JSON.stringify(ids0.map((id) => g.w().windows[id].place)), tab0 = shownTab(g.w(), H);
    const r = applyLayout(g.w(), { host: H, layout: L, body: B1920, group: G, newId: g.newId, min });
    const back = before(g.ws.model, r.changes);
    g.act(r.changes);
    expect(r.changes.filter((c) => c.gone && c.key.startsWith('win.'))).toEqual([]); // (closes nothing)
    for (const id of ids0) expect(g.w().windows[id]).toBeTruthy();
    expect(r.wins.slice(0, 4)).toEqual([q, p, r.wins[2], y]); // (chart ← q · trend ← p · grid: new · chart ← y)
    expect(r.opened).toEqual([r.wins[2], r.wins[4]]);
    expect(ids0.map((id) => JSON.stringify(g.ws.model.get(K.win(id))!.value))).toEqual(heads0); // (heads — targets · 📌 — untouched)
    expect(ids0.map((id) => g.w().windows[id].opt)).toEqual(opt0); // (an open window's options untouched)
    expect(tabsOf(g.w(), H).slice(-1)).toEqual([x]); // (not in the layout: the end of the tab row)
    g.act(back);
    expect(JSON.stringify(ids0.map((id) => g.w().windows[id].place))).toBe(places0);
    expect(shownTab(g.w(), H)).toBe(tab0);
    expect(allOf(g.w(), H)).toEqual(ids0); // (the ones it opened are gone again)
  });
  it('saved at 1920, loaded at 1366: every window inside the body, at least its kind\'s smallest size, no head hidden under another', () => {
    const f = frame();
    const ids = ['chart', 'trend', 'grid', 'chart', 'trend'].map((k) => f.open(k));
    const rects = [{ x: 0, y: 0, w: 800, h: 500 }, { x: 820, y: 0, w: 780, h: 430 }, { x: 40, y: 380, w: 900, h: 480 }, { x: 960, y: 420, w: 640, h: 460 }, { x: 400, y: 200, w: 700, h: 400 }];
    ids.forEach((id, i) => f.act(toFloat(f.w(), { host: H, win: id, rect: rects[i] })));
    const L = capture(f.w(), { host: H, body: B1920, name: 'x', at: 1 });
    f.act(closeWindows(f.w(), { host: H, wins: allOf(f.w(), H) }));
    const r = applyLayout(f.w(), { host: H, layout: L, body: B1366, group: G, newId: f.newId, min });
    f.act(r.changes);
    const ps = r.wins.map((id) => ({ k: f.w().windows[id].kind, p: placeOf(f, id) }));
    for (const { k, p } of ps) {
      const m = floatMin(MIN[k]);
      expect(p.rect!.x).toBeGreaterThanOrEqual(0); expect(p.rect!.y).toBeGreaterThanOrEqual(0);
      expect(p.rect!.x + p.rect!.w).toBeLessThanOrEqual(B1366.w); expect(p.rect!.y + p.rect!.h).toBeLessThanOrEqual(B1366.h);
      expect(p.rect!.w).toBeGreaterThanOrEqual(m.w); expect(p.rect!.h).toBeGreaterThanOrEqual(m.h);
    }
    const back2front = ps.map((x) => x.p).sort((a, b) => (a.z ?? 0) - (b.z ?? 0)).map((p) => p.rect!);
    expect(hiddenHeads(back2front)).toEqual([]);
  });
  it('the arranged ones past the cells the body holds become tabs', () => {
    const f = frame();
    for (const k of ['chart', 'trend', 'grid', 'chart']) f.open(k);
    f.act(arrange(f.w(), { host: H, how: 'tile' }).changes);
    const L = capture(f.w(), { host: H, body: B1920, name: 'x', at: 1 });
    f.act(closeWindows(f.w(), { host: H, wins: allOf(f.w(), H) }));
    const r = applyLayout(f.w(), { host: H, layout: L, body: B1366, group: G, newId: f.newId, min, room: 2 });
    f.act(r.changes);
    expect(r.wins.map((id) => placeOf(f, id).at + (placeOf(f, id).arr ? '+' : ''))).toEqual(['float+', 'float+', 'tab', 'tab']);
    expect(arrOf(f.w(), H)?.how).toBe('tile');
  });
  it('pairing order: each layout window takes the first open one of its kind not taken, in the frame\'s order; the separate windows\' after this frame\'s', () => {
    const f = frame();
    const L: Layout = { name: 'p', at: 1, arr: null, tab: 0, wins: [{ kind: 'chart', at: 'tab', ord: 1 }, { kind: 'trend', at: 'tab', ord: 2 }, { kind: 'chart', at: 'tab', ord: 3 }],
      outs: [{ at: { x: 2000, y: 0, w: 800, h: 600 }, wins: [{ kind: 'chart', at: 'tab', ord: 1 }, { kind: 'grid', at: 'tab', ord: 2 }], tab: 1 }] };
    const t1 = f.open('trend'), c1 = f.open('chart'), g1 = f.open('grid'), c2 = f.open('chart'), c3 = f.open('chart'), t2 = f.open('trend');
    const r = applyLayout(f.w(), { host: H, layout: L, body: B1920, group: G, newId: f.newId, min });
    f.act(r.changes);
    expect(r.wins).toEqual([c1, t1, c2]);
    expect(r.outs).toEqual([{ at: { x: 2000, y: 0, w: 800, h: 600 }, wins: [c3, g1], tab: g1 }]);
    expect(r.opened).toEqual([]);
    expect(tabsOf(f.w(), H)).toEqual([c1, t1, c2, t2, c3, g1]); // (the layout's · the rest · the separate window's, waiting to be taken)
    expect(shownTab(f.w(), H)).toBe(c1);
  });
  it('a separate window is saved with its screen rect and tabs, as tabs (no float in it)', () => {
    const f = frame();
    const a = f.open('chart'), b = f.open('trend'), c = f.open('grid');
    f.act(putHostAt(f.w(), { host: S, at: { x: 1920, y: 10, w: 900, h: 700 } }));
    f.act(moveHost(f.w(), { win: b, to: S })); f.act(moveHost(f.w(), { win: c, to: S }));
    const L = capture(f.w(), { host: H, body: B1920, name: 'x', at: 1 });
    expect(L.wins.map((x) => x.kind)).toEqual(['chart']); void a;
    expect(L.outs).toEqual([{ at: { x: 1920, y: 10, w: 900, h: 700 }, wins: [{ kind: 'trend', at: 'tab', ord: 1 }, { kind: 'grid', at: 'tab', ord: 2 }], tab: 1 }]);
  });
});

describe('G9 §2 창 배치 — kept in the model', () => {
  const mkL = (name: string, at = 1): Layout => ({ name, at, wins: [], arr: null, tab: null, outs: [] });
  it(`${LAYOUT_MAX} at most; the same name replaces (its id kept); the most recent first`, () => {
    const f = frame();
    for (let i = 1; i <= LAYOUT_MAX; i++) { const s = saveLayout(f.ws.model, { layout: mkL(`b${i}`, i), newId: f.newId }); if (s === 'full') throw new Error('full'); f.act(s.changes); }
    expect(layoutsOf(f.ws.model).map((x) => x.layout.name)).toEqual(Array.from({ length: LAYOUT_MAX }, (_, i) => `b${LAYOUT_MAX - i}`));
    expect(saveLayout(f.ws.model, { layout: mkL('new', 99), newId: f.newId })).toBe('full');
    const id = layoutNamed(f.ws.model, 'b3')!.id;
    const s = saveLayout(f.ws.model, { layout: mkL(' b3 ', 100), newId: f.newId });
    expect(s).toMatchObject({ id, replaced: true });
    if (s !== 'full') f.act(s.changes);
    expect(layoutsOf(f.ws.model)[0]).toMatchObject({ id, layout: { at: 100 } });
    expect(layoutsOf(f.ws.model)).toHaveLength(LAYOUT_MAX);
  });
  it('renamed (another\'s name refused) · removed — one key each, the family the model does not read as a window', () => {
    const f = frame();
    for (const n of ['a', 'b']) { const s = saveLayout(f.ws.model, { layout: mkL(n), newId: f.newId }); if (s !== 'full') f.act(s.changes); }
    const a = layoutNamed(f.ws.model, 'a')!.id;
    expect(renameLayout(f.ws.model, { id: a, name: 'b' })).toBe('taken');
    const c = renameLayout(f.ws.model, { id: a, name: 'c' });
    expect(c).toEqual([{ key: layoutKey(a), value: { ...mkL('a'), name: 'c' } }]);
    if (c !== 'taken') f.act(c);
    f.act(dropLayout(f.ws.model, layoutNamed(f.ws.model, 'b')!.id));
    expect(layoutsOf(f.ws.model).map((x) => x.layout.name)).toEqual(['c']);
    expect(Object.keys(f.w().windows)).toEqual([]);
    f.act([{ key: K.layout('bad'), value: { name: 3 } }]);
    expect(layoutsOf(f.ws.model)).toHaveLength(1); // (a value of another shape is skipped, not removed)
  });
});
