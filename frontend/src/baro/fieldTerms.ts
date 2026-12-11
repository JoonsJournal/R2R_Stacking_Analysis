// U-184 (검토 S7-94d): the field's word file laid over the app's words — config/terms.json (GET /settings/terms), read when the
// app starts and by [낱말 다시 읽기] (the page opened again — the same way as changing the language). A broken file never stops
// the app: it is ignored whole and said; an unknown key · language, a line whose slots differ from Korean's, a line over 200
// characters, or a Korean line that breaks the particle rule — that line only is ignored and counted. Text only (never HTML).
// [낱말 표 내보내기]: the cards' keys with ko · en · zh-CN filled — the field corrects it and puts it in the config folder.
import { hasTerm, LANGS, registerTerms, termIn, termKeys, type Lang } from '../core/terms';
import { CARD_KEYS } from './termsLang';
import { GLYPH_TERM_KEYS } from './glyphs/glyphTerms';

export type FieldReport = { file?: string; applied: number; skipped: { key: string; lang: string; why: string }[]; broken?: string };
let report: FieldReport = { applied: 0, skipped: [] };
export const fieldReport = (): FieldReport => report;

const slotsOf = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

/** Lay the file's lines over the words (pure — the tests' way in). */
export function applyField(data: unknown): FieldReport {
  const out: FieldReport = { applied: 0, skipped: [] };
  if (!data || typeof data !== 'object') return out;
  for (const [l, lines] of Object.entries(data as Record<string, unknown>)) {
    if (l === 'version' || l.startsWith('_')) continue; // (a '_' key is a note — the exported table's head line)
    if (!(LANGS as readonly string[]).includes(l) || !lines || typeof lines !== 'object') { out.skipped.push({ key: '*', lang: l, why: 'unknown language' }); continue; }
    for (const [k, v] of Object.entries(lines as Record<string, unknown>)) {
      const base = termIn(k, 'ko');
      const why = typeof v !== 'string' ? 'not text' : !hasTerm(k) || base === undefined ? 'unknown key' : v.length > 1000 ? 'over 1000 characters' /* (U-199: the whole table round-trips — the longest help line is a few hundred) */
        : slotsOf(v) !== slotsOf(base) ? 'slots differ' : null;
      if (why) { out.skipped.push({ key: k, lang: l, why }); continue; }
      try { registerTerms({ [k]: v as string }, k.split('.')[0], l as Lang); out.applied++; } catch { out.skipped.push({ key: k, lang: l, why: 'particle after a slot' }); }
    }
  }
  return out;
}

/** At start: the file, if any — never waits long (a broken or missing file: the app's own words). */
export async function loadFieldTerms(): Promise<FieldReport> {
  try {
    const r = await fetch('/api/settings/terms');
    const a = r.ok ? ((await r.json()) as { ok: boolean; data?: unknown; why?: string; file?: string }) : null;
    if (!a) return report;
    if (!a.ok) { report = { applied: 0, skipped: [], broken: a.why ?? 'broken', file: a.file }; console.warn(`낱말 파일을 읽지 못함 — ${report.broken}`); return report; }
    report = { ...applyField(a.data), file: a.file };
    if (report.skipped.length) console.warn(`낱말 파일: ${report.skipped.length} 줄 무시`, report.skipped);
  } catch { /* (no server: the app's own words) */ }
  return report;
}

/** The field's table to correct: every key · every language filled (Korean is the base — U-199). */
export function exportCardTerms(): string {
  const body: Record<string, unknown> = { version: 1, _note: '사람 이름 · 설비 이름을 넣지 마세요 — 고친 파일은 설정 폴더(config)의 terms.json 으로 · 앱의 [낱말 다시 읽기] / Do not put names of people or equipment — save the corrected file as terms.json in the config folder · [낱말 다시 읽기] in the app / 请勿填写人名或设备名 — 修改后的文件保存为 config 文件夹中的 terms.json · 在应用中点击 [낱말 다시 읽기]' }; // (검토 S7-96 §4-2: three languages)
  // (U-199: every key — the table in the three languages; a key with no word yet in a language shows the Korean there)
  const keys = [...new Set([...termKeys(), ...CARD_KEYS, ...GLYPH_TERM_KEYS])].sort();
  for (const l of LANGS) body[l] = Object.fromEntries(keys.map((k) => [k, termIn(k, l) ?? termIn(k, 'ko') ?? '']));
  return JSON.stringify(body, null, 2);
}
