// E5b 범위 나누기: the load's conditions split two ways — the chosen equipments in halves, or the period in 1-hour
// parts (the form takes the first; [다음 1시간 →] walks on). Filling the ① form only — the user starts the load.
import type { DbFilter } from '../api';

export interface SplitOption { key: 'equips' | 'hours'; label: string; note: string; parts: DbFilter[] }

const pad = (n: number) => String(n).padStart(2, '0');
/** naive local ISO "YYYY-MM-DDTHH:MM:SS" ± seconds (no time zone: the site clock as typed) */
function addS(iso: string, s: number): string {
  const [d, t] = iso.split('T');
  const [Y, M, D] = d.split('-').map(Number);
  const [h, m, sec] = t.split(':').map(Number);
  const x = new Date(Date.UTC(Y, M - 1, D, h, m, Math.floor(sec)) + s * 1000);
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}T${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}:${pad(x.getUTCSeconds())}`;
}
const span = (f: DbFilter) => (Date.parse(`${f.to}Z`) - Date.parse(`${f.from}Z`)) / 1000;

export function splitOptions(f: DbFilter): SplitOption[] {
  const out: SplitOption[] = [];
  if (f.equips.length >= 2) {
    const h = Math.ceil(f.equips.length / 2);
    const a = f.equips.slice(0, h), b = f.equips.slice(h);
    out.push({ key: 'equips', label: `설비 절반씩 (${a.length}대 + ${b.length}대)`, note: `먼저 ${a.join(', ')}`, parts: [{ ...f, equips: a }, { ...f, equips: b }] });
  }
  const s = span(f);
  if (s > 3600) {
    const parts: DbFilter[] = [];
    for (let t = f.from; parts.length < 400 && t <= f.to; t = addS(t, 3600)) {
      const end = addS(t, 3599);
      parts.push({ ...f, from: t, to: end < f.to ? end : f.to });
    }
    out.push({ key: 'hours', label: `1시간 단위 (${parts.length}개)`, note: `먼저 ${parts[0].from.slice(5, 16).replace('T', ' ')}부터 1시간 · 이어서 [다음 1시간 →]`, parts });
  }
  return out;
}
