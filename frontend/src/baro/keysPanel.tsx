// S7-174a: [단축키 · 조작 도움말] — read from the app's own maps, never written by hand: the frame's commands with a key (anywhere ·
// a window's) and the 2D charts' gestures (lib/chartKeys — the hook's handlers). A find box over all of them. `?` (outside a text box)
// opens it too. [설명서] is rc8's.
import { useState } from 'react';
import { t } from '../core/terms';
import { CHART_KEYS } from '../lib/chartKeys';
import './oldParts.css';
import { keyLabel } from '../core/commands/registry';

// (S7-177 §3-7: the keys as the frame's own words write them — arrows · Esc — not the browser's names)
const SHOWN: [RegExp, string][] = [[/ArrowLeft/g, '←'], [/ArrowRight/g, '→'], [/ArrowUp/g, '↑'], [/ArrowDown/g, '↓'], [/Escape/g, 'Esc'], [/\bMeta\b/g, 'Cmd'], [/\bControl\b/g, 'Ctrl']];
export const shownKey = (k: string) => SHOWN.reduce((a, [re, w]) => a.replace(re, w), keyLabel(k));
export type KeyRow = { id: string; term: string; key: string; scope: string };
const GROUPS = ['app', 'window', 'chart'] as const;

export function KeysPanel({ keys }: { keys: KeyRow[] }) {
  const [q, setQ] = useState('');
  const rows: Record<(typeof GROUPS)[number], { k: string; w: string; id: string }[]> = {
    app: keys.filter((x) => x.scope !== 'window').map((x) => ({ k: shownKey(x.key), w: t(x.term), id: x.id })),
    window: keys.filter((x) => x.scope === 'window').map((x) => ({ k: shownKey(x.key), w: t(x.term), id: x.id })),
    chart: CHART_KEYS.map((x) => ({ k: x.keys.replace('zoom', t('baro.keys.zoomKey')), w: t(x.term), id: x.term })),
  };
  const hit = (r: { k: string; w: string }) => !q || `${r.k} ${r.w}`.toLowerCase().includes(q.toLowerCase());
  return (
    <div className="baro-old baro-modal" data-testid="keys" style={{ width: 'min(760px, 88cqw)', color: 'var(--text-1)' }}>
      <input className="core-input t-body" data-testid="keys-find" placeholder={t('baro.keys.find')} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', marginBottom: 10 }} autoFocus />
      {GROUPS.map((g) => { const rs = rows[g].filter(hit); return rs.length ? (
        <section key={g} data-testid={`keys-${g}`} style={{ marginBottom: 12 }}>
          <b>{t(`baro.keys.g.${g}`)}</b>
          <table className="small" style={{ borderCollapse: 'collapse', width: '100%', marginTop: 4 }}><tbody>
            {rs.map((r) => <tr key={`${g}.${r.id}.${r.k}`} data-testid="keys-row" data-id={r.id}><td style={{ padding: '3px 12px 3px 0', whiteSpace: 'nowrap', width: 200 }}><kbd style={{ border: '1px solid var(--stroke-3)', borderRadius: 3, padding: '0 6px' }}>{r.k}</kbd></td><td style={{ padding: '3px 0' }}>{r.w}</td></tr>)}
          </tbody></table>
        </section>) : null; })}
      <div className="small" style={{ color: 'var(--text-2)' }}>{t('baro.keys.foot')}</div>
    </div>);
}
