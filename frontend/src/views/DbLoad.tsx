// ① DB load (main way in): site + connection status → equipments · models · period · boundary →
// [조회 미리보기] → [로드]. Passwords never pass through the screen (config/secrets.yaml on the server).
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, type CacheStatus, type Catalog, type DatasetInfo, type DbFilter, type DbPreview, type MergeCheck, type PreviewJob, type Site, type SiteStatus, useDatasetId } from '../api';
import { LoadState } from '../components/LoadState';
import { ConfirmDialog } from '../components/Notice';
import { useAsync } from '../hooks';
import { knownSite } from '../lib/sites';
import { store, stored } from '../lib/nav';
import { readForm, saveForm } from '../lib/dbForm';
import { lagMinutes, nextHour, parseInput, preset, PRESETS, type PresetKind } from '../lib/period';
import { useUI } from '../store';

const fmtSlice = (k: string | null) => (k ? `${k.slice(4, 6)}-${k.slice(6, 8)} ${k.slice(9, 11)}:${k.slice(11, 13)}` : '–');
const mb = (n: number) => `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB`;
const span = (p: string[] | null | undefined) => (p ? `${p[0].slice(0, 10)} ~ ${p[1].slice(0, 10)}` : '기간 없음');
const dsLabel = (d: DatasetInfo) => `${d.name}${d.source === 'db' ? ` · 사이트 ${d.site}` : ' · 파일'}`;

// (review S5-12 §2 · S5-7a ②: the connection line says the site's name and the state only — ● · ms · SQL Server and its
// version; never the server's address · port · database · table, nor its own name, in the line, its tooltip or an error —
// an error: "연결 실패 — <site> · <its class>", the server's safe class, not its sentence)
function StatusChip({ st, busy, site }: { st: SiteStatus | null; busy: boolean; site: string }) {
  if (busy || !st) return <span className="chip" data-testid="db-status">● 확인 중…</span>;
  return st.ok ? (
    <span className="chip ok" data-testid="db-status" title={`확인 ${st.checked_at.replace('T', ' ')}${st.last_ok ? ` · 마지막 성공 ${st.last_ok.replace('T', ' ')}` : ''}`}>{/* (U-198 ②: no server make · version · driver words) */}
      <span style={{ color: 'var(--st-ok)' }}>●</span> 연결됨 · {st.latency_ms} ms
    </span>
  ) : (
    <span className="chip warn" data-testid="db-status" title={`연결 실패 — ${site} · ${st.error_info?.category ?? '까닭 모름'}${st.error_info?.code != null ? ` · 오류 번호 ${st.error_info.code}` : ''}${st.last_ok ? ` · 마지막 성공 ${st.last_ok.replace('T', ' ')}` : ''} — 자세한 것은 서버의 기록`}>
      <span style={{ color: 'var(--st-warning)' }}>●</span> 연결 실패 — {site} · {st.error_info?.category ?? '까닭 모름'}{st.last_ok ? ` · 마지막 성공 ${st.last_ok.replace('T', ' ')}` : ''}
    </span>
  );
}

/** `fixedSite` (8단계 §2-1 걸음 2 · 3): the 2판 DB connection modal chose the site in its first step — this screen takes it as
 *  given (no site picker here) and is the range · preview · load of that site. */
/** The DB load's state and doings (8단계 §2-1 · S7-173a: one behaviour, two looks — the old ① screen below and the 2판 modal's
 *  steps 2 · 3 in the 시안's shape) — `fixedSite`: the site picked in the modal's first step. */
export function useDbLoad(fixedSite?: string) {
  const current = useDatasetId();
  const set = useUI((s) => s.set);
  const version = useUI((s) => s.dsVersion);
  const [sitesRes, sitesErr, , sitesRetry] = useAsync(() => api.sites(), []);
  const [siteId, setSiteId] = useState<string | null>(null);
  const site: Site | undefined = sitesRes?.sites.find((s) => s.id === siteId);
  useEffect(() => { if (sitesRes && !siteId) setSiteId(fixedSite && sitesRes.sites.some((x) => x.id === fixedSite) ? fixedSite : knownSite(sitesRes)); }, [sitesRes, siteId, fixedSite]); // only a configured site
  const [st, setSt] = useState<SiteStatus | null>(null);
  const [stBusy, setStBusy] = useState(false);
  const siteNow = useRef<string | null>(null); // an answer for a site no longer chosen is dropped
  siteNow.current = siteId;
  const check = async (refresh: boolean) => {
    if (!siteId) return;
    const mine = siteId;
    setStBusy(true);
    let r: SiteStatus;
    try { r = await api.siteStatus(mine, refresh); } catch (e) {
      r = { ok: false, error: e instanceof Error ? e.message : String(e), checked_at: '', cached: false, latency_ms: null };
    }
    if (siteNow.current !== mine) return;
    setSt(r); setStBusy(false);
  };
  useEffect(() => { if (siteId) { store('db.site', siteId); set({ dbSite: siteId }); setSt(null); check(false); } }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [catHour, catErr, , catRetry] = useAsync(() => (siteId && st?.ok ? api.catalog(siteId) : Promise.resolve(null)), [siteId, st?.ok]);
  const [catWide, setCatWide] = useState<Catalog | null>(null);
  const [wide, setWide] = useState<{ busy: boolean; elapsed: number; err: string | null }>({ busy: false, elapsed: 0, err: null });
  useEffect(() => { setCatWide(null); }, [siteId]);
  const cat = catWide ?? catHour;
  const widen = async () => {  // "최근 1일로 넓히기": a background job (a day-long list takes 15–35 s at 부산)
    if (!siteId) return;
    setWide({ busy: true, elapsed: 0, err: null });
    try {
      const { job_id } = await api.catalogWide(siteId, 1);
      for (;;) {
        const s = await api.catalogJob(job_id);
        setWide({ busy: s.status === 'running', elapsed: s.elapsed_s, err: s.error_info?.detail ?? null });
        if (s.status !== 'running') { if (s.result) setCatWide(s.result); break; }
        await new Promise((r) => setTimeout(r, 500));
      }
    } catch (e) { setWide({ busy: false, elapsed: 0, err: e instanceof Error ? e.message : String(e) }); }
  };
  const [typedEquips, setTypedEquips] = useState('');

  const [equips, setEquips] = useState<string[]>([]);
  const [modelText, setModelText] = useState('');
  const models = useMemo(() => modelText.split(',').map((m) => m.trim()).filter(Boolean), [modelText]);
  const tz = site?.tz ?? 'Asia/Seoul';
  const [from, setFrom] = useState(() => preset('today', 'Asia/Seoul')[0]);
  const [to, setTo] = useState(() => preset('today', 'Asia/Seoul')[1]);
  const fromIso = parseInput(from);
  const toIso = parseInput(to, true);
  const periodErr = !fromIso ? '시작 시각을 YYYY-MM-DD HH:MM:SS (24시간) 로' : !toIso ? '끝 시각을 YYYY-MM-DD HH:MM:SS (24시간) 로'
    : toIso < fromIso ? '끝 시각이 시작보다 앞입니다' : null;
  // default = 시각으로 자르기 (2026-11-06: rolls run for days, roll complete is an advanced option on trial)
  // kept with the rest of the form of this site (lib/dbForm, the one place — #16)
  const [boundary, setBoundary] = useState<DbFilter['boundary']>('time');
  const [cutTo, setCutTo] = useState<string | null>(null); // [다음 1시간 →] cut the end at now − lagMinutes()
  const allEquips = useMemo(() => [...new Set([...equips, ...typedEquips.split(',').map((x) => x.trim()).filter(Boolean)])],
    [equips, typedEquips]);
  const filter: DbFilter = { from: fromIso ?? '', to: toIso ?? '', equips: allEquips, models, boundary };
  const [pv, setPv] = useState<DbPreview | null>(null);
  const [pvErr, setPvErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ field: string; text: string } | null>(null);
  const seq = useRef(0); // a newer preview (preset clicked again) wins over an older answer
  const [busy, setBusy] = useState<'preview' | 'load' | null>(null);
  const [pj, setPj] = useState<PreviewJob | null>(null); // the running preview job (stages, progress, cancel)
  const equipsKey = allEquips.join('|');
  useEffect(() => { setPv(null); }, [siteId, from, to, equipsKey, modelText, boundary]);
  // another site: the previous site's error and running preview do not belong here
  useEffect(() => {
    seq.current++;
    setPj((p) => { if (p?.status === 'running') api.previewCancel(p.job_id).catch(() => {}); return null; });
    setPvErr(null); setFieldErr(null); setBusy(null); set({ previewSnap: null });
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [datasets] = useAsync(() => api.datasets(), [version]);
  // add-to target: 'new' or a dataset id; default = the dataset this site's last load went into
  const [target, setTarget] = useState<string>('new');
  // the form of this site as it was left (this browser); saved first so a site switch never writes the
  // previous site's values under the new name, then restored
  const restored = useRef<string | null>(null);
  const targetFromForm = useRef<string | null>(null);
  const [fromMemo, setFromMemo] = useState(false);
  useEffect(() => {
    if (!siteId || restored.current !== siteId) return;
    saveForm(siteId, { from, to, equips, typed: typedEquips, models: modelText, boundary, target });
  }, [siteId, from, to, equipsKey, typedEquips, modelText, boundary, target]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!site) return;
    const f = readForm(site.id);
    if (f) {
      setFrom(f.from); setTo(f.to); setEquips(f.equips ?? []); setTypedEquips(f.typed ?? ''); setModelText(f.models ?? '');
      setBoundary(f.boundary ?? 'time');
    } else {
      const [a, b] = preset('today', site.tz);
      setFrom(a); setTo(b); setBoundary('time');
    }
    setFromMemo(!!f);
    targetFromForm.current = f?.target ?? null;
    restored.current = site.id;
  }, [site?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // (re)applied when the site changes (the kept target) and after every load (the dataset it went into)
  useEffect(() => {
    if (!datasets || !siteId) return;
    const want = targetFromForm.current;
    targetFromForm.current = null;
    const has = (id: string | null) => !!id && datasets.some((d) => d.id === id);
    const last = stored(`db.last.${siteId}`);
    const t = want === 'new' ? 'new' : has(want) ? want! : has(last) ? last! : 'new';
    setTarget(t);
    targetAuto.current = t !== 'new'; // (F11 (라): carried over, not chosen now)
  }, [siteId, datasets]);
  // FEEDBACK_1127 F11 (라): a target carried over (the last load's · the kept form's) that the preview finds too big to add
  // to becomes a new data set — adding stays a choice made here (rc2's field load added to 3.46 GB without being asked)
  const targetAuto = useRef(false);
  const tgt = target === 'new' ? null : datasets?.find((d) => d.id === target) ?? null;
  useEffect(() => { setPv(null); }, [target]); // E6: the plan's "이미 있음" is for that target — preview again
  useEffect(() => {
    if (!pv?.memory?.add_warn || !targetAuto.current || target === 'new') return;
    const was = datasets?.find((d) => d.id === target)?.name ?? target;
    targetAuto.current = false;
    setTarget('new');
    useUI.getState().notify(`'${was}' 에 더하면 메모리가 모자랄 수 있어 새 데이터셋으로 받게 바꿨습니다 — 더하려면 데이터셋을 다시 고르세요`);
  }, [pv]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mc, setMc] = useState<MergeCheck | null>(null);
  useEffect(() => { setMc(null); }, [siteId, target, from, to, equipsKey, modelText, boundary, version]);
  const [ask, setAsk] = useState<{ title: string; body: string; confirm: string }[]>([]);
  // the server's DB row cache of this site (10-min slices): size, span, [캐시 비우기]
  const [cst, setCst] = useState<CacheStatus | null>(null);
  const [askClear, setAskClear] = useState(false);
  useEffect(() => {
    setCst(null);
    if (siteId) api.cacheStatus(siteId).then(setCst).catch(() => setCst(null));
  }, [siteId, version]);
  const clearCache = async () => {
    setAskClear(false);
    if (!siteId) return;
    try { setCst(await api.cacheClear(siteId)); setPv(null); } catch (e) { setPvErr(e instanceof Error ? e.message : String(e)); }
  };
  const [name, setName] = useState('');
  // E5b 범위 나누기 from the load window: the conditions come into this form (the user starts the load)
  const formFill = useUI((s) => s.formFill);
  useEffect(() => { // (applied after the site's own form came back — else that restore overwrote it: 재대조 F25 · the 2판 step 2 mounts fresh)
    if (!formFill || !site || restored.current !== site.id) return;
    setFrom(formFill.from.replace('T', ' ')); setTo(formFill.to.replace('T', ' '));
    setEquips(formFill.equips); setTypedEquips(''); setModelText(formFill.models.join(', ')); setBoundary(formFill.boundary);
    set({ formFill: null });
  }, [formFill, site?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const mergeCheck = async (): Promise<MergeCheck | null> => {
    if (!siteId || !tgt) return null;
    const r = await api.mergeCheck(siteId, { ...filter, dataset: tgt.id });
    setMc(r);
    return r;
  };
  const showErr = (e: unknown) => {
    if (e instanceof ApiError && e.info?.kind === 'input' && e.info.field) setFieldErr({ field: e.info.field, text: e.detail });
    else setPvErr(e instanceof Error ? e.message : String(e));
  };
  const doPreview = async (f: DbFilter = filter) => {
    if (!siteId || periodErr && f === filter) return;
    const my = ++seq.current;
    if (pj?.status === 'running') api.previewCancel(pj.job_id).catch(() => {});
    setBusy('preview'); setPvErr(null); setFieldErr(null); setPv(null);
    try {
      mergeCheck().catch(() => {});
      const { job_id } = await api.previewStart(siteId, { ...f, dataset: tgt?.id ?? null });
      for (let miss = 0; ;) {
        // (S7-31a: a status that does not come back is asked again — rc3's loop ended on the first failure and the
        //  preview's 취소 중… stayed; said while it lasts, never counted as a DB wait)
        let s: Awaited<ReturnType<typeof api.previewStatus>>;
        try { s = await api.previewStatus(job_id); } catch (e) {
          if (my !== seq.current) return;
          if ((e as { status?: number }).status === 404 || ++miss > 120) throw e; // (the job is gone · 2 minutes unheard)
          setPvCut(true); await new Promise((r) => setTimeout(r, 1000)); continue;
        }
        miss = 0; setPvCut(false);
        if (my !== seq.current) return;
        setPj(s);
        set({ previewSnap: s });
        if (s.result) setPv(s.result); // usable after 예상 시간 계산; the exact roll count follows
        if (s.status !== 'running' && s.status !== 'cancelling') {
          if (s.status === 'failed' && s.error_info) setPvErr(`${s.error_info.detail} (요청 ID ${s.error_info.request_id})`);
          break;
        }
        await new Promise((r) => setTimeout(r, s.status === 'cancelling' ? 100 : 250));
      }
    } catch (e) { if (my === seq.current) showErr(e); } finally { if (my === seq.current) setBusy(null); }
  };
  // E4: "취소 중…" at once (button locked); the poll above goes on until the server says 취소됨 (≤ 3 s)
  const [pvCut, setPvCut] = useState(false); // (S7-31a: the preview's status did not come back — asked again)
  const cancelPreview = () => {
    if (!pj) return;
    setPj({ ...pj, status: 'cancelling', cancel: undefined }); // (S7-31a ③: the server's words come with its status — none made up here)
    api.previewCancel(pj.job_id).catch(() => {});
  };
  // [다음 1시간 →]: start = this end + 1 s, end = start + 1 h − 1 s, cut at now − lagMinutes() (still being written)
  const next = parseInput(to, true) ? nextHour(to, tz) : null;
  const nextHourGo = () => {
    if (!next) return;
    setFrom(next.from); setTo(next.to); setCutTo(next.cut ? next.to : null);
    doPreview({ ...filter, from: parseInput(next.from)!, to: parseInput(next.to, true)! });
  };
  const applyPreset = (k: PresetKind) => {  // fills the boxes and starts the preview
    const [a, b] = preset(k, tz);
    setFrom(a); setTo(b);
    doPreview({ ...filter, from: parseInput(a)!, to: parseInput(b, true)! });
  };
  // a merge into this dataset just finished → the preview chip shows the new bar count
  useEffect(() => { if (version && pv && st?.ok) doPreview(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    if (!siteId) return;
    setBusy('load'); setPvErr(null);
    try {
      const r = await api.loadDb(siteId, { ...filter, dataset: tgt?.id ?? null, new_dataset: !tgt, new_dataset_name: tgt ? undefined : name.trim() || undefined,
        plan: pv?.plan_id }); // E6: the preview's 조회 계획 (the server checks it is still the same conditions, ≤ 30 min)
      set({ loadJob: { id: r.job_id, minimized: false } });
    } catch (e) { showErr(e); } finally { setBusy(null); }
  };
  const doLoad = async () => {
    if (!siteId) return;
    let r = mc;
    if (tgt && !r) {
      setBusy('load');
      try { r = await mergeCheck(); } catch (e) { setPvErr(e instanceof Error ? e.message : String(e)); setBusy(null); return; }
      setBusy(null);
    }
    if (r && !r.ok) return; // reasons are on screen
    const q: { title: string; body: string; confirm: string }[] = [];
    if (tgt && pv?.memory?.add_warn) { // (FEEDBACK_1127 F9 (가): adding holds the data set's rows in memory too — asked once more)
      q.push({ title: '메모리가 모자랄 수 있음 — 그래도 추가할까요?', confirm: '그래도 추가',
        body: `더할 데이터셋 ${(pv.memory.add_rows ?? 0).toLocaleString()}행 + 새 ${(pv.memory.new_rows ?? 0).toLocaleString()}행을 함께 메모리에 둡니다 (약 ${mb(pv.memory.est_bytes)}). 새 데이터셋으로 받으면 설비 묶음씩 계산해 덜 씁니다.` });
    }
    if (tgt && tgt.id !== current) {
      q.push({ title: '다른 데이터셋에 추가합니다 — 계속할까요?', confirm: '추가',
        body: `지금 화면의 데이터셋이 아니라 '${tgt.name}' (${span(tgt.period)} · bar ${tgt.n_bars}) 에 추가합니다.` });
    }
    if (q.length) setAsk(q); else start();
  };

  return { current, set, version, sitesRes, sitesErr, sitesRetry, siteId, setSiteId, site, st, setSt, stBusy, setStBusy, siteNow, check, catHour, catErr, catRetry, catWide, setCatWide, wide, setWide, cat, widen, typedEquips, setTypedEquips, equips, setEquips, modelText, setModelText, models, tz, from, setFrom, to, setTo, fromIso, toIso, periodErr, boundary, setBoundary, cutTo, setCutTo, allEquips, filter, pv, setPv, pvErr, setPvErr, fieldErr, setFieldErr, seq, busy, setBusy, pj, setPj, equipsKey, datasets, target, setTarget, restored, targetFromForm, fromMemo, setFromMemo, targetAuto, tgt, mc, setMc, ask, setAsk, cst, setCst, askClear, setAskClear, clearCache, name, setName, formFill, mergeCheck, showErr, doPreview, pvCut, setPvCut, cancelPreview, next, nextHourGo, applyPreset, start, doLoad };
}

export default function DbLoad({ fixedSite }: { fixedSite?: string } = {}) {
  const { current, sitesRes, sitesErr, sitesRetry, siteId, setSiteId, site, st, stBusy, check, catErr, catRetry, catWide, wide, cat, widen, typedEquips, setTypedEquips, equips, setEquips, modelText, setModelText, models, from, setFrom, to, setTo, fromIso, toIso, periodErr, boundary, setBoundary, cutTo, pv, pvErr, fieldErr, setFieldErr, busy, pj, datasets, target, setTarget, fromMemo, targetAuto, tgt, mc, ask, setAsk, cst, askClear, setAskClear, clearCache, name, setName, doPreview, pvCut, cancelPreview, next, nextHourGo, applyPreset, start, doLoad } = useDbLoad(fixedSite);
  if (sitesErr) return <LoadState err={sitesErr} onRetry={sitesRetry} compact />;
  if (!sitesRes) return <LoadState err={null} compact />;
  if (!sitesRes.sites.length) {
    return (
      <div className="small" data-testid="db-no-sites">
        DB 사이트가 아직 정해지지 않았습니다 — 서버 담당자에게 알려 주세요(설치 안내서의 'DB 사이트'). 파일 로드는 아래에서 할 수 있습니다.{/* (U-198 ②: no server folder · file name on the screen) */}
      </div>
    );
  }
  const ready = !!st?.ok && !!siteId;
  return (
    <div className="db-load" data-testid="db-load">
      <div className="row" style={{ gap: 8 }}>
        {!fixedSite && <><label htmlFor="db-site" className="small">사이트</label>
        <select id="db-site" className="select sm" value={siteId ?? ''} onChange={(e) => { setSiteId(e.target.value); setEquips([]); }}>
          {sitesRes.sites.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.tz})</option>)}
        </select></>}
        <StatusChip st={st} busy={stBusy} site={site?.name ?? siteId ?? ''} />
        <button type="button" className="btn sm" onClick={() => check(true)} disabled={stBusy}>연결 테스트</button>
        {site && !site.usable && <span className="small muted" data-testid="db-not-usable">이 사이트는 아직 쓸 수 없음 — 서버 담당자에게</span>}{/* (v0.7.0 H4 · review S5-12 §2: site names only — no address · database · table, in either frame) */}
      </div>

      <div className="db-grid">
        <div>
          <div className="small muted">설비 (여러 개 선택, 비우면 전체)</div>
          {!ready ? <div className="small muted">연결되면 목록이 나옵니다 — 아래에 직접 입력해도 됩니다</div>
            : !cat ? <LoadState err={catErr} onRetry={catRetry} compact />
              : (
                <div className="db-equips" role="group" aria-label="설비">
                  {cat.equipments.map((e) => (
                    <label key={e.equip} className={`small row${e.recent ? '' : ' muted'}`} style={{ gap: 4 }}
                      title={`${e.models.join(', ')} · 마지막 ${e.last?.replace('T', ' ') ?? '-'} · ${e.sources.join(', ')}`}>
                      <input type="checkbox" checked={equips.includes(e.equip)}
                        onChange={(ev) => setEquips(ev.target.checked ? [...equips, e.equip] : equips.filter((x) => x !== e.equip))} /> {e.equip}
                    </label>
                  ))}
                  {!cat.equipments.length && <span className="small muted">최근 1시간 데이터 없음</span>}
                </div>
              )}
          <div className="small muted row" style={{ gap: 6 }} data-testid="catalog-note">
            {catWide ? '최근 1일' : '최근 1시간'}{cat?.until ? ` (마지막 행 ${cat.until.slice(5, 16).replace('T', ' ')} 기준)` : ''}
            {cat ? ` · 저장된 목록 ${cat.n_cached}대 (흐린 것 = 지금 1시간에 없음)` : ''}
            <button type="button" className="btn sm" disabled={!ready || wide.busy} onClick={widen}>
              {wide.busy ? `넓히는 중… ${wide.elapsed.toFixed(0)}s` : '최근 1일로 넓히기'}
            </button>
            {wide.err && <span className="warn-txt">{wide.err}</span>}
          </div>
          <input className="select sm" style={{ width: '100%' }} aria-label="설비 직접 입력" placeholder="설비 직접 입력 (쉼표로 여러 개)"
            value={typedEquips} onChange={(e) => setTypedEquips(e.target.value)} />
        </div>
        <div>
          <label htmlFor="db-models" className="small muted">제품 모델 (부분 일치, 쉼표로 여러 개, 비우면 전체)</label>
          <input id="db-models" className="select sm" style={{ width: '100%' }} value={modelText} placeholder="예: CL05, CL10B" list="db-model-list"
            onChange={(e) => setModelText(e.target.value)} />
          <datalist id="db-model-list">{(cat?.models ?? []).map((m) => <option key={m} value={m} />)}</datalist>
          {cat && models.length > 0 && (
            <div className="small muted">일치: {cat.models.filter((m) => models.some((x) => m.toLowerCase().includes(x.toLowerCase()))).join(', ') || '없음'}</div>
          )}
        </div>
        <div>
          <div className="small muted">기간 (사이트 현지 시각){fromMemo && <span data-testid="form-memo" title="이 브라우저가 이 사이트에서 마지막으로 쓴 기간·설비·제품 모델·경계·추가 대상"> · 지난번 조건</span>}</div>
          <div className="row" style={{ gap: 4 }}>
            <input className={`select sm${!fromIso ? ' bad' : ''}`} style={{ width: 150 }} aria-label="조회 시작" value={from} placeholder="YYYY-MM-DD HH:MM:SS"
              onChange={(e) => setFrom(e.target.value)} />
            ~
            <input className={`select sm${!toIso || fieldErr?.field === 'to' || (fromIso && toIso && toIso < fromIso) ? ' bad' : ''}`} style={{ width: 150 }}
              aria-label="조회 끝" value={to} placeholder="YYYY-MM-DD HH:MM:SS" onChange={(e) => { setTo(e.target.value); setFieldErr(null); }} />
          </div>
          <div className="row" style={{ gap: 4, marginTop: 4 }} role="group" aria-label="기간 프리셋">
            {PRESETS.map(([l, k]) => (
              <button key={k} type="button" className="btn sm" disabled={!ready || busy === 'load'}
                title={k === 'today' ? '오늘 00:00:00 ~ 지금 (사이트 현지)' : k === '1d' ? '어제 00:00:00 ~ 23:59:59'
                  : `${k === '3d' ? 3 : 7}일 전 00:00:00 ~ 어제 23:59:59`} onClick={() => applyPreset(k)}>{l}</button>
            ))}
          </div>
          {(periodErr || fieldErr) && <div className="small warn-txt" data-testid="period-err">{fieldErr?.text ?? periodErr}</div>}
        </div>
        <div>
          <div className="small muted">00:00 경계</div>
          <label className="small row" style={{ gap: 4 }} title="기간 안의 행만. 경계에 걸친 bar 는 다음 기간을 추가하면 이어 붙음">
            <input type="radio" name="db-boundary" checked={boundary === 'time'} onChange={() => setBoundary('time')} /> 시각으로 자르기 (권장)
          </label>
          <details className="small" open={boundary === 'roll_complete' || undefined}>
            <summary>고급 (시험 중 — 롤이 며칠씩 이어져 매우 오래 걸릴 수 있음)</summary>
            <label className="small row" style={{ gap: 4 }} title="기간에 걸친 롤 조각을 앞뒤 최대 3일까지 전부 (롤마다 seek)">
              <input type="radio" name="db-boundary" checked={boundary === 'roll_complete'} onChange={() => setBoundary('roll_complete')} /> 롤 완결 (고급 · 시험 중)
            </label>
          </details>
        </div>
      </div>

      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn" disabled={!ready || busy != null || !!periodErr} onClick={() => doPreview()}>{busy === 'preview' ? '미리보기 중…' : '조회 미리보기'}</button>
        {busy === 'preview' && <button type="button" className="btn sm" data-testid="preview-cancel" disabled={pj?.status === 'cancelling'} onClick={cancelPreview}>취소</button>}
        {pj?.status === 'cancelling' && (
          <span className="small warn-txt" data-testid="preview-cancelling" role="status">
            {pj.cancel ? `취소 중…(경과 ${Math.floor(pj.cancel.elapsed_s ?? 0)}초) — ${pj.cancel.waiting_for ?? '서버가 멈추는 중'}` : '취소 요청 보내는 중…'}
          </span>
        )}
        {busy === 'preview' && pvCut && <span className="small warn-txt" data-testid="preview-cut" role="status">서버와 연결이 끊겼습니다 — 다시 묻는 중</span>}
        {pj?.status === 'cancelled' && (
          <span className="small" data-testid="preview-cancelled">
            미리보기 취소됨{pj.cancel?.cancel_s != null ? ` · 취소에 ${pj.cancel.cancel_s}초` : ''}{pj.cancel?.forced ? ' · DB 쪽 조회가 잠시 더 돌 수 있음(결과는 쓰지 않음)' : ''}
          </span>
        )}
        {pv && (
          <span className="chip" data-testid="db-preview" title={pv.estimate ? `로그인 ${pv.estimate.parts_s.login}s + 집계 ${pv.estimate.parts_s.aggregate}s + 다운로드 ${pv.estimate.parts_s.download}s (${pv.estimate.rows_per_s.toLocaleString()}행/s, ${pv.estimate.rows_per_s_source})${pv.estimate.parts_s.cache ? ` + 캐시 읽기 ${pv.estimate.parts_s.cache}s` : ''} + 계산 ${pv.estimate.parts_s.process ?? 0}s` : undefined}>
            {pv.rows.toLocaleString()}행 · 롤 {pv.n_rolls_exact === false ? '≈' : ''}{pv.n_rolls} · 설비 {pv.n_equips} · {pv.cache ? 'DB ' : ''}약 {mb(pv.est_bytes)}
            {pv.t_min ? ` · ${pv.t_min.slice(0, 16).replace('T', ' ')} ~ ${pv.t_max?.slice(0, 16).replace('T', ' ')}` : ''}
            {pv.estimate ? ` · 예상 약 ${Math.max(1, Math.round(pv.estimate.expected_s))}초` : ''}
          </span>
        )}
        {pv?.memory && (
          <span className={`chip${pv.memory.warn ? ' warn' : ''}`} data-testid="mem-est"
            title={`로드 프로세스가 쓸 메모리의 추정 (행 수 기준, 설비 묶음 단위 계산) · 이 PC ${pv.memory.avail_bytes ? `여유 ${mb(pv.memory.avail_bytes)}` : `전체 ${mb(pv.memory.total_bytes ?? 0)}`} — 여유의 절반을 넘으면 범위를 나누라고 알림`}>
            예상 메모리 약 {mb(pv.memory.est_bytes)}
          </span>
        )}
        {pv?.reuse && (pv.reuse.held_rows > 0 || pv.reuse.cache_rows > 0) && (
          <span className="chip" data-testid="reuse-chip" title="추가 대상 데이터셋에 이미 있는 행과 서버 캐시의 행은 DB 에서 다시 받지 않음">
            이미 있음 {pv.reuse.held_rows.toLocaleString()} · 캐시 {pv.reuse.cache_rows.toLocaleString()} · DB 에서 {pv.reuse.db_rows.toLocaleString()}행,
            {' '}예상 {Math.max(1, Math.round(pv.reuse.expected_s))}초 (전체 {Math.max(1, Math.round(pv.reuse.expected_full_s))}초)
          </span>
        )}
        {pv?.cache && (
          <span className={`chip${pv.cache.ignored ? ' warn' : ''}`} data-testid="cache-chip"
            title={pv.cache.ignored ?? `서버 캐시: 10분 조각 ${pv.cache.cached_slices}/${pv.cache.slices}개 (${pv.cache.cache_rows.toLocaleString()}행) — 나머지만 DB 에서 읽음`}>
            캐시 {pv.cache.pct}% · DB 조회 필요 {pv.cache.db_rows.toLocaleString()}행
          </span>
        )}
        <button type="button" className="btn sm" data-testid="next-hour" disabled={!ready || busy != null || !next} onClick={nextHourGo}
          title={next ? `${next.from} ~ ${next.to}${next.cut ? ` (지금 −${lagMinutes()}분에서 자름)` : ''}` : `다음 1시간이 아직 DB 에 없습니다 (반영 지연 ${lagMinutes()}분)`}>다음 1시간 →</button>
        {cutTo === to && <span className="chip warn" data-testid="cut-note" title="DB 에 늦게 들어오는 행(약 15분)을 기다리는 구간">끝 = 지금 −{lagMinutes()}분 · 그 뒤는 반영 지연 구간</span>}
        <span className="chip" data-testid="db-target" title="로드한 bar 가 들어갈 데이터셋">
          → {tgt ? <>추가 대상: <b>{tgt.name}</b> ({span(tgt.period)} · bar {tgt.n_bars})</> : '새 데이터셋'}
        </span>
        <span style={{ marginLeft: 'auto' }} />
        <label htmlFor="db-target" className="small">데이터셋</label>
        <select id="db-target" className="select sm" value={target} onChange={(e) => { targetAuto.current = false; setTarget(e.target.value); }} aria-label="추가할 데이터셋">
          <option value="new">새 데이터셋으로</option>
          <optgroup label="기존 데이터셋에 추가">
            {(datasets ?? []).map((d) => <option key={d.id} value={d.id}>{dsLabel(d)}{d.id === current ? ' (지금 화면)' : ''}</option>)}
          </optgroup>
        </select>
        {!tgt && <input className="select sm" style={{ width: 200 }} placeholder="이름 (기본: 사이트 기간)" value={name} onChange={(e) => setName(e.target.value)} aria-label="DB 데이터셋 이름" />}
        <button type="button" className="btn primary" data-testid="db-load-go" data-plan={pv?.plan_id ? 1 : 0}
          title={pv?.plan_id ? '이 미리보기 결과(조회 계획)를 그대로 써서 로드 — 미리보기 조회를 다시 하지 않음' : '로드가 먼저 미리보기 조회를 하고 받음'}
          disabled={!ready || busy != null || !!periodErr || (pv != null && pv.rows === 0) || (mc != null && !mc.ok)} onClick={doLoad}>
          {busy === 'load' ? '시작 중…' : pv?.plan_id ? '이 결과로 로드' : '미리보기 후 로드'}
        </button>
      </div>
      {busy === 'preview' && pj && (
        <div className="preview-job small" data-testid="preview-job">
          <div className="bar"><span style={{ width: `${Math.round(pj.progress * 100)}%` }} /></div>
          {pj.stages.map((x) => (
            <span key={x.key} className={`pstage ${x.state}`}>{x.state === 'done' ? '✓' : x.state === 'running' ? '…' : '·'} {x.title}
              {x.elapsed_s != null ? ` ${x.elapsed_s.toFixed(1)}s` : ''}</span>
          ))}
          {pj.note && <span className="warn-txt"> · {pj.note}</span>}
        </div>
      )}
      {pv && boundary === 'roll_complete' && pv.rows_time != null && (
        <div className="small muted" data-testid="rc-ratio">
          시각으로 자르기 {pv.rows_time.toLocaleString()}행 → 롤 완결 시 약 {pv.rows.toLocaleString()}행
          ({pv.rows_time ? (pv.rows / pv.rows_time).toFixed(1) : '-'}배)
        </div>
      )}
      {pv && pv.rows === 0 && <div className="small warn-txt">이 조건에 맞는 행이 없습니다 — 기간·설비·제품 모델을 바꿔 보세요</div>}
      {pv && site && pv.rows > site.warn_rows && (
        <div className="small warn-txt" data-testid="rows-warn">
          예상 {pv.rows.toLocaleString()}행 — 경고 한계 {site.warn_rows.toLocaleString()}행을 넘습니다. 설비를 나눠 로드하는 것을 권장합니다
        </div>
      )}
      {pv?.memory?.add_warn && tgt && (  // F9 (가): it is the data set added to that makes it too much — a new data set would do
        <div className="small warn-txt" data-testid="mem-add-warn">
          더할 데이터셋 {(pv.memory.add_rows ?? 0).toLocaleString()}행 + 새 {(pv.memory.new_rows ?? 0).toLocaleString()}행 — 메모리 약 {mb(pv.memory.est_bytes)} 필요 (이 PC {pv.memory.avail_bytes ? `여유 ${mb(pv.memory.avail_bytes)}` : `전체 ${mb(pv.memory.total_bytes ?? 0)}`}). 새 데이터셋으로 받으면 설비 묶음씩 계산합니다
          {' '}<button type="button" className="btn sm" data-testid="mem-to-new" onClick={() => setTarget('new')}>새 데이터셋으로 받기</button>
        </div>
      )}
      {pv?.memory?.warn && !pv.memory.add_warn && (  // O7 대용량 가드: the memory a load of this size needs against this PC's
        <div className="small warn-txt" data-testid="mem-warn">
          메모리 약 {mb(pv.memory.est_bytes)} 필요 (이 PC {pv.memory.avail_bytes ? `여유 ${mb(pv.memory.avail_bytes)}` : `전체 ${mb(pv.memory.total_bytes ?? 0)}`}) — 기간을 {pv.memory.parts}개로 나눠 받기를 권장합니다
          {' '}<button type="button" className="btn sm" data-testid="mem-split" onClick={() => {
            const a = new Date(from.replace(' ', 'T')), b = new Date(to.replace(' ', 'T'));
            if (!(b > a)) return;
            const end = new Date(a.getTime() + (b.getTime() - a.getTime()) / (pv.memory!.parts));
            const p2 = (n: number) => String(n).padStart(2, '0');
            setTo(`${end.getFullYear()}-${p2(end.getMonth() + 1)}-${p2(end.getDate())} ${p2(end.getHours())}:${p2(end.getMinutes())}`);
            useUI.getState().notify(`첫 1/${pv.memory!.parts} 기간으로 줄였습니다 — 나머지 기간은 새 데이터셋으로 따로 받으세요 (같은 데이터셋에 추가하면 그 데이터셋 전부를 메모리에 둡니다)`);
          }}>{pv.memory.parts}개로 나눠 받기 (첫 부분)</button>
        </div>
      )}
      {pvErr && <div className="small" style={{ color: 'var(--st-warning)' }} data-testid="db-error">{pvErr}</div>}
      {cst && (
        <div className="small muted row" style={{ gap: 6 }} data-testid="cache-status">
          {!cst.enabled ? '서버 캐시 꺼짐' /* (U-198 ②: no settings file named) */
            : cst.slices ? `서버 캐시: 10분 조각 ${cst.slices.toLocaleString()}개 · ${cst.rows.toLocaleString()}행 · ${mb(cst.disk_bytes)} · ${fmtSlice(cst.first)} ~ ${fmtSlice(cst.last)} · ${cst.days}일 보관`
              : `서버 캐시: 비어 있음 (${cst.days}일 보관)`}
          {cst.ignored && <span className="warn-txt">{cst.ignored}</span>}
          {cst.enabled && cst.slices > 0 && <button type="button" className="btn sm" onClick={() => setAskClear(true)}>캐시 비우기</button>}
        </div>
      )}
      {askClear && (
        <ConfirmDialog title="이 사이트의 서버 캐시를 비웁니다" confirm="비우기" onCancel={() => setAskClear(false)} onConfirm={clearCache}
          body="DB 에서 받아 둔 10분 조각을 모두 지웁니다. 데이터셋은 그대로이고, 다음 미리보기·로드는 DB 에서 다시 읽습니다. 모든 사용자에게 적용됩니다." />
      )}
      {mc?.ok && mc.new_models.length > 0 && (
        <div className="small warn-txt" data-testid="merge-models">
          '{mc.target?.name}' 에 없던 제품 모델 {mc.new_models.length}종({mc.new_models.slice(0, 6).join(', ')}{mc.new_models.length > 6 ? ' …' : ''})이 들어옵니다 — 레버 암이 다를 수 있어 제품 모델별로 보세요 (막지 않음)
        </div>
      )}
      {mc && !mc.ok && (
        <div className="small warn-txt" data-testid="merge-refused">
          '{mc.target?.name ?? target}' 에 추가할 수 없습니다 — {mc.reasons.join(' · ')}. 새 데이터셋으로 로드하거나 다른 데이터셋을 고르세요.
        </div>
      )}
      {ask.length > 0 && (
        <ConfirmDialog title={ask[0].title} body={ask[0].body} confirm={ask[0].confirm}
          onCancel={() => setAsk([])} onConfirm={() => { const rest = ask.slice(1); setAsk(rest); if (!rest.length) start(); }} />
      )}
    </div>
  );
}
