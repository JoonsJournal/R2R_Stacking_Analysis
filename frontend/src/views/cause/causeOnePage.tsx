// S7-193a B · 판 9 (시안 S7c C1b): 원인 분석 한 장 — behind the switch '원인 분석 한 장' (off at first). Head (equipment · rolls ·
// bars · the picked finding's likeliest side · found n · its verdict) → where the problem is (the picked finding's sides as one band) ·
// effect on the grade (not in this answer — said) → the found things as tiles (glyph · title · its card's main number · a square a
// roll · its side) → the picked tile's field card whole (the plate cards of 판 2 · 3 · 4 · 12 · 13 — given by the cause view, the same
// card as its tab) → check first (the candidates' checks of the picked finding) · comparison (none yet — said) → more (the old
// tabs, as they were). Numbers = the cause answer's only (sides · per_roll · candidates) — nothing reckoned here.
import type { ReactNode } from 'react';
import type { Cause, CauseFamily } from '../../api';
import { useWinWords } from '../../lib/winStore';
import { GlyphPlain } from '../../components/GlyphPlain';
import { GLYPH_KEYS } from '../../lib/glyphs';
import { PLATE_BL, PLATE_OR } from '../../lib/cardPlate';
import { saveCardPng } from '../../lib/cardPng';
import { PlatePanel } from './platePanel';

type Side = { p: number; pct: string; range?: string[] };
const SIDE_ORDER = ['equip', 'roll', 'camera', 'other'] as const;
const SIDE_COLOUR: Record<string, string> = { equip: PLATE_OR, roll: PLATE_BL, camera: 'rgba(203,213,225,0.85)', other: 'rgba(100,116,139,0.85)' };
const size = (f: CauseFamily) => Math.max(0, ...f.per_roll.map((v) => Math.abs(v ?? 0)));

export function CauseOnePage({ d, fam, onFam, cardFor, onTab, onOld }: { d: Cause; fam: CauseFamily | null; onFam: (k: string) => void;
  cardFor: (f: CauseFamily) => ReactNode; onTab: (k: string) => void; onOld: () => void }) {
  const w = useWinWords();
  const sides = ((fam as unknown as { sides?: Record<string, Side> } | null)?.sides ?? {}) as Record<string, Side>;
  const sideWord = (k: string) => w(`baro.c1.side.${k}`, {}, ({ equip: '설비 쪽', roll: '롤 쪽', camera: '측정 쪽', other: '그 밖' } as Record<string, string>)[k] ?? k);
  const top = SIDE_ORDER.filter((k) => sides[k]).sort((a, b) => (sides[b]?.p ?? 0) - (sides[a]?.p ?? 0))[0];
  const nBars = d.rolls.reduce((a, r) => a + (r.n_bars ?? 0), 0);
  const fams = [...d.families].sort((a, b) => size(b) - size(a));
  const head = (
    <div className="row" style={{ gap: 22, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }} data-testid="c1-head">
      <b style={{ fontSize: 24 }} data-testid="c1-title">{w('baro.c1.title', { eq: d.equip_id }, `${d.equip_id} · 원인 분석`)}</b>
      <span className="chip warn" data-testid="c1-chip">{w('baro.c1.chip', { n: d.rolls.length, b: nBars.toLocaleString() }, `롤 ${d.rolls.length} · bar ${nBars.toLocaleString()}`)}</span>
      {top && <div><b style={{ fontSize: 24, color: SIDE_COLOUR[top] }} data-testid="c1-side">{`${sideWord(top)} ${sides[top].pct}`}</b><div className="small muted">{w('baro.c1.sideSub', {}, '고른 것의 가장 그럴듯한 쪽')}</div></div>}
      <div><b style={{ fontSize: 24 }} data-testid="c1-found">{w('baro.c1.found', { n: d.families.length }, `찾은 것 ${d.families.length}`)}</b><div className="small muted">{w('baro.c1.foundSub', {}, '큰 것부터 왼쪽에')}</div></div>
      {fam && <div><b style={{ fontSize: 20 }} data-testid="c1-verdict">{fam.verdict}</b><div className="small muted">{w('baro.c1.verdictSub', {}, '고른 것의 판정')}</div></div>}
      <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }} data-png-skip>
        <button type="button" className="btn sm" data-testid="c1-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=c1]'); if (el) void saveCardPng(el, `원인분석_${d.equip_id}`); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
        <button type="button" className="btn sm" data-testid="c1-old" onClick={onOld}>{w('baro.c1.old', {}, '자세히 ▸')}</button>
      </span>
    </div>);
  const where = (
    <PlatePanel testid="c1-where" title={w('baro.c1.where', {}, '어디의 문제인가 — 띠의 길이 = 그쪽일 가능성')} foot={fam ? w('baro.c1.whereFoot', { f: fam.title }, `고른 것(${fam.title})의 쪽`) : undefined}>
      {SIDE_ORDER.some((k) => sides[k]) ? (
        <div style={{ display: 'flex', height: 30, borderRadius: 4, overflow: 'hidden' }} data-testid="c1-sides">
          {SIDE_ORDER.filter((k) => sides[k]).map((k) => <div key={k} data-testid="c1-side-seg" data-side={k} title={`${sideWord(k)} ${sides[k].pct}`}
            style={{ flex: `${Math.max(0.02, sides[k].p)} 0 0`, background: SIDE_COLOUR[k], color: k === 'equip' || k === 'camera' ? '#111827' : '#0b1020', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>{`${sideWord(k)} ${sides[k].pct}`}</div>)}
        </div>) : <div className="small muted" data-testid="c1-sides-none">{w('baro.c1.noSides', {}, '없음 — 고른 것에 쪽의 수가 없음')}</div>}
    </PlatePanel>);
  const grade = (
    <PlatePanel testid="c1-grade" title={w('baro.c1.grade', {}, '등급에 준 영향 — 무엇부터 볼까')}>
      <div className="small muted" data-testid="c1-grade-none">{w('baro.c1.gradeNone', {}, '없음 — 이 답에 등급 영향의 수가 없음(영향 보기에서 셈)')}</div>
    </PlatePanel>);
  const tiles = (
    <PlatePanel testid="c1-tiles" title={w('baro.c1.tiles', {}, '찾은 것 — 누르면 아래의 판이 그 현상으로 바뀜 · 작은 칸 = 롤 하나(주황 = 그 롤에서 나옴)')}>
      {fams.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
        {fams.map((f) => { const on = f.key === fam?.key, s = ((f as unknown as { sides?: Record<string, Side> }).sides ?? {}) as Record<string, Side>, ts = SIDE_ORDER.filter((k) => s[k]).sort((a, b) => (s[b]?.p ?? 0) - (s[a]?.p ?? 0))[0];
          const hit = f.per_roll.map((v) => v != null && v !== 0), k = hit.filter(Boolean).length;
          return (
            <button key={f.key} type="button" data-testid="c1-tile" data-key={f.key} aria-pressed={on} onClick={() => onFam(f.key)}
              style={{ textAlign: 'left', border: `2px solid ${on ? PLATE_OR : 'var(--stroke-1)'}`, borderRadius: 8, padding: '10px 12px', background: 'transparent', color: 'inherit', cursor: 'pointer', minWidth: 0 }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>{GLYPH_KEYS.ph.includes(f.key) && <GlyphPlain set="ph" k={f.key} size={28} />}<b style={{ fontSize: 15 }}>{f.title}</b></div>
              <div style={{ fontSize: 18, fontWeight: 700, margin: '6px 0' }} data-testid="c1-tile-num">{f.share?.common != null ? `${f.share.common > 0 ? '+' : ''}${f.share.common.toFixed(1)} µm` : '–'}</div>
              <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', gap: 2 }}>{hit.map((h, i) => <span key={i} style={{ width: 10, height: 10, borderRadius: 2, background: h ? PLATE_OR : 'rgba(154,160,166,0.35)' }} />)}</span>
                <span className="small muted">{w('baro.c1.rollsK', { k, n: hit.length }, `롤 ${k} / ${hit.length}`)}</span>
                {ts && <span className="chip" style={{ marginLeft: 'auto' }}>{sideWord(ts)}</span>}
              </div>
            </button>); })}
      </div> : <div className="small muted" data-testid="c1-tiles-none">{d.none ? w('baro.c1.none', {}, '찾은 것 없음 — 롤마다 경향이 없음') : w('baro.c1.noCand', {}, '사전에 맞는 후보가 없음 — 찾은 모양이 가설의 기대와 맞지 않음')}</div>}
    </PlatePanel>);
  const card = fam ? cardFor(fam) : null;
  const picked = fam && (
    <div data-testid="c1-picked" data-key={fam.key} style={{ marginTop: 12 }}>
      {card ?? <PlatePanel testid="c1-picked-none" title={w('baro.c1.picked', { f: fam.title }, `고른 것 · ${fam.title}`)}>
        <div className="small muted">{w('baro.c1.noCard', {}, '이 현상의 판은 아직 — [자세히 ▸] 에서 그 탭으로')}</div></PlatePanel>}
    </div>);
  const checks = (fam?.candidates ?? []).map((c) => (c as unknown as { check?: string }).check).filter((x): x is string => !!x).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
  const bottom = (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 12 }}>
      <PlatePanel testid="c1-cmp" title={w('baro.c1.cmp', {}, '설비 · 모델끼리 견줌')}><div className="small muted">{w('baro.card.sway.p.cmpNone', {}, '없음 — 수가 아직 없음(설비 · 모델 사이의 셈은 걸음 0 뒤)')}</div></PlatePanel>
      <PlatePanel testid="c1-checks" title={w('baro.c1.checks', {}, '먼저 확인할 것 — 가까운 것부터 셋 · 답은 [자세히 ▸] 의 후보에서')}>
        {checks.length ? <div style={{ display: 'grid', gridTemplateColumns: `repeat(${checks.length}, minmax(0, 1fr))`, gap: 8 }}>
          {checks.map((c, i) => <div key={i} data-testid="c1-check" style={{ border: '1px solid var(--stroke-1)', borderRadius: 6, padding: '8px 10px', fontSize: 13 }}>{c}</div>)}
        </div> : <div className="small muted">{w('baro.c1.noChecks', {}, '없음 — 고른 것에 확인할 것이 적혀 있지 않음')}</div>}
      </PlatePanel>
    </div>);
  const more = (
    <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }} data-testid="c1-more" data-png-skip>
      <span className="small muted">{w('baro.c1.more', {}, '더 보기')}</span>
      {([['evidence', '증거의 표'], ['fishbone', '어골도'], ['sankey', '원인 흐름'], ['timeline', '설비 시간표'], ['data', '자료 넣기']] as const).map(([k, ko]) =>
        <button key={k} type="button" className="btn sm" data-testid={`c1-more-${k}`} onClick={() => { onTab(k); onOld(); }}>{w(`baro.c1.tab.${k}`, {}, ko)}</button>)}
    </div>);
  return (
    <div className="panel" data-testid="c1" style={{ padding: 16, marginTop: 8 }}>
      {head}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 12 }}>{where}{grade}</div>
      <div style={{ marginTop: 12 }}>{tiles}</div>
      {picked}{bottom}{more}
      <div className="small muted" style={{ marginTop: 8 }}>{w('baro.c1.foot', {}, '고른 것의 판 = 그 현상의 현장 카드 그대로 · 재료: 이미 셈한 원인 답(쪽 · 롤마다 크기 · 후보) — 새 셈 없음')}</div>
    </div>);
}
