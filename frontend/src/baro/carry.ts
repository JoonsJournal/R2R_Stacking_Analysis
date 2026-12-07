// U-181 §2-1 (검토 S7-93b · S7-94): what a map cell means, carried to the cause analysis it leads to — the equipment, the model
// (map B), the phenomenon → its family (the same names: the map's columns are the cause's family keys) · its evidence tab · the
// rolls it came out on. Set when a cell is pressed or its menu opened (map A · map B) and by the verdict chip; a row head lets it
// go. The cause window of that equipment takes it once (then it is empty), within TTL — after that it is dropped. Nothing
// reckoned here: the rolls are the map cell's own (GET /eqview/cell).
export type Carry = { id: number; root: string; eq: string; model: string | null; fam: string; tab: string; rolls: string[]; from: 'map' | 'verdict'; at: number };

/** A family → the evidence tab that shows it (CauseView's TABS keys). */
export const TAB_OF: Record<string, string> = { settle: 'position', radius: 'position', sway: 'sway', cam_noise: 'camera', cam_flip: 'camera', cam_step: 'camera', jig: 'jig' };
export const TTL = 10_000;

let cur: Carry | null = null;
let n = 0;
const subs = new Set<() => void>();
const tell = () => { for (const f of [...subs]) f(); };

export const subscribeCarry = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** The carried meaning, while fresh (none after TTL). */
export const carryNow = (now = Date.now()): Carry | null => (cur && now - cur.at < TTL ? cur : null);
export function setCarry(c: Omit<Carry, 'id' | 'at'>, now = Date.now()): Carry { cur = { ...c, id: ++n, at: now }; tell(); return cur; }
export function clearCarry(): void { if (cur) { cur = null; tell(); } }
/** Taken by a window: empty after it (the next window opened does not get an old meaning). */
export function takeCarry(id: number): Carry | null { if (!cur || cur.id !== id) return null; const c = cur; cur = null; tell(); return c; }

/** A map cell (map A: model null · map B: the column's model) → its rolls that showed the phenomenon, then carried. A phenomenon
 *  that is no family ('other'): nothing carried (the equipment only, as before). */
export function carryCell(root: string, eq: string, model: string | null, ph: string): void {
  if (!(ph in TAB_OF)) { clearCarry(); return; }
  const q = new URLSearchParams({ eq, ph, dataset: root, ...(model ? { model } : {}) });
  void fetch(`/api/eqview/cell?${q}`).then((r) => (r.ok ? r.json() : null)).then((a: { rolls?: { roll: string; hit: boolean }[] } | null) => {
    const rolls = (a?.rolls ?? []).filter((x) => x.hit).map((x) => x.roll);
    setCarry({ root, eq, model, fam: ph, tab: TAB_OF[ph], rolls, from: 'map' });
  }).catch(() => {});
}

/** U-183 B (검토 S7-94a · W-5): the cause camera card → the FP continuous chart: that camera · axis (the rolls go by the pick) —
 *  the fprun window opened takes it once within TTL and shows that camera's rows with the other three's median and that axis flipped. */
export type FpCarry = { id: number; root: string; cam: string; axis: 'x' | 'y'; turn?: number; at: number }; // (turn: U-196 — 90 · 180 · 270)
let fp: FpCarry | null = null;
export function setFpCarry(c: Omit<FpCarry, 'id' | 'at'>, now = Date.now()): FpCarry { fp = { ...c, id: ++n, at: now }; tell(); return fp; }
export const fpCarryNow = (now = Date.now()): FpCarry | null => (fp && now - fp.at < TTL ? fp : null);
export function takeFpCarry(id: number): FpCarry | null { if (!fp || fp.id !== id) return null; const c = fp; fp = null; tell(); return c; }

/** For the tests. */
export const _reset = () => { cur = null; fp = null; n = 0; subs.clear(); };
