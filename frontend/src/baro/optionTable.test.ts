import { describe, expect, it } from 'vitest';
import { KINDS } from './kinds';
import { optionTable, S7_KINDS, toolRow } from './optionTable';
import './terms';
import doc from '../../../docs/v070_reports/S7_차례8_옵션_대조표.md?raw';

describe('옵션 대조 — the 7단계 windows (차례 8 걸음 4)', () => {
  it('fourteen windows, all registered · none over ten on the tool row', () => {
    expect(S7_KINDS.length).toBe(14);
    expect(S7_KINDS.filter((id) => !KINDS.list.some((k) => k.id === id))).toEqual([]);
    expect(KINDS.list.filter((k) => S7_KINDS.includes(k.id) && toolRow(k) > 10).map((k) => k.id)).toEqual([]);
  });
  it('the table in docs is the registry\'s (made again when an option changes: scripts/option_table.ts)', () => {
    expect(doc).toContain(optionTable(KINDS.list));
  });
});
