// The start panel's cards name commands that exist (6단계: 9aae508 made the old ribbon line 'bar.3d' the window kind bar3d —
// the card still named 'baro.bar.3d', the frame dropped it, and the panel showed four; the 2026-11-28 sweep of the checks found
// it). A card is 'open.<kind>' of a registered kind, or 'baro.<id>' of a ribbon line.
import { describe, expect, it } from 'vitest';
import { START_CARDS } from './app/def';
import { KINDS } from './kinds';
import { ROWS } from './ribbon';

describe('the start panel cards', () => {
  const kinds = new Set(KINDS.list.map((k) => k.id));
  const lines = new Set(ROWS.map((r) => `baro.${r.id}`));
  it('five cards, each a command that exists', () => {
    expect(START_CARDS.length).toBe(5);
    const gone = START_CARDS.map((c) => c.cmd).filter((c) => !(c.startsWith('open.') ? kinds.has(c.slice(5)) : lines.has(c)));
    expect(gone).toEqual([]);
  });
});
