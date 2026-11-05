// Period inputs of the ① DB load: datetime-local values are the site's local wall clock (no zone).
const pad = (n: number) => String(n).padStart(2, '0');

export const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function today(now = new Date()): [string, string] {
  const a = new Date(now); a.setHours(0, 0, 0, 0);
  const b = new Date(now); b.setHours(23, 59, 0, 0);
  return [localInput(a), localInput(b)];
}

/** −1d / −3d / −1w: from N days before now to now. */
export function preset(days: number, now = new Date()): [string, string] {
  return [localInput(new Date(now.getTime() - days * 86400_000)), localInput(now)];
}
