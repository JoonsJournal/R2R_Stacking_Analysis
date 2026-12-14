// 6단계 결론 — first light: the bar's one-line conclusion (the server's rule table — GET /bars/u/{uid}/conclusion) in a 2판
// window — one bar of the group at a time, every fragment shown (rc8's strip showed three). A fragment's link:
// a layer → the group's selection (the layer NUMBER — the group speaks numbers; the windows that take places convert at their
// edge — barShared.useBarHost) · the others (a segment · a panel · the roll · the equipment) wait for their windows.
// U-140 (PRECHECK_6 §4 ① (나)): the sentences stay the server's; the rules that judge by the engine's own usual or class
// (R0 · R3 · R4 · R8's ratio) are marked "엔진 기준" and the window says so — changed at step 7 with the field's k.
import { shownLayer } from '../lib/layerName';
import { useEffect, useMemo, useRef, useState } from 'react';
import { plateOn } from '../lib/cardPlate';
import { ConclOnePage, type RollBar } from './conclOnePage';
import type { BarContext, BarResults } from '../api';
import { MemoryRouter } from 'react-router-dom';
import { api, type ConclusionFragment } from '../api';
import { useAsync } from '../hooks';
import { Lshort } from '../lib/labels';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import { keyOf } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext, useBarUI } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import type { Selection } from '../lib/link';
import { useUI } from '../store';
import { ChainPanel } from '../views/bar/ChainPanel';
import { useBarDetail, useBarHost, useBarMenu } from './barShared';
import { u140Line } from './barIndexBody';
import './oldParts.css';

/** (a 2판 window — rc8's part draws as hosted) */
const HOSTED: WinOptHost = { get: () => undefined, set: () => {} };

type Concl = { fragments: ConclusionFragment[]; text: string };

/** The rules whose words rest on the engine's own criteria (U-140 · S6_U140_쓰는곳.md — the line-by-line table). */
const ENGINE_RULES = new Set(['R0', 'R3', 'R4']);
const byEngine = (f: ConclusionFragment) => ENGINE_RULES.has(f.rule) || (f.rule === 'R8' && /배$/.test(f.text));

export function BarConclBody({ resolved, win, view, open, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층` }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const q = useMemo<Question | null>(() => (uid && dataset ? { what: 'barconcl', root: dataset, target } : null), [uid, dataset, target]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Concl | null;
  // (U-140 · 검토 S7-41b §2-2: the field criteria first — the bar's largest one or two kinds against its equipment x model's usual)
  const qn = useMemo<Question | null>(() => (uid && dataset ? { what: 'barnorm', root: dataset, target } : null), [uid, dataset, target]);
  const rn = useResult(`${win}:u140`, qn, 'sum');
  const nm = (rn.cell?.data ?? null) as { clean?: boolean; why?: string | null; k?: number; k_mad?: number; labels?: { key: string; words: string; z_mad: number }[] } | null;
  const sel = (view.get('sel') as Selection | undefined) ?? null;
  // (6단계 설명 사슬 — S6_설명사슬_설계: the chain under the conclusion explains the fragment pressed — the group's, live)
  const { detail } = useBarDetail(resolved, `${win}:bar`);
  const { host } = useBarHost(view, uid, detail, win, dataset);
  const kindOf = (f: ConclusionFragment): 'layer' | 'segment' | 'index' | null =>
    f.link?.layer != null && !f.link.view ? 'layer' : f.link?.segment ? 'segment' : f.rule !== 'R5' && f.link?.metric ? 'index' : null;
  const go = (f: ConclusionFragment) => {
    const k = kindOf(f); if (!k || !uid || !host.set) return;
    if (k === 'layer') {
      const was = sel ?? ({ roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 } satisfies Selection);
      view.set('sel', { ...was, uid, layer: f.link!.layer!, span: null, from: win, at: Date.now(), n: (was.n ?? 0) + 1 } satisfies Selection);
      host.set({ explain: { of: f.rule === 'R1' ? 'grade' : 'event', layer: f.link!.layer! }, selSeg: null, storyIndex: null });
    } else if (k === 'segment') {
      const [metric, rng] = f.link!.segment!.split(':'); const [k0, k1] = rng.split('-').map(Number); const u = useUI.getState();
      host.set({ selSeg: { metric, k0, k1, prev: { sectionMode: u.sectionMode, layerRange: u.layerRange } } as never, explain: null, storyIndex: null });
    } else host.set({ storyIndex: f.link!.metric!, explain: null, selSeg: null });
  };
  // (another bar: its segment and its explained event belong to the bar before — let go, as rc8's Bar screen (BarView T3) ·
  //  ③ then, nothing chosen (no index story open): this bar's first grade change, if it has one — review S6-8 §4)
  const firstDone = useRef<string | null>(null);
  useEffect(() => {
    if (!d || !uid || !host.get || !host.set || firstDone.current === uid) return;
    const before = firstDone.current; firstDone.current = uid;
    if (before && (host.get('explain') || host.get('selSeg'))) host.set({ explain: null, selSeg: null });
    if (host.get('storyIndex') || (!before && (host.get('explain') || host.get('selSeg')))) return;
    const r1 = d.fragments.find((f) => f.rule === 'R1' && f.link?.layer != null); if (r1) go(r1);
  }, [d, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const anyEngine = !!d?.fragments.some(byEngine);
  // (rc8 S8-2a 판 11: the conclusion as one page — behind '결론 한 장' (off at first) · the answers it reads asked only while it shows)
  const [g11Old, setG11Old] = useState(false);
  const g11 = plateOn('concl') && !g11Old;
  const qRes = useMemo<Question | null>(() => (g11 && uid && dataset ? { what: 'barresults', root: dataset, target } : null), [g11, uid, dataset, target]);
  const rRes = useResult(`${win}:g11r`, qRes, 'sum');
  const res = (rRes.cell?.state === 'ready' || rRes.cell?.state === 'stale' ? rRes.cell.data : null) as BarResults | null;
  const qCtx = useMemo<Question | null>(() => (g11 && uid && dataset ? { what: 'barctx', root: dataset, target } : null), [g11, uid, dataset, target]);
  const rCtx = useResult(`${win}:g11c`, qCtx, 'sum');
  const ctx = (rCtx.cell?.state === 'ready' || rCtx.cell?.state === 'stale' ? rCtx.cell.data : null) as BarContext | null;
  const ck = res?.context_keys;
  const rollTarget = ck && dataset ? `ok|whole|${keyOf({ root: dataset, kind: 'roll', id: `${ck.equip_id}|${ck.product}|${ck.roll_id}` })}[]` : '';
  const qRoll = useMemo<Question | null>(() => (g11 && rollTarget && dataset ? { what: 'eqbarres', root: dataset, target: rollTarget } : null), [g11, rollTarget, dataset]);
  const rRoll = useResult(`${win}:g11b`, qRoll, 'sum');
  const rb = (rRoll.cell?.state === 'ready' || rRoll.cell?.state === 'stale' ? rRoll.cell.data : null) as { cols: string[]; bars: Record<string, unknown[]> } | null;
  const rollBars: RollBar[] | null = rb ? Object.entries(rb.bars).map(([u, row]) => ({ uid: u, label: String(row[0]), grade: row[2] == null ? null : String(row[2]) })) : null;
  return (
    <div className="baro-concl-body baro-old" data-testid="barconcl-body" {...barMenu} data-uid={uid ?? undefined} data-ds={dataset ?? undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {nm && ( /* (U-140: one line, the field's criteria — the engine's sentences below keep their '엔진 기준' tag) */
        <div className="t-body" data-testid="barconcl-u140" data-n={nm.labels?.length ?? 0} style={{ fontWeight: 600, marginBottom: 6 }}>
          {u140Line(nm)}
        </div>)}
      {d && uid && g11 && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <ConclOnePage uid={uid} res={res} ctx={ctx} rollBars={rollBars} fragments={d.fragments} dummy={detail?.dummy ?? 0} engineN={d.fragments.filter(byEngine).length} onOld={() => setG11Old(true)}
              onLayer={() => { const r1 = d.fragments.find((f) => f.rule === 'R1' && f.link?.layer != null); if (r1) go(r1); }}
              chain={detail ? <ChainHere detail={detail} fragments={d.fragments} onCam={() => open?.('fpchart')} /> : null} />
          </MemoryRouter>
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      {d && !g11 && (
        <>
          <ul className="t-body" data-testid="barconcl-list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {d.fragments.map((f, i) => {
              const kind = kindOf(f), layer = kind === 'layer', eng = byEngine(f);
              return (
                <li key={i} data-rule={f.rule} data-engine={eng ? '1' : undefined} style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <button type="button" className={`concl-frag${f.tone ? ` ${f.tone}` : ''}`} data-testid="barconcl-frag" data-layer={layer ? f.link!.layer : undefined} data-kind={kind ?? undefined}
                    disabled={!kind} title={[f.why, kind === 'layer' ? t('baro.bc.layerTip') : kind ? t('baro.bc.chainTip') : f.link ? t('baro.bc.later') : null].filter(Boolean).join(' — ') || undefined}
                    onClick={() => go(f)}>{f.text}</button>
                  {eng && ( // (review S6-4 §3: the group-relative usual — equipment x model · MADs — is the shape-index window's: its way there)
                    <button type="button" className="t-tick" data-testid="barconcl-engine" title={`${t('baro.bc.engine')}\n${t('baro.bc.toIndex')}`} disabled={!open}
                      onClick={() => open?.('barindex')} style={{ color: 'var(--text-3)', background: 'none', border: 'none', padding: 0, cursor: open ? 'pointer' : 'default', textDecoration: open ? 'underline dotted' : 'none' }}>
                      {t('baro.bc.engineTag')}</button>)}
                </li>
              );
            })}
          </ul>
          {uid && <LevelLine uid={uid} dataset={dataset ?? null} />}
          {anyEngine && <div className="t-label" data-testid="barconcl-note" style={{ marginTop: 8, color: 'var(--text-2)' }}>{t('baro.bc.engine')}</div>}
        </>
      )}
      {d && detail && !g11 && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{/* (rc8's LoadState navigates) */}
            <ChainHere detail={detail} fragments={d.fragments} onCam={() => open?.('fpchart')} />
          </MemoryRouter>
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}

/** The chain under the conclusion (rc8's ChainPanel) · nothing chosen: one line how · an index from an engine-criteria fragment:
 *  '엔진 기준' in its head too (review S6-7 §5 — U-140 (나)). */
function ChainHere({ detail, fragments, onCam }: { detail: NonNullable<ReturnType<typeof useBarDetail>['detail']>; fragments: ConclusionFragment[]; onCam: () => void }) {
  const explain = useBarUI('explain'), seg = useBarUI('selSeg'), card = useBarUI('storyIndex');
  const eng = !!card && fragments.some((f) => byEngine(f) && f.link?.metric === card);
  if (!explain && !seg && !card) return <div className="t-label" data-testid="barconcl-chain-pick" style={{ marginTop: 10, color: 'var(--text-2)' }}>{t('baro.bc.chainPick')}</div>;
  return (
    <div style={{ marginTop: 10 }} data-testid="barconcl-chain">
      <ChainPanel detail={detail} onCam={onCam}
        head={eng ? <span className="t-tick" data-testid="barconcl-chain-engine" title={t('baro.bc.engine')} style={{ marginLeft: 6, color: 'var(--text-3)' }}>{t('baro.bc.engineTag')}</span> : undefined} />
    </div>
  );
}

/** 7-나 걸음 3 (R2): the factors with a level chip — at the end of the conclusion (equipment-wide · this roll · this bar — a mark). */
const nameOf = (k: string) => { const a = Lshort(k); return a !== k ? a : Lshort(k.replace(/^f_/, '')); }; // (the bar table's keys carry 'f_')

function LevelLine({ uid, dataset }: { uid: string; dataset: string | null }) {
  const [lv] = useAsync(() => api.factorLevels(uid, dataset).catch(() => null), [uid, dataset]);
  const marked = (lv?.factors ?? []).filter((f) => f.chip);
  if (!marked.length) return null;
  return (
    <div className="t-label" data-testid="barconcl-levels" data-n={marked.length} style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      <span>{t('baro.bc.levels')}</span>
      {marked.map((f) => <span key={f.key} className="chip" data-testid="barconcl-level" data-key={f.key} data-chip={f.chip!}
        title={t('baro.bc.levelTip', { bar: f.bar, roll: f.roll ?? '—', eqm: f.eqm ?? '—', n: f.n_eqm })}>{f.name ?? nameOf(f.key)} — {t(`baro.bc.level.${f.chip}`)}</span>)}
    </div>);
}
