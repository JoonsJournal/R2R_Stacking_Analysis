// The server's jobs for the status line (review S4-32 · ARCH_04 6.6): read on a period (every JOBS_EVERY while the page
// is shown) — the count in the status line, the list behind it. A job that cannot be stopped (a root made again) is
// listed with its [계산 중지…] off and its reason (U-46).
import { useEffect, useState } from 'react';
import type { Job } from '../results/types';
import type { AppDef } from './def';

export const JOBS_EVERY = 2000;

/** `off`: the frame's result store reads the list and gives it (review S4-44 — one read of `/q/jobs`, not two). */
export function useJobs(def: AppDef, off = false): Job[] {
  const [jobs, setJobs] = useState<Job[]>([]);
  useEffect(() => {
    if (!def.jobs || off) return;
    let live = true;
    const read = () => { if (!document.hidden) void def.jobs!.list().then((l) => { if (live) setJobs(l.filter((j) => j.status === 'running' || j.status === 'queued')); }, () => {}); };
    read();
    const t = setInterval(read, JOBS_EVERY);
    return () => { live = false; clearInterval(t); };
  }, [def, off]);
  return jobs;
}
