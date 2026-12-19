// RC6 ⑤ 원인 분석 (docs/RC6_CAUSE_ANALYSIS.md 2 · 3 · 5 · 6 · 7): the analysis target line (equipment · rolls · condition ·
// evidence level), what was found (one phenomenon each), the verdict per side with the estimated probability and its range
// (evidence level 1: hatched grey, "가를 수 없음"), the size's shares (5.7), the candidates side by side (✔ support · ✘ oppose
// · ? not seen), a candidate's scoring staircase (prior → each bundle × 2^points → now), and the tabs that split the pairs.
// Reads top to bottom: which side → which candidate → why → what more. Takes ③'s choice (sidebar) or the address.
import { JudgeStrips } from './cause/judgeStrip';
import { checkRows, px } from './cause/checkFirst';
import { CandBar } from './cause/candBar';
import { StairPicture } from './cause/stair';
import { CamDots } from './cause/camDots';
import { FlipGrid } from './cause/flipGrid';
import { RollDates, TestMark } from './cause/tabPics';
import { Ridge, type RidgeRow } from '../lib/ridge';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, type Cause, type CauseCand, type CauseCase, type CauseFamily, type EquipRecord, forgetCached, type RollHistory, useDatasetId, useJob } from '../api';
import { LoadState } from '../components/LoadState';
import { Shell } from '../components/Shell';
import { useWinHost, useWinWords } from '../lib/winStore';
import { EvidenceTable } from './cause/EvidenceTable';
import { FishBone } from './cause/FishBone';
import { copyText, reportMarkdown, reportText } from './cause/report';
import { SankeyTab } from './cause/SankeyTab';
import { CamBand, mixedSign } from './cause/camBand';
import { CamFlipCard, CamGrid, CamShakeCard, turnedText } from './cause/camCards';
import { CamTurnCard, TurnLinesList, type TurnLines } from './cause/camTurn';
import { SettleCard, settleRolls } from './cause/settleCard';
import { RadiusCard, radiusRolls, type Radius } from './cause/radiusCard';
import { SwayCard, swayRolls, type Sway } from './cause/swayCard'; // (S7-196: a card that draws nothing (its helper finds none) → its tab's old body)
import { CauseOnePage } from './cause/causeOnePage';
import { plateOn } from '../lib/cardPlate';
import { useAsync } from '../hooks';
import { fmt } from '../lib/format';
import { outNote, useCardZoom } from '../lib/cardZoom';
import { ZoomNote } from '../lib/zoomNote';
import { Lko } from '../lib/labels';
import { countUse } from '../lib/interaction';
import { choose, getSelection, lookedAt, subscribeSelection } from '../lib/link';
import { useAppNav } from '../lib/nav';
import { condText, excludeOf } from '../lib/rollTrend';
import { useUI } from '../store';
import { useOfferMany } from '../shell/commandBus';
import { showPlace } from '../shell/flash';
import { GlyphPlain } from '../components/GlyphPlain';
import { GLYPH_KEYS } from '../lib/glyphs';
/** (S7-195 B-6) a family's tab — where its old body lives. */
const c1TabOf = (k: string) => (k === 'settle' || k === 'radius' ? 'position' : k === 'sway' ? 'sway' : k.startsWith('cam_') ? 'camera' : k === 'jig' ? 'jig' : 'eq_roll');
const GLYPH_PH = GLYPH_KEYS.ph; // (U-186 ①: the map's seven phenomena = the cause families of the same keys)

const SIDE = { equip: '설비 쪽', roll: '롤 쪽', camera: '카메라' } as const;
const SIDE_COLOR = { equip: '#804038', roll: '#243B6B', camera: '#6B7280' } as const; // (MULTIWINDOW 2.5 — 밤색 · 남색 · 회색)
const PRIOR = { equip: 0.40, roll: 0.40, camera: 0.12, other: 0.08 };
const SAYT: Record<string, string> = { same: '같음', differs: '다름', again: '다시 나옴', not_again: '안 나옴', grows: '길수록 큼', no: '관계 없음', fixed: '늘 같음',
  unwind: '풀릴수록 짧아짐', radius: '반지름(1/r)을 따름', line: '직선', end_only: '심 쪽(끝)에서만', early_only: '초반에서만', linear: '처음부터 끝까지 한 방향', pull: '당김' };
const localTime = (iso: string) => { const t = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`; };
const say = (v: unknown, none = '판정 불가') => (v == null ? none : SAYT[String(v)] ?? String(v));
const TABS = [['eq_roll', '설비 대 롤'], ['position', '롤 위치'], ['sway', '사행'], ['camera', '카메라'], ['timeline', '설비 시간표'], ['restart', '다시 시작'],
  ['jig', '받침'], ['similar', '비슷한 사례'], ['impact', '먼저 확인할 것'], ['data', '자료']] as const;

export default function CauseView() {
  const [sp, setSp] = useSearchParams();
  const ctxAny = useUI((s) => s.fprunCtx), cond = useUI((s) => s.rtCond);
  // RC8 묶음 A (U-8): the set looked at (lib/link) is ⑤'s source and ⑤'s choice is the set — ③ shows what ⑤ chose
  const ds = useDatasetId();
  const host = useWinHost();
  const inWindow = !!host; // (7단계 차례 4 걸음 1: in the 원인 분석 window its rolls are the explorer's — it never writes the app's pick)
  // (v0.7.0 B-24: what ③ showed in another dataset is not this one's — its equipment and rolls asked here went 404 again and again)
  const ctx = ctxAny && (!ctxAny.dataset || !ds || ctxAny.dataset === ds) ? ctxAny : null;
  const look = lookedAt(ds);
  const eq = sp.get('eq') ?? look?.eq ?? ctx?.eq ?? '';
  const [rolls, setRolls] = useState<string[]>(() => (sp.get('rolls') ?? (look && look.eq === eq ? look.rolls : ctx?.rolls ?? []).join(',')).split(',').filter(Boolean));
  useEffect(() => { if (!sp.get('rolls') && ctx?.rolls.length && !rolls.length) setRolls(ctx.rolls); }, [ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribeSelection(() => {  // (another window chose other rolls of this equipment)
    const s = getSelection();
    if (s.eq !== eq || !s.rolls || s.rolls.join(',') === rolls.join(',')) return;
    setRolls(s.rolls);
    const n = new URLSearchParams(sp); n.set('rolls', s.rolls.join(',')); setSp(n, { replace: true });
  }), [eq, rolls.join(','), sp]); // eslint-disable-line react-hooks/exhaustive-deps
  // every model of the equipment: ③ chooses within one model, but a roll of another model is no "missing" roll (company
  // B2: ⑤ read one model's bars and called the others "이 설비에 없는 롤")
  const [eqs] = useAsync(() => (eq ? api.equipments() : Promise.resolve(null)), [eq]);
  const prods = eqs?.find((e) => e.equip_id === eq)?.products.map((p) => p.product) ?? null;
  const [list] = useAsync(() => (eq && prods ? Promise.all(prods.map((p) => api.bars(eq, p))).then((ls) => ({ bars: ls.flatMap((l) => l.bars) }))
    : eq && eqs ? api.bars(eq, null) : Promise.resolve(null)), [eq, prods?.join(','), !!eqs]);
  const allRolls = useMemo(() => {
    const m = new Map<string, { roll: string; product: string; n: number; t: string }>();
    for (const b of list?.bars ?? []) {
      const r = m.get(b.roll_id) ?? { roll: b.roll_id, product: b.product, n: 0, t: b.start_time ?? '' };
      r.n += 1; if ((b.start_time ?? '') < r.t) r.t = b.start_time ?? r.t;
      m.set(b.roll_id, r);
    }
    return [...m.values()].sort((a, b) => a.t.localeCompare(b.t));
  }, [list]);
  // U-178 (검토 S7-87d §2 — a window only): the rolls of the window — its own choice (kept with the window · reset on another
  // target) · else the rolls picked (any model of the equipment) · else the latest ten of the models picked (none: every model)
  const models = (sp.get('models') ?? '').split(',').filter(Boolean);
  const scope = useMemo(() => allRolls.filter((r) => !models.length || models.includes(r.product)), [allRolls, models.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  // (kept with what it was chosen for — the entry's equipment · rolls · models: the frame lets a kept value go on another
  //  target, but a row pressed inside the pick moves only the current one — the entry changes, the target does not)
  const pickFor = `${eq}§${(sp.get('rolls') ?? '')}§${models.join(',')}`;
  const keptPick = inWindow ? ((host?.keep?.get('rolls') as string[] | null | undefined) ?? null) : null;
  const winPick = keptPick && keptPick[0] === pickFor ? keptPick.slice(1) : null;
  const shown = inWindow ? (winPick && winPick.length ? winPick : rolls.length ? rolls : scope.slice(-10).map((r) => r.roll)) : rolls;
  // a roll the address names but the equipment has not: said, and left out (prerelease RF10 — it went silently)
  const missing = list ? shown.filter((r) => !allRolls.some((x) => x.roll === r)) : [];
  const useRolls = missing.length ? shown.filter((r) => !missing.includes(r)) : shown;
  // (RC8 5장 S-B4: the rolls' own models — without one the server took the equipment's first model, so on an equipment
  // with several models the trend had no bars and the analysis condition of ③ (이 bar 들만) was silently dropped)
  const byModel = useMemo(() => { const m = new Map<string, string[]>(); for (const r of useRolls) { const p = allRolls.find((x) => x.roll === r)?.product ?? ''; m.set(p, [...(m.get(p) ?? []), r]); } return m; }, [useRolls.join(','), allRolls]); // eslint-disable-line react-hooks/exhaustive-deps
  const [trend] = useAsync(async () => {
    if (!eq || !useRolls.length || !list) return null;
    const parts = await Promise.all([...byModel].map(([p, rs]) => api.rollTrend(eq, { product: p || null, rolls: rs })));
    return parts.length ? { ...parts[0], rolls: parts.flatMap((x) => x.rolls) } : null;
  }, [eq, [...byModel].map(([p, rs]) => `${p}:${rs.join(',')}`).join('|'), !!list]);
  const exclude = useMemo(() => excludeOf(trend, cond), [trend, cond]);
  const [rev, setRev] = useState(0); // (7-5': a table written in [자료] — read the result again)
  const job = useJob('cause'); // (RC8 묶음 C: the server job's stages while ⑤ waits)
  const [d, err, busy, retry] = useAsync(() => (eq && useRolls.length ? api.cause(eq, { rolls: useRolls, exclude }) : Promise.resolve(null)), [eq, useRolls.join(','), exclude.join(','), rev]);
  // (차례 8 걸음 1: in a 2판 window its [보고서 복사] · [Markdown 으로] are the window's — the report as the window's)
  useEffect(() => { host?.report?.(d ? { text: reportText(d, Lko), md: reportMarkdown(d, Lko), eq: d.equip_id } : null); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const [casesTick, setCasesTick] = useState(0);
  const [cases] = useAsync(() => (eq ? api.causeCases(eq) : Promise.resolve(null)), [eq, casesTick]);
  useEffect(() => { if (eq) countUse('cause.open'); }, [eq]); // (RC6 8-1: counts only)
  // (1b: in a window the family · tab · candidate chosen are the window's — kept with it; the old frame: the view's state)
  const kept = (k: string) => { const v = host?.keep?.get(k); return typeof v === 'string' && v ? v : null; };
  const [c1Old, setC1Old] = useState(false); // (S7-193a B: the one-page view's [자세히 ▸] — the old body)
  const [famKey, setFamKey] = useState<string | null>(() => sp.get('focus') ?? kept('fam')); // (U-181: an address that names the family — carried from a map cell — comes first)
  const fam = d?.families.find((f) => f.key === famKey) ?? d?.families[0] ?? null;
  const [tab, setTab] = useState<string>(() => { const k = sp.get('tab') ?? kept('tab'); return k ? k : inWindow ? 'evidence' : 'eq_roll'; }); // (U-181: the address's tab first) // (7단계 차례 4 걸음 2: in a window the evidence table is the first tab)
  const [stair, setStair] = useState<CauseCand | null>(null);
  const [candOpen, setCandOpen] = useState(false);
  const stairWant = useRef<string | null>(kept('cand'));
  useEffect(() => { // the kept candidate, once the answer is there
    const want = stairWant.current; if (!want || !fam) return;
    const c = fam.candidates.find((x) => x.id === want); stairWant.current = null; if (c) setStair(c);
  }, [fam]);
  useEffect(() => { if (host?.keep && famKey) host.keep.set('fam', famKey); }, [famKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (host?.keep) host.keep.set('tab', tab); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const keptTab = kept('tab'); // (rc5 #3: the window's tool row chooses the tab too — followed while open)
  useEffect(() => { if (keptTab && keptTab !== tab) setTab(keptTab); }, [keptTab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (host?.keep && !stairWant.current) host.keep.set('cand', stair?.id ?? ''); }, [stair]); // eslint-disable-line react-hooks/exhaustive-deps
  // v0.7.0 G2: the ribbon's 원인 분석 buttons are these same places (the verdict, the candidates, the tabs, [보고서 복사])
  const scrollTo = (sel: string) => window.setTimeout(() => showPlace(document.querySelector(sel)), 0);
  const noCause = d ? null : '설비와 롤을 고른 뒤에 씁니다';
  useOfferMany({
    // (B-21: with nothing found the verdict and the candidates are not drawn — then the found list · the 설비 · 롤 tab)
    'cause.verdict': { run: () => { if (!document.querySelector('[data-testid="cause-verdict"]')) setTab('eq_roll'); scrollTo('[data-testid="cause-verdict"], [data-testid="cause-tabpane-eq_roll"]'); }, off: noCause },
    'cause.cand': { run: () => scrollTo('[data-testid="cause-cands"], [data-testid="cause-found"]'), off: noCause },
    'cause.table': { run: () => { setTab('eq_roll'); scrollTo('[data-testid="cause-tab-eq_roll"]'); }, on: !!d && tab === 'eq_roll', off: noCause },
    'cause.data': { run: () => { setTab('data'); scrollTo('[data-testid="cause-tab-data"]'); }, on: !!d && tab === 'data', off: noCause },
    'cause.copy': { run: () => { if (d) void navigator.clipboard?.writeText(copyText(d, Lko)).then(() => useUI.getState().notify('원인 분석 보고서를 글로 복사했습니다'), () => useUI.getState().notify('복사하지 못했습니다 — 브라우저가 클립보드를 막음')); }, off: noCause }, // (J1-3: say it was copied)
  });
  const nav = useAppNav();
  const setRollList = (r: string[] | null) => {
    if (inWindow) { host?.keep?.set('rolls', r && r.length ? [pickFor, ...r] : null); return; } // (U-178: the window's own — never the app's pick · its entry first)
    if (!r) return;
    setRolls(r); const n = new URLSearchParams(sp); n.set('eq', eq); n.set('rolls', r.join(',')); setSp(n, { replace: true });
    const prod = allRolls.find((x) => x.roll === r[0])?.product;
    if (!inWindow) choose({ eq, ...(prod ? { product: prod } : {}), rolls: r }); // (U-8: ③ follows — no [따로 두기])
  };
  useEffect(() => {  // a ⑤ opened by an address (a link, reload): its rolls are the set
    if (!eq || !rolls.length || !list || inWindow) return;
    const s = getSelection();
    if (s.eq === eq && (s.rolls ?? []).join(',') === rolls.join(',')) return;
    const prod = allRolls.find((x) => x.roll === rolls[0])?.product;
    choose({ eq, ...(prod ? { product: prod } : {}), rolls });
  }, [eq, rolls.join(','), !!list]); // eslint-disable-line react-hooks/exhaustive-deps
  // (S7-193a B · 판 9: a finding's field card — the very card its tab shows, with the tab's own ways out)
  const c1Fp = inWindow && host?.toRolls ? (rs: string[], c: string, a: 'x' | 'y', turn?: number) => host.toRolls!(rs, (turn ? host.w?.('baro.card.turn.fpSay', { n: rs.length, cam: c, deg: turn }) : host.w?.('baro.card.flip.fpSay', { n: rs.length, cam: c, ax: a.toUpperCase() })) ?? `롤 ${rs.length}개를 고르고 FP 연속 차트를 엶 · ${c} ${turn ? `${turn}°` : a.toUpperCase()}`, { cam: c, axis: a, turn }) /* (검토 S7-172 §1 ②: a turn card says the turn — not the mirror's words) */ : undefined;
  const c1Lead = inWindow ? host?.toLead : undefined;
  const cardFor = (f: CauseFamily) => {
    if (!d) return null;
    if (f.key === 'sway' && swayRolls(f as Sway)) return <SwayCard eq={d.equip_id} f={f} rolls={d.rolls} onRoll={c1Lead} />;
    if (f.key === 'settle' && settleRolls(f as never)) return <SettleCard eq={d.equip_id} f={f} rolls={d.rolls} onRoll={c1Lead} />;
    if (f.key === 'radius' && radiusRolls(f as Radius)) return <RadiusCard eq={d.equip_id} f={f} rolls={d.rolls} onRoll={c1Lead} />;
    if (f.key === 'cam_flip' && f.tests.turn) return <CamTurnCard eq={d.equip_id} f={f} rolls={d.rolls} onFp={c1Fp} onAnim={inWindow && host?.toAnim ? host.toAnim : undefined} onWhatif={inWindow && host?.toWhatif ? host.toWhatif : undefined} />;
    if (f.key === 'cam_flip' && d.camera) return <CamFlipCard eq={d.equip_id} f={f} bands={d.camera.bands ?? []} channels={d.camera.channels} onFp={c1Fp} />;
    if (f.key === 'cam_noise') return <ShakeCardFor eq={d.equip_id} cam={Number(f.tests.T15)} loud={(f.tests.rolls as string[] | undefined) ?? []} of={Number(f.tests.of_rolls ?? 0)} />;
    // (S7-195 B-6: a finding with no plate card — its tab's old body in place)
    return <TabBody tab={c1TabOf(f.key)} d={d} onRolls={inWindow ? setRollList : undefined} onAnim={inWindow && host?.toAnim ? host.toAnim : undefined} onWhatif={inWindow && host?.toWhatif ? host.toWhatif : undefined} onFp={inWindow && host?.toRolls ? (rs, c, a, turn?: number) => host.toRolls!(rs, (turn ? host.w?.('baro.card.turn.fpSay', { n: rs.length, cam: c, deg: turn }) : host.w?.('baro.card.flip.fpSay', { n: rs.length, cam: c, ax: a.toUpperCase() })) ?? `롤 ${rs.length}개를 고르고 FP 연속 차트를 엶 · ${c} ${turn ? `${turn}°` : a.toUpperCase()}`, { cam: c, axis: a, turn }) /* (검토 S7-172 §1 ②: a turn card says the turn — not the mirror's words) */ : undefined} cases={cases?.cases ?? []} others={cases?.others ?? []} onData={() => { forgetCached('/cause?'); setRev((x) => x + 1); }} onCase={() => setCasesTick((t) => t + 1)} />;
  };
  const c1On = inWindow && plateOn('cause') && !c1Old;
  if (!eq) return <Shell><div className="empty" data-testid="cause-empty">원인 분석에 넣을 설비와 롤이 없습니다 — ③ 롤 보기에서 설비와 롤을 고른 뒤 오세요{' '}
    {!inWindow && <button type="button" className="btn sm" data-testid="cause-go-roll" onClick={() => nav('/roll')}>③ 롤 보기로</button>}</div></Shell>;
  return (
    <Shell>
    <div className="cause-view" data-testid="cause" data-level={d?.level ?? ''} style={{ padding: 12 }}>
      <TargetLine eq={eq} rolls={shown} all={allRolls} scopeN={scope.length} picked={!!winPick} onBack={() => setRollList(null)} level={d?.level ?? null} usable={d?.n_ok ?? null} trend={d?.trend ? d.n_ok ?? null : null} cond={exclude.length ? `분석 조건: ${condText(cond, (u) => u.split('|')[3] ?? u, (trend?.rolls ?? []).reduce((k, r) => k + (r.outlier_bars?.length ?? 0), 0)) || `bar ${exclude.length}개 뺌`}` : '조건: 모든 bar'}
        onRolls={setRollList} onOpenRoll={() => nav(`/roll/${encodeURIComponent(eq)}?rolls=${encodeURIComponent(rolls.join(','))}`)} inWindow={inWindow} />
      {missing.length > 0 && <div className="small warn" role="status" data-testid="cause-missing">롤 {shown.length}개 가운데 {missing.length}개는 설비 {eq} 의 롤이 아니어서 뺌: {missing.join(', ')}</div>}
      {d && busy && <div className="small muted" role="status" data-testid="cause-busy">고른 롤로 다시 계산하는 중… 아래는 이전 결과</div>}{/* (RF10: the head said "R1 외 5개" while the body kept "롤 1개" for seconds, unsaid) */}
      {!useRolls.length ? (  // RC7 1-3 N8: no roll — nothing is computed, and the screen says what to do (it said "계산하는 중" for ever)
        <div className="panel empty" role="status" data-testid="cause-norolls">{/* (검토 S7-57e §2-2: in a window the button went to a screen the window has not — the window lost its view; its rolls come from the explorer) */}
          {inWindow ? <>{models.length ? `제품 모델 ${models.join(' · ')} 에` : `설비 ${eq} 에`} 원인 분석에 넣을 롤이 없습니다{' '}</> : <>원인 분석에 넣을 롤이 없습니다. 롤 보기에서 같은 설비의 롤을 고르세요{' '}
          <button type="button" className="btn sm" data-testid="cause-norolls-roll" onClick={() => nav(`/roll/${encodeURIComponent(eq)}`)}>롤 보기에서 고르기</button>{' '}</>}
          {allRolls.length > 0 && <button type="button" className="btn sm" data-testid="cause-norolls-recent" onClick={() => setRollList(allRolls.slice(-10).map((r) => r.roll))}>같은 설비의 최근 {Math.min(10, allRolls.length)}개로</button>}
          {list && !allRolls.length && <span className="muted"> — 이 설비에는 롤이 없습니다</span>}</div>
      ) : !d ? <LoadState err={err} onRetry={retry} label="원인 분석을 계산하는 중…" job={job} /> : c1On ? (
        <CauseOnePage d={d} fam={fam} onFam={(k) => { setFamKey(k); setStair(null); }} cardFor={cardFor} onTab={setTab} onOld={() => setC1Old(true)} onRolls={inWindow ? setRollList : undefined}
          notRaised={<NotRaised eq={eq} rolls={useRolls} fams={d.families.map((f) => f.key)} onRolls={setRollList} />} />
      ) : (
        <div className="cause-body" style={{ opacity: busy ? 0.55 : 1, display: 'grid', gridTemplateColumns: 'minmax(180px, 220px) 1fr', gap: 12, marginTop: 8 }}>
          <aside data-testid="cause-found">
            <div className="panel-title small">찾은 것</div>
            {d.families.length === 0 && <p className="small muted" data-testid="cause-nothing">{d.none ? '찾은 것 없음 — 롤마다 경향이 없음' : '사전에 맞는 후보가 없음 — 찾은 모양이 가설의 기대와 맞지 않음'}</p>}
            {d.families.map((f) => (
              <button key={f.key} type="button" className={`cause-fam${fam?.key === f.key ? ' on' : ''}`} data-testid={`cause-fam-${f.key}`} onClick={() => { setFamKey(f.key); setStair(null); }}>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{GLYPH_PH.includes(f.key) && <GlyphPlain set="ph" k={f.key} size={24} />}<b>{f.title}</b></span><span className="small muted">{f.verdict}</span></button>))}{/* (U-186 ① #2: the family's picture letter — the map's seven only) */}
            {inWindow && <NotRaised eq={eq} rolls={useRolls} fams={d.families.map((f) => f.key)} onRolls={setRollList} />}
          </aside>
          <main style={{ minWidth: 0 }}>
            {fam ? <Verdict f={fam} level={d.level} n={d.n_ok ?? d.rolls.length} prior={d.prior ?? PRIOR} /> : <div className="small muted">찾은 것이 없어 판정하지 않음</div>}
            {(() => {
              const cands = fam && <Candidates f={fam} onPick={setStair} picked={stair?.id ?? null} cases={cases?.cases ?? []} level={d.level} />;
              const stairs = stair && fam && <Staircase c={stair} f={fam} level={d.level} onClose={() => setStair(null)} eq={eq} rolls={rolls} cases={cases?.cases ?? []} onCase={() => setCasesTick((t) => t + 1)} />;
              // (어골도: 받음 — S7-48 · Sankey 한 건 B: 받음 — S7-49)
              const tabs = (<>
                <div className="tabs" role="tablist" style={{ marginTop: 10, ...(inWindow ? { flexWrap: 'wrap' as const, rowGap: 4 } : {}) }} data-testid="cause-tabs">{/* (a narrow window: the tabs wrap — their words were squeezed into a column) */}
                  {(inWindow ? [['evidence', '증거의 표'] as const, ['fishbone', '어골도'] as const, ['sankey', 'Sankey'] as const, ...TABS] : TABS).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} data-testid={`cause-tab-${k}`} onClick={() => setTab(k)} style={inWindow ? { whiteSpace: 'nowrap', flex: 'none' } : undefined}>{l}{tabMark(d, k)}</button>)}
                </div>
                <section className="panel" data-testid={`cause-tabpane-${tab}`} style={{ minHeight: 160 }}>{tab === 'evidence' ? <EvidenceTable d={d} f={fam} onTab={setTab} picked={stair?.id ?? null} /> : tab === 'fishbone' ? <FishBone f={fam} picked={stair?.id ?? null} onPick={setStair} /> : tab === 'sankey' ? <SankeyTab f={fam} level={d.level} n={d.n_ok ?? d.rolls.length} picked={stair?.id ?? null} onPick={setStair} onTab={setTab} eq={eq} model={d.rolls[0]?.model ?? ''} rolls={useRolls} exclude={exclude} fams={d.families.map((x) => x.key)} onFam={(k) => { setFamKey(k); setStair(null); }} contrib={d.contrib} /> : <TabBody tab={tab} d={d} onRolls={inWindow ? setRollList : undefined} onAnim={inWindow && host?.toAnim ? host.toAnim : undefined} onWhatif={inWindow && host?.toWhatif ? host.toWhatif : undefined} onFp={inWindow && host?.toRolls ? (rs, c, a, turn?: number) => host.toRolls!(rs, (turn ? host.w?.('baro.card.turn.fpSay', { n: rs.length, cam: c, deg: turn }) : host.w?.('baro.card.flip.fpSay', { n: rs.length, cam: c, ax: a.toUpperCase() })) ?? `롤 ${rs.length}개를 고르고 FP 연속 차트를 엶 · ${c} ${turn ? `${turn}°` : a.toUpperCase()}`, { cam: c, axis: a, turn }) /* (검토 S7-172 §1 ②: a turn card says the turn — not the mirror's words) */ : undefined} cases={cases?.cases ?? []} others={cases?.others ?? []} onData={() => { forgetCached('/cause?'); setRev((x) => x + 1); }} onCase={() => setCasesTick((t) => t + 1)} />}</section>
              </>);
              if (!inWindow) return <>{cands}{stairs}{tabs}</>; // (the old frame: as it was)
              // (검토 S7-47 §1: in a window the tabs come right under the verdict — a picture tab (증거의 표 · 어골도) folds the
              //  candidates to one line so the picture has the window; the 근거 풀이 under the picture)
              const pic = tab === 'evidence' || tab === 'fishbone' || tab === 'sankey';
              return <>{tabs}{stairs}{pic && fam ? <CandFold f={fam} open={candOpen} onOpen={setCandOpen}>{cands}</CandFold> : cands}</>;
            })()}
          </main>
        </div>)}
    </div>
    </Shell>
  );
}

/** 검토 S7-47 §1: the candidates folded to one line under a picture tab (in a window). */
function CandFold({ f, open, onOpen, children }: { f: CauseFamily; open: boolean; onOpen: (o: boolean) => void; children: React.ReactNode }) {
  return (
    <div data-testid="cause-cand-fold" style={{ marginTop: 8 }}>
      <button type="button" className="core-link small" data-testid="cause-cand-fold-btn" aria-expanded={open} onClick={() => onOpen(!open)}>
        {open ? '▾' : '▸'} 후보 {f.candidates.length} — {f.candidates.slice(0, 3).map((c) => `${c.id} ${c.pct}`).join(' · ')}{f.candidates.length > 3 ? ' …' : ''}</button>
      {open && children}
    </div>);
}

/** U-180 (검토 S7-93a §2-1): under '찾은 것' — a phenomenon the map shows on some of these rolls but not raised to a family here
 *  (the map reads a roll alone · this window raises what half the rolls or more show): '올리지 않은 것: 사행 — 롤 2 / 5 ·
 *  [그 롤만으로 보기]' (the window's own rolls — the explorer's pick as it is). The map's L1 labels by name · a roll not read yet:
 *  no line (no wrong count). */
function NotRaised({ eq, rolls, fams, onRolls }: { eq: string; rolls: string[]; fams: string[]; onRolls: (r: string[]) => void }) {
  const [s] = useAsync(() => (rolls.length ? api.rollStates(eq, rolls) : Promise.resolve(null)), [eq, rolls.join(',')]);
  const w = useWinWords(); // (the old frame imports no core: the terms through the window's host — this line is the window's only)
  if (!s) return null;
  const per = Object.values(s.rolls);
  if (!per.length || per.some((x) => Object.values(x).some((v) => v === 'pending'))) return null;
  const lines = s.phenomena.filter((ph) => !fams.includes(ph)).map((ph) => ({ ph, hit: Object.keys(s.rolls).filter((r) => s.rolls[r][ph] === 'hit'),
    seen: per.filter((x) => x[ph] === 'hit' || x[ph] === 'none').length })).filter((x) => x.hit.length >= 1);
  if (!lines.length) return null;
  const tip = w('baro.cause.notRaised.tip', {}, '현상 지도는 롤 하나씩 · 원인 분석은 고른 롤을 함께 봄 — 고른 롤의 절반 이상에서 나와야 올림');
  return (
    <div className="small muted" data-testid="cause-not-raised" style={{ marginTop: 8 }} title={tip}>
      {lines.map((x) => (
        <div key={x.ph} data-testid={`cause-not-raised-${x.ph}`} data-rolls={x.hit.join(',')} style={{ marginTop: 2 }}>
          {GLYPH_PH.includes(x.ph) && <><GlyphPlain set="ph" k={x.ph} size={20} />{' '}</>}{w('baro.cause.notRaised.line', { ph: w(`baro.eqmap.ph.${x.ph}`, {}, x.ph), k: x.hit.length, n: x.seen }, `올리지 않은 것: ${x.ph} — 롤 ${x.hit.length} / ${x.seen}`)}{' '}
          <button type="button" className="core-link t-body" data-testid={`cause-not-raised-go-${x.ph}`} onClick={() => onRolls(x.hit)}>{w('baro.cause.notRaised.go', {}, '그 롤만으로 보기')}</button>
          {x.hit.length === 1 && <span data-testid="cause-one-roll"> — {w('baro.cause.oneRoll', {}, '롤 1개 — 그 롤의 모양만 봄 · 설비인지 롤인지는 같은 설비의 롤 3개부터')}</span>}
        </div>))}
    </div>
  );
}

function TargetLine({ eq, rolls, all, level, trend, cond, onRolls, onOpenRoll, inWindow = false, scopeN, picked = false, onBack, usable = null }: { eq: string; rolls: string[]; all: { roll: string; product: string; n: number; t: string }[]; level: number | null; trend: number | null;
  cond: string; onRolls: (r: string[]) => void; onOpenRoll: () => void; inWindow?: boolean; scopeN?: number; picked?: boolean; onBack?: () => void; usable?: number | null }) {
  const [open, setOpen] = useState(false);
  const recent = (n: number) => all.slice(-n).map((r) => r.roll);
  // (U-178 · 검토 S7-87d §2-2: in a window — the rolls of its range · the models mixed · the window's own choice and the way back)
  const nModels = new Set(rolls.map((r) => all.find((x) => x.roll === r)?.product).filter(Boolean)).size;
  const modelsAll = [...new Set(all.map((r) => r.product))];
  return (
    <div className="row small cause-target" style={{ gap: 8, flexWrap: 'wrap' }} data-testid="cause-target">
      <b>설비 {eq}</b>
      <span className="chip" data-testid="cause-rolls" title={rolls.join(' · ')}>롤 {rolls[0] ?? '—'}{rolls.length > 1 ? ` 외 ${rolls.length - 1}개` : ''}</span>
      {inWindow && scopeN != null && <span className="chip" data-testid="cause-rolls-of" title="원인 분석에 넣은 롤 / 대상의 범위에 있는 롤">롤 {rolls.length} / {scopeN}</span>}
      {inWindow && nModels > 1 && <span className="chip" data-testid="cause-models" title="고른 롤의 제품 모델 — 근거 수준 3(다른 제품 모델)">모델 {nModels}개</span>}
      {inWindow && picked && <span className="chip" data-testid="cause-win-picked">창에서 고름 <button type="button" className="btn sm" data-testid="cause-back" onClick={onBack}>대상대로</button></span>}
      <button type="button" className="btn sm" data-testid="cause-rolls-open" onClick={() => setOpen(!open)}>롤 고르기 ▾</button>{/* (U-178: in a window too — the window's own choice, never the app's pick) */}
      <button type="button" className="btn sm" data-testid="cause-recent" title="같은 설비의 최근 롤 10개 — 근거 수준 2(롤 3개 이상)" onClick={() => onRolls(recent(10))}>{inWindow ? '최근 10' : '같은 설비의 최근 10개'}</button>
      {inWindow && modelsAll.length > 1 && <select className="btn sm" data-testid="cause-one-model" value="" onChange={(e) => { if (e.target.value) onRolls(all.filter((r) => r.product === e.target.value).map((r) => r.roll)); }}>
        <option value="">이 모델만 ▾</option>{modelsAll.map((m) => <option key={m} value={m}>{m}</option>)}</select>}
      {inWindow && <button type="button" className="btn sm" data-testid="cause-all" title={`설비 ${eq} 의 롤 모두`} onClick={() => onRolls(all.map((r) => r.roll))}>모두</button>}
      <span className="chip">{cond}</span>
      <span className="chip" data-testid="cause-level" data-usable={usable ?? ''} title={`근거 수준: 1 롤 1개 · 2 같은 설비의 롤 3개 이상 · 3 다른 제품 모델 · 설비 · 로트 · 4 정지 · 이력 · 5 바깥 기록${usable != null && usable < rolls.length ? ` — 쓸 수 있는 롤 ${usable}개로 셈(bar 가 모자란 롤 ${rolls.length - usable}개는 빼고)` : ''}`}>
        근거 수준 {'●'.repeat(level ?? 0)}{'○'.repeat(5 - (level ?? 0))}</span>
      {trend != null && <span className="chip warn" data-testid="cause-trend" title="롤 3 ~ 4개: 쪽과 후보를 70 % 까지만 — 판정은 같은 설비의 롤 5개부터">롤 {trend}개: 경향만</span>}
      <span style={{ marginLeft: 'auto' }} />
      {!inWindow && <button type="button" className="btn sm" data-testid="cause-open-roll" onClick={onOpenRoll}>롤 보기에서 열기</button>}
      {open && <div className="cause-roll-list" data-testid="cause-roll-list" style={{ flexBasis: '100%', maxHeight: 180, overflow: 'auto', border: '1px solid var(--border)', padding: 4 }}>
        {all.map((r) => (
          <label key={r.roll} className="row" style={{ gap: 6 }}><input type="checkbox" checked={rolls.includes(r.roll)}
            onChange={(e) => onRolls(e.target.checked ? [...rolls, r.roll] : rolls.filter((x) => x !== r.roll))} />{r.roll} · {r.product} · bar {r.n} · {r.t.slice(0, 16)}</label>))}
      </div>}
    </div>
  );
}

function Verdict({ f, level, n, prior }: { f: CauseFamily; level: number; n: number; prior: Record<'roll' | 'equip' | 'camera' | 'other', number> }) {
  const one = level <= 1;
  const sides = (['equip', 'roll', 'camera'] as const).filter((s) => f.sides[s]);
  const sh = f.share;
  return (
    <section className="panel cause-verdict" data-testid="cause-verdict">
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        {sides.map((s) => (
          <span key={s} className="row small" style={{ gap: 4 }} data-testid={`cause-side-${s}`}>
            <b style={{ color: SIDE_COLOR[s] }}>{SIDE[s]}</b>
            <span className={`diag-bar${one ? ' hatched' : ''}`} style={{ ['--w' as string]: `${Math.round(f.sides[s].p * 100)}%`, background: one ? undefined : `linear-gradient(90deg, ${SIDE_COLOR[s]} ${Math.round(f.sides[s].p * 100)}%, transparent ${Math.round(f.sides[s].p * 100)}%)` }} />
            {one ? <span className="muted">{f.sides[s].range[0]} ~ {f.sides[s].range[1]}</span> : <span>{f.sides[s].pct} <span className="muted">({f.sides[s].range[0]} ~ {f.sides[s].range[1]})</span></span>}
          </span>))}
        <span className="small muted">그 밖 {f.other}{f.undecided ? ` · 아직 가르지 못한 몫 ${f.undecided}` : ''}</span>
      </div>
      <div style={{ fontSize: 16, marginTop: 4 }} data-testid="cause-verdict-word">{(f as unknown as { check_first?: string }).check_first && <span className="chip warn" data-testid="cause-verdict-check" style={{ marginRight: 6 }}>{(f as unknown as { check_first: string }).check_first}</span>}<b>{f.verdict}</b></div>{/* (검토 S7-140 §2: thin evidence said before the verdict) */}
      {/* RC8 F · rc6 #15: what the percentages are — the first question of a demonstration */}
      <div className="small muted" data-testid="cause-pct-line">퍼센트의 사이: 설비 · 롤 · 카메라 · 그 밖{f.undecided ? ' · 아직 가르지 못한 몫' : ''} 을 더하면 100 % · 한 쪽의 % = 아래 그 쪽 후보들의 % 의 합{one ? ' (롤 1개라 범위만)' : ''}</div>
      {f.note && <div className="small warn-txt" data-testid="cause-fam-note">{f.note}</div>}
      {f.arrows && <CamArrows f={f} />}
      {sh.common != null && sh.share != null && <div className="small" data-testid="cause-share" data-share={sh.share} data-common={Math.abs(sh.common)} data-spread={sh.spread ?? 0}>{/* (rc10 #11 · U-187: the two parts as one bar — the words kept as the bar's key) */}
        <svg width={240} height={12} data-testid="cause-share-bar" style={{ verticalAlign: 'middle', marginRight: 8 }}><rect x={0} y={2} width={240} height={8} fill="currentColor" fillOpacity={0.15} />
          <rect x={0} y={2} width={Math.max(0.5, 240 * Math.max(0, Math.min(1, sh.share)))} height={8} fill="currentColor" fillOpacity={0.7} data-testid="cause-share-common" /></svg>
        <b>공통 {Math.round(sh.share * 100)} %</b> ({fmt(Math.abs(sh.common), 1)} µm) · 롤마다 ±{fmt(sh.spread ?? 0, 1)} µm</div>}
      {one && <div className="small muted">롤 {n}개 — 설비인지 롤인지는 같은 설비의 롤 3개 이상으로 가를 수 있음 (근거 수준 2)</div>}
      <div className="small muted">추정 확률 = 근거를 센 점수로 계산한 가능성(1점 = 두 배, 사전 몫 설비 {Math.round(prior.equip * 100)} · 롤 {Math.round(prior.roll * 100)} · 카메라 {Math.round(prior.camera * 100)} · 그 밖 {Math.round(prior.other * 100)} %) — 과거에 맞은 비율이 아님</div>
    </section>
  );
}

/** RC7 6-4: the camera hypothesis's evidence in one small figure — the bar seen from above (MD →, CD ↑), at each corner
 *  the camera's mean move per bar (solid) and what the other three say it should have been (dashed), with one sentence. */
function CamArrows({ f }: { f: CauseFamily }) {
  const A = f.arrows ?? [];
  const at: Record<string, [number, number]> = { TL: [40, 30], BL: [40, 110], TR: [160, 30], BR: [160, 110] };
  const big = Math.max(1e-9, ...A.flatMap((a) => [...a.actual, ...a.expected].map((v) => Math.abs(v ?? 0))));
  const k = 26 / big;
  const flip = new Set((f.tests.relation as string[] | undefined) ?? []);
  // (검토 S7-96 §3: a flipped camera has the camera tab's direction card — the same picture twice is folded here, its words stay)
  if (flip.size) return <div className="small" data-testid="cause-cam-arrows" data-folded={1} style={{ marginTop: 4 }}>{(f.say ?? []).map((t) => <div key={t} data-testid="cause-cam-say">{t}</div>)}<div className="muted">카메라 탭의 방향 카드에 그림</div></div>;
  const arrow = (x: number, y: number, v: (number | null)[], dash: boolean, col: string, key: string) => {
    const dx = (v[0] ?? 0) * k, dy = -(v[1] ?? 0) * k;
    if (Math.hypot(dx, dy) < 1) return null;
    return <line key={key} x1={x} y1={y} x2={x + dx} y2={y + dy} stroke={col} strokeWidth={dash ? 1.5 : 2.2} strokeDasharray={dash ? '4 3' : undefined} markerEnd={`url(#ca-${dash ? 'd' : 's'})`} />;
  };
  return (
    <div className="row" style={{ gap: 10, alignItems: 'center', marginTop: 4 }} data-testid="cause-cam-arrows">
      <svg width={200} height={140} role="img" aria-label="카메라마다 실제 움직임(실선)과 다른 셋으로 본 움직임(점선)">
        <defs>{(['s', 'd'] as const).map((m) => <marker key={m} id={`ca-${m}`} viewBox="0 0 6 6" refX={5} refY={3} markerWidth={4} markerHeight={4} orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="context-stroke" /></marker>)}</defs>
        <rect x={40} y={30} width={120} height={80} fill="none" stroke="var(--border, #D5DAE1)" />
        <text x={100} y={136} fontSize={12} textAnchor="middle" fill="var(--muted, #8A93A0)">MD →</text>
        {A.map((a, c) => {
          const [x, y] = at[a.corner] ?? [0, 0];
          const bad = [...flip].some((s) => s.startsWith(`${a.camera ?? `FP${c + 1}`} `));
          return <g key={a.corner} data-corner={a.corner} data-bad={bad ? 1 : 0}>
            {arrow(x, y, a.expected, true, '#8A93A0', 'e')}{arrow(x, y, a.actual, false, bad ? '#D100B0' : '#1C1F24', 'a')}
            <circle cx={x} cy={y} r={2.5} fill={bad ? '#D100B0' : '#1C1F24'} /></g>;
        })}
      </svg>
      <div className="small">
        {(f.say ?? []).map((t) => <div key={t} data-testid="cause-cam-say">{t}</div>)}
        <div className="muted">실선 = 이 카메라가 실제로 움직인 방향(bar 마다 평균), 점선 = 다른 카메라 셋으로 볼 때 움직였어야 할 방향</div>
      </div>
    </div>
  );
}

function Candidates({ f, onPick, picked, cases, level }: { f: CauseFamily; onPick: (c: CauseCand) => void; picked: string | null; cases: CauseCase[]; level: number }) {
  const [tree, setTree] = useState(false);
  const last = (id: string) => [...cases].reverse().find((x) => x.candidate === id && x.family === f.key);
  const col = (sides: ('equip' | 'roll' | 'camera')[], title: string) => (
    <div style={{ flex: 1, minWidth: 0 }} data-testid={`cause-cands-${sides[0]}`}>
      <div className="panel-title small">{title}</div>
      {f.candidates.filter((c) => sides.includes(c.side)).map((c) => (
        <button key={c.id} type="button" className={`cause-cand${picked === c.id ? ' on' : ''}`} data-testid="cause-cand" data-id={c.id} onClick={() => onPick(c)}>
          <div className="row" style={{ gap: 6 }}><b>{c.id}</b> {Lko(`hyp_${c.id}`)}{c.side === 'camera' && <span className="chip">카메라</span>}
            {last(c.id) && <span className="chip" data-testid="cause-cand-case" title={last(c.id)!.memo}>확인함: {last(c.id)!.answer}</span>}
            {level <= 1 ? <span style={{ marginLeft: 'auto' }} className="muted" data-testid="cause-cand-strength">{c.strength} · 근거 {c.support.length}{c.oppose.length ? ` · 반대 ${c.oppose.length}` : ''}</span>  /* (검토 R6-4: one roll — a candidate's % only shows the prior's shape) */
              : <><span style={{ marginLeft: 'auto', display: 'inline-flex' }}><CandBar p={c.p} range={c.range_p} color={SIDE_COLOR[c.side]} words={`${c.pct} (${c.range[0]} ~ ${c.range[1]})`} /></span><span>{c.pct}</span></>}</div>{/* (rc10 #32: the bar the roll diagnosis shares — ● p · whisker = range) */}
          <div className="small">{c.support.map((x) => <span key={x} className="ok">✔ {x} </span>)}{c.oppose.map((x) => <span key={x} className="bad">✘ {x} </span>)}
            {c.unknown.map((x) => <span key={x} className="muted">? {x} </span>)}</div>
        </button>))}
    </div>);
  return (
    <section className="panel" data-testid="cause-cands">
      <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn sm" data-testid="cause-tree-toggle" onClick={() => setTree(!tree)}>{tree ? '나란히 보기' : '요인 나무 보기'}</button></div>
      {tree ? <FactorTree f={f} level={level} /> : <div style={{ display: 'flex', gap: 12 }}>
        {col(['equip', 'camera'], '설비 쪽 후보 (카메라 포함)')}
        {col(['roll'], '롤 쪽 후보')}
      </div>}
    </section>);
}

/** 7 요인 나무: 현상 → 쪽(추정 확률) → 후보(확률) → 근거(✔ ✘ ?). */
function FactorTree({ f, level }: { f: CauseFamily; level: number }) {
  const sides = (['equip', 'camera', 'roll'] as const).filter((s) => f.candidates.some((c) => c.side === s));
  return (
    <ul className="small cause-tree" data-testid="cause-tree">
      <li><b>{f.title}</b> — {f.verdict}
        <ul>{sides.map((s) => (
          <li key={s}><b style={{ color: SIDE_COLOR[s] }}>{SIDE[s]}</b> {f.sides[s]?.pct ?? ''}
            <ul>{f.candidates.filter((c) => c.side === s).map((c) => (
              <li key={c.id} data-testid="cause-tree-cand" data-id={c.id}>{c.id} {Lko(`hyp_${c.id}`)} — {level <= 1 ? c.strength : <><span style={{ display: 'inline-flex', verticalAlign: 'middle' }}><CandBar p={c.p} range={c.range_p} color={SIDE_COLOR[c.side]} words={`${c.pct} (${c.range[0]} ~ ${c.range[1]})`} /></span> {c.pct}</>}{/* (rc10 N10 · U-187: the side-by-side view's bar — ● p · whisker = range) */}
                <ul>{c.support.map((x) => <li key={x} className="ok">✔ {x}</li>)}{c.oppose.map((x) => <li key={x} className="bad">✘ {x}</li>)}{c.unknown.map((x) => <li key={x} className="muted">? {x}</li>)}</ul>
              </li>))}</ul>
          </li>))}
          {f.undecided && <li className="muted">아직 가르지 못한 몫 {f.undecided}</li>}
        </ul>
      </li>
    </ul>);
}

/** 7 근거 풀이: the candidate's way from its side's prior to now — × 2 per point, ÷ 4 for an opposing bundle. */
function Staircase({ c, f, level, onClose, eq, rolls, cases, onCase }: { c: CauseCand; f: CauseFamily; level: number; onClose: () => void; eq: string; rolls: string[];
  cases: CauseCase[]; onCase: () => void }) {
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const going = useRef(false); // (N10: a second click before the first answer came back sent a second row)
  const mine = cases.filter((x) => x.candidate === c.id && x.family === f.key);
  const answer = (a: CauseCase['answer']) => {
    if (going.current) return;
    going.current = true; countUse(`cause.case.${a}`); setBusy(true); setFail(null);
    // RC8 F · I5: the same answer again within a minute (no memo, same rolls) renews that line's time — no second line
    const prev = mine[mine.length - 1];
    const again = !!prev && !memo && !prev.memo && prev.answer === a && prev.rolls.join(',') === rolls.join(',') && Date.now() - Date.parse(prev.at) <= 60_000;
    void api.causeCaseAdd(eq, { family: f.key, candidate: c.id, answer: a, memo, rolls, again }).then(() => { setMemo(''); onCase(); })
      .catch((e: unknown) => setFail(`저장 못 함: ${e instanceof Error ? e.message : String(e)}`)).finally(() => { going.current = false; setBusy(false); });
  };
  // (1b — F-14: the steps are the server's, from the configured priors; an older answer without them: counted here as before)
  const local = (() => { const n0 = f.candidates.filter((x) => x.side === c.side).length || 1; let w1 = PRIOR[c.side] / n0;
    return { prior: PRIOR[c.side], n: n0, w0: w1, steps: Object.entries(c.bundles).map(([b, p]) => { w1 *= 2 ** p; return [b, p, w1] as [string, number, number]; }) }; })();
  const st = c.stair ?? local;
  const { n, w0 } = st;
  return (
    <section className="panel cause-stair" data-testid="cause-stair">
      <div className="row"><b>{c.id} {Lko(`hyp_${c.id}`)} — 근거 풀이</b><button type="button" className="btn sm" style={{ marginLeft: 'auto' }} onClick={onClose}>닫기</button></div>
      <StairPicture st={st} p={c.p} pct={level <= 1 ? c.strength : c.pct} range={c.range_p ?? null} />{/* (rc10 #12 · U-187: the steps as a staircase first — the step words behind '자세히') */}
      <div className="small" data-testid="cause-stair-line">점수 {c.score}{level <= 1 ? ' (근거 수준 1: −4 ~ +2 로 막음)' : ' (−4 ~ +4 로 막음)'} → 모든 무게의 합으로 나누어 {level <= 1 ? <b>{c.strength}</b> : <><b>{c.pct}</b> (범위 {c.range[0]} ~ {c.range[1]})</>}{c.lean ? ` · 근거 하나에 크게 기댐(${c.lean})` : ''}</div>
      <details className="small" data-testid="cause-stair-more"><summary className="muted" style={{ cursor: 'pointer' }}>자세히 — 걸음마다</summary>
        <ol>
          <li>출발: {SIDE[c.side]} 사전 몫 {Math.round(st.prior * 100)} % ÷ 후보 {n} = 무게 {fmt(w0, 3)}</li>
          {st.steps.map(([b, p, w]) => <li key={b} data-testid="cause-stair-step">{b}: {p > 0 ? `+${p} → × ${2 ** p}` : `${p} → ÷ ${2 ** -p}`} = 무게 {fmt(w, 3)}</li>)}
        </ol>
      </details>
      {c.check && <div className="small">더 확인할 것: {c.check}</div>}
      <div className="row small" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }} data-testid="cause-case">
        <b>확인해 보니</b>
        <input type="text" className="input" style={{ flex: '1 1 240px' }} placeholder="메모 (무엇을 보았나)" value={memo} onChange={(e) => setMemo(e.target.value)} data-testid="cause-case-memo" />
        {(['맞음', '아님', '모름'] as const).map((a) => <button key={a} type="button" className="btn sm" disabled={busy} data-testid={`cause-case-${a}`} onClick={() => answer(a)}>{a}</button>)}
      </div>
      {fail && <div className="small warn-txt" role="alert">{fail}</div>}
      {mine.length > 0 && <ul className="small" data-testid="cause-case-list">{mine.map((x) => <li key={x.id}>{localTime(x.at)} · <b>{x.answer}</b>{x.memo ? ` — ${x.memo}` : ''}{' '}
        <CaseDelete eq={eq} id={x.id} onDone={onCase} /></li>)}</ul>}
    </section>);
}

/** RC7 N10: take one checked candidate back (one click — a second click while it goes is ignored). */
function CaseDelete({ eq, id, onDone }: { eq: string; id: string; onDone: () => void }) {
  const [state, setState] = useState<'idle' | 'going' | 'failed'>('idle');
  return <button type="button" className="btn sm" data-testid="cause-case-delete" disabled={state === 'going'} title="이 확인을 지웁니다"
    onClick={() => { if (state === 'going') return; setState('going'); void api.causeCaseDelete(eq, id).then(onDone, () => setState('failed')); }}>
    {state === 'going' ? '지우는 중…' : state === 'failed' ? '못 지움 — 다시' : '지우기'}</button>;
}

function tabMark(d: Cause, k: string): string {
  if (d.tabs) return k in d.tabs ? (d.tabs[k] ? ' ✔' : ' –') : ''; // (1b — F-14: the server's; an older answer: the rule below)
  const has = (key: string) => d.families.some((f) => f.key === key);
  const m: Record<string, boolean> = { eq_roll: d.level >= 2, position: has('settle') || has('radius'), sway: has('sway'), camera: has('cam_flip') || has('cam_noise') || has('cam_step'),
    timeline: d.rolls.length >= 2, restart: has('settle'), jig: has('jig') };
  return k in m ? (m[k] ? ' ✔' : ' –') : '';
}

/** U-183 D: the shake card's numbers — asked when the camera tab shows a noisy camera (one equipment's answer). */
function ShakeCardFor({ eq, cam, loud, of }: { eq: string; cam: number; loud?: string[]; of?: number }) {
  const [sig] = useAsync(() => api.camSigma(eq), [eq]);
  return Number.isFinite(cam) ? <CamShakeCard eq={eq} cam={cam} sig={sig ?? null} loud={loud} of={of} /> : null;
}

function TabBody({ tab, d, cases, others, onData, onCase, onRolls, onFp, onAnim, onWhatif }: { tab: string; d: Cause; cases: CauseCase[]; others: CauseCase[]; onData: () => void; onCase: () => void; onRolls?: (r: string[]) => void; onFp?: (rolls: string[], cam: string, axis: 'x' | 'y', turn?: number) => void; onAnim?: (rolls: string[], cam: string, turn: number) => void; onWhatif?: (rolls: string[], cam: string, turn: number) => void }) {
  const fam = (k: string) => d.families.find((x) => x.key === k);
  const toLead = useWinHost()?.toLead; // (걸음 0 S7 자리 잡기 §4 나)
  const head = (what: string) => <div className="small muted" style={{ marginBottom: 6 }}>{what}</div>;
  if (tab === 'eq_roll') {
    const modes = ['Tx', 'Ty', 'Sx', 'Sy', 'Ax', 'By', 'Kx', 'Ky'];
    return (<div data-testid="cause-eqroll">{head(`가르는 것: 모든 롤에 공통인가(설비) 롤마다 다른가(롤) — 칸 = bar 안에서 자라는 양의 중앙값 (µm, 롤 × 모드) · 그 축의 설계 마진을 쓰는 몫 (%p, 1 %p 부터 적음 — ${(d.bounds ?? [2, 5, 10])[0]} %p 아래는 없음, ${(d.bounds ?? [2, 5, 10])[1]} · ${(d.bounds ?? [2, 5, 10])[2]} %p 에서 큼 · 등급 한 칸)`)}
      <table className="diag-table small"><thead><tr><th>롤</th><th>제품 모델</th><th>bar</th>{modes.map((m) => <th key={m}>{Lko(`rtmode_${m}`)}</th>)}<th>흔들림</th></tr></thead>
        <tbody>{d.rolls.map((r) => (<tr key={r.roll}><td>{r.roll}</td><td>{r.model}</td><td>{r.n_bars}</td>
          {modes.map((m) => { const v = r.E?.[m], pp = r.E_pct?.[m]; return <td key={m} style={{ background: v == null ? undefined : `rgba(${v > 0 ? '209,0,176' : '31,95,191'},${Math.min(0.6, Math.abs(v) / 5)})` }}>{v == null ? '—' : fmt(v, 2)}{pp != null && pp >= 1 && <span className="muted" data-testid="cause-eqroll-pct"> · {fmt(pp, 1)} %p</span>}</td>; })}
          <td>{r.jitter != null ? fmt(r.jitter, 2) : '—'}</td></tr>))}</tbody></table>
      {d.families.some((g) => g.per_roll.length) && <><div className="panel-title small" style={{ marginTop: 8 }}>판정표 — 현상마다 롤의 크기 (µm)</div>
        <JudgeStrips fams={d.families} />{/* (rc10 #10 · U-187: the table's numbers as a picture first — the table stays below) */}
        <table className="diag-table small" data-testid="cause-judge"><thead><tr><th>현상</th>{d.rolls.map((r) => <th key={r.roll} title={r.roll}>{r.roll.split('@')[0].slice(-4)}</th>)}<th>공통</th><th>롤마다</th><th>크기(T5)</th><th>모양(T13)</th><th>판정</th></tr></thead>
          <tbody>{d.families.filter((g) => g.per_roll.length).map((g) => (<tr key={g.key}><td>{g.title}</td>
            {d.rolls.map((r, i) => <td key={r.roll}>{g.per_roll[i] != null ? fmt(g.per_roll[i]!, 1) : '—'}</td>)}
            <td>{g.share.common != null ? fmt(g.share.common, 1) : '—'}</td><td>{g.share.spread != null ? `±${fmt(g.share.spread, 1)}` : '—'}</td>
            <td>{say(g.tests.T5)}</td><td>{say(g.tests.T13, '—')}</td><td>{g.verdict}</td></tr>))}</tbody></table></>}
      {d.level < 2 && <div className="small muted">롤이 3개 미만 — [같은 설비의 최근 10개] 로 더하면 가를 수 있음</div>}</div>);
  }
  if (tab === 'position') {
    const g = fam('settle') ?? fam('radius'), st = fam('settle');
    // (걸음 0 S7 자리 잡기 §2 · 변하는 모양 §A-2: the cards first — the larger change above · the rest below as it was)
    const rd = fam('radius'), sz = (x: { per_roll: (number | null)[] } | undefined) => Math.max(0, ...(x?.per_roll ?? []).map((v) => Math.abs(v ?? 0)));
    const cs = [st ? { k: 's', n: sz(st), el: <SettleCard key="s" eq={d.equip_id} f={st} rolls={d.rolls} onRoll={toLead} /> } : null, rd ? { k: 'r', n: sz(rd), el: <RadiusCard key="r" eq={d.equip_id} f={rd} rolls={d.rolls} onRoll={toLead} /> } : null].filter((x): x is { k: string; n: number; el: JSX.Element } => !!x);
    const card = cs.length ? <>{cs.sort((a, b) => b.n - a.n).map((x) => x.el)}</> : null;
    if (!g?.curves?.length) return <div className="small muted">{head('가르는 것: 롤 바깥쪽(처음)과 심 쪽(끝) — 롤 위치(풀린 비율)로 겹침')}롤 위치에 따라 변하는 것을 찾지 못함</div>;
    return (<div data-testid="cause-position">{card}{head(`가르는 것: 롤 위치에 따른 모양이 롤마다 같은가 · 반지름(1/r)을 따르는가 — ${Lko(`rtmode_${g.mode ?? 'Sx'}`)} 의 시작값, 가로 = 풀린 비율 0 % (바깥) ~ 100 % (심)`)}
      <Overlay curves={g.curves} />
      <div className="small row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }} data-testid="cause-position-line">모양: {say(g.tests.shape ?? g.tests.T13, '—')} ·{/* (rc10 #37 · U-187: the test as a circle — the words kept as its key) */}
        <TestMark k="T17" v={g.tests.T17} label={`반지름을 따르는가(T17): ${say(g.tests.T17, '판정 불가 — 롤 치수(심 · 바깥 지름)가 필요 (D14)')}`} /></div></div>);
  }
  if (tab === 'sway') {
    const g = fam('sway');
    return (<div data-testid="cause-sway">{g && <SwayCard eq={d.equip_id} f={g} rolls={d.rolls} onRoll={toLead} />}{head('가르는 것: 가이드 · 롤러(주기가 늘 같음)인가 감김(주기가 풀릴수록 짧아짐)인가 — 2층보다 짧은 주기는 볼 수 없음')}
      {g ? <><div className="small" data-testid="cause-sway-line">주기 약 {(g as { period?: number }).period ?? g.period_layers ?? '—'}층 · 주기의 변화(T12) {say(g.tests.T12)} · 롤마다의 진폭(T5) {say(g.tests.T5)}{(g as { end_ratio?: number | null }).end_ratio != null ? ` · 끝 ÷ 처음 ${(g as { end_ratio?: number }).end_ratio}` : ''}
          {(g as { read?: string }).read === 'unwind_roll' && <span data-testid="cause-sway-read"> · 풀림 롤 한 바퀴와 비슷한 주기 — 감김(롤) 쪽을 먼저(보는 법 · 판정 아님)</span>}</div>
        {(g.ridges ?? []).length > 0 && <div data-testid="cause-sway-ridges"><Ridge rows={swayRidges(g.ridges ?? [], d.rolls)} width={560} height={Math.min(260, 40 + 26 * (g.ridges ?? []).length)} x0={0} x1={1} unit=" 층" testid="cause-sway-ridge" fmt={(v) => v.toFixed(0)} />{/* (rc10 #37 · U-187: a ridge per roll — the period along the roll; the table behind '자세히') */}
          <div className="small muted">읽는 법: 한 줄 = 롤 하나(아래가 먼저) · 가로 = 롤 안의 자리(처음 → 끝) · 높이 = 그 자리의 주기(층 · 구석의 자 · 평평 = 롤 안에서 주기가 같음 · 줄에 올리면 수)</div>
          <details data-testid="cause-sway-more"><summary className="small muted" style={{ cursor: 'pointer' }}>자세히 — 자리마다 주기의 표</summary>
            <table className="diag-table small"><tbody>{(g.ridges ?? []).map((rd, i) => <tr key={i}><td>{d.rolls[i]?.roll}</td><td>{rd.map((p) => (p ? p : '·')).join(' ')}</td></tr>)}</tbody></table></details></div>}</>
        : d.sway_note?.note === 'small' ? <div className="small muted" data-testid="cause-sway-small">있음 — 작음 ±{d.sway_note.amp ?? '—'} µm · 주기 {d.sway_note.period ?? '—'} 층 (롤 {d.sway_note.small_rolls ?? 0} · 진폭 1 µm 아래 — 찾은 것 · 판정에 올리지 않음)</div>
        : d.sway_note?.note === 'parity' ? <div className="small muted" data-testid="cause-sway-parity">홀 · 짝의 차가 bar 안에서 크게 바뀜 ±{d.sway_note.amp ?? '—'} µm — 사행이 아님 · 홀짝 갈라짐 · Datum 진단을 보세요</div>
        : <div className="small muted">사행(이동 CD 의 주기)을 찾지 못함</div>}</div>);{/* (사행 §8 굳힘 2 · 4) */}
  }
  if (tab === 'camera') {
    const fl = fam('cam_flip'), nz = fam('cam_noise'), st = fam('cam_step'), cam = d.camera;
    const tint = (bad: boolean) => (bad ? { background: 'rgba(209,0,176,0.25)' } : undefined);
    // RC7 6-1: the table pools the rolls — a "반대" counts (pink) only when every readable roll says so; else it is the
    // jitter's ("읽을 수 없음", grey)
    const kept = new Set((fl?.tests.relation as string[] | undefined) ?? []);
    const bands = cam?.bands ?? [];
    // (U-183 A: the readable rolls differ in sign — the pooled value means nothing: its cell dim, said under the table)
    const mixed = cam ? cam.channels.flatMap((ch, c) => [0, 1].filter((ax) => mixedSign(bands, c, ax)).map((ax) => `${ch} ${'XY'[ax]}`)) : [];
    const relCell = (ch: string, a: 'X' | 'Y', v: number | null | undefined) => {
      const low = v != null && v <= -0.6, ok = kept.has(`${ch} ${a}`), mx = mixed.includes(`${ch} ${a}`);
      return <td key={a} data-testid="cause-rel-cell" data-flip={low ? (ok ? 'kept' : 'unread') : ''} data-mixed={mx ? 1 : undefined} style={mx ? { opacity: 0.45 } : low && !ok ? { color: '#8A93A0' } : tint(low && ok)}>
        {v ?? '—'}{low && !ok ? ' (읽을 수 없음)' : ''}</td>;
    };
    return (<div data-testid="cause-camera">{head('가르는 것: 카메라의 설치 · 인식(측정)인가 실제 변형인가 — 측정값은 고치지 않고 보이기만 함')}
      {cam && fl && (fl.tests.turn ? <CamTurnCard eq={d.equip_id} f={fl} rolls={d.rolls} onFp={onFp} onAnim={onAnim} onWhatif={onWhatif} /> : <CamFlipCard eq={d.equip_id} f={fl} bands={bands} channels={cam.channels} onFp={onFp} />)}{/* (U-196: a turned installation · the switch off: the per-axis card) */}
      {cam && <TurnLinesList lines={(cam as unknown as { turns?: TurnLines }).turns} />}
      {cam && fl && <CamGrid pairs={(fl as unknown as { pairs?: (number | null)[][][] }).pairs} channels={cam.channels} flipped={(fl.tests.relation as string[] | undefined) ?? []} />}{/* (W-1: the correlation grid under the card) */}{/* (U-183 D: the field card first — the tables below as they were) */}
      {nz && <ShakeCardFor eq={d.equip_id} cam={Number(nz.tests.T15)} loud={(nz.tests.rolls as string[] | undefined) ?? []} of={Number(nz.tests.of_rolls ?? 0)} />}{/* (검토 S7-96 §2-2: the rolls the judgement saw loud) */}
      {cam && bands.length > 1 && <CamBand bands={bands} channels={cam.channels} onRolls={onRolls} />}
      {cam && <CamDots cam={cam} flipped={(fl?.tests.relation as string[] | undefined) ?? []} loud={nz ? Number(nz.tests.T15) : null} nRolls={d.rolls.length} />}{/* (rc10 #36 · U-187: the tables' numbers as one picture first — the tables behind '자세히') */}
      {cam?.per_roll_flip && cam.per_roll_flip.length > 1 && <FlipGrid rows={cam.per_roll_flip} channels={cam.channels} />}{/* (rc10 N6 · U-187: the per-roll words as a roll × camera grid under the camera columns) */}
      {mixed.length > 0 && <div className="small warn" data-testid="cause-cam-mixed" data-n={mixed.length}>{cam && mixed.length >= cam.channels.length * 2 ? '모든 카메라 · 축' : mixed.join(' · ')}: 롤마다 다름 — 합친 값은 뜻이 없음 · 위의 롤의 띠로 갈라 보세요</div>}{/* (검토 S7-96 §2-1: all eight — not a list of names) */}
      {cam && <details data-testid="cause-cam-more"><summary className="small muted" style={{ cursor: 'pointer' }}>자세히 — 관계 · 흔들림 · 시작값의 표</summary>
      {cam && <table className="diag-table small" data-testid="cause-cam-table"><thead><tr><th>카메라</th><th>다른 셋과의 관계 X</th><th>관계 Y</th><th>고유 흔들림 (가운데 = 1)</th></tr></thead>
        <tbody>{cam.channels.map((ch, c) => { const rx = cam.relation?.[c]?.[0], ry = cam.relation?.[c]?.[1], nzv = cam.noise?.[c]; return (
          <tr key={ch}><td>{ch}</td>{([['X', rx], ['Y', ry]] as const).map(([a, v]) => relCell(ch, a, v))}<td style={tint(nzv != null && nzv >= 1.5)}>{nzv ?? '—'}</td></tr>); })}</tbody></table>}
      <div className="small muted">관계 = 다른 세 카메라의 움직임에 대한 이 카메라의 움직임(1 = 함께, −1 = 반대 — 축이 뒤집혔을 수 있음)</div>
      {cam && cam.start_offset.length > 1 && <table className="diag-table small" data-testid="cause-cam-starts"><thead><tr><th>롤</th>{cam.channels.flatMap((ch) => [`${ch} X`, `${ch} Y`]).map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{cam.start_offset.map((row, i) => <tr key={i}><td>{d.rolls[i]?.roll}</td>{[0, 4, 1, 5, 2, 6, 3, 7].map((j) => <td key={j}>{row[j] != null ? fmt(row[j]!, 1) : '—'}</td>)}</tr>)}</tbody></table>}
      {cam && cam.start_offset.length > 1 && <div className="small muted">칸 = 롤의 시작값이 같은 축의 다른 카메라 평균에서 떨어진 양(µm) — 한 열만 롤 사이에서 뛰면 그 카메라를 만진 것일 수 있음</div>}
      </details>}
      <div className="small">돌아가 설치됨: {fl ? turnedText(fl.tests.relation) : '없음'}{fl?.note ? ` — ${fl.note}` : ''}</div>
      {cam?.unreadable && cam.unreadable.length > 0 && <ul className="small" data-testid="cause-cam-unreadable">{cam.unreadable.map((u, i) => <li key={i}>{u.roll} · {u.camera} {u.axis}: {u.why}</li>)}</ul>}
      <div className="small">한 대만 흔들림(T15): {nz ? `카메라 ${Number(nz.tests.T15) + 1}번 · 큰 제품 모델 ${((nz.tests.models as string[] | undefined) ?? []).join(', ') || '—'}` : '없음'}</div>
      <div className="small">롤 경계에서 한 대의 시작값이 뜀: {st ? `신호 ${String((st.tests.step as { signal: number })?.signal)} · 롤 ${String((st.tests.step as { at_roll: number })?.at_roll)} 부터` : '없음'}</div></div>);
  }
  if (tab === 'timeline') {
    return (<div data-testid="cause-timeline">{head('가르는 것: 언제부터인가 · 무엇을 한 뒤인가 — 롤 하나가 점 하나 (날짜 순)')}
      <RollDates rolls={d.rolls} records={d.records ?? []} kinds={KIND} />{/* (rc10 #37 · U-187: the rolls on their dates · the records as ticks — the table behind '자세히') */}
      <details data-testid="cause-timeline-more"><summary className="small muted" style={{ cursor: 'pointer' }}>자세히 — 롤마다 시작 · 이동 · 흔들림의 표</summary>
      <table className="diag-table small"><thead><tr><th>롤</th><th>시작</th><th>시작값 이동 MD</th><th>자라는 양 이동 MD</th><th>흔들림</th></tr></thead>
        <tbody>{d.rolls.map((r) => <tr key={r.roll}><td>{r.roll}</td><td>{(r.t0 ?? '').slice(0, 16)}</td><td>{r.D0?.Tx != null ? fmt(r.D0.Tx, 2) : '—'}</td><td>{r.E?.Tx != null ? fmt(r.E.Tx, 2) : '—'}</td><td>{r.jitter != null ? fmt(r.jitter, 2) : '—'}</td></tr>)}</tbody></table></details>
      <div className="panel-title small" style={{ marginTop: 8 }}>설비 기록 (D8 — [자료] 에서 넣음)</div>
      {(d.records ?? []).length ? <ul className="small" data-testid="cause-timeline-records">{(d.records ?? []).map((r) => {
        const next = d.rolls.find((x) => (x.t0 ?? '') >= r.at);
        return <li key={r.id}><b>{r.at.replace('T', ' ')}</b> · {KIND[r.kind]}{r.memo ? ` — ${r.memo}` : ''} <span className="muted">{next ? `(롤 ${next.roll} 앞)` : '(고른 롤 뒤)'}</span></li>; })}</ul>
        : <div className="small muted">설비 기록이 없음 — [자료] 의 설비 기록 표에 정지 사유 · 유지보수 · 카메라 조정 날짜를 넣으면 여기에 롤과 함께</div>}</div>);
  }
  if (tab === 'restart') {
    const g = fam('settle');
    return (<div data-testid="cause-restart">{g && <SettleCard eq={d.equip_id} f={g} rolls={d.rolls} onRoll={toLead} />}{head('가르는 것: 열 · 안정(정지 뒤 다시 나옴)인가 시트(안 나옴)인가')}
      {g ? <div className="small row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }} data-testid="cause-restart-line">정지 {String((g as { stops?: number }).stops ?? 0)}번 ·{/* (rc10 #37 · U-187: the tests as circles — the words kept as their keys) */}
        <TestMark k="T4" v={g.tests.T4} label={`정지 뒤(T4) ${say(g.tests.T4, '판정 불가 — 롤 안의 긴 정지가 필요 (D2)')}`} /> ·
        <TestMark k="T14" v={g.tests.T14} label={`정지 길이와 크기(T14) ${say(g.tests.T14, '판정 불가 — 긴 정지 3번 이상')}`} /></div>
        : <div className="small muted">롤 초반의 자리 잡기를 찾지 못함</div>}</div>);
  }
  if (tab === 'jig') {
    const g = fam('jig');
    return (<div data-testid="cause-jig">{head('가르는 것: 받침 · 지그(bar 번호의 주기) — 받침 번호가 DB 에 있으면 받침별로')}
      {g ? <div className="small">시작값이 bar {String(g.tests.T16)}개마다 되풀이 — 받침이 {String(g.tests.T16)}개일 수 있음</div> : <div className="small muted">bar 번호의 주기 없음</div>}</div>);
  }
  if (tab === 'similar') {
    const keys = new Set(d.families.map((g) => g.key));
    const rows = others.filter((x) => keys.has(x.family));
    return (<div data-testid="cause-similar">{head('같은 현상을 다른 설비에서 확인한 사례 — 이 데이터셋의 확정 사례')}
      {rows.length ? <ul className="small">{rows.map((x) => <li key={x.at + x.eq + x.candidate}>{x.eq} · {localTime(x.at)} · {Lko(`hyp_${x.candidate}`)} · <b>{x.answer}</b>{x.memo ? ` — ${x.memo}` : ''}</li>)}</ul>
        : <div className="small muted">아직 없음 — 다른 설비에서 같은 현상의 후보를 확인하면 여기에 모임</div>}</div>);
  }
  if (tab === 'impact') {
    const rows = d.families.flatMap((g) => g.candidates.filter((c) => c.p >= 0.05).map((c) => ({ g, c }))).sort((a, b) => b.c.p - a.c.p).slice(0, 8);
    return (<div data-testid="cause-impact">{head('먼저 확인할 것 — 추정 확률 순 (영향 · 확인하기 쉬움은 현장 확인 뒤 더함)')}
      <div className="small" data-testid="cause-check-level" data-level={d.level} style={{ color: 'var(--text-2)', margin: '2px 0 6px' }}>근거 수준 {'●'.repeat(d.level ?? 0)}{'○'.repeat(Math.max(0, 5 - (d.level ?? 0)))} · 막대 = 추정 확률(수염 = 범위) · ● 받침 · ○ 반대</div>{/* (rc10 #5 · U-187: the evidence as pictures — the table's own numbers) */}
      <ol className="small">{rows.map(({ g, c }) => { const [r] = checkRows([c]), W = 140;
        return <li key={g.key + c.id} data-testid="cause-check" data-id={c.id} data-p={c.p} data-sup={r.sup} data-opp={r.opp} style={{ marginBottom: 4 }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}><b style={{ minWidth: 120 }}>{Lko(`hyp_${c.id}`)}</b>
            <svg width={W + 4} height={14} data-testid="cause-check-bar" data-p={c.p}><rect x={2} y={4} width={W} height={6} fill="currentColor" fillOpacity={0.12} />
              <rect x={2} y={4} width={px(c.p, W)} height={6} fill="currentColor" fillOpacity={0.7} />
              {r.lo != null && r.hi != null && <line x1={2 + px(r.lo, W)} x2={2 + px(r.hi, W)} y1={12} y2={12} stroke="currentColor" strokeWidth={1.2} />}</svg>
            <span style={{ minWidth: 40 }}>{c.pct}</span>
            <span data-testid="cause-check-dots" aria-label={`받침 ${r.sup} · 반대 ${r.opp}`}>{'●'.repeat(r.sup)}{'○'.repeat(r.opp)}</span>
            <span className="muted">{g.title}</span></div>
          <div style={{ color: 'var(--text-2)' }}>{c.check ?? '—'}</div></li>; })}</ol>
      <CopyReport d={d} /></div>);
  }
  return (<div data-testid="cause-data">{head('더 필요한 자료 — 넣으면 다시 계산')}
    <ul className="small">
      {d.level < 2 && <li>같은 설비의 다른 롤 3개 이상 — 공통인가 롤마다인가 (롤 고르기)</li>}
      {d.families.some((g) => g.needs?.includes('D14')) && <li>롤 치수: 심 · 바깥 지름 — 반지름(1/r)을 따르는가 (T17) <span className="muted">· 넣는 곳: 아래 롤 이력 표</span></li>}
      <li>정지의 사유, 유지보수 · 카메라 조정 날짜 <span className="muted">· 넣는 곳: 아래 설비 기록 표</span></li>
    </ul>
    <RollHistoryTable eq={d.equip_id} rolls={d.rolls.map((r) => r.roll)} dims={d.roll_dims ?? null} onSaved={onData} />
    <EquipRecordTable eq={d.equip_id} onSaved={onData} />
    <div className="panel-title small" style={{ marginTop: 8 }}>설정에 넣는 것</div>
    <table className="diag-table small" data-testid="cause-settings-places"><tbody>
      <tr><td>D4 마크 간격 a · b</td><td>카메라 자리 — <code>data/meta/pattern_nominal/모델.json</code></td></tr>
      <tr><td>D4 층 두께</td><td><code>config/rolltrend_overrides.json</code> 의 <code>physics.layer_thickness_um</code></td></tr>
      <tr><td>D5 필름 두께 · 탄성률 · 열 · 흡습 팽창 계수</td><td>같은 곳의 <code>physics.film_thickness_um · film_modulus_gpa · cte_ppm_per_c · che_ppm_per_rh</code></td></tr>
      <tr><td>D6 층당 이송 길이 · 롤러 둘레</td><td>같은 곳의 <code>physics.feed_mm_per_layer · roller_circumference_mm</code></td></tr>
      <tr><td>D13 설비의 정렬 방식(S1 ~ S10)</td><td className="muted">넣는 곳 없음 — 다음 판(설비 담당에게 물을 것)</td></tr>
    </tbody></table>
    <div className="panel-title small" style={{ marginTop: 8 }}>확정 사례 — 이 설비</div>
    {cases.length ? <ul className="small" data-testid="cause-cases">{cases.map((x) => <li key={x.id}>{localTime(x.at)} · {Lko(`hyp_${x.candidate}`)} · <b>{x.answer}</b>{x.memo ? ` — ${x.memo}` : ''}{' '}
      <CaseDelete eq={d.equip_id} id={x.id} onDone={onCase} /></li>)}</ul>
      : <div className="small muted">아직 없음 — 후보를 눌러 근거 풀이에서 [맞음 · 아님 · 모름]</div>}</div>);
}

const KIND: Record<EquipRecord['kind'], string> = { stop: '긴 정지 (사유)', maintenance: '유지보수', camera: '카메라 조정', consumable: '소모품 교체', other: '기타' };

/** 7-5' D7 · D14 the roll history table: one line a chosen roll, written by hand (the sizes reach T17). */
function RollHistoryTable({ eq, rolls, dims, onSaved }: { eq: string; rolls: string[]; dims: { core_mm: number; outer_mm: number; n: number } | null; onSaved: () => void }) {
  const [h, , , reload] = useAsync(() => api.rollHistory(eq, rolls), [eq, rolls.join(',')]);
  const [edit, setEdit] = useState<Record<string, RollHistory>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const row = (r: string): RollHistory => ({ ...(h?.history[r] ?? {}), ...(edit[r] ?? {}) });
  const set = (r: string, k: keyof RollHistory, v: string) => setEdit((e) => ({ ...e, [r]: { ...(e[r] ?? {}), [k]: v } as RollHistory }));
  const save = async () => {
    try {
      for (const r of Object.keys(edit)) await api.rollHistorySet(eq, r, row(r));
      setEdit({}); setMsg('저장함 — 다시 계산'); forgetCached('/roll-history'); reload(); onSaved();
    } catch (e) { setMsg(`저장 못 함: ${(e as Error).message.split(' — ').slice(-1)[0]}`); }
  };
  const cell = (r: string, k: keyof RollHistory, w: number, ph = '') => (
    <td><input className="input sm" style={{ width: w }} placeholder={ph} value={String(row(r)[k] ?? '')} data-testid={`rh-${k}`} onChange={(e) => set(r, k, e.target.value)} /></td>);
  return (
    <div data-testid="cause-roll-history" style={{ marginTop: 8 }}>
      <div className="panel-title small">롤 이력 표 (D7 · D14 — 롤마다 손으로) {dims && <span className="chip" data-testid="rh-dims">반지름 시험(T17)에 씀: 심 {dims.core_mm} · 바깥 {dims.outer_mm} mm (롤 {dims.n}개)</span>}</div>
      <table className="diag-table small"><thead><tr><th>롤</th><th>제조일</th><th>보관(일)</th><th>인쇄 로트</th><th>감긴 방향</th><th>심 지름 mm</th><th>바깥 지름 mm</th><th>메모</th></tr></thead>
        <tbody>{rolls.map((r) => (<tr key={r}><td>{r}</td>{cell(r, 'made', 96, 'YYYY-MM-DD')}{cell(r, 'stored_days', 56)}{cell(r, 'print_lot', 80)}
          <td><select className="select sm" value={row(r).wound ?? ''} data-testid="rh-wound" onChange={(e) => set(r, 'wound', e.target.value)}>
            <option value="">—</option><option value="outer_first">바깥 = 인쇄의 시작</option><option value="outer_last">바깥 = 인쇄의 끝</option></select></td>
          {cell(r, 'core_mm', 64)}{cell(r, 'outer_mm', 64)}{cell(r, 'memo', 140)}</tr>))}</tbody></table>
      <div className="row" style={{ gap: 6, marginTop: 4 }}><button type="button" className="btn sm" data-testid="rh-save" disabled={!Object.keys(edit).length} onClick={() => { void save(); }}>저장</button>
        {msg && <span className="small" data-testid="rh-msg">{msg}</span>}</div>
    </div>);
}

/** 7-5' D8 the equipment record table: stop reasons, maintenance, camera adjustments — added, listed, deleted. */
function EquipRecordTable({ eq, onSaved }: { eq: string; onSaved: () => void }) {
  const [list, , , reload] = useAsync(() => api.equipRecords(eq), [eq]);
  const [at, setAt] = useState(''), [kind, setKind] = useState<EquipRecord['kind']>('maintenance'), [memo, setMemo] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const done = () => { forgetCached('/equip-records'); reload(); onSaved(); };
  const add = async () => {
    try { await api.equipRecordAdd(eq, { at, kind, memo }); setAt(''); setMemo(''); setMsg(null); done(); } catch (e) { setMsg(`넣지 못 함: ${(e as Error).message.split(' — ').slice(-1)[0]}`); }
  };
  return (
    <div data-testid="cause-equip-records" style={{ marginTop: 8 }}>
      <div className="panel-title small">설비 기록 표 (D8 — 설비 {eq})</div>
      <div className="row small" style={{ gap: 6, flexWrap: 'wrap' }}>
        <input type="datetime-local" className="input sm" value={at} data-testid="er-at" onChange={(e) => setAt(e.target.value)} />
        <select className="select sm" value={kind} data-testid="er-kind" onChange={(e) => setKind(e.target.value as EquipRecord['kind'])}>
          {(Object.keys(KIND) as EquipRecord['kind'][]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select>
        <input className="input sm" style={{ width: 240 }} placeholder="메모 (무엇을 했나 · 왜 멈췄나)" value={memo} data-testid="er-memo" onChange={(e) => setMemo(e.target.value)} />
        <button type="button" className="btn sm" data-testid="er-add" disabled={at.length < 10} onClick={() => { void add(); }}>넣기</button>
        {msg && <span className="warn-txt">{msg}</span>}
      </div>
      {list?.records.length ? <ul className="small" data-testid="er-list">{list.records.map((r) => (
        <li key={r.id}>{r.at.replace('T', ' ')} · <b>{KIND[r.kind]}</b>{r.memo ? ` — ${r.memo}` : ''} <button type="button" className="btn sm" aria-label="지우기" data-testid="er-del"
          onClick={() => { void api.equipRecordDelete(eq, r.id).then(done); }}>✕</button></li>))}</ul> : <div className="small muted">아직 없음</div>}
    </div>);
}

function Overlay({ curves }: { curves: number[][] }) { // (U-185: the charts' one set of controls — % across · values · Home)
  const W = 520, H = 160, P = 24, L = 44; // (L: the left room for the 12 px values — 검토 S8-27b ②)
  const z = useCardZoom({ full: [0, 100], plotX: L, plotW: W - L - P, valueW: L + 16, name: 'causepos', minSpan: 5 });
  const all = curves.flat().filter(Number.isFinite);
  if (!all.length) return null;
  const [lo, hi] = z.zoomV(Math.min(...all), Math.max(...all));
  const x = (pc: number) => L + ((pc - z.a) / Math.max(1e-9, z.b - z.a)) * (W - L - P);
  const y = (v: number) => H - P - ((v - lo) / (hi - lo || 1)) * (H - 2 * P);
  const note = outNote(z.zoomed, curves.reduce((n, c) => n + c.filter((v, j) => { const pc = ((j + 0.5) / c.length) * 100; return Number.isFinite(v) && (pc < z.a || pc > z.b || v < lo || v > hi); }).length, 0));
  return (
    <div ref={z.ref} style={{ width: W }} data-testid="cause-overlay-box" data-range={z.rangeAttr}>
    <svg width={W} height={H} role="img" aria-label="롤 위치로 겹친 선" data-testid="cause-overlay">
      <defs><clipPath id="cause-ov-clip"><rect x={L} y={P} width={W - L - P} height={H - 2 * P} /></clipPath></defs>
      <rect x={L} y={P} width={W - L - P} height={H - 2 * P} fill="none" stroke="var(--border)" />
      <g clipPath="url(#cause-ov-clip)">{curves.map((c, i) => <polyline key={i} fill="none" stroke="#5B6470" strokeOpacity={0.6} points={c.map((v, j) => `${x(((j + 0.5) / c.length) * 100)},${y(v)}`).join(' ')} />)}</g>
      <text x={L} y={H - 6} fontSize={12} fill="#8A93A0">{Math.round(z.a)} %{z.a < 0.5 ? ' (바깥)' : ''}</text><text x={W - P} y={H - 6} fontSize={12} fill="#8A93A0" textAnchor="end">{Math.round(z.b)} %{z.b > 99.5 ? ' (심)' : ''}</text>
      <text x={L - 4} y={P + 4} fontSize={12} fill="#8A93A0" textAnchor="end">{fmt(hi, 1)}</text><text x={L - 4} y={H - P} fontSize={12} fill="#8A93A0" textAnchor="end">{fmt(lo, 1)}</text>
      {note && <ZoomNote x={W - P - 4} y={P + 12} text={note} fill="#8A93A0" />}
    </svg></div>);
}


function CopyReport({ d }: { d: Cause }) {
  const [ok, setOk] = useState(false);
  const text = () => copyText(d, Lko);
  return <button type="button" className="btn sm" data-testid="cause-copy" onClick={() => { void navigator.clipboard?.writeText(text()).then(() => setOk(true)); }}>{ok ? '복사함' : '보고서 복사'}</button>;
}

/** rc10 #37: the sway's period along each roll as ridge rows (x = the window's place 0 ~ 1 · y = its period · a gap = NaN). */
function swayRidges(ridges: (number | null)[][], rolls: { roll: string }[]): RidgeRow[] {
  return ridges.map((rd, i) => ({ key: rolls[i]?.roll ?? String(i), label: (rolls[i]?.roll ?? String(i)).split('@')[0].slice(-6), x: rd.map((_, j) => (rd.length > 1 ? j / (rd.length - 1) : 0.5)), y: rd.map((v) => (v ? v : NaN)) }));
}
