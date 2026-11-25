// 5단계 차례 3-가 (review S5-4 ④): the group's period on the head of every window that asks in it — its words and the ×
// that lets it go (the window's handler `period.clear` — the matrix · the cards register it while there is a period).
import { t } from '../core/terms';

export type Period = { from: string | null; to: string | null } | null;
const at = (x: string | null) => (x ? x.slice(5, 16).replace('T', ' ').replace('-', '/') : '…');

/** The head's line for a period (null when there is none). */
export const periodLine = (p: Period): string | null => (p && (p.from || p.to) ? t('baro.period.line', { from: at(p.from), to: at(p.to) }) : null);
export const PERIOD_CLEAR = { term: 'baro.period.clear', cmd: 'period.clear' };
