// The checks that keep the common layer common (docs/v070/arch/ARCH_08 6.4 · ARCH_시험 2 · 4 · 8).
// Pure functions over (path, text) — the files are read by the tests (import.meta.glob ?raw), so these can be
// tested first on planted text (lesson 13: a check that cannot fail proves nothing).

export type Hit = { path: string; line: number; rule: string; text: string };
export type Safe = { text: string; why: string };
export type Allow = { path: string; text: string; around?: string; why: string };
export type Words = {
  strong: Record<string, string[]>;
  token: Record<string, string[]>;
  safe: Safe[];
  allow: Allow[];
  packages: { name: string; why: string }[];
};

const lines = (text: string) => text.split(/\r?\n/);

/** The pieces of identifiers in a line: camelCase, snake_case, kebab-case and digits split, lower-cased. */
export function pieces(line: string): string[] {
  const out: string[] = [];
  for (const word of line.match(/[A-Za-z][A-Za-z0-9_-]*/g) ?? []) {
    for (const part of word.split(/[_\-0-9]+/)) {
      for (const p of part.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g) ?? []) out.push(p.toLowerCase());
    }
  }
  return out;
}

function allowed(allow: Allow[], path: string, line: string, around: string): Allow | null {
  for (const a of allow) {
    if (!path.endsWith(a.path)) continue;
    if (!new RegExp(a.text, 'i').test(line)) continue;
    if (a.around && !new RegExp(a.around).test(around)) continue;
    return a;
  }
  return null;
}

/** L-1: words of this process in common-layer text. Safe compounds are taken out of the line before looking. */
export function wordHits(path: string, text: string, w: Words, used?: Set<Allow>): Hit[] {
  const hits: Hit[] = [];
  const ls = lines(text);
  const strong = Object.entries(w.strong).flatMap(([g, rs]) => rs.map((r) => [g, new RegExp(r, 'iu')] as const));
  const token = Object.entries(w.token).flatMap(([g, ts]) => ts.map((t) => [g, t.toLowerCase()] as const));
  const safe = w.safe.map((s) => new RegExp(s.text, 'giu'));
  ls.forEach((raw, i) => {
    let line = raw;
    for (const s of safe) line = line.replace(s, ' ');
    const found: string[] = [];
    for (const [g, r] of strong) if (r.test(line)) found.push(`strong:${g}:${r.source}`);
    const ps = new Set(pieces(line));
    for (const [g, t] of token) if (ps.has(t)) found.push(`token:${g}:${t}`);
    if (!found.length) return;
    const around = ls.slice(Math.max(0, i - 2), i + 3).join('\n');
    const a = allowed(w.allow, path, raw, around);
    if (a) { used?.add(a); return; }
    for (const rule of found) hits.push({ path, line: i + 1, rule, text: raw.trim().slice(0, 120) });
  });
  return hits;
}

/** Allow lines that are broken (no reason) or that allow nothing — both fail (ARCH_08 6.4). */
export function badAllows(w: Words, used: Set<Allow>): string[] {
  const out: string[] = [];
  for (const a of w.allow) {
    if (!a.why || a.why.trim().length < 4) out.push(`no reason: ${a.path} ${a.text}`);
    if (!used.has(a)) out.push(`allows nothing: ${a.path} ${a.text}`);
  }
  return out;
}

/** The module specifiers a file imports (static, dynamic, re-export, CSS @import). */
export function importsOf(text: string): string[] {
  const out: string[] = [];
  const re = /(?:^|[\s;])(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"`]([^'"`]+)['"`]\s*\)|^\s*import\s+['"]([^'"]+)['"]|@import\s+(?:url\()?['"]([^'"]+)['"]/gm;
  for (const m of text.matchAll(re)) out.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
  return out;
}

/** Imports built from text (a template or a variable) — the direction cannot be read, so they fail. */
export function builtImports(text: string): number {
  return (text.match(/import\s*\(\s*(?!['"])[^)]/g) ?? []).length + (text.match(/import\s*\(\s*`[^`]*\$\{/g) ?? []).length;
}

/** Which side a source path is on. */
export type Side = 'core' | 'process' | 'old' | 'test' | 'root';
export function sideOf(path: string): Side {
  const p = path.replace(/^.*?\/src\//, 'src/');
  if (p.startsWith('src/core/')) return 'core';
  if (p.startsWith('src/baro/')) return 'process';
  if (p.startsWith('src/test/')) return 'test';
  if (/^src\/(main|App)\.tsx$/.test(p) || p.startsWith('src/mock/')) return 'root'; // composition (the mock-up: dev server only)
  return 'old';
}

/** Resolve a relative import against the importing file; bare names stay as they are. */
export function resolveImport(from: string, spec: string): string {
  if (!spec.startsWith('.')) return spec;
  const parts = from.split('/').slice(0, -1);
  for (const s of spec.split('/')) {
    if (s === '..') parts.pop();
    else if (s !== '.') parts.push(s);
  }
  return parts.join('/');
}

/** L-3: the import direction. core → core and the allowed packages only; the old frame → neither core nor process. */
export function directionHits(path: string, text: string, packages: string[]): Hit[] {
  const side = sideOf(path);
  const hits: Hit[] = [];
  const n = builtImports(text);
  if (n && side === 'core') hits.push({ path, line: 0, rule: 'built-import', text: `${n} import(…) built from text` });
  for (const spec of importsOf(text)) {
    const target = resolveImport(path, spec);
    const bare = !spec.startsWith('.') && !spec.startsWith('/');
    const tside = bare ? null : sideOf(target);
    if (side === 'core') {
      if (bare) {
        const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        if (!packages.includes(pkg)) hits.push({ path, line: 0, rule: 'core-package', text: spec });
      } else if (tside !== 'core') hits.push({ path, line: 0, rule: `core->${tside}`, text: spec });
    } else if (side === 'old') {
      if (tside === 'core' || tside === 'process') hits.push({ path, line: 0, rule: `old->${tside}`, text: spec });
    }
  }
  return hits;
}

/** Text patterns that fail in a path set, with the files allowed to hold them (C-3 · C-4 · K-1 · L-6). */
export type Rule = { id: string; re: RegExp; except?: (path: string) => boolean };
export function ruleHits(path: string, text: string, rules: Rule[]): Hit[] {
  const hits: Hit[] = [];
  const ls = lines(text);
  for (const r of rules) {
    if (r.except?.(path)) continue;
    ls.forEach((l, i) => { if (r.re.test(l)) hits.push({ path, line: i + 1, rule: r.id, text: l.trim().slice(0, 120) }); });
  }
  return hits;
}

/** The new frame's code: the common layer and the process-specific layer (not the old frame, not tests). */
export const isNewFrame = (path: string) => /\/src\/(core|baro)\//.test(path) && !/\.test\.tsx?$/.test(path);

export const RULES: Rule[] = [
  // C-3: features of secure contexts only — the field opens the app over plain http from other PCs (U-96).
  { id: 'C-3 secure-only', re: /navigator\??\.(?:clipboard|locks)|crypto\??\.(?:randomUUID|subtle)|showSaveFilePicker|getScreenDetails|serviceWorker|\bNotification\s*\(/,
    except: (p) => /\/src\/core\/platform\//.test(p) },
  // C-4: the old frame's names (storage keys r2r.*, channels r2r-*) — only the bridge may hold them.
  { id: 'C-4 old-name', re: /['"`]r2r[.-]/, except: (p) => /\/src\/baro\/legacy\//.test(p) },
  // K-1 (lesson 24): spreading an array into a call overflows the stack on big data.
  { id: 'K-1 spread-call', re: /Math\.(?:max|min)\s*\(\s*\.\.\.|\.push\s*\(\s*\.\.\./ },
];

/** L-6: the common layer knows no server path. */
export const CORE_ONLY: Rule[] = [
  { id: 'L-6 server-path', re: /\bfetch\s*\(|XMLHttpRequest|EventSource|['"`]\/(?:api|jobs|equipments|bars?)\b/ },
];
