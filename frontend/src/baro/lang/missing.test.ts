// U-199 (검토 S7-153a ③): the keys with no English or Chinese yet (made after rc6 17570e5e) are exactly this list — the reviewer fills
// them into terms_work (en · zh-CN), then they come off. A new key is added here when it is made (the list the reviewer reads).
import { describe, expect, it } from 'vitest';
import '../terms';
import '../termsLang';
import '../../core/testkit/app';
import { termIn, termKeys } from '../../core/terms';
import MISSING from './missing.json';

describe('U-199 — every key in three languages, or on the missing list', () => {
  it('the keys without English or Chinese are the missing list', () => {
    const now = termKeys().filter((k) => termIn(k, 'en') === undefined || termIn(k, 'zh-CN') === undefined).sort();
    expect(now).toEqual([...(MISSING as string[])].sort());
  });
  it('the reviewer\'s words keep the slots of the Korean', () => {
    const bad = termKeys().filter((k) => { const ko = termIn(k, 'ko') ?? ''; const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
      return (['en', 'zh-CN'] as const).some((l) => { const w = termIn(k, l); return w !== undefined && slots(w) !== slots(ko); }); });
    expect(bad).toEqual([]);
  });
});
