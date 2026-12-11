// 8단계 §3-3: a setting that holds for everyone on this server is written through this one place — asked first: 'this setting
// holds for everyone using this server · what a → b · its effect' [바꿈] [그만둠]. The writes of the shared settings (display ·
// equipment sizes) are here only (a test reads the code: no other caller). One host draws the question in each frame.
import { useEffect, useState } from 'react';
import { api } from '../api';

type Ask = { what: string; before: string; after: string; effect: string; done: (ok: boolean) => void };
let cur: Ask | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

/** Ask before a shared setting is written — true: [바꿈] · false: [그만둠] (Esc the same). */
export function confirmShared(what: string, before: string, after: string, effect: string): Promise<boolean> {
  return new Promise((resolve) => { cur?.done(false); cur = { what, before, after, effect, done: (ok) => { cur = null; tell(); resolve(ok); } }; tell(); });
}

/** The writes — each asked first. null: [그만둠]. */
export const shared = {
  async display(ov: Record<string, unknown>, before: string, after: string) {
    return (await confirmShared('표시 한계 · 하한', before, after, '열린 창이 다시 읽음 — 다시 계산은 필요 없음')) ? api.setDisplaySettings(ov) : null;
  },
  /** at: a past save to go back to · null: the defaults */
  async displayRevert(before: string, at: string | null = null) {
    return (await confirmShared('표시 한계 · 하한', before, at ? `${at.replace('T', ' ')} 의 값` : '기본값', '열린 창이 다시 읽음 — 다시 계산은 필요 없음')) ? api.revertDisplaySettings(at) : null;
  },
  async sizes(text: string, before: string, after: string) {
    return (await confirmShared('설비 규격', before, after, 'µm 옆의 ppm · µrad 참고값이 바뀜 — 판정 · 등급은 그대로')) ? api.setEquipmentSizes(text, false) : null;
  },
  async accumulate(cfg: Parameters<typeof api.setAccumulate>[0], before: string, after: string) {
    return (await confirmShared('자동 누적', before, after, '서버가 정한 때에 그 사이트의 자료를 받아 더함 — 모두의 데이터 세트에 걸림')) ? api.setAccumulate(cfg) : null;
  },
  /** (a check only — nothing written, not asked) */
  sizesCheck: (text: string) => api.setEquipmentSizes(text, true),
};

export function SharedConfirmHost() {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => { if (!cur) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') cur?.done(false); }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true); });
  if (!cur) return null;
  const a = cur;
  return (
    <div data-testid="shared-confirm" role="alertdialog" aria-label={a.what} style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: 'var(--surface-2, #fff)', color: 'var(--text-1, #111)', border: '1px solid var(--stroke-3, #999)', borderRadius: 8, padding: 16, maxWidth: 560 }}>
        <b>이 설정은 이 서버를 쓰는 모두에게 걸립니다</b>
        <div style={{ marginTop: 8 }}>{a.what}: <span data-testid="shared-before">{a.before}</span> → <b data-testid="shared-after">{a.after}</b></div>
        <div style={{ marginTop: 4, color: 'var(--text-2, #555)' }}>{a.effect}</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
          <button type="button" className="core-btn t-body btn sm primary" data-testid="shared-yes" onClick={() => a.done(true)}>바꿈</button>
          <button type="button" className="core-btn t-body btn sm" data-testid="shared-no" autoFocus onClick={() => a.done(false)}>그만둠</button>
        </div>
      </div>
    </div>);
}
