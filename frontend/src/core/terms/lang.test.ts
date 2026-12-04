// U-184 (검토 S7-94c): three languages — the chosen one, else Korean (never ⟨key⟩) · the particle check for Korean only.
import { afterEach, describe, expect, it } from 'vitest';
import { KINDS } from '../testkit/process';
import { lang, registerTerms, setLang, t, termIn } from './index';

void KINDS; // (L-4: core's tests stand on the invented process — this one needs no tree)

describe('three languages (U-184)', () => {
  afterEach(() => setLang('ko'));
  it('the chosen language · a key it lacks falls back to Korean', () => {
    registerTerms({ 'core.zz.a': '가나다 {n}', 'core.zz.b': '라마바' }, 'core');
    registerTerms({ 'core.zz.a': 'Alpha {n}' }, 'core', 'en');
    registerTerms({ 'core.zz.a': '甲乙 {n}' }, 'core', 'zh-CN');
    expect(t('core.zz.a', { n: 3 })).toBe('가나다 3');
    setLang('en');
    expect([lang(), t('core.zz.a', { n: 3 }), t('core.zz.b')]).toEqual(['en', 'Alpha 3', '라마바']);
    setLang('zh-CN');
    expect(t('core.zz.a', { n: 3 })).toBe('甲乙 3');
    expect([termIn('core.zz.b', 'en'), termIn('core.zz.b', 'ko')]).toEqual([undefined, '라마바']);
  });
  it('the particle rule is Korean\'s — another language may put a word after a slot', () => {
    expect(() => registerTerms({ 'core.zz.c': '{n}는 아님' }, 'core')).toThrow();
    expect(() => registerTerms({ 'core.zz.c': '{n}는' }, 'core', 'zh-CN')).not.toThrow();
  });
});
