// U-184 (검토 S7-94c · 94d): the language switch on 보기 (the PC's choice — the page opened again) · [낱말 다시 읽기] (the field's
// terms.json read again — the same way) · [낱말 표 내보내기] (the cards' words in three languages, for the field to correct).
import type { Command } from '../core/commands/types';
import { lang, setLang, t, type Lang } from '../core/terms';
import { exportCardTerms, fieldReport } from './fieldTerms';

const place = { ribbon: [{ tab: 'tab.view', group: 'baro.g.lang', big: false }], search: true };
const pick = (l: Lang, id: string): Command => ({ id: `baro.lang.${id}`, term: `baro.c.lang.${id}`, one: 'baro.c1.lang.pick', scope: 'app', place,
  on: () => lang() === l, run: () => { if (lang() !== l) { setLang(l); location.reload(); } } });

export function langCommands(): Command[] {
  return [pick('ko', 'ko'), pick('en', 'en'), pick('zh-CN', 'zh'),
    { id: 'baro.lang.reload', term: 'baro.c.lang.reload', one: 'baro.c1.lang.reload', scope: 'app', place, run: () => location.reload() },
    { id: 'baro.lang.export', term: 'baro.c.lang.export', one: 'baro.c1.lang.export', scope: 'app', place,
      run: (c) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportCardTerms()], { type: 'application/json' })); a.download = 'terms.json'; a.click();
        const r = fieldReport(); c.say?.(t('baro.lang.exported', { n: r.applied, m: r.skipped.length })); } }];
}
