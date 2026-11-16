// Period of the ① DB load, in the site's local wall clock (sites.yaml tz), always 24-hour text
// "YYYY-MM-DD HH:MM:SS" — a datetime-local box shows 오전/오후 on a Korean OS and "오전 12:01" was read as
// the start of the day (end before start). Presets (2026-11-07):
//   오늘 = today 00:00:00 ~ now · −1d = yesterday 00:00:00 ~ 23:59:59
//   −3d = 3 days ago 00:00:00 ~ yesterday 23:59:59 · −1w = 7 days ago 00:00:00 ~ yesterday 23:59:59
import { appSettings } from './appSettings';
export type PresetKind = 'today' | '1d' | '3d' | '1w';
export const PRESETS: [string, PresetKind][] = [['오늘', 'today'], ['−1d', '1d'], ['−3d', '3d'], ['−1w', '1w']];
const pad = (n: number) => String(n).padStart(2, '0');

/** Wall-clock parts of `now` in time zone `tz`. */
export function siteParts(tz: string, now = new Date()): { y: number; m: number; d: number; h: number; mi: number; s: number } {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}

/** Calendar day `back` days before y-m-d (month / year ends and leap days handled by Date.UTC). */
function day(y: number, m: number, d: number, back: number): string {
  const t = new Date(Date.UTC(y, m - 1, d - back));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function preset(kind: PresetKind, tz: string, now = new Date()): [string, string] {
  const p = siteParts(tz, now);
  if (kind === 'today') return [`${day(p.y, p.m, p.d, 0)} 00:00:00`, `${day(p.y, p.m, p.d, 0)} ${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`];
  const back = kind === '1d' ? 1 : kind === '3d' ? 3 : 7;
  return [`${day(p.y, p.m, p.d, back)} 00:00:00`, `${day(p.y, p.m, p.d, 1)} 23:59:59`];
}

/** "YYYY-MM-DD HH:MM[:SS]" (or with T) → ISO "YYYY-MM-DDTHH:MM:SS"; missing seconds = :00 (start) / :59 (end).
 *  null when it is not a real 24-hour date and time. */
export function parseInput(text: string, end = false): string | null {
  const m = /^\s*(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/.exec(text);
  if (!m) return null;
  const [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]];
  const s = m[6] != null ? +m[6] : end ? 59 : 0;
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  if (h > 23 || mi > 59 || s > 59 || t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}T${pad(h)}:${m[5]}:${pad(s)}`;
}

/** The DB is written about 15 min late (부산): a period is cut at "now − lag" (반영 지연 구간 beyond); lag =
 *  loader.json roll_in_progress_minutes (GET /settings). */
export const lagMinutes = (): number => appSettings().roll_in_progress_minutes;

const wall = (text: string): number | null => {  // "YYYY-MM-DD HH:MM:SS" as wall-clock ms (computed in UTC)
  const iso = parseInput(text, true);
  return iso ? Date.parse(`${iso}Z`) : null;
};
const fmtWall = (ms: number): string => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/** [다음 1시간 →]: start = previous end + 1 s, end = start + 1 h − 1 s (no overlap, no gap). An end later
 *  than "now − lag" (site wall clock) is cut there (cut = the rest is still being written); null when
 *  even the start is past it. */
export function nextHour(prevEnd: string, tz: string, now = new Date()): { from: string; to: string; cut: boolean } | null {
  const e = wall(prevEnd);
  if (e == null) return null;
  const p = siteParts(tz, now);
  const limit = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - lagMinutes() * 60_000;
  const a = e + 1000;
  if (a > limit) return null;
  const b = a + 3600_000 - 1000;
  return { from: fmtWall(a), to: fmtWall(Math.min(b, limit)), cut: b > limit };
}
