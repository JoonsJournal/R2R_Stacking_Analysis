// 7단계 차례 7 걸음 3 (S7_차례7_걸음3_갈래별_자리 · 검토 S7-52 §3): 증거 → 그 자리 — a family's evidence rolls (and its camera,
// when the answer names one) read from rc8's cause answer as it is. No layer range is made up: none of the seven families
// carries one (the words say so). Pure.
import type { Cause, CauseFamily } from '../../api';

export type Place = { rolls: string[]; camera: string | null; why: string };

/** The signal j of the answer (0 … 7) → 'camera axis' with the answer's channel names (camera j % 4 · axis j // 4). */
const signal = (d: Cause, j: number): string => `${(d.camera?.channels ?? ['FP1', 'FP2', 'FP3', 'FP4'])[j % 4] ?? `FP${(j % 4) + 1}`} ${j < 4 ? 'X' : 'Y'}`;

export function placeOf(f: CauseFamily, d: Cause): Place {
  const rolls = d.rolls.map((r) => r.roll);
  const tests = (f.tests ?? {}) as Record<string, unknown>;
  const valued = rolls.filter((_, i) => f.per_roll?.[i] != null);
  switch (f.key) {
    case 'cam_flip': {
      const per = (tests.rolls ?? []) as { roll: string; flipped: string[] }[];
      const rel = (tests.relation ?? []) as string[];
      return { rolls: per.filter((x) => x.flipped?.length).map((x) => x.roll), camera: rel[0] ?? null, why: 'flip' };
    }
    case 'cam_noise': {
      const loud = (tests.rolls ?? []) as string[];
      return { rolls: loud.length ? loud : rolls, camera: typeof tests.T15 === 'number' ? signal(d, tests.T15) : null, why: 'noise' };
    }
    case 'cam_step': {
      const st = (tests.step ?? null) as { signal: number; at_roll: number } | null;
      return { rolls: st ? rolls.slice(Math.max(0, st.at_roll - 1), st.at_roll + 1) : rolls, camera: st ? signal(d, st.signal) : null, why: 'step' };
    }
    default:
      return { rolls: valued.length ? valued : rolls, camera: null, why: f.key };
  }
}
