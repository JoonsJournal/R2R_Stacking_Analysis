// rc8's chart reads the server's analysis settings (its words · the chart controls' settings) from the old app's one copy
// (`lib/appSettings` — the old frame fills it before any screen). A 2판 window fills it once, before its first chart
// (step 4); a failure is said with its reason and can be asked again (review S4-34) — never a silent empty window.
import { api } from '../api';
import { setAppSettings } from '../lib/appSettings';

export type SettingsState = { k: 'loading' } | { k: 'ready' } | { k: 'failed'; why: string };

let asked: Promise<void> | null = null;
let state: SettingsState = { k: 'loading' };
const subs = new Set<() => void>();
const tell = (s: SettingsState) => { state = s; for (const f of subs) f(); };

/** Read once (again after a failure — [다시 읽기]). `read` is the server's answer (the tests give their own). */
export function askSettings(read: () => Promise<unknown> = () => api.settings()): void {
  if (asked && state.k !== 'failed') return;
  tell({ k: 'loading' });
  asked = read().then((v) => { setAppSettings(v as Parameters<typeof setAppSettings>[0]); tell({ k: 'ready' }); },
    (e: unknown) => { tell({ k: 'failed', why: e instanceof Error ? e.message : String(e) }); });
}
export const settingsState = (): SettingsState => state;
export function onSettings(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
/** Tests: as before the first read. */
export function resetSettings(): void { asked = null; state = { k: 'loading' }; }
