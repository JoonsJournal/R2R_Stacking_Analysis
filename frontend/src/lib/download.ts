// RC6 INTERACTION 7.1 · 검토 R1-2: every file the screens hand out (xlsx, reports, the diagnosis bundle) goes through here —
// fetched, then given to the browser as a download under the server's file name. The window never leaves its page: a
// server error is a notice in that window, not an error page in place of the chart (a separate window kept its chart).
import { useUI } from '../store';

export type Downloaded = { ok: true; name: string; size: number } | { ok: false; msg: string };

/** Fetch `url` and save it (the browser's download folder). `fallback` names the file when the server gives no name. */
export async function downloadUrl(url: string, fallback = 'download', signal?: AbortSignal): Promise<Downloaded> {
  try {
    const r = await fetch(url, { signal });
    if (!r.ok) {
      let detail = '';
      try { const j = await r.json(); detail = typeof j?.detail === 'string' ? j.detail : ''; } catch { /* not JSON */ }
      throw new Error(`서버 응답 ${r.status}${detail ? ` — ${detail}` : ''}`);
    }
    const cd = r.headers.get('Content-Disposition') ?? '';
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1];
    const name = star ? decodeURIComponent(star) : /filename="([^"]+)"/.exec(cd)?.[1] ?? fallback;
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return { ok: true, name, size: blob.size };
  } catch (e) {
    if (signal?.aborted) return { ok: false, msg: '취소됨' }; // (RC7 1-1: cancelled by the user — not a failure to report)
    const msg = e instanceof Error ? e.message : String(e);
    useUI.getState().notify(`파일을 받지 못했습니다: ${msg}`);
    return { ok: false, msg };
  }
}
