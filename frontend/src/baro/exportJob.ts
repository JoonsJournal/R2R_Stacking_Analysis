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
  if (!r.ok) throw new Error(`서버 응답 ${r.status}`);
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

/** Make the xlsx at `url` and give it to the browser; `say` tells the frame's line what happened. */
export async function runXlsx(url: string, file: string, say: (s: string) => void): Promise<void> {
  if (running.has(url)) { say('같은 표를 만드는 중입니다'); return; }
  running.add(url);
  try {
    const jf = xlsxJob(url);
    if (!jf) { say(`${await save(url, file)} 을 받았습니다`); return; }
    const q = (path: string) => `${jf.base}${path}${jf.ds ? `?dataset=${encodeURIComponent(jf.ds)}` : ''}`;
    const r0 = await fetch(jf.start, { method: 'POST' });
    if (!r0.ok) throw new Error(`서버 응답 ${r0.status}`);
    let st = await r0.json() as { job_id?: string; status: string; error?: string };
    say('표를 만드는 중입니다 — 아래 줄의 계산에서 볼 수 있습니다');
    while ((st.status === 'running' || st.status === 'queued') && st.job_id) {
      await new Promise((f) => setTimeout(f, 400));
      st = await (await fetch(q(`/jobs/${st.job_id}`))).json();
    }
    if (st.status === 'done' && st.job_id) say(`${await save(q(`/jobs/${st.job_id}/file`), file)} 을 받았습니다`);
    else if (st.status === 'cancelled') say('표 만들기를 멈췄습니다');
    else say(`표를 받지 못했습니다: ${st.error ?? st.status}`);
  } catch (e) {
    say(`표를 받지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
  } finally { running.delete(url); }
}
