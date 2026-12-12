// 8단계 §2-1 걸음 2 · 3 in the 시안's shape (docs/v070/ui/S8_시안 S8_2_DbRange · S8_3_DbProgress — S7-173a: the old parts'
// behaviour as it is (useDbLoad — one behaviour, two looks), only the shape · places · words of the 시안). What the 시안 has no
// place for is under [옵션 ≫] folded, in the old shape (rule 2); no server address · folder · file name anywhere (rule 3).
import { useEffect, useMemo, useState } from 'react';
import { api, type JobSnapshot } from '../api';
import { useDbLoad } from '../views/DbLoad';
import { lagMinutes, parseInput, siteParts, type PresetKind } from '../lib/period';
import { confirmShared } from '../lib/sharedSettings';
import { useUI } from '../store';
import { t } from '../core/terms';
import { goRoot, hasGo } from './datasetsPanel';
import { Summary } from '../views/LoadModal';
import { WaitPanel } from '../components/WaitPanel';
import { WaitChoices } from '../components/WaitChoices';
import { rootsChanged } from '../core/app/roots';
import { waitText } from '../lib/waitText';
import { LoadSay } from './LoadSay';

export const C = { line: 'var(--stroke-2)', sub: 'var(--text-2)', box: 'var(--surface-1)', accent: 'var(--accent, #22d3ee)' };
const mb = (b: number | null | undefined) => (b == null ? '—' : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
const dur = (s: number | null | undefined) => { if (s == null || !isFinite(s)) return '—'; const m = Math.floor(s / 60), r = Math.round(s % 60); return m ? (r ? t('baro.dbs.minSec', { m, s: r }) : t('baro.dbs.min', { m })) : t('baro.dbs.sec', { s: r }); };
const hm = (iso: string | null | undefined) => (iso ? iso.replace('T', ' ').slice(5, 16) : '—');
const pad = (n: number) => String(n).padStart(2, '0');
/** '최근 1시간' in the site's clock (the old presets have no hour — the 시안's first button). */
const lastHour = (tz: string): [string, string] => {
  const p = siteParts(tz), now = new Date(Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s)), a = new Date(now.getTime() - 3600e3);
  const f = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  return [f(a), f(now)];
};
const Box = ({ k, v }: { k: string; v: string }) => (
  <div style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '10px 12px', background: C.box }}><div className="small" style={{ color: C.sub }}>{k}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div></div>);
const Row = ({ k, v, testid }: { k: string; v: React.ReactNode; testid?: string }) => (
  <div className="row small" data-testid={testid} style={{ justifyContent: 'space-between', gap: 12 }}><span style={{ color: C.sub }}>{k}</span><span style={{ textAlign: 'right' }}>{v}</span></div>);

/** 걸음 2 — 받을 범위와 미리보기 (S8_2). */
export function DbRange({ site, back, close, head }: { site: string; back: () => void; close: () => void; head: React.ReactNode }) {
  const L = useDbLoad(site);
  const [find, setFind] = useState('');
  const [more, setMore] = useState(false);
  const tz = L.site?.tz ?? 'Asia/Seoul';
  const equips = useMemo(() => (L.cat?.equipments ?? []).filter((e) => !find || e.equip.toLowerCase().includes(find.toLowerCase())), [L.cat, find]);
  const pick = (k: PresetKind | 'hour') => {
    if (k === 'hour') { const [a, b] = lastHour(tz); L.setFrom(a); L.setTo(b); void L.doPreview({ ...L.filter, from: parseInput(a)!, to: parseInput(b, true)! }); return; }
    L.applyPreset(k);
  };
  const pv = L.pv;
  const mem = pv?.memory;
  const memFrac = mem && mem.avail_bytes ? Math.min(1, mem.est_bytes / mem.avail_bytes) : null;
  const sameSite = (L.datasets ?? []).filter((d) => d.source === 'db' && d.site === site);
  const mergeNo = L.mc && !L.mc.ok ? t('baro.dbs.mergeNo', { name: L.mc.target?.name ?? L.target, why: L.mc.reasons.join(' · ') }) : null;
  const canLoad = !!pv && pv.rows > 0 && !L.periodErr && !L.busy && !mergeNo; // (대조표 §9-2: no rows · a target that cannot take it — said, not silently stopped)
  return (
    <div data-testid="dbs-range" style={{ width: 'min(900px, 88cqw)' }}>
      {head}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', borderTop: `1px solid ${C.line}` }}>
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14, borderRight: `1px solid ${C.line}` }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <b>{t('baro.dbs.period')} <span style={{ fontWeight: 400, color: C.sub }}>— {t('baro.dbs.siteClock')}</span></b>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {([['hour', 'baro.dbs.p.hour'], ['today', 'baro.dbs.p.today'], ['1d', 'baro.dbs.p.1d'], ['3d', 'baro.dbs.p.3d'], ['1w', 'baro.dbs.p.1w']] as const).map(([k, w]) => (
                <button key={k} type="button" className="core-btn t-body" data-testid={`dbs-p-${k}`} onClick={() => pick(k)}>{t(w)}</button>))}
            </div>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <input className="core-input t-body" aria-label="조회 시작" data-testid="dbs-from" disabled={L.restored.current !== L.siteId} value={L.from} onChange={(e) => L.setFrom(e.target.value)} onBlur={(e) => L.setFrom(e.target.value.replace('T', ' '))} style={{ flex: 1, minWidth: 0 }} />
              <span style={{ color: C.sub }}>~</span>
              <input className="core-input t-body" aria-label="조회 끝" data-testid="dbs-to" disabled={L.restored.current !== L.siteId} value={L.to} onChange={(e) => L.setTo(e.target.value)} onBlur={(e) => L.setTo(e.target.value.replace('T', ' '))} style={{ flex: 1, minWidth: 0 }} />
            </div>
            {L.periodErr && <div className="small" style={{ color: 'var(--status-warn)' }} data-testid="dbs-period-err">{L.periodErr}</div>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <b>{t('baro.dbs.equips')}</b><span className="small" style={{ color: C.sub }}>{t('baro.dbs.equipsN', { n: L.equips.length, of: L.cat?.equipments.length ?? 0 })}</span>
              <input className="core-input t-body" placeholder={t('baro.dbs.find')} value={find} onChange={(e) => setFind(e.target.value)} style={{ marginLeft: 'auto', width: 140 }} />
            </div>
            <div role="group" aria-label="설비" data-testid="dbs-equips" style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 12px', background: C.box, maxHeight: 170, overflow: 'auto' }}>
              {!L.cat && <div data-testid="dbs-cat-wait"><LoadSay err={L.catErr ? String(L.catErr) : null} label={t('baro.dbs.catWait')} retry={() => L.catRetry()} /></div>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '4px 12px' }}>
                {equips.map((e) => (
                  <label key={e.equip} className="row small" style={{ gap: 6, opacity: e.recent ? 1 : 0.5 }}>
                    <input type="checkbox" aria-label={e.equip} checked={L.equips.includes(e.equip)} onChange={(x) => L.setEquips(x.target.checked ? [...L.equips, e.equip] : L.equips.filter((q) => q !== e.equip))} />{e.equip}</label>))}
              </div>
              <div className="small row" style={{ color: C.sub, marginTop: 6, gap: 8 }}>{t('baro.dbs.dim')}
                <button type="button" className="core-btn t-body" disabled={L.wide.busy} onClick={() => void L.widen()}>{L.wide.busy ? t('baro.dbs.widening', { s: Math.round(L.wide.elapsed) }) : '최근 1일로 넓히기'}</button></div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: '10px 12px', alignItems: 'center' }}>
            <b>{t('baro.dbs.models')}</b><input className="core-input t-body" placeholder={t('baro.dbs.modelsHint')} value={L.modelText} onChange={(e) => L.setModelText(e.target.value)} />
            <b>{t('baro.dbs.target')}</b>
            <select className="core-input t-body" data-testid="dbs-target" value={L.target} onChange={(e) => L.setTarget(e.target.value)}>
              <option value="new">{t('baro.dbs.targetNew')}</option>
              {sameSite.map((d) => <option key={d.id} value={d.id}>{t('baro.dbs.targetAdd', { name: d.name })}</option>)}
            </select>
            {L.tgt && <><span /><span className="small" data-testid="target-chip" style={{ color: C.sub }}>{t('baro.dbs.targetChip', { name: L.tgt.name, period: L.tgt.period ? `${L.tgt.period[0].slice(0, 10)} ~ ${L.tgt.period[1].slice(0, 10)}` : '—', n: L.tgt.n_bars.toLocaleString() })}</span></>}{/* (§9-2 A43) */}
            {L.target === 'new' && <><span /><input className="core-input t-body" aria-label="DB 데이터셋 이름" placeholder={t('baro.dbs.nameHint')} value={L.name} onChange={(e) => L.setName(e.target.value)} /></>}
          </div>
        </div>
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="dbs-preview-side">
          <div className="row" style={{ gap: 8, alignItems: 'baseline' }}><b>{t('baro.dbs.preview')}</b>
            {L.pj && <span className="small" style={{ color: C.sub }}>{L.pj.status === 'running' ? t('baro.dbs.previewing', { what: L.pj.stages.find((s) => s.state === 'running')?.title ?? '' }) : t('baro.dbs.previewAt', { s: L.pj.elapsed_s.toFixed(1) })}</span>}</div>
          {L.pvErr && <div className="small" data-testid="db-error" style={{ color: 'var(--status-warn)' }}>{L.pvErr}</div>}
          {pv ? <div data-testid="db-preview" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              <Box k={t('baro.dbs.rows')} v={pv.rows.toLocaleString()} /><Box k={t('baro.dbs.rolls')} v={pv.n_rolls.toLocaleString()} /><Box k={t('baro.dbs.equipsBox')} v={pv.n_equips.toLocaleString()} />
            </div>
            <Row k={t('baro.dbs.eta')} v={pv.estimate ? <><b>{t('baro.dbs.about', { d: dur(pv.estimate.expected_s) })}</b></> : '—'} />
            <Row k={t('baro.dbs.when')} v={`${hm(pv.t_min)} ~ ${hm(pv.t_max).slice(6)}`} />
            <Row k={t('baro.dbs.cache')} v={pv.cache ? t('baro.dbs.cacheLine', { kept: `${pv.cache.cached_slices} / ${pv.cache.slices}` }) : '—'} />
            {mem && <><Row k={t('baro.dbs.mem')} v={t('baro.dbs.memLine', { need: mb(mem.est_bytes), free: mb(mem.avail_bytes) })} testid="dbs-mem" />
              <div style={{ height: 10, border: `1px solid ${C.line}`, borderRadius: 5, overflow: 'hidden' }}><div style={{ width: `${Math.round((memFrac ?? 0) * 100)}%`, height: '100%', background: mem.warn ? 'var(--status-warn)' : C.accent }} /></div>
              {mem.warn && !mem.add_warn && <div className="small row" data-testid="mem-warn" style={{ color: 'var(--status-warn)', gap: 8, alignItems: 'center' }}>{t('baro.dbs.memWarn')}
                <button type="button" className="core-btn t-body" data-testid="mem-split" onClick={() => { // (대조표 A56: the period cut to its first 1/parts — the old part's rule)
                  const a = new Date(L.from.replace(' ', 'T')), b = new Date(L.to.replace(' ', 'T')); if (!(b > a)) return;
                  const end = new Date(a.getTime() + (b.getTime() - a.getTime()) / mem.parts), p2 = (n: number) => String(n).padStart(2, '0');
                  L.setTo(`${end.getFullYear()}-${p2(end.getMonth() + 1)}-${p2(end.getDate())} ${p2(end.getHours())}:${p2(end.getMinutes())}`); useUI.getState().notify(t('baro.dbs.splitDone', { n: mem.parts })); }}>{t('baro.dbs.split', { n: mem.parts })}</button></div>}</>}
            {L.boundary === 'roll_complete' && pv.rows_time != null && <div className="small" style={{ color: C.sub }}>{t('baro.dbs.rollRows', { a: pv.rows_time.toLocaleString(), b: pv.rows.toLocaleString(), x: pv.rows_time ? (pv.rows / pv.rows_time).toFixed(1) : '-' })}</div>}
          </div> : <div className="small" style={{ color: C.sub }} data-testid="dbs-no-preview">{L.busy === 'preview' ? t('baro.dbs.previewWait') : t('baro.dbs.previewAsk')}</div>}
          {/* (대조표 §9-2: the old ① part's lines, in its words — A34 ~ A36 the preview's stop · cut · stopped · A39 reuse · A59 cache unused · A51 rows · A52 / A53 memory · A61 new models) */}
          {L.pj?.status === 'cancelling' && <div className="small" data-testid="preview-cancelling" style={{ color: 'var(--status-warn)' }}>{L.pj.cancel ? t('baro.dbs.pvCancelling', { s: Math.floor(L.pj.cancel.elapsed_s ?? 0), what: L.pj.cancel.waiting_for ?? t('baro.dbs.pvStopping') }) : t('baro.dbs.pvAsking')}</div>}
          {L.busy === 'preview' && L.pvCut && <div className="small" data-testid="preview-cut" style={{ color: 'var(--status-warn)' }}>{t('baro.dbs.pvCut')}</div>}
          {L.pj?.status === 'cancelled' && <div className="small" data-testid="preview-cancelled" style={{ color: C.sub }}>{t('baro.dbs.pvCancelled')}{L.pj.cancel?.cancel_s != null ? ` · ${t('baro.dbs.pvCancelS', { s: L.pj.cancel.cancel_s })}` : ''}{L.pj.cancel?.forced ? ` · ${t('baro.dbs.pvForced')}` : ''}</div>}
          {pv?.reuse && (pv.reuse.held_rows > 0 || pv.reuse.cache_rows > 0) && <div className="small" data-testid="reuse-chip" style={{ color: C.sub }}>{t('baro.dbs.reuse', { held: pv.reuse.held_rows.toLocaleString(), cache: pv.reuse.cache_rows.toLocaleString(), db: pv.reuse.db_rows.toLocaleString(), s: Math.max(1, Math.round(pv.reuse.expected_s)), all: Math.max(1, Math.round(pv.reuse.expected_full_s)) })}</div>}
          {(pv?.cache?.ignored || L.cst?.ignored) && <div className="small" data-testid="cache-ignored" style={{ color: 'var(--status-warn)' }}>{pv?.cache?.ignored ?? L.cst?.ignored}</div>}
          {pv && L.site && pv.rows > L.site.warn_rows && <div className="small" data-testid="rows-warn" style={{ color: 'var(--status-warn)' }}>{t('baro.dbs.rowsWarn', { n: pv.rows.toLocaleString(), max: L.site.warn_rows.toLocaleString() })}</div>}
          {mem?.add_warn && L.tgt && <div className="small row" data-testid="mem-add-warn" style={{ color: 'var(--status-warn)', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{t('baro.dbs.memAdd', { add: (mem.add_rows ?? 0).toLocaleString(), add2: (mem.new_rows ?? 0).toLocaleString(), need: mb(mem.est_bytes) })}
            <button type="button" className="core-btn t-body" data-testid="mem-to-new" onClick={() => L.setTarget('new')}>{t('baro.dbs.toNew')}</button></div>}
          {L.mc?.ok && L.mc.new_models.length > 0 && <div className="small" data-testid="merge-models" style={{ color: 'var(--status-warn)' }}>{t('baro.dbs.newModels', { name: L.mc.target?.name ?? '', n: L.mc.new_models.length, list: `${L.mc.new_models.slice(0, 6).join(', ')}${L.mc.new_models.length > 6 ? ' …' : ''}` })}</div>}
          {pv && pv.rows === 0 && <div className="small" data-testid="dbs-no-rows" style={{ color: 'var(--status-warn)' }}>{t('baro.dbs.noRows')}</div>}
          {mergeNo && <div className="small" data-testid="dbs-merge-no" style={{ color: 'var(--status-warn)' }}>{mergeNo}</div>}
          <div className="small" style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 12px', color: C.sub }}>{t('baro.dbs.note')}</div>
          {L.ask.length > 0 && <div data-testid="dbs-ask" className="small" style={{ border: '1px solid var(--status-warn)', borderRadius: 6, padding: 8 }}>
            <b>{L.ask[0].title}</b><div>{L.ask[0].body}</div>
            <div className="row" style={{ gap: 6, marginTop: 6 }}><button type="button" className="core-btn t-body" onClick={() => { const rest = L.ask.slice(1); L.setAsk(rest); if (!rest.length) void L.start(); }}>{L.ask[0].confirm}</button>
              <button type="button" className="core-btn t-body" onClick={() => L.setAsk([])}>{t('baro.dbc.cancel')}</button></div></div>}
        </div>
      </div>
      {more && <div data-testid="dbs-more" className="small" style={{ borderTop: `1px solid ${C.line}`, padding: '10px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label className="row" style={{ gap: 6 }}><input type="radio" checked={L.boundary === 'time'} onChange={() => L.setBoundary('time')} />{t('baro.dbs.cutTime')}</label>
        <label className="row" style={{ gap: 6 }}><input type="radio" checked={L.boundary === 'roll_complete'} onChange={() => L.setBoundary('roll_complete')} />{t('baro.dbs.cutRoll')}</label>
        <div className="row" style={{ gap: 8 }}><span style={{ color: C.sub }}>{t('baro.dbs.typed')}</span><input className="core-input t-body" value={L.typedEquips} onChange={(e) => L.setTypedEquips(e.target.value)} style={{ width: 260 }} /></div>
        <div className="row" style={{ gap: 8, alignItems: 'center' }}><button type="button" className="core-btn t-body" disabled={!L.next} title={L.next ? `${L.next.from} ~ ${L.next.to}${L.next.cut ? ` ${t('baro.dbs.nextCut', { m: lagMinutes() })}` : ''}` : t('baro.dbs.nextNone', { m: lagMinutes() })} onClick={() => L.nextHourGo()}>다음 1시간 →</button>
          {L.cutTo && L.cutTo === L.to && <span data-testid="dbs-cut" style={{ color: C.sub }} title={t('baro.dbs.cutTip')}>{t('baro.dbs.cutNow', { m: lagMinutes() })}</span>}</div>
        {L.cst && <div className="row" data-testid="dbs-cache" style={{ gap: 8, alignItems: 'center' }}><span style={{ color: C.sub }}>{!L.cst.enabled ? t('baro.dbs.cacheOff')
          : L.cst.slices ? `${t('baro.dbs.cacheStat', { n: L.cst.slices.toLocaleString(), rows: L.cst.rows.toLocaleString(), size: mb(L.cst.disk_bytes), days: L.cst.days })}${L.cst.first ? ` · ${String(L.cst.first).replace('T', ' ').slice(5, 16)} ~ ${String(L.cst.last ?? '').replace('T', ' ').slice(5, 16)}` : ''}` : t('baro.dbs.cacheEmpty', { days: L.cst.days })}</span>
          {L.cst.enabled && L.cst.slices > 0 && <button type="button" className="core-btn t-body" data-testid="dbs-cache-clear" onClick={() => void confirmShared(t('baro.dbs.cacheHere'), t('baro.dbs.cacheStat', { n: L.cst!.slices.toLocaleString(), rows: L.cst!.rows.toLocaleString(), size: mb(L.cst!.disk_bytes), days: L.cst!.days }), t('baro.dsp.cacheEmpty'), t('baro.dbs.cacheEffect')).then((ok) => { if (ok) void L.clearCache(); })}>캐시 비우기</button>}</div>}
      </div>}
      <div className="row" style={{ borderTop: `1px solid ${C.line}`, padding: '14px 20px', gap: 8, alignItems: 'center' }}>
        <button type="button" className="core-btn t-body" data-testid="dbc-back" onClick={back}>‹ {t('baro.dbc.step.server')}</button>
        <button type="button" className="core-btn t-body" data-testid="dbs-more-btn" aria-expanded={more} onClick={() => setMore((x) => !x)}>{t('baro.dbc.more')} {more ? '≪' : '≫'}</button>
        <span style={{ flex: 1 }} />
        {L.pj?.status === 'running' && <button type="button" className="core-btn t-body" onClick={() => L.cancelPreview()}>{t('baro.dbs.previewStop')}</button>}
        <button type="button" className="core-btn t-body" data-testid="dbs-preview-go" disabled={!!L.periodErr || L.busy === 'preview'}
          data-why={L.periodErr ? `period: ${L.periodErr}` : L.busy === 'preview' ? `preview: ${L.pj?.status ?? 'starting'} · ${L.pj?.stage ?? ''}` : ''}
          title={L.periodErr ?? (L.busy === 'preview' ? t('baro.dbs.previewWait') : undefined)} onClick={() => void L.doPreview()}>{pv ? t('baro.dbs.previewAgain') : '조회 미리보기'}</button>
        <button type="button" className="core-btn t-body" onClick={close}>{t('baro.dbc.cancel')}</button>
        <button type="button" className="core-btn t-body on" data-testid="db-load-go" disabled={!canLoad} onClick={() => void L.doLoad()}>{t('baro.dbs.load')}</button>
      </div>
    </div>);
}

/** 걸음 3 — 받는 중 · 받기 끝 (S8_3). The load goes on when the modal closes (the status line's list). */
// S7-178 ③ · 시안 S8_3: the load's stages as the 시안's steps (the inner ones under 자세히) — DB six · file four.
const GROUPS: [string, string[]][] = [['connect', ['connect']], ['count', ['preview']], ['fetch', ['fetch']], ['file', ['upload', 'extract', 'parse']],
  ['filter', ['normalize', 'segments', 'dedup']], ['bars', ['compute', 'group']], ['put', ['save', 'prepare', 'done']]];
type Stage = JobSnapshot['stages'][number];
function grouped(stages: Stage[]) {
  return GROUPS.map(([k, keys]) => ({ k, in: stages.filter((x) => keys.includes(x.key)) })).filter((g) => g.in.length).map((g) => {
    const run = g.in.find((x) => x.state === 'running');
    const state = g.in.every((x) => x.state === 'done') ? 'done' : run ? 'running' : g.in.some((x) => x.state === 'warn') ? 'warn' : g.in.some((x) => x.state === 'done') ? 'running' : 'pending';
    return { k: g.k, state, n: run?.n ?? null, total: run?.total ?? null };
  }).map((g, i, all) => { // (a stage the load skips — zip 해제 for plain files — stays pending: a group before the last begun one is done)
    const last = all.reduce((m, x, j) => (x.state !== 'pending' ? j : m), -1);
    return i < last && g.state !== 'warn' ? { ...g, state: 'done' } : g;
  });
}

export function DbProgress({ close, again, head }: { close: () => void; again: () => void; head: (title: string, sub: string) => React.ReactNode }) {
  const job = useUI((s) => s.loadJob);
  const [snap, setSnap] = useState<JobSnapshot | null>(null);
  useEffect(() => { if (snap?.status === 'done') rootsChanged(); }, [snap?.status]); // (the new set in the explorer by its name at once — S7-178 ②)
  // (대조표 §9-2 F10 · F31 ~ F33: the old load window's stop — sent · the server took it · would not (saving) · no answer in 5 s → [다시 보내기]; a cut stream said)
  const [cut, setCut] = useState<number | null>(null);
  const [logs, setLogs] = useState<JobSnapshot['logs']>([]);
  const [asked, setAsked] = useState<number | null>(null), [ack, setAck] = useState<'sending' | 'acked' | 'failed' | null>(null), [refused, setRefused] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { if (asked == null && cut == null) return; const h = window.setInterval(() => tick((x) => x + 1), 500); return () => window.clearInterval(h); }, [asked, cut]);
  const sendStop = (id: string) => { setAsked((a) => a ?? Date.now()); setAck('sending');
    api.cancelLoad(id).then((r) => { if ((r as { not_cancellable?: unknown }).not_cancellable) { setRefused(true); setAsked(null); setAck(null); return; } setAck('acked'); }).catch(() => setAck('failed')); };
  useEffect(() => {
    if (!job) return;
    let live = true, timer = 0;
    let seen = 0; setLogs([]); // (재대조 F29: the lines since the last answer only — the old window's way; not the whole log every second)
    const ask = async () => { try { const s = await api.loadSnap(job.id, seen); if (live && s.log_count >= seen) { const fresh = s.log_count - seen; seen = s.log_count; setSnap(s); setCut(null); if (fresh > 0 && s.logs.length) { const add = s.logs.slice(-fresh); setLogs((l) => [...l, ...add].slice(-2000)); } } if (live && !['done', 'failed', 'cancelled'].includes(s.status)) timer = window.setTimeout(ask, 1000); } catch { if (live) { setCut((c) => c ?? Date.now()); timer = window.setTimeout(ask, 2000); } } };
    void ask();
    return () => { live = false; window.clearTimeout(timer); };
  }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!job || !snap) return <div data-testid="dbs-progress" style={{ minWidth: 'min(460px, 88cqw)', padding: 20 }}>{t('baro.dbs.starting')}</div>;
  const done = snap.status === 'done', end = ['done', 'failed', 'cancelled'].includes(snap.status);
  const noStop = !end && (refused || (snap as { not_cancellable?: unknown }).not_cancellable === 'saving');
  const stopping = !end && !noStop && (asked != null || snap.status === 'cancelling');
  const stopAge = snap.cancel?.elapsed_s ?? (asked != null ? (Date.now() - asked) / 1000 : 0);
  const unanswered = stopping && !snap.cancel && (ack === 'failed' || stopAge >= 5);
  const steps = grouped(snap.stages);
  const i = steps.findIndex((s) => s.state === 'running');
  const sm = snap.summary;
  if (!end) return (
    <div data-testid="dbs-progress" data-status={snap.status} style={{ minWidth: 'min(460px, 88cqw)' }}>
      {head(t('baro.dbs.running', { i: Math.max(1, i + 1), n: steps.length }), '')}
      <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 10, borderTop: `1px solid ${C.line}` }}>
        <div style={{ height: 10, border: `1px solid ${C.line}`, borderRadius: 5, overflow: 'hidden' }}><div style={{ width: `${Math.round(snap.progress * 100)}%`, height: '100%', background: C.accent }} /></div>
        <div className="row small" style={{ justifyContent: 'space-between', color: C.sub }}><span>{t('baro.dbs.passed', { d: dur(snap.elapsed_s) })}</span><span>{snap.eta_s != null ? t('baro.dbs.left', { d: dur(snap.eta_s) }) : ''}</span></div>
        {steps.map((s) => <div key={s.k} className="row small" data-testid="dbs-step" data-step={s.k} data-state={s.state} style={{ gap: 10, color: s.state === 'pending' ? C.sub : undefined, fontWeight: s.state === 'running' ? 700 : 400 }}>
          <span style={{ width: 14, color: s.state === 'done' ? 'var(--status-ok, #4ade80)' : C.accent }}>{s.state === 'done' ? '✓' : s.state === 'running' ? '▸' : '·'}</span>
          <span>{t(`baro.dbs.step.${s.k}`)}{s.state === 'running' && s.total ? ` — ${(s.n ?? 0).toLocaleString()} / ${s.total.toLocaleString()}` : ''}</span></div>)}
        {snap.status === 'queued' && <div className="small" data-testid="queue" style={{ color: 'var(--status-warn)' }}>{t('baro.dbs.queue', { n: snap.queue_position ?? '?' })}</div>}
        {cut != null && <div className="small" data-testid="load-cut" style={{ color: 'var(--status-warn)' }}>{t('baro.dbs.cut', { s: Math.floor((Date.now() - cut) / 1000) })}</div>}
        {noStop && <div className="small" data-testid="not-cancellable" style={{ color: 'var(--status-warn)' }}>{t('baro.dbs.noStopLine')}</div>}
        {stopping && <div className="small row" data-testid="cancelling" style={{ color: 'var(--status-warn)', gap: 8, alignItems: 'center' }}>
          {snap.cancel ? t('baro.dbs.stoppingLine', { s: Math.floor(stopAge), what: snap.cancel.waiting_for ?? t('baro.dbs.pvStopping') })
            : unanswered ? <>{t('baro.dbs.noAnswer', { s: Math.floor(stopAge) })}<button type="button" className="core-btn t-body" data-testid="cancel-resend" onClick={() => sendStop(job.id)}>{t('baro.dbs.resend')}</button></>
            : t('baro.dbs.stopSending', { s: Math.floor(stopAge) })}</div>}
        <div className="small" style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 12px', color: C.sub }}>{t('baro.dbs.closeNote')}</div>
      </div>
      <details data-testid="dbs-detail" className="small" style={{ padding: '0 20px 10px' }}><summary style={{ cursor: 'pointer', color: C.sub }}>{t('baro.dbs.detail')}</summary>{/* (대조표 규칙 2: the old load window's own, in its form) */}
        <div style={{ color: C.sub, margin: '4px 0' }}>{t('baro.dbs.jobId', { id: job.id })}</div>
        <div data-testid="dbs-inner" style={{ color: C.sub, margin: '4px 0' }}>{snap.stages.map((x) => `${x.state === 'done' ? '✓' : x.state === 'running' ? '▸' : '·'} ${x.title}`).join(' · ')}</div>
        {snap.wait && <WaitPanel w={snap.wait} />}
        {snap.source === 'db' && snap.status === 'running' && <WaitChoices snap={snap} jobId={job.id} />}
        {snap.log_count > 500 && <div style={{ color: C.sub }} data-testid="log-cut">{t('baro.dbs.logCut', { n: (snap.log_count - 500).toLocaleString() })}</div>}<div data-testid="dbs-log" style={{ maxHeight: 160, overflow: 'auto', fontFamily: 'monospace', marginTop: 6 }}>{logs.slice(-500).map((l, k) => <div key={k}>{l.t.toFixed(1)}s {l.level} {l.msg}</div>)}</div>
      </details>
      <div className="row" style={{ borderTop: `1px solid ${C.line}`, padding: '14px 20px', justifyContent: 'space-between' }}>
        <button type="button" className="core-btn t-body" data-testid="dbs-bg" onClick={close}>{t('baro.dbs.bg')}</button>
        {snap.source === 'db' && snap.status === 'running' && <span style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>{snap.pause /* (F21 — the old load window's, at any time: the page being read ends, then it waits) */
          ? <button type="button" className="core-btn t-body on" data-testid="dbs-resume" onClick={() => void api.loadResume(job.id).catch(() => {})}>{t('baro.dbs.resume')}</button>
          : <button type="button" className="core-btn t-body" data-testid="dbs-pause" title={t('baro.dbs.pauseTip')} onClick={() => void api.loadPause(job.id).catch(() => {})}>{t('baro.dbs.pause')}</button>}</span>}
        {(snap.status === 'cancelling' && (snap.cancel?.elapsed_s ?? 0) > 30) || (unanswered && stopAge >= 30) /* (재대조 F34: also when the server never answered) */
          ? <button type="button" className="core-btn t-body" data-testid="dbs-abandon" title={t('baro.dbs.abandonTip')} onClick={() => void api.abandonLoad(job.id).catch(() => {}).finally(close)}>{t('baro.dbs.abandon')}</button>
          : <button type="button" className="core-btn t-body" data-testid="dbs-stop" disabled={stopping || noStop} title={noStop ? t('baro.dbs.noStop') : undefined} onClick={() => sendStop(job.id)}>{stopping ? t('baro.dbs.stopping') : t('baro.dbs.stop')}</button>}
      </div>
    </div>);
  const ds = sm?.datasets?.[0];
  return (
    <div data-testid="dbs-done" data-status={snap.status} style={{ minWidth: 'min(460px, 88cqw)' }}>
      {head(done ? t('baro.dbs.done', { d: dur(snap.elapsed_s) }) : snap.status === 'cancelled' ? t('baro.dbs.cancelled') : t('baro.dbs.failed'), done && ds ? t('baro.dbs.into', { name: ds.name }) : snap.error ?? '')}
      {done && sm && <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 8, borderTop: `1px solid ${C.line}` }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          <Box k={t('baro.dbs.newBars')} v={(sm.merge?.new ?? sm.n_valid_bars).toLocaleString()} /><Box k={t('baro.dbs.dsBars')} v={ds ? ds.n_bars.toLocaleString() : '—'} /><Box k={t('baro.dbs.equipsBox')} v={String(new Set((sm.equip_products ?? []).map((x) => x.equip_id)).size)} />
        </div>
        <Row k={t('baro.dbs.already')} v={sm.n_already_loaded.toLocaleString()} /><Row k={t('baro.dbs.dup')} v={sm.n_duplicates.toLocaleString()} />
        <Row k={t('baro.dbs.mismatch')} v={sm.n_layer_mismatch.toLocaleString()} />
        <div className="small" style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 12px', color: C.sub }}>{t('baro.dbs.doneNote')}</div>
      </div>}
      {sm && <details data-testid="dbs-detail" className="small" style={{ padding: '0 20px 10px' }}><summary style={{ cursor: 'pointer', color: C.sub }}>{t('baro.dbs.detail')}</summary>
        <div style={{ color: C.sub, margin: '4px 0' }}>{t('baro.dbs.jobId', { id: job.id })}{waitText(sm.waits) ? ` · ${waitText(sm.waits)}` : ''}</div>{/* (§9-2 F5 · F27) */}
        <Summary jobId={job.id} s={sm} onRoll={() => close()} onTimeline={() => close()} toRoll={false} noGo /></details>}
      <div className="row" style={{ borderTop: `1px solid ${C.line}`, padding: '14px 20px', justifyContent: 'space-between' }}>
        <button type="button" className="core-btn t-body" data-testid="dbs-again" onClick={again}>{t('baro.dbs.again')}</button>
        {done && ds && hasGo() ? <button type="button" className="core-btn t-body on" data-testid="dbs-open" onClick={() => { goRoot(ds.id); close(); }}>{t('baro.dbs.openDs')}</button>
          : <button type="button" className="core-btn t-body on" data-testid="dbs-close" onClick={close}>{t('baro.dbs.closeDone')}</button>}
      </div>
    </div>);
}


/** U-204 차례 4: the progress of a load-shaped job started elsewhere (받은 행부터 다시 만들기 — from the 데이터 세트 창) — the same
 *  steps · bar · stop as a load; [다시] goes back to the data sets. */
export function LoadProgressPanel({ again }: { again: () => void }) {
  const close = () => { document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click(); };
  return (
    <div className="baro-old baro-modal" data-own-head="" data-testid="loadp">
      <DbProgress close={close} again={again} head={(title, sub) => (
        <div className="row" style={{ padding: '14px 20px', gap: 12, alignItems: 'center' }}><b style={{ fontSize: 18 }}>{title}</b><span className="small" style={{ color: C.sub }}>{sub}</span></div>)} />
    </div>);
}
