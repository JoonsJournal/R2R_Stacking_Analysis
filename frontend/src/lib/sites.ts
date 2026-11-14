// The DB site this browser remembers (r2r.db.site) is used only while sites.yaml still has it: a site
// removed or renamed in the settings is dropped (with its saved form and last load), and the default site
// — else the first one — takes its place. Otherwise the status line pings a site the server does not know
// (404 every 15 s).
import { store, stored } from './nav';

export interface SiteList { default: string | null; sites: { id: string }[] }

const PER_SITE = ['r2r.db.form.', 'r2r.db.last.'];

export function knownSite(r: SiteList): string | null {
  const ids = r.sites.map((s) => s.id);
  const mine = stored('db.site');
  if (mine && !ids.includes(mine)) store('db.site', null);
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i) ?? '';
      const pre = PER_SITE.find((p) => k.startsWith(p));
      if (pre && !ids.includes(k.slice(pre.length))) localStorage.removeItem(k);
    }
  } catch { /* private window */ }
  if (mine && ids.includes(mine)) return mine;
  return r.default && ids.includes(r.default) ? r.default : ids[0] ?? null;
}
