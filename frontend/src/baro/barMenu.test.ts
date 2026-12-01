// 7단계 차례 0 걸음 1 (REVIEW_S7_1 §2 가): the Bar 분석 windows' quick menu as a table — its shape. The nine kinds · their
// places · the same order everywhere · 12 lines at most with the kind's own lines · every command named is one there is or
// one marked to be made · every word registered.
import { describe, expect, it } from 'vitest';
import { t } from '../core/terms';
import { optionCommands } from '../core/windows/optionCommands';
import { KINDS } from './kinds';
import { ROWS } from './ribbon';
import { BAR_MENU_ORDER, BAR_MENU_PLACES, BAR_MENU_ROWS, MENU_MAX, barMenu, type BarPlace } from './barMenu';
import './terms';

const BAR = KINDS.list.filter((k) => k.unit === 'baro-unit-bar');
const hasOptions = (id: string) => (KINDS.get(id)!.options ?? []).some((o) => o.place?.detail);
/** The kind's own menu lines (its options' — one line an option · its commands'): they go under the one ▸ "이 창의 표시". */
const ownLines = (kind: string): number => {
  const k = KINDS.get(kind)!;
  return new Set(optionCommands(k).filter((c) => c.place?.menu).map((c) => c.parent?.id ?? c.id)).size + (k.commands ?? []).filter((c) => c.place?.menu).length;
};
const every = Object.entries(BAR_MENU_PLACES).flatMap(([kind, places]) => places.map((place: BarPlace) => ({ kind, place, rows: barMenu(kind, place, { options: hasOptions(kind), own: ownLines(kind) > 0 }) })));

describe('the Bar 분석 windows\' menu table', () => {
  it('the nine Bar 분석 kinds, each with its empty space; the places are the four', () => {
    expect(Object.keys(BAR_MENU_PLACES).sort()).toEqual(BAR.map((k) => k.id).sort());
    expect(Object.keys(BAR_MENU_PLACES).length).toBe(9);
    for (const [kind, places] of Object.entries(BAR_MENU_PLACES)) {
      expect([kind, places[0]]).toEqual([kind, 'empty']);
      for (const p of places) expect(['empty', 'layer', 'factor', 'cell']).toContain(p);
    }
    expect(BAR_MENU_PLACES.barcause).toContain('factor');
    expect(Object.entries(BAR_MENU_PLACES).filter(([, p]) => p.includes('cell')).map(([k]) => k)).toEqual(['barindex', 'barfpall']);
  });
  it('a place a kind does not have: no menu', () => { expect([barMenu('barindex', 'layer'), barMenu('nokind', 'empty')]).toEqual([[], []]); });
  it('U-142\'s form at every place: what was pressed → this bar → 넘겨 보기 ▸ → 넘기기 ▸ → the frame\'s lines — one order', () => {
    for (const { kind, place, rows } of every) {
      const groups = rows.map((r) => BAR_MENU_ORDER.indexOf(r.group));
      expect([kind, place, groups]).toEqual([kind, place, [...groups].sort((a, b) => a - b)]);
      const has = (g: string) => rows.some((r) => r.group === g);
      expect([kind, place, has('bar'), has('page'), has('pass'), has('frame')]).toEqual([kind, place, true, true, true, place === 'empty' || hasOptions(kind)]);
      expect([kind, place, has('layer'), has('factor'), has('cell')]).toEqual([kind, place, place === 'layer', place === 'factor', place === 'cell']);
      expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    }
  });
  it('the frame\'s place lines at the empty space only · "표시 옵션…" where the kind has options', () => {
    for (const { kind, place, rows } of every) {
      const frame = rows.filter((r) => r.group === 'frame').map((r) => r.id);
      expect([kind, place, frame]).toEqual([kind, place, [...(place === 'empty' ? ['win.swapNext', 'win.clone', 'win.closeIt', 'win.closeOthers', 'win.toBrowserTab'] : []), ...(hasOptions(kind) ? ['win.options'] : [])]]);
    }
  });
  it('no line opens the window it is in', () => {
    expect(barMenu('barlayer', 'layer').map((r) => r.id)).not.toContain('layer.detail');
    expect(barMenu('fpchart', 'layer').map((r) => r.id)).not.toContain('layer.fp');
    expect([barMenu('barindex', 'cell').filter((r) => r.group === 'cell').map((r) => r.id), barMenu('barfpall', 'cell').filter((r) => r.group === 'cell').map((r) => r.id)]).toEqual([['cell.bar', 'cell.copy'], ['cell.fp']]);
  });
  it(`${MENU_MAX} lines at most — the kind's own lines (options · commands) under one ▸ at the empty space, however many`, () => {
    for (const { kind, place, rows } of every) {
      expect([kind, place, rows.length <= MENU_MAX]).toEqual([kind, place, true]);
      expect([kind, place, rows.some((r) => r.id === 'menu.own')]).toEqual([kind, place, place === 'empty' && ownLines(kind) > 0]);
    }
    // (why one ▸: flat, the FP 차트's own nine lines and the table's would pass the twelve)
    expect(barMenu('fpchart', 'empty').length - 1 + ownLines('fpchart')).toBeGreaterThan(MENU_MAX);
    expect(every.reduce((m, x) => Math.max(m, x.rows.length), 0)).toBeGreaterThanOrEqual(9); // (about twelve — not a stub)
  });
  it('every line: a command there is · or one to be made · or a ▸ of commands there are — and its word', () => {
    const known = new Set([...KINDS.list.map((k) => `open.${k.id}`), ...ROWS.map((r) => `baro.${r.id}`),
      'detail.show', 'copy.name', 'win.pagePrev', 'win.pageNext', 'win.swapNext', 'win.clone', 'win.closeIt', 'win.closeOthers', 'win.toBrowserTab', 'win.options']); // (the frame's — core/app)
    for (const r of BAR_MENU_ROWS) {
      expect([r.id, [r.cmd, r.make, r.sub].filter((x) => x != null).length]).toEqual([r.id, 1]);
      if (r.cmd) expect([r.id, known.has(r.cmd)]).toEqual([r.id, true]);
      if (Array.isArray(r.sub)) for (const c of r.sub) expect([r.id, c, known.has(c)]).toEqual([r.id, c, true]);
      expect([r.id, t(r.term).includes('⟨')]).toEqual([r.id, false]);
      expect(BAR_MENU_ORDER).toContain(r.group);
    }
    expect(BAR_MENU_ROWS.find((r) => r.id === 'menu.pass')!.sub).toEqual(['baro.go.roll', 'baro.go.cause']); // (the level table's ↑ at B)
  });
});
