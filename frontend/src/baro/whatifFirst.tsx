// 판 7 ⑤ '무엇부터 고칠까' (검토 S8-6a §2 · 시안 G7_WhatIf ⑤): what ONE fix lowers C-or-worse (else B — the head's rule) most in this equipment × model —
// the chips each alone + the server's first values (M2 · P1 · M4) · a horizontal bar a line, the largest drop on top, '0 — 등급
// 그대로' at the bottom · measurement hatched / process solid (the plate's blue) · worse (+): a cross hatch. Never reckoned by
// itself (U-166 ④): a kept answer is drawn at once, else its button. A bar pressed picks the bars it changed; [+ 가정에 넣기]
// makes the line a chip (no run — [계산] is the person's).
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../core/terms';
import { PLATE_BL } from '../lib/cardPlate';
import { PlatePanel } from '../views/cause/platePanel';

type Step = { kind: string; [k: string]: unknown };
type Row = { defn: { steps: Step[] }; src: 'chip' | 'auto'; group: 'measure' | 'process'; say: { now?: number; ratio?: number };
  n: number; left: Record<string, number>; le_b: [number | null, number | null]; le_c: [number | null, number | null]; up: number; down: number; changed: string[] };
type Ans = { state: 'ready'; key: string; n_bars: number; rows: Row[]; notes: string[] } | { state: 'none'; key: string; n_bars: number };

// (the measurement hatch · the worse cross hatch — CSS, so the bar takes the panel's width)
const HATCH = `repeating-linear-gradient(45deg, ${PLATE_BL} 0 4px, #0f172a 4px 6px)`;
const WORSE = 'repeating-linear-gradient(45deg, var(--status-warn) 0 1.5px, transparent 1.5px 6px), repeating-linear-gradient(-45deg, var(--status-warn) 0 1.5px, transparent 1.5px 6px)';
// (S8-7 F-2: the panel moves beside ⑥ once there is a result — a new mount; its last picture per scope kept here)
const LAST = new Map<string, { state: 'ready'; key: string; n_bars: number; rows: Row[]; notes: string[] }>();
const pp = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)} %p`;
const pc = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)} %`);
const lineOf = (r: Row, g: 'B' | 'C') => (g === 'C' ? r.le_c : r.le_b);
const deltaOf = (r: Row, g: 'B' | 'C') => { const l = lineOf(r, g); return l[0] == null || l[1] == null ? 0 : Math.round((l[1] - l[0]) * 1000) / 10; }; // (%p · one decimal)

export function WhatifFirst({ scope, chips, root, name, onPick, onAdd }: {
  scope: { eq: string; product: string; rolls: string[] }; chips: Step[]; root: string | null; name: (s: Step) => string;
  onPick: (uids: string[]) => void; onAdd: (s: Step) => void;
}) {
  const ds = root ? `dataset=${encodeURIComponent(root)}` : '';
  const q = useMemo(() => `${ds}&scope=${encodeURIComponent(JSON.stringify(scope))}&scenario=${encodeURIComponent(JSON.stringify({ steps: chips }))}`, [ds, scope, chips]);
  const [ans, setAns] = useState<Ans | null>(null);
  const scopeKey = `${root}|${JSON.stringify(scope)}`;
  const [drawn, setDrawn0] = useState<Extract<Ans, { state: 'ready' }> | null>(() => LAST.get(scopeKey) ?? null); // (the last picture — kept faint when the chips change)
  const setDrawn = (a: Extract<Ans, { state: 'ready' }>) => { LAST.set(scopeKey, a); setDrawn0(a); };
  const [busy, setBusy] = useState<{ n: number; total: number } | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const live = useRef(q); live.current = q;
  const peek = async (want: string) => {
    try {
      const g = await fetch(`/api/assume/first?${want}`);
      if (!g.ok) { setFail(String(g.status)); return; }
      const a = await g.json() as Ans;
      if (live.current !== want) return;
      setAns(a); if (a.state === 'ready') setDrawn(a);
    } catch (e) { setFail(String(e)); }
  };
  useEffect(() => { setFail(null); void peek(q); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps -- (a kept answer only — GET, no job)
  const go = async () => {
    const want = q; setFail(null); setBusy({ n: 0, total: ans?.n_bars ?? 0 });
    try {
      const r = await (await fetch(`/api/assume/first?${ds}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope, scenario: { steps: chips } }) })).json() as { job: string | null };
      for (let i = 0; r.job && i < 900; i++) {
        const j = await (await fetch(`/api/assume/job?${ds}&id=${r.job}`)).json() as { status: string; n?: number; total?: number; error?: string | null };
        if (j.status === 'done') break;
        if (j.status === 'failed' || j.status === 'error' || j.status === 'stopped') { setFail(j.error ?? j.status); return; }
        setBusy({ n: j.n ?? 0, total: j.total ?? 0 });
        await new Promise((ok) => setTimeout(ok, 1000));
      }
      await peek(want);
    } catch (e) { setFail(String(e)); } finally { setBusy(null); }
  };
  const stale = !!drawn && ans?.state === 'none' && drawn.key !== ans.key;
  // (검토 S7-143 §3-2 — the head's rule: the lowest line that has bars — C, else B — one line for the whole panel)
  const g: 'B' | 'C' = (drawn?.rows ?? []).some((r) => (r.le_c[0] ?? 0) > 0 || (r.le_c[1] ?? 0) > 0) ? 'C' : 'B';
  const delta = (r: Row) => deltaOf(r, g);
  const rows = useMemo(() => {
    const rs = [...(drawn?.rows ?? [])];
    const better = rs.filter((r) => delta(r) < 0).sort((a, b) => delta(a) - delta(b));
    const worse = rs.filter((r) => delta(r) > 0).sort((a, b) => delta(b) - delta(a));
    return [...better, ...worse, ...rs.filter((r) => delta(r) === 0)]; // (the largest drop on top · 0 at the bottom)
  }, [drawn, g]); // eslint-disable-line react-hooks/exhaustive-deps -- (delta follows g)
  const big = rows.reduce((m, r) => Math.max(m, Math.abs(delta(r))), 0.1);
  const ns = rows.map((r) => r.n).sort((a, b) => a - b), nMid = ns.length ? ns[Math.floor(ns.length / 2)] : 0;
  const words = (r: Row) => { const s = r.defn.steps[0];
    if (r.src === 'auto' && s.kind === 'M2') return t('baro.wi7.f.m2', { cam: `FP${Number(s.cam) + 1}`, ax: Number(s.axis) ? 'Y' : 'X', now: (r.say.now ?? 0).toFixed(1), v: Number(s.target).toFixed(1) });
    if (r.src === 'auto' && s.kind === 'P1') return t('baro.wi7.f.p1', { now: (r.say.now ?? 0).toFixed(1), v: Number(s.target).toFixed(1) });
    if (r.src === 'auto' && s.kind === 'M4') return t('baro.wi7.f.m4');
    return name(s); };
  return (
    <PlatePanel testid="wi7-p5" title={t('baro.wi7.f.title', { g })}>
      <div className="small" style={{ color: 'var(--text-2)', marginBottom: 6 }} data-testid="wi7-f-head">{t('baro.wi7.f.head')}</div>
      {!drawn && ans?.state === 'none' && <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <button type="button" className="core-btn t-body" data-testid="wi7-f-go" disabled={!!busy} onClick={() => void go()}>{t('baro.wi7.f.go')}</button>
        <span className="small muted" data-testid="wi7-f-est">{busy ? t('baro.wi7.f.busy', { n: busy.n, t: busy.total }) : t('baro.wi7.f.est', { n: ans.n_bars })}</span></div>}
      {stale && <div className="row" data-testid="wi7-f-stale" style={{ gap: 8, alignItems: 'center', margin: '0 0 8px', padding: '4px 8px', border: '1.5px solid var(--status-warn)', borderRadius: 6 }}>{t('baro.wi7.f.changed')}
        <button type="button" className="core-btn t-body" data-testid="wi7-f-again" disabled={!!busy} onClick={() => void go()}>{t('baro.wi7.f.again')}</button>
        {busy && <span className="muted">{t('baro.wi7.f.busy', { n: busy.n, t: busy.total })}</span>}</div>}{/* (S8-7 F-3: said out loud · the bars alone faint) */}
      {fail && <div className="small" data-testid="wi7-f-fail" style={{ color: 'var(--status-bad)' }}>{t('baro.wi7.f.fail', { why: fail })}</div>}
      {drawn && <div data-testid="wi7-f-list" data-key={drawn.key} data-rows={rows.length} data-stale={stale ? 1 : 0}>
        {rows.map((r, i) => { const dv = delta(r), w = (Math.abs(dv) / big) * 50, s = r.defn.steps[0]; // (S8-7 F-1: the longest bar half the panel)
          const leftWords = Object.entries(r.left).map(([k, v]) => `${t(`baro.wi.why.${k}`)} ${v}`).join(' · ');
          const tip = t('baro.wi7.f.tip', { g, c0: pc(lineOf(r, g)[0]), c1: pc(lineOf(r, g)[1]), up: r.up, down: r.down, n: r.n }) + (leftWords ? ` · ${leftWords}` : '');
          const odd = nMid > 0 && Math.abs(r.n - nMid) / nMid > 0.05;
          const canAdd = r.src === 'auto' && !chips.some((c) => c.kind === s.kind); // (S8-7 F-4: only when the chips now have no such kind)
          return (
            <div key={i} data-testid="wi7-f-row" data-kind={s.kind} data-src={r.src} data-group={r.group} data-d={dv} data-g={g} data-c0={r.le_c[0] ?? ''} data-c1={r.le_c[1] ?? ''} data-b0={r.le_b[0] ?? ''} data-b1={r.le_b[1] ?? ''} data-n={r.n} data-changed={r.changed.length} data-up={r.up} data-down={r.down}
              data-step={JSON.stringify(s)} title={tip} style={{ marginBottom: 10 }}>
              <div className="row t-body" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap', color: 'var(--text-1)' }}>
                {r.src === 'chip' && <span aria-label={t('baro.wi7.f.chipMark')} title={t('baro.wi7.f.chipMark')} style={{ color: PLATE_BL }}>●</span>}
                <span data-testid="wi7-f-name">{words(r)}</span>
                {odd && <span className="small muted" data-testid="wi7-f-barn">{t('baro.wi7.f.barN', { n: r.n })}</span>}
                {canAdd && <button type="button" className="core-btn t-body" data-testid="wi7-f-add" style={{ padding: '0 6px' }} onClick={() => onAdd(s)}>{t('baro.wi7.f.add')}</button>}
              </div>
              {/* (Δ 0 with bars moved (A ↔ B): not '등급 그대로' — the moved bars, pressable) */}
              {dv === 0 && !r.changed.length ? <div data-testid="wi7-f-zero" style={{ color: 'var(--text-2)', fontWeight: 700, fontSize: 14, marginTop: 2 }}>{t('baro.wi7.f.zero')}</div>
                : dv === 0 ? <button type="button" className="core-btn t-body" data-testid="wi7-f-bar" data-zero="" style={{ fontWeight: 700, padding: '0 6px', marginTop: 2 }} onClick={() => onPick(r.changed)}>{t('baro.wi7.f.zeroMoved', { g, n: r.up + r.down })}</button>
                : <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 3 }}>
                  <div data-testid="wi7-f-bar" role="button" tabIndex={0} aria-label={tip} onClick={() => r.changed.length && onPick(r.changed)} onKeyDown={(e) => { if (e.key === 'Enter' && r.changed.length) onPick(r.changed); }}
                    style={{ width: `${Math.max(1, w)}%`, height: 18, borderRadius: 3, cursor: r.changed.length ? 'pointer' : undefined, opacity: stale ? 0.4 : 1, background: dv > 0 ? WORSE : r.group === 'measure' ? HATCH : PLATE_BL, border: dv > 0 ? '1px solid var(--status-warn)' : undefined }} />
                  <span data-testid="wi7-f-num" style={{ fontSize: 14, fontWeight: 700, color: dv > 0 ? 'var(--status-warn)' : 'var(--text-1)' }}>{pp(dv)}{dv > 0 ? ` ${t('baro.wi7.f.worse')}` : ''}</span>
                </div>}
            </div>);
        })}
        <div className="row" data-testid="wi7-f-legend" style={{ gap: 14, alignItems: 'center', marginTop: 6, flexWrap: 'wrap', fontSize: 13, color: 'var(--text-2)' }}>{/* (S8-10 §2-4: a step under the body · the second colour — not faint) */}
          <span className="row" style={{ gap: 4, alignItems: 'center' }}><span style={{ width: 16, height: 10, borderRadius: 2, background: HATCH, display: 'inline-block' }} />{t('baro.wi7.f.meas')}</span>
          <span className="row" style={{ gap: 4, alignItems: 'center' }}><span style={{ width: 16, height: 10, borderRadius: 2, background: PLATE_BL, display: 'inline-block' }} />{t('baro.wi7.f.proc')}</span>
        </div>
        {(drawn.notes ?? []).map((k) => <div key={k} data-testid="wi7-f-note" data-note={k} style={{ fontSize: 13, color: 'var(--text-2)' }}>{t(`baro.wi7.f.note.${k}`)}</div>)}
      </div>}
    </PlatePanel>);
}
