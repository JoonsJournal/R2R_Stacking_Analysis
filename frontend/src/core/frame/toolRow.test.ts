// 걸음 2-6 (review S6-22 §3): a window's tool row — ten at most, the rest under ⋯; a tool marked `fixed` (the window's
// options) keeps its place in the row whatever the others' number.
import { describe, expect, it } from 'vitest';
import { testApp } from '../testkit/app';
import type { Button } from './parts';
import { TOOLS_MAX, toolRow } from './toolRow';

const TERM = testApp().kinds.list[0].term; // (the invented process's — any term the row can name)
const tool = (i: number, fixed = false): Button => ({ id: `t${i}`, icon: 'tool', term: TERM, ...(fixed ? { fixed: true } : {}) });
const ids = (r: Button[]) => r.map((b) => (b.list ? `⋯(${b.list.map((x) => x.id).join(',')})` : b.id));

describe('the tool row', () => {
  it('ten or fewer: as they are — no ⋯', () => {
    const ten = Array.from({ length: TOOLS_MAX }, (_, i) => tool(i));
    expect(ids(toolRow(ten))).toEqual(ten.map((b) => b.id));
  });
  it('more than ten, none fixed: the first ten, the rest under ⋯ (as before)', () => {
    expect(ids(toolRow(Array.from({ length: 12 }, (_, i) => tool(i))))).toEqual(['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', '⋯(t10,t11)']);
  });
  it('more than ten with a fixed one near the end: it stays in the row — nine others before it, the rest under ⋯; never inside ⋯', () => {
    const r = toolRow(Array.from({ length: 13 }, (_, i) => tool(i, i === 11)));
    expect(ids(r)).toEqual(['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't11', '⋯(t9,t10,t12)']);
    expect(r.filter((b) => !b.list).length).toBe(TOOLS_MAX);
  });
  it('a fixed one among the first ten: its place as it was', () => {
    expect(ids(toolRow(Array.from({ length: 12 }, (_, i) => tool(i, i === 2))))).toEqual(['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', '⋯(t10,t11)']);
  });
});
