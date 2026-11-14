// Display names (PLAN A12): one dictionary (backend barshape/labels.json, served in GET /settings `names`) —
// L(key) = "한글 (English)" everywhere there is room, Lshort(key) = the English short name for narrow places
// with Ltip(key) = "한글 (English) — 설명" as its tooltip. An unknown key shows itself.
import { appSettings, type NameEntry } from './appSettings';

function entry(key: string): NameEntry | null {
  try {
    return appSettings().names?.[key] ?? null;
  } catch {
    return null;
  }
}

export const L = (key: string): string => { const e = entry(key); return e ? `${e.ko} (${e.en})` : key; };
export const Lko = (key: string): string => entry(key)?.ko ?? key;
export const Lshort = (key: string): string => entry(key)?.short ?? key;
export const Ltip = (key: string): string => { const e = entry(key); return e ? `${e.ko} (${e.en})${e.tip ? ` — ${e.tip}` : ''}` : key; };
