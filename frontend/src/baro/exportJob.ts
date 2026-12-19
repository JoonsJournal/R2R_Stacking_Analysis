import type { Job } from '../core/results/types';
import { cellWhy } from '../core/frame';
import { t } from '../core/terms';

// The window's xlsx (stage 4 12-나 — review S4-23 (가)): the long file is a server job — started here, shown in the frame's
// job list (the server lists it: stage · n / N · [계산 중지…]), then the file is given to the browser. Said in the frame's
// line, never in the old frame's notice. The same server job as rc8's [xlsx] (RC8 묶음 C — B14), so the same cells.
/** The server job for a long xlsx (the run chart's values · the quality report) — as rc8's button asks it. */
export function xlsxJob(url: string): { start: string; base: string; ds: string | null } | null {
  try {
    const u = new URL(url, window.location.origin), base = u.pathname.replace(/\/(reports\/quality|equipments\/[^/]+\/fp-run)\.xlsx$/, '');
    if (base === u.pathname) return null;
    const m = /\/equipments\/([^/]+)\/fp-run\.xlsx$/.exec(u.pathname);
    if (m) u.searchParams.set('eq', decodeURIComponent(m[1]));
    return { start: `${base}/jobs/xlsx/${m ? 'fp-run' : 'quality'}?${u.searchParams}`, base, ds: u.searchParams.get('dataset') };
  } catch { return null; }
}

async function save(url: string, fallback: string): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(t('baro.export.status', { n: r.status }));
  const cd = r.headers.get('Content-Disposition') ?? '';
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1];
  const name = star ? decodeURIComponent(star) : /filename="([^"]+)"/.exec(cd)?.[1] ?? fallback;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob()); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return name;
}

const running = new Set<string>();

/** This window's waits for xlsx jobs (S4-25 §2 (다)): [기다리지 않기] lets go — the file is not given by itself then; a job
 *  let go that finishes stays in the list as done with [받기]. */
type Wait = { file: string; left: boolean; fileUrl?: string };
const waits = new Map<string, Wait>();

/** A job's own buttons in the frame's list. */
export function xlsxActions(j: Job): { id: string; term: string; run: () => void }[] {
  const w = waits.get(j.id);
  if (!w) return [];
  if (w.fileUrl) return [{ id: 'jobs.get', term: 'baro.job.get', run: () => { const u = w.fileUrl!; waits.delete(j.id); void save(u, w.file).catch(() => {}); } }];
  if (!w.left && j.status !== 'done') return [{ id: 'jobs.leave', term: 'baro.job.leave', run: () => { w.left = true; } }];
  return [];
}
/** The files let go and since made (the list shows them until taken). */
export const xlsxReady = (): Job[] => [...waits].filter(([, w]) => w.fileUrl).map(([id]) => ({ id, status: 'done', kind: 'xlsx', stage: t('baro.export.done') }));

/** Make the xlsx at `url` and give it to the browser; `say` tells the frame's line what happened. */
/** A failed table job's reason (rc10 S8-27d ④: with no message it said the job's status — '표를 받지 못했습니다: failed'):
 *  the server's message, else the status in words ('—' for an unknown one) — the cell's words. */
export const exportWhy = (st: { error?: string | null; status: string }): string => cellWhy(st.error || st.status);

export async function runXlsx(url: string, file: string, say: (s: string) => void): Promise<void> {
  if (running.has(url)) { say(t('baro.export.busy')); return; }
  running.add(url);
  try {
    const jf = xlsxJob(url);
    if (!jf) { say(t('baro.export.got', { name: await save(url, file) })); return; }
    const q = (path: string) => `${jf.base}${path}${jf.ds ? `?dataset=${encodeURIComponent(jf.ds)}` : ''}`;
    const r0 = await fetch(jf.start, { method: 'POST' });
    if (!r0.ok) throw new Error(t('baro.export.status', { n: r0.status }));
    let st = await r0.json() as { job_id?: string; status: string; error?: string };
    const id = st.job_id;
    if (id) waits.set(id, { file, left: false });
    say(t('baro.export.making'));
    while ((st.status === 'running' || st.status === 'queued') && st.job_id) {
      await new Promise((f) => setTimeout(f, 400));
      st = await (await fetch(q(`/jobs/${st.job_id}`))).json();
    }
    const w = id ? waits.get(id) : undefined;
    if (st.status === 'done' && id && w?.left) { w.fileUrl = q(`/jobs/${id}/file`); say(t('baro.export.ready')); return; } // (let go: not given by itself)
    if (id) waits.delete(id);
    if (st.status === 'done' && st.job_id) say(t('baro.export.got', { name: await save(q(`/jobs/${st.job_id}/file`), file) }));
    else if (st.status === 'cancelled') say(t('baro.export.stopped'));
    else say(t('baro.export.failed', { why: exportWhy(st) }));
  } catch (e) {
    say(t('baro.export.failed', { why: e instanceof Error ? e.message : String(e) }));
  } finally { running.delete(url); }
}
