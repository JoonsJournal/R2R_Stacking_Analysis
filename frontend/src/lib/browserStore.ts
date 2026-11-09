// This browser's own choices (localStorage, prefix r2r.) — none when storage is unavailable.

export function stored(key: string): string | null {
  try { return localStorage.getItem(`r2r.${key}`); } catch { return null; }
}

export function store(key: string, value: string | null): void {
  try {
    if (value == null) localStorage.removeItem(`r2r.${key}`); else localStorage.setItem(`r2r.${key}`, value);
  } catch { /* private window: URL only */ }
}
