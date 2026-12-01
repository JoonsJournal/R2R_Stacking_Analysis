// 7단계 차례 8 걸음 4 (S7_차례8_걸음0_보고서_옵션 §1-4 · 검토 S7-55 §2): 옵션 대조 — the 7단계 windows' options and where each
// is set (the tool row · the menu · the detail pane — R2), made from the registry (never counted by hand). The table in
// docs/v070_reports/S7_차례8_옵션_대조표.md is this function's text (a test keeps them the same).
import { t } from '../core/terms';
import type { OptionDef, WindowKind } from '../core/windows/kind';
import { KIND_LEVEL } from './levels';

const SCOPE: Record<string, string> = { window: '창', kind: '종류', group: '묶음', app: '앱' };
const buttons = (o: OptionDef) => (!o.place?.tools ? 0 : o.type === 'pick' && !o.toolsOne ? (o.values?.length ?? 1) : 1);
/** The tool row's buttons of a kind (its options' and its commands' — the frame draws ten, the rest under ⋯). */
export const toolRow = (k: WindowKind) => (k.options ?? []).reduce((n, o) => n + buttons(o), 0) + (k.commands ?? []).filter((c) => c.place?.tools != null).length;

/** The 7단계 windows (KIND_LEVEL's — 창 열넷) in that order. */
export const S7_KINDS = Object.keys(KIND_LEVEL);

/** The table (Markdown): one line per option (a window with none: one line saying so). */
export function optionTable(list: WindowKind[]): string {
  const by = new Map(list.map((k) => [k.id, k]));
  const out = ['| 창 | 옵션 | 값 | 도구 줄 | 메뉴 | 상세 창 | 범위 | 다시 셈 |', '|---|---|---|---|---|---|---|---|'];
  for (const id of S7_KINDS) {
    const k = by.get(id);
    if (!k) { out.push(`| ${id} | (등록 안 됨) | | | | | | |`); continue; }
    const name = `${t(k.term)} (${toolRow(k)})`;
    const opts = k.options ?? [];
    if (!opts.length) { out.push(`| ${name} | 옵션 없음 | | | | | | |`); continue; }
    for (const o of opts) {
      const where = o.place ?? {};
      const none = !(where.tools || where.menu || where.detail);
      out.push(`| ${name} | ${t(o.term)}${none ? ' (창이 지님 — 사람이 정하지 않음)' : ''} | ${o.type === 'pick' ? (o.values?.length ?? 0) : o.type} | ${where.tools ? '✔' : ''} | ${where.menu ? '✔' : ''} | ${where.detail ? '✔' : ''} | ${SCOPE[o.scope] ?? o.scope} | ${o.calc ? '✔' : ''} |`);
    }
  }
  return out.join('\n');
}
