// G9 §3 작업 공간 파일 (S8 rc9 걸음 0 §3 · §4): write → read = the same model · an older shape lifted with the same steps
// as storage · the keys left out · the main host written as this window's · new window and group ids · a broken or newer
// file leaves the workspace as it is. The invented process only (L-4).
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { dropMissing, fromFile, inFile, leakOf, MAIN, openChanges, openNow, toFile, WS_FORMAT, type FileRead, type WsFile } from './file';
import { capture } from './layout';
import { K, openWs } from './model';
import { allOf, moveHost, openWindow, putHostAt, shownTab, tabsOf, toFloat, type PlaceOf } from './place';
import { boardsToTabs } from './up';
import { view } from './view';
import { keyOf } from '../targets/types';
import { ref } from '../testkit/process';

const H = 'h1', OUT = 'hs', G = 'g1';
const ROOTS = [{ id: 'st1', stamp: '2026-12-01T09:00:00' }, { id: 'bk1', stamp: '2026-12-02T09:00:00' }, { id: 'other', stamp: 'x' }];
const set = (id: string, members = [ref('shelf', 'A'), ref('shelf', 'B')]) => ({ id, origin: { how: 'explorer' }, members, cur: members[0], span: null, fence: {}, kept: false, at: 3, by: 'w0' });
const W = (o: Partial<Parameters<typeof toFile>[1]> = {}) => ({ roots: ROOTS, madeBy: 'rc9', app: 'tt', shape: 2, host: H, at: Date.UTC(2026, 11, 17, 9), ...o });

/** A workspace: three windows in this frame (two tabs · one floating) · one in a separate window · one in another browser
 *  tab's frame · two groups · the app's own keys · a step back · a tombstone · a key of a newer build. */
function work() {
  let t = 1, n = 0;
  const ws = openWs('w0', null, new Map(), makeClock(() => t++));
  const w = () => view(ws.model);
  const act = (c: Parameters<typeof ws.apply>[0]) => ws.apply(c);
  const open = (kind: string, host = H, group = G) => { const r = openWindow(w(), { host, kind, group, win: `w${++n}` }); act(r.changes); return r.win; };
  act([{ key: K.root(), value: 'st1' }, { key: K.rootOpt('st1', 'unit'), value: 'um' }, { key: K.set('s1'), value: set('s1') }, { key: K.set('s2'), value: set('s2', [ref('book', 'X')]) },
    { key: K.groupTarget(G), value: 's1' }, { key: K.groupTarget('g2'), value: 's2' }, { key: K.groupPos(G, 'shelf'), value: 'A' }, { key: K.groupView(G, 'zoom'), value: 2 },
    { key: K.app('theme'), value: 'dark' }, { key: K.appOpt('fast'), value: true }, { key: K.back(G), value: [set('s0')] }, { key: 'meta.moved.h1', value: { boards: 1 } }, { key: 'future.thing', value: 1 },
    { key: K.kindOpt('chart', 'smooth'), value: false }, { key: K.layout('L1'), value: { name: '넷', at: 5, wins: [{ kind: 'chart', at: 'tab', ord: 1 }], arr: null, tab: 0, outs: [] } }]);
  const a = open('chart'), b = open('trend', H, 'g2'), c = open('grid'), d = open('chart'), x = open('chart', 'h2');
  act(toFloat(w(), { host: H, win: c, rect: { x: 100, y: 60, w: 600, h: 420 } }));
  act([{ key: K.winOpt(a), value: { scale: 'log' } }, { key: K.winOwn(a, 'zoom'), value: 3 }, { key: K.winView(b), value: { for: keyOf(ref('shelf', 'A')), v: { y: [0, 1] } } },
    { key: K.hostLead(H), value: { ref: ref('shelf', 'A'), win: a } }, { key: K.hostSide(H), value: { detail: { open: true } } }, { key: K.win('dead'), value: { kind: 'chart', group: G, binding: { set: 'follow', pick: 'all' } } }]);
  act([{ key: K.win('dead'), gone: true }]);
  act(moveHost(w(), { win: d, to: OUT }));
  act(putHostAt(w(), { host: OUT, at: { x: 1700, y: 80, w: 900, h: 600 } }));
  act([{ key: K.hostTab(H), value: b }]);
  return { ws, w, act, a, b, c, d, x };
}
const ok = (r: FileRead) => { if (r.err) throw new Error(r.err); return r; };
const ids = (...xs: string[]) => { const q = [...xs]; let k = 0; return () => q.shift() ?? `new${++k}`; };

describe('G9 §3 작업 공간 파일 — write', () => {
  it('holds the families of the spec only: no app.* · back.* · meta.* · unknown key · tombstone · entry stamp · other browser tab\'s window', () => {
    const f = work(), text = toFile(f.ws.model, W());
    const file = JSON.parse(text) as WsFile;
    expect([file.format, file.shape, file.app, file.made_by, file.saved]).toEqual([WS_FORMAT, 2, 'tt', 'rc9', '2026-12-17T09:00:00.000Z']);
    const keys = Object.keys(file.entries);
    expect(keys.every(inFile)).toBe(true);
    expect(keys.filter((k) => /^(app|back|meta|future)\./.test(k))).toEqual([]);
    expect(keys).not.toContain('win.dead');
    expect(keys.filter((k) => k.startsWith(`win.${f.x}`))).toEqual([]); // (another browser tab's frame: its own)
    expect(keys.filter((k) => k.startsWith('host.h2'))).toEqual([]);
    expect(file.entries[K.win(f.a)]).toEqual({ kind: 'chart', group: G, binding: { set: 'follow', pick: 'all' } }); // (the value — not {at, by, value})
    expect(keys).toEqual(expect.arrayContaining(['root', 'roots.st1.unit', 'set.s1', 'set.s2', 'group.g1.target', 'group.g1.pos.shelf', 'group.g1.view.zoom', 'group.g2.target',
      `win.${f.a}.opt`, `win.${f.a}.own.zoom`, `win.${f.b}.view`, `win.${f.d}.place`, 'kind.chart.opt.smooth', 'layout.L1', `host.${MAIN}.tab`, `host.${MAIN}.lead`, `host.${MAIN}.side`, `host.${OUT}.at`]));
    expect(keys.filter((k) => k.startsWith(`host.${H}`))).toEqual([]); // (this frame is written as MAIN)
    expect((file.entries[`win.${f.a}.place`] as PlaceOf).host).toBe(MAIN);
    expect(file.roots).toEqual([ROOTS[0], ROOTS[1]]); // (used: the root in use · the sets' members' — not 'other')
  });
  it('no address · no path · no drive in the text (U-198) — and the check finds them where they are', () => {
    const text = toFile(work().ws.model, W());
    expect(leakOf(text)).toBeNull();
    expect([leakOf('{"a":"http://x"}'), leakOf('{"a":"\\\\\\\\srv\\\\d"}'), leakOf('{"a":"C:/data"}'), leakOf('{"a":"d:\\\\x"}'), leakOf('{"a":"shelf:A1"}')]).toEqual(['://', '\\\\', 'C:/', 'd:\\', null]);
  });
  it('a root not in the list now: kept with no stamp', () => {
    const file = JSON.parse(toFile(work().ws.model, W({ roots: [] }))) as WsFile;
    expect(file.roots).toEqual([{ id: 'st1', stamp: null }, { id: 'bk1', stamp: null }]);
  });
});

describe('G9 §3 작업 공간 파일 — read', () => {
  it('write → read = the same model (the same ids given back: the second file is the first)', () => {
    const f = work(), text = toFile(f.ws.model, W());
    const w0 = f.w(), order = allOf(w0, H).concat(allOf(w0, OUT));
    const r = ok(fromFile(text, { shape: 2, ups: {}, host: 'hB', newId: ids(...order), keep: [G, 'g2'] }));
    const g = openWs('wB', null, new Map(), makeClock(() => 1000));
    g.apply(openChanges(g.model, r, 'hB'));
    g.apply(putHostAt(view(g.model), { host: OUT, at: { x: 1700, y: 80, w: 900, h: 600 } }));
    g.apply(moveHost(view(g.model), { win: f.d, to: OUT })); // (the separate window opened and took its window)
    g.apply([{ key: K.hostTab('hB'), value: f.b }]);
    const again = JSON.parse(toFile(g.model, W({ host: 'hB' }))) as WsFile, first = JSON.parse(text) as WsFile;
    expect(again.entries).toEqual(first.entries);
  });
  it('the main frame → this window\'s host · the separate window\'s windows wait as tabs at the end · its rect and tab in `outs`', () => {
    const f = work();
    const r = ok(fromFile(toFile(f.ws.model, W()), { shape: 2, ups: {}, host: 'hB', newId: ids(), keep: [G] }));
    const g = openWs('wB', null, new Map(), makeClock(() => 1000));
    g.apply(openChanges(g.model, r, 'hB'));
    const w = view(g.model);
    expect(Object.values(w.windows).every((x) => x.place?.host === 'hB')).toBe(true);
    expect(allOf(w, 'hB').map((id) => w.windows[id].kind)).toEqual(['chart', 'trend', 'grid', 'chart']);
    expect(w.windows[allOf(w, 'hB')[2]].place).toMatchObject({ at: 'float', rect: { x: 100, y: 60, w: 600, h: 420 } });
    expect(tabsOf(w, 'hB').slice(-1)).toEqual([r.outs[0].wins[0]]);
    expect(r.outs).toEqual([{ at: { x: 1700, y: 80, w: 900, h: 600 }, wins: [allOf(w, 'hB')[3]], tab: allOf(w, 'hB')[3] }]);
    expect(shownTab(w, 'hB')).toBe(allOf(w, 'hB')[1]); // (the tab in use: the file's, under its new id)
    expect((w.hosts.hB.lead as { win: string }).win).toBe(allOf(w, 'hB')[0]);
    expect(Object.keys(w.hosts)).toEqual(['hB']); // (no host of the file's own ids)
    expect(w.windows[allOf(w, 'hB')[0]]).toMatchObject({ opt: { scale: 'log' }, own: { zoom: 3 } });
  });
  it('new ids: no window or group of the file\'s or of what is open here · the kept group as it is', () => {
    const f = work();
    const r = ok(fromFile(toFile(f.ws.model, W()), { shape: 2, ups: {}, host: H, newId: ids(), keep: [G] }));
    f.act(openChanges(f.ws.model, r, H));
    const w = f.w();
    expect(Object.keys(w.windows).filter((id) => [f.a, f.b, f.c, f.d, f.x].includes(id))).toEqual([]);
    expect(Object.keys(w.groups).sort()).toEqual([G, w.windows[allOf(w, H)[1]].group].sort());
    expect(w.windows[allOf(w, H)[1]].group).not.toBe('g2');
    expect(w.groups[w.windows[allOf(w, H)[1]].group].target).toBe('s2');
  });
  it('opening over a workspace: every window · group · step back and this frame\'s tab · arrangement · lead go as tombstones in one act; a layout of the same name gives way', () => {
    const f = work(), text = toFile(f.ws.model, W());
    f.act([{ key: K.layout('L9'), value: { name: ' 넷 ', at: 9, wins: [], arr: null, tab: null, outs: [] } }, { key: K.hostArr(H), value: { how: 'side' } }]);
    expect(openNow(f.w())).toBe(5); // (this frame 3 · its separate window 1 · the other browser tab's 1 — all close)
    const r = ok(fromFile(text, { shape: 2, ups: {}, host: H, newId: ids(), keep: [G] }));
    const c = openChanges(f.ws.model, r, H);
    expect(new Set(c.map((x) => x.key)).size).toBe(c.length); // (each key once: a key the file writes is not also removed)
    const gone = c.filter((x) => x.gone).map((x) => x.key);
    expect(gone).toEqual(expect.arrayContaining([K.win(f.a), K.winPlace(f.x), K.groupTarget('g2'), K.back(G), K.hostArr(H), K.layout('L9')]));
    expect(gone).not.toContain(K.groupTarget(G));
    const sent = f.act(c).sent;
    expect(new Set(sent.map((x) => x.by))).toEqual(new Set(['w0']));
    const w = f.w();
    expect([Object.keys(w.windows).length, w.groups.g2, w.back[G], w.hosts[H].arr]).toEqual([4, undefined, undefined, undefined]);
    expect(w.windows[allOf(w, H)[0]].kind).toBe('chart');
  });
  it('broken · another format · another app · a newer shape · an older one with no step: refused — the workspace untouched', () => {
    const f = work(), text = toFile(f.ws.model, W()), before = JSON.stringify([...f.ws.model]);
    const file = JSON.parse(text) as WsFile;
    const read = (t: string) => fromFile(t, { shape: 2, ups: {}, host: H, newId: ids(), app: 'tt' }).err;
    expect([read('{'), read(''), read('[]'), read(JSON.stringify({ ...file, format: 'other' })), read(JSON.stringify({ ...file, entries: [] })), read(JSON.stringify({ ...file, app: 'zz' })),
      read(JSON.stringify({ ...file, shape: 3 })), read(JSON.stringify({ ...file, shape: 1 }))]).toEqual(['notWs', 'notWs', 'notWs', 'notWs', 'notWs', 'notWs', 'newer', 'notWs']);
    expect(JSON.stringify([...f.ws.model])).toBe(before);
  });
  it('an older shape is lifted with the steps storage takes (1 → 2: the boards become tabs)', () => {
    const head = (kind: string, slot: string) => ({ kind, group: G, binding: { set: 'follow', pick: 'all' }, place: { host: MAIN, board: 'b1', slot } });
    const old = { format: WS_FORMAT, shape: 1, app: 'tt', saved: '', made_by: 'old', roots: [{ id: 'st1', stamp: 's' }], entries: {
      root: 'st1', 'set.s1': set('s1'), 'group.g1.target': 's1', 'win.a': head('chart', '0'), 'win.b': head('trend', '1'), 'win.a.opt': { k: 1 },
      [`host.${MAIN}.boards`]: { active: 'b1', list: [{ id: 'b1', layout: 'one', slots: ['a', 'b', null, null] }] } } };
    const r = ok(fromFile(JSON.stringify(old), { shape: 2, ups: { 1: boardsToTabs }, host: 'hB', newId: ids('A', 'B'), keep: [G] }));
    expect(r.said.from).toBe(1);
    const g = openWs('wB', null, new Map(), makeClock(() => 1000));
    g.apply(openChanges(g.model, r, 'hB'));
    const w = view(g.model);
    expect([tabsOf(w, 'hB'), shownTab(w, 'hB'), w.windows.A.opt, w.groups[G].target]).toEqual([['A', 'B'], 'A', { k: 1 }, 's1']);
    expect([...g.model.keys()].filter((k) => k.startsWith('meta.') || k.endsWith('.boards'))).toEqual([]);
  });
  it('[창 배치만 열기]: the file\'s layout (§2 capture of its own model) — kinds and places, the separate window too', () => {
    const r = ok(fromFile(toFile(work().ws.model, W()), { shape: 2, ups: {}, host: 'hB', newId: ids(), keep: [G] }));
    const L = capture(view(r.file), { host: r.main, body: { w: 1600, h: 880 }, name: 'f', at: 1 });
    expect([L.wins.map((x) => x.kind), L.outs.map((o) => o.wins.map((x) => x.kind)), L.tab]).toEqual([['chart', 'trend', 'grid'], [['chart']], 1]);
  });
  it('the data changed: the targets no longer there leave the file\'s sets, counted', () => {
    const f = work();
    const r = dropMissing(f.ws.model, ['s1', 's2', 'none'], (x) => x.id === 'A');
    expect(r.n).toBe(1);
    expect(r.changes).toEqual([{ key: K.set('s1'), value: { ...set('s1'), members: [ref('shelf', 'B')], cur: null } }]);
    expect(dropMissing(f.ws.model, ['s1'], () => false)).toEqual({ changes: [], n: 0 });
  });
});
