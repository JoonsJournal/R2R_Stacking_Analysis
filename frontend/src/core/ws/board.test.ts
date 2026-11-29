// Boards of a frame (ARCH_01 6.1 · stage 4 step 2 ①): open · close · layout · tabs — on the model, through `apply`.
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { addBoard, boardsOf, cloneFrame, CLOSED_KEPT, closeBoard, closeWindow, openBoard, moveWindow, openWindow, pinWindow, pickBoard, placeWindow, renameBoard, setLayout, setRatio, slotOf } from './board';
import { K, openWs, value, wsFromText, wsToText } from './model';
import { view } from './view';
import { keyOf } from '../targets/types';
import { ref } from '../testkit/process';

const H = 'h1';
function frame() {
  let t = 1;
  const ws = openWs('w1', null, new Map(), makeClock(() => t++));
  let n = 0;
  const open = (kind = 'chart') => { const r = openWindow(view(ws.model), { host: H, kind, group: 'g1', win: `win${++n}`, newBoard: `b${n + 1}` }); ws.apply(r.changes); return r; };
  return { ws, open, w: () => view(ws.model), boards: () => boardsOf(view(ws.model), H) };
}

describe('opening windows', () => {
  it('the first board holds one; the layout grows one → two → four; a fifth opens a new board tab', () => {
    const f = frame();
    expect(f.open().grew).toBeUndefined();
    expect(f.open().grew).toBe('two');
    expect(f.open().grew).toBe('four');
    f.open();
    const fifth = f.open();
    expect(fifth.newBoard).toBe(true);
    const b = f.boards();
    expect(b.list.length).toBe(2);
    expect(b.active).toBe(fifth.board);
    expect(b.list[0].slots).toEqual(['win1', 'win2', 'win3', 'win4']);
    expect(b.list[1].slots[0]).toBe('win5');
  });

  it('a fixed binding (an item of the invented process) is kept in the head', () => {
    const f = frame();
    const pinned = { set: 'follow' as const, pick: { fixed: keyOf(ref('box', 'A1')) } };
    const r = openWindow(f.w(), { host: H, kind: 'chart', group: 'g1', win: 'wp', newBoard: 'bp', binding: pinned });
    f.ws.apply(r.changes);
    expect(f.w().windows.wp.binding).toEqual(pinned);
  });

  it('a window head names its kind, group, binding and place', () => {
    const f = frame();
    const r = f.open('trend');
    expect(f.w().windows[r.win]).toMatchObject({ kind: 'trend', group: 'g1', binding: { set: 'follow', pick: 'all' }, place: { host: H, board: 'b1', slot: '0' } });
  });
});

describe('closing', () => {
  it('the head, options and view go as tombstones; the slot empties and is used again', () => {
    const f = frame();
    f.open(); const two = f.open();
    f.ws.apply([{ key: K.winOpt(two.win), value: { a: 1 } }]);
    f.ws.apply(closeWindow(f.w(), { host: H, win: two.win }));
    expect(f.ws.model.get(K.win(two.win))?.gone).toBe(true);
    expect(f.ws.model.get(K.winOpt(two.win))?.gone).toBe(true);
    expect(f.w().windows[two.win]).toBeUndefined();
    expect(f.boards().list[0].slots[1]).toBeNull();
    const again = f.open();
    expect(slotOf(f.boards(), again.win)?.i).toBe(1);
  });
});

describe('layout', () => {
  it('shrinking never hides a window: the ones beyond go to a new board, the kept ones packed with their place', () => {
    const f = frame();
    for (let i = 0; i < 4; i++) f.open();
    f.ws.apply(closeWindow(f.w(), { host: H, win: 'win1' })); // [null, win2, win3, win4]
    const r = setLayout(f.w(), { host: H, board: 'b1', layout: 'one', newBoard: 'bx' });
    f.ws.apply(r.changes);
    const b = f.boards();
    expect(r.moved).toEqual(['win3', 'win4']);
    expect(b.list[0]).toMatchObject({ layout: 'one', slots: ['win2', null, null, null] });
    expect(b.list[1]).toMatchObject({ id: 'bx', layout: 'two', slots: ['win3', 'win4', null, null] });
    expect(f.w().windows.win2.place).toMatchObject({ board: 'b1', slot: '0' });
    expect(f.w().windows.win4.place).toMatchObject({ board: 'bx', slot: '1' });
    expect(value<Record<string, unknown>>(f.ws.model, K.win('win4'))).not.toHaveProperty('opt'); // the head only
  });

  it('growing keeps every window where it is', () => {
    const f = frame();
    f.open();
    const r = setLayout(f.w(), { host: H, board: 'b1', layout: 'four', newBoard: 'bx' });
    f.ws.apply(r.changes);
    expect(r.moved).toEqual([]);
    expect(f.boards().list).toHaveLength(1);
    expect(f.boards().list[0].slots[0]).toBe('win1');
  });
});

describe('tabs', () => {
  it('a new board becomes active; picking another shows it; picking the shown one changes nothing', () => {
    const f = frame();
    f.ws.apply(addBoard(f.w(), { host: H, board: 'b2' }));
    expect(f.boards().active).toBe('b2');
    f.ws.apply(pickBoard(f.w(), { host: H, board: 'b1' }));
    expect(f.boards().active).toBe('b1');
    expect(pickBoard(f.w(), { host: H, board: 'b1' })).toEqual([]);
    expect(pickBoard(f.w(), { host: H, board: 'nope' })).toEqual([]);
  });

  it('a boards value of another shape (a newer build) is not trusted: the first board', () => {
    const f = frame();
    f.ws.apply([{ key: K.hostBoards(H), value: { list: [{ id: 'x', layout: 'nine', slots: [] }], active: 'x' } }]);
    expect(f.boards()).toEqual({ list: [{ id: 'b1', layout: 'one', slots: [null, null, null, null] }], active: 'b1' });
  });
});

describe('place and slots never disagree (review S4-3) — a seeded sequence of acts', () => {
  /** A small random from a seed (mulberry32), so a failure can be run again with the same seed. */
  const rand = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const agree = (f: ReturnType<typeof frame>) => {
    const b = f.boards();
    const bad: string[] = [];
    const seen = new Set<string>();
    for (const board of b.list) board.slots.forEach((win, i) => {
      if (!win) return;
      if (seen.has(win)) bad.push(`${win} twice`);
      seen.add(win);
      const p = f.w().windows[win]?.place;
      if (!p || p.board !== board.id || p.slot !== String(i)) bad.push(`${win}: place ${JSON.stringify(p)} ≠ ${board.id}[${i}]`);
    });
    for (const [id, win] of Object.entries(f.w().windows)) if (!seen.has(id)) bad.push(`${id} in no slot (place ${JSON.stringify(win.place)})`);
    return bad;
  };
  for (const seed of [1, 7, 42, 2026]) {
    it(`seed ${seed}: 300 acts — every window in exactly one slot, its place the same`, () => {
      const f = frame();
      const r = rand(seed);
      let n = 100;
      for (let step = 0; step < 300; step++) {
        const w = f.w();
        const b = boardsOf(w, H);
        const wins = Object.keys(w.windows);
        const x = r();
        if (x < 0.4) f.open();
        else if (x < 0.6 && wins.length) f.ws.apply(closeWindow(w, { host: H, win: wins[Math.floor(r() * wins.length)] }));
        else if (x < 0.8) f.ws.apply(setLayout(w, { host: H, board: b.list[Math.floor(r() * b.list.length)].id, layout: (['one', 'two', 'four'] as const)[Math.floor(r() * 3)], newBoard: `nb${++n}` }).changes);
        else if (x < 0.9) f.ws.apply(addBoard(w, { host: H, board: `ab${++n}` }));
        else f.ws.apply(pickBoard(w, { host: H, board: b.list[Math.floor(r() * b.list.length)].id }));
        const bad = agree(f);
        if (bad.length) throw new Error(`seed ${seed} step ${step}: ${bad.join(' · ')}`);
      }
      expect(agree(f)).toEqual([]);
    });
  }
});

describe('a duplicated tab gets its own frame (review S4-6)', () => {
  it('the boards are copied with new windows under the new frame; the first frame is untouched', () => {
    const f = frame();
    f.open(); f.open();
    f.ws.apply([{ key: K.winOpt('win1'), value: { a: 1 } }]);
    let n = 0;
    f.ws.apply(cloneFrame(f.w(), { from: H, to: 'h2', newId: () => `c${++n}` }));
    const mine = boardsOf(f.w(), H), copy = boardsOf(f.w(), 'h2');
    expect(mine.list[0].slots.slice(0, 2)).toEqual(['win1', 'win2']);
    expect(copy.list[0].slots.slice(0, 2)).toEqual(['c1', 'c2']);
    expect(f.w().windows.c1).toMatchObject({ kind: 'chart', place: { host: 'h2', board: 'b1', slot: '0' }, opt: { a: 1 } });
    expect(f.w().windows.win1.place?.host).toBe(H);
  });
});

describe('structure tests ② · ④ (V070_PLAN2 4-3)', () => {
  it('② a window moves to another tab\'s boards: its slot empties here · it takes one there · the same window (options · group)', () => {
    const f = frame();
    f.open(); const two = f.open();
    f.ws.apply([{ key: K.winOpt(two.win), value: { value: 'raw' } }]);
    f.ws.apply(moveWindow(f.w(), { win: two.win, to: 'h2', newBoard: 'b9' }));
    expect(slotOf(f.boards(), two.win)).toBeNull();
    const there = boardsOf(f.w(), 'h2');
    expect(slotOf(there, two.win)).not.toBeNull();
    const head = f.w().windows[two.win];
    expect([head.kind, head.group, head.place?.host]).toEqual(['chart', 'g1', 'h2']);
    expect(value(f.ws.model, K.winOpt(two.win))).toEqual({ value: 'raw' });
    expect(moveWindow(f.w(), { win: two.win, to: 'h2', newBoard: 'b10' })).toEqual([]); // (already there)
  });
  it('④ the workspace to text and back: the same windows · boards of both tabs · options · group views', () => {
    const f = frame();
    f.open(); const two = f.open();
    f.ws.apply([{ key: K.winOpt(two.win), value: { value: 'raw' } }, { key: K.groupView('g1', 'zoom'), value: [2, 5] }]);
    f.ws.apply(moveWindow(f.w(), { win: two.win, to: 'h2', newBoard: 'b9' }));
    const text = wsToText(f.ws.model);
    const back = wsFromText(text)!;
    const ws2 = openWs('w2', null, back);
    const a = view(f.ws.model), b = view(ws2.model);
    expect(b.windows).toEqual(a.windows);
    expect([boardsOf(b, H), boardsOf(b, 'h2')]).toEqual([boardsOf(a, H), boardsOf(a, 'h2')]);
    expect(b.groups).toEqual(a.groups);
    expect(wsFromText('not a workspace')).toBeNull();
  });
});

describe('closing a board (F1 · rc1 field · review S5-17)', () => {
  it('its windows go · a group only they used goes (never the kept one) · another board becomes active · the last one stays', () => {
    const f = frame();
    for (let i = 0; i < 5; i++) f.open(); // (win1 … 4 on b1 · win5 on a new board)
    const b2 = f.boards().active;
    const w5 = f.boards().list.find((b) => b.id === b2)!.slots[0]!;
    f.ws.apply([{ key: K.win(w5), value: { ...f.w().windows[w5], group: 'g9' } }, { key: K.groupView('g9', 'zoom'), value: [1, 2] }]);
    const c = closeBoard(f.w(), { host: H, board: b2, keep: ['g1'] })!;
    f.ws.apply(c);
    expect(f.boards().list.map((b) => b.id)).not.toContain(b2);
    expect(f.boards().active).toBe(f.boards().list[0].id);
    expect(f.w().windows[w5]).toBeUndefined();
    expect(f.w().groups.g9?.view.zoom).toBeUndefined();
    expect(Object.keys(f.w().windows).length).toBe(4);
    expect(closeBoard(f.w(), { host: H, board: f.boards().active, keep: ['g1'] })).toBeNull(); // (the last one)
  });
  it('a stale copy of the list written afterwards (another tab moving a window) does not bring it back', () => {
    const f = frame();
    for (let i = 0; i < 5; i++) f.open();
    const before = f.w().hosts[H].boards;
    const b2 = f.boards().active;
    f.ws.apply(closeBoard(f.w(), { host: H, board: b2, keep: ['g1'] })!);
    f.ws.apply([{ key: K.hostBoards(H), value: before }]); // (the other tab's replica, written whole)
    expect(f.boards().list.map((b) => b.id)).not.toContain(b2);
  });
});

describe('the closed list (review S5-18)', () => {
  it('keeps the last CLOSED_KEPT ids only', () => {
    const f = frame();
    for (let i = 0; i < 5; i++) f.open();
    const old = Array.from({ length: CLOSED_KEPT + 5 }, (_, i) => `old${i}`);
    f.ws.apply([{ key: K.hostClosed(H), value: old }]);
    const b2 = f.boards().active;
    f.ws.apply(closeBoard(f.w(), { host: H, board: b2, keep: ['g1'] })!);
    const kept = f.w().hosts[H].closed!;
    expect([kept.length, kept[kept.length - 1], kept.includes('old0')]).toEqual([CLOSED_KEPT, b2, false]);
  });
});

describe('F2 ②: a view value a window keeps to itself (link[key] === false) — review S5-17', () => {
  it("its key is the window's, not the group's · read back · gone with the window · copied with the frame", async () => {
    const { setView, viewKey, viewOf } = await import('../windows/options');
    const f = frame();
    const a = f.open().win, b = f.open().win;
    f.ws.apply([{ key: K.win(a), value: { ...f.w().windows[a], link: { sel: false } } }]);
    expect(viewKey(f.w(), a, 'sel')).toBe(K.winOwn(a, 'sel'));
    expect(viewKey(f.w(), a, 'zoom')).toBe(K.groupView('g1', 'zoom')); // (a key not named: still the group's)
    f.ws.apply([...setView(f.w(), a, 'sel', 'u-1'), ...setView(f.w(), b, 'sel', 'u-9')]);
    expect([viewOf(f.w(), a, 'sel'), viewOf(f.w(), b, 'sel')]).toEqual(['u-1', 'u-9']); // (b follows the group)
    expect(f.w().windows[a].own).toEqual({ sel: 'u-1' });
    const copy = cloneFrame(f.w(), { from: H, to: 'h2', newId: (() => { let n = 0; return () => `c${++n}`; })() });
    expect(copy.some((c) => c.key === K.winOwn('c1', 'sel') && c.value === 'u-1')).toBe(true);
    f.ws.apply(closeWindow(f.w(), { host: H, win: a }));
    expect(view(f.ws.model).windows[a]).toBeUndefined();
    expect([...f.ws.model.entries()].some(([k, e]) => k === K.winOwn(a, 'sel') && !e.gone)).toBe(false);
  });
  it('a click in a window bound to its own set moves only that set\'s current one; a following window: the shared click', async () => {
    const { pickInOwnSet } = await import('../app/selection');
    const f = frame();
    const a = f.open().win, b = f.open().win;
    const own = { id: 'own', origin: { how: 'explorer' }, members: [ref('shelf', 'A')], cur: null, span: null, fence: {}, kept: false, at: 0, by: 'w' };
    f.ws.apply([{ key: K.set('own'), value: own }, { key: K.win(a), value: { ...f.w().windows[a], binding: { set: 'own', pick: 'all' } } }]);
    const c = pickInOwnSet(f.w(), a, ref('box', 'A2'))!;
    expect(c).toEqual([{ key: K.set('own'), value: { ...own, cur: ref('box', 'A2') } }]);
    expect(pickInOwnSet(f.w(), b, ref('box', 'A2'))).toBeNull();
  });
});

describe('F2 ⑤: a new board, one bound window per set (review S5-17)', () => {
  it('sets · windows (bound · one group · link) · the board (layout by count) active · at most four', () => {
    const f = frame();
    f.open();
    const mk = (id: string) => ({ id, origin: { how: 'side' as const }, members: [ref('shelf', id)], cur: null, span: null, fence: {}, kept: true, at: 0, by: 'w' });
    const c = openBoard(f.w(), { host: H, board: 'bx', kind: 'chart', group: 'gx', sets: [mk('A'), mk('B'), mk('C')], wins: ['x1', 'x2', 'x3'], link: { sel: false } });
    f.ws.apply(c);
    const w = f.w(), b = f.boards();
    expect([b.active, b.list.find((x) => x.id === 'bx')?.layout, b.list.find((x) => x.id === 'bx')?.slots]).toEqual(['bx', 'four', ['x1', 'x2', 'x3', null]]);
    expect(['x1', 'x2', 'x3'].map((x) => [w.windows[x].binding.set, w.windows[x].group, w.windows[x].link])).toEqual([['A', 'gx', { sel: false }], ['B', 'gx', { sel: false }], ['C', 'gx', { sel: false }]]);
    expect(Object.keys(w.sets)).toEqual(expect.arrayContaining(['A', 'B', 'C']));
    expect(openBoard(f.w(), { host: H, board: 'by', kind: 'chart', group: 'gy', sets: ['1', '2', '3', '4', '5'].map(mk), wins: ['1', '2', '3', '4', '5'] })).toEqual([]);
  });
});



describe('naming a board (5단계 차례 8 걸음 1)', () => {
  it('a name kept (trimmed · 40 at most) · empty: back to none · the others as they were · through the text', () => {
    const f = frame();
    f.open(); f.ws.apply(addBoard(f.w(), { host: H, board: 'b2' }));
    f.ws.apply(renameBoard(f.w(), { host: H, board: 'b2', name: '  오전 견줌  ' }));
    expect(f.boards().list.map((b) => b.name)).toEqual([undefined, '오전 견줌']);
    expect(renameBoard(f.w(), { host: H, board: 'b2', name: '오전 견줌' })).toEqual([]); // (the same: no act)
    expect(renameBoard(f.w(), { host: H, board: 'nope', name: 'x' })).toEqual([]);
    f.ws.apply(renameBoard(f.w(), { host: H, board: 'b2', name: 'x'.repeat(60) }));
    expect(f.boards().list[1].name).toHaveLength(40);
    const again = view(wsFromText(wsToText(f.ws.model)) as never);
    expect(boardsOf(again, H).list[1].name).toHaveLength(40);
    f.ws.apply(renameBoard(f.w(), { host: H, board: 'b2', name: '   ' }));
    expect(f.boards().list[1]).toEqual({ id: 'b2', layout: f.boards().list[1].layout, slots: f.boards().list[1].slots }); // (no name left)
    expect(f.boards().list[0].slots).toEqual(boardsOf(f.w(), H).list[0].slots);
  });
});


describe('a board\'s splits (5단계 차례 8 걸음 2)', () => {
  it('shares 0.2 … 0.8 (rounded) · the same: no act · half and half: none kept · the other boards as they were · through the text', () => {
    const f = frame();
    f.open(); f.ws.apply(addBoard(f.w(), { host: H, board: 'b2' }));
    f.ws.apply(setRatio(f.w(), { host: H, board: 'b2', ratio: [0.333, 0.9] }));
    expect(f.boards().list[1].ratio).toEqual([0.33, 0.8]);
    expect(setRatio(f.w(), { host: H, board: 'b2', ratio: [0.33, 0.8] })).toEqual([]);
    expect(setRatio(f.w(), { host: H, board: 'nope', ratio: [0.3, 0.3] })).toEqual([]);
    f.ws.apply(setRatio(f.w(), { host: H, board: 'b2', ratio: [0.05, Number.NaN] }));
    expect(f.boards().list[1].ratio).toEqual([0.2, 0.5]);
    const again = view(wsFromText(wsToText(f.ws.model)) as never);
    expect(boardsOf(again, H).list[1].ratio).toEqual([0.2, 0.5]);
    f.ws.apply(setRatio(f.w(), { host: H, board: 'b2', ratio: [0.5, 0.5] }));
    expect('ratio' in f.boards().list[1]).toBe(false);
    expect('ratio' in f.boards().list[0]).toBe(false);
  });
});


describe('a window put elsewhere (5단계 차례 8 걸음 3)', () => {
  it('another slot of its board: the two change places (the heads too) · another board: its first free slot, the layout grows, shown · full: none', () => {
    const f = frame();
    const a = f.open().win, b2 = f.open().win; // (one board: layout two — a · b2)
    const r = placeWindow(f.w(), { host: H, win: a, board: f.boards().active, slot: 1 });
    f.ws.apply(r.changes);
    expect(f.boards().list[0].slots.slice(0, 2)).toEqual([b2, a]);
    expect([f.w().windows[a].place?.slot, f.w().windows[b2].place?.slot]).toEqual(['1', '0']);
    expect(placeWindow(f.w(), { host: H, win: a, board: f.boards().active, slot: 1 }).changes).toEqual([]); // (its own slot)
    expect(placeWindow(f.w(), { host: H, win: a, board: f.boards().active, slot: 3 }).changes).toEqual([]); // (not shown in layout two)
    f.ws.apply(addBoard(f.w(), { host: H, board: 'b9' }));
    f.ws.apply(placeWindow(f.w(), { host: H, win: a, board: 'b9' }).changes);
    const bs = f.boards();
    expect([bs.active, bs.list.find((x) => x.id === 'b9')!.slots[0], f.w().windows[a].place?.board]).toEqual(['b9', a, 'b9']);
    expect(bs.list[0].slots.slice(0, 2)).toEqual([b2, null]);
    expect(f.w().windows[a].kind).toBe('chart'); // (the same window)
    for (let i = 0; i < 3; i++) f.ws.apply(openWindow(f.w(), { host: H, kind: 'chart', group: 'g1', win: `x${i}`, newBoard: `nb${i}` }).changes);
    expect(f.boards().list.find((x) => x.id === 'b9')!.layout).toBe('four');
    expect(placeWindow(f.w(), { host: H, win: b2, board: 'b9' })).toEqual({ changes: [], full: true });
  });
});

describe('걸음 3-4 📌: a window pinned to a kept copy · let go: it follows again', () => {
  it('pinned: bound to the copy (its fence kept) · the rest of the head as it was · let go: follow · no window: nothing', () => {
    const f = frame();
    f.open();
    const c0 = openBoard(f.w(), { host: H, board: 'bp', kind: 'chart', group: 'gp', sets: [{ id: 'S', origin: { how: 'side' as const }, members: [ref('shelf', 'A')], cur: null, span: null, fence: {}, kept: true, at: 0, by: 'w' }], wins: ['p1'] });
    f.ws.apply(c0);
    const copy = { id: 'P', origin: { how: 'pin' as const }, members: [ref('shelf', 'B')], cur: null, span: null, fence: { only: { k: ['x'] } }, kept: true, at: 0, by: 'w' };
    f.ws.apply(pinWindow(f.w(), { win: 'p1', set: copy }));
    const w1 = f.w();
    expect([w1.windows.p1.binding.set, w1.sets.P?.fence, w1.windows.p1.group, w1.windows.p1.kind]).toEqual(['P', { only: { k: ['x'] } }, 'gp', 'chart']);
    f.ws.apply(pinWindow(f.w(), { win: 'p1', set: null }));
    expect([f.w().windows.p1.binding.set, 'P' in f.w().sets, pinWindow(f.w(), { win: 'none', set: null })]).toEqual(['follow', false, []]); // (let go: the copy goes)
    f.ws.apply(pinWindow(f.w(), { win: 'p1', set: { ...copy, id: 'P2' } }));
    f.ws.apply(closeWindow(f.w(), { host: H, win: 'p1' }));
    expect('P2' in f.w().sets).toBe(false); // (the window closed: its copy goes)
  });
});
