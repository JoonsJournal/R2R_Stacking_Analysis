// U-184 (검토 S7-94d): the field's word file — a line laid over · an unknown key · slots that differ · over 1000 · a Korean particle
// after a slot: that line ignored and counted · the exported table put back changes nothing · the chosen language reads it.
import { afterEach, describe, expect, it } from 'vitest';
import { setLang, t, termIn } from '../core/terms';
import './terms';
import { applyField, exportCardTerms } from './fieldTerms';

describe('the field word file (U-184)', () => {
  afterEach(() => setLang('ko'));
  it('lays good lines over · ignores and counts the bad ones', () => {
    const r = applyField({ version: 1,
      en: { 'baro.card.check': 'Please check', 'baro.nope.key': 'x', 'baro.card.period.all': 'All rolls ({m})', 'baro.card.top': 'x'.repeat(1001) },
      ko: { 'baro.card.shake.title': '{eq} · {cam}은 흔들림' }, fr: { 'baro.card.check': 'À vérifier' } });
    expect(r.applied).toBe(1);
    expect(r.skipped.map((x) => `${x.lang}:${x.key}:${x.why}`).sort()).toEqual([
      'en:baro.card.period.all:slots differ', 'en:baro.card.top:over 1000 characters', 'en:baro.nope.key:unknown key',
      'fr:*:unknown language', 'ko:baro.card.shake.title:particle after a slot'].sort());
    setLang('en');
    expect(t('baro.card.check')).toBe('Please check');
  });
  it('the exported table holds the cards in three languages · put back, it changes nothing', () => {
    const before = termIn('baro.card.flip.title', 'zh-CN');
    const out = JSON.parse(exportCardTerms());
    expect(Object.keys(out['zh-CN'])).toContain('baro.card.flip.title');
    expect(out.en['baro.cam.split.after']).toBe('Later rolls only');
    const r = applyField(out);
    expect(r.skipped.filter((x) => x.key !== '*')).toEqual([]);
    expect(termIn('baro.card.flip.title', 'zh-CN')).toBe(before);
  });
});
