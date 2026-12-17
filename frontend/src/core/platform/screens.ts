// G9 §2 (창 배치 — 다른 모니터): the browser's leave to place a window on another screen (Window Management —
// `getScreenDetails`, a secure-context-only feature: here only — ARCH_시험 C-3). Where it does not exist (plain http · another
// browser) nothing is asked and a window stays where the browser put it.

type WithScreens = { getScreenDetails?: () => Promise<unknown>; isSecureContext?: boolean };

/** The browser can be asked (a secure context with Window Management). */
export function screensCan(): boolean {
  const g = globalThis as unknown as WithScreens;
  return g.isSecureContext === true && typeof g.getScreenDetails === 'function';
}

/** Ask once (inside a press): granted · denied (refused or failed) · none (cannot be asked here). */
export async function screensAsk(): Promise<'granted' | 'denied' | 'none'> {
  const g = globalThis as unknown as WithScreens;
  if (!screensCan() || !g.getScreenDetails) return 'none';
  try { await g.getScreenDetails(); return 'granted'; } catch { return 'denied'; }
}
