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
import { swayRolls, type Sway } from './swayCard';
import { settleRolls } from './settleCard';
import { radiusRolls, type Radius } from './radiusCard';

type Side = { p: number; pct: string; range?: string[] };
const SIDE_ORDER = ['equip', 'roll', 'camera', 'other'] as const;
const SIDE_COLOUR: Record<string, string> = { equip: PLATE_OR, roll: PLATE_BL, camera: 'rgba(203,213,225,0.85)', other: 'rgba(100,116,139,0.85)' };
const size = (f: CauseFamily) => Math.max(0, ...f.per_roll.map((v) => Math.abs(v ?? 0)));
const sg = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`;
/** (S7-194 B-1) a tile's one line = its card's head (the card's own helpers · values) · its rolls (found = true) — the family's own
 *  (a turn: the camera's state per roll · a shake: the rolls the verdict saw · else the size per roll). */
function tileOf(f: CauseFamily, rollIds: string[], w: (k: string, sl: Record<string, string | number>, old: string) => string): { line: string | null; hits: boolean[] } {
  const per = f.per_roll.map((v) => v != null && v !== 0), T = f.tests as Record<string, unknown>;
  if (f.key === 'sway') { const s = swayRolls(f as Sway); const P = (f as Sway).period_layers ?? s?.rep.w.period; return { line: s ? w('baro.c1.tile.sway', { n: P ?? '–', a: s.amp.toFixed(1) }, `${P ?? '–'} 층마다 · ±${s.amp.toFixed(1)} µm`) : null, hits: per }; }
  if (f.key === 'settle') { const s = settleRolls(f as never); return { line: s ? w('baro.c1.tile.settle', { a: Math.abs(s.rep.A).toFixed(1), n: s.n ?? '–' }, `${Math.abs(s.rep.A).toFixed(1)} µm · ${s.n ?? '–'} 번째 bar`) : null, hits: per }; }
  if (f.key === 'radius') { const s = radiusRolls(f as Radius); return { line: s ? `X ${sg(s.dx)} · Y ${sg(s.dy)} µm` : null, hits: per }; }
  if (f.key === 'cam_flip' && Array.isArray(T.turn) && T.turn.length) {
    const t = T.turn[0] as { camera: string; turn?: number }, st = (T.states as { roll: string; cams: Record<string, string> }[] | undefined) ?? [];
    return { line: `${t.camera} · ${t.turn ?? '–'}°`, hits: st.length ? st.map((r) => /^r(90|180|270)$/.test(r.cams[t.camera] ?? '')) : per }; }
  if (f.key === 'cam_noise') { const cam = Number(T.T15), loud = new Set((T.rolls as string[] | undefined) ?? []);
    return { line: Number.isFinite(cam) ? `FP${cam + 1}` : null, hits: loud.size ? rollIds.map((r) => loud.has(r)) : per }; }
  if (f.key === 'cam_step') { const st = T.step as { signal?: number; at_roll?: number } | undefined; // (S7-195 B-6: the camera and the roll it jumps at)
    return { line: st?.at_roll != null ? w('baro.c1.tile.step', { cam: `FP${(st.signal ?? 0) + 1}`, r: st.at_roll }, `FP${(st.signal ?? 0) + 1} · 롤 ${st.at_roll} 부터`) : null, hits: st?.at_roll != null ? rollIds.map((_, i) => i + 1 >= st.at_roll!) : per }; }
  const big = Math.max(0, ...f.per_roll.map((v) => Math.abs(v ?? 0)));
  return { line: f.share?.common != null ? `${sg(f.share.common)} µm` : big > 0 ? `${big.toFixed(1)} µm` : null, hits: per };
}

export function CauseOnePage({ d, fam, onFam, cardFor, onTab, onOld, notRaised, onRolls }: { d: Cause; fam: CauseFamily | null; onFam: (k: string) => void;
  cardFor: (f: CauseFamily) => ReactNode; onTab: (k: string) => void; onOld: () => void; /** S7-195 B-5: '올리지 않은 것' (U-180) */ notRaised?: ReactNode;
  /** rc8 K6: a tile's roll square pressed → the window's rolls = that roll (the same path as '그 롤만으로 보기') */ onRolls?: (r: string[]) => void }) {
  const w = useWinWords();
  const sides = ((fam as unknown as { sides?: Record<string, Side> } | null)?.sides ?? {}) as Record<string, Side>;
  const sideWord = (k: string) => w(`baro.c1.side.${k}`, {}, ({ equip: '설비 쪽', roll: '롤 쪽', camera: '측정 쪽', other: '그 밖' } as Record<string, string>)[k] ?? k);
  const top = SIDE_ORDER.filter((k) => sides[k]).sort((a, b) => (sides[b]?.p ?? 0) - (sides[a]?.p ?? 0))[0];
  const nBars = d.rolls.reduce((a, r) => a + (r.n_bars ?? 0), 0);
  const fams = nBars > 0 ? [...d.families].sort((a, b) => size(b) - size(a)) : []; // (검토 S8-13b §2-2: no usable bar — the empty families not shown as found)
  // (S7-197 B-9: evidence level ≤ 1 — the rule the diagnosis page keeps (`one`): the verdict leads · the sides stay small and hatched)
  // (+ 12/13 seen on the big copy EQ106: level 2 (5 rolls) but the picked finding is in 1 roll — its verdict 'cannot tell' beside a big
  //  '롤 쪽 80 %'. The same '3 rolls' rule on the picked finding's own rolls (per_roll — numbers, not its sentence))
  const famRolls = fam ? fam.per_roll.filter((v) => v != null && v !== 0).length : 0;
  const one = d.level <= 1 || (!!fam && famRolls < 3);
  const HATCH = 'repeating-linear-gradient(135deg, rgba(154,160,166,0.35) 0 6px, rgba(154,160,166,0.15) 6px 12px)';
  const head = (
    <div className="row" style={{ gap: 22, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }} data-testid="c1-head">
      <b style={{ fontSize: 24 }} data-testid="c1-title">{w('baro.c1.title', { eq: d.equip_id }, `${d.equip_id} · 원인 분석`)}</b>
      <span className="chip warn" data-testid="c1-chip">{w('baro.c1.chip', { n: d.rolls.length, b: nBars.toLocaleString() }, `롤 ${d.rolls.length} · bar ${nBars.toLocaleString()}`)}</span>
      {one && <div><b style={{ fontSize: 24 }} data-testid="c1-cannot">{d.level <= 1 ? w('baro.c1.cannot', { n: d.rolls.length }, `가를 수 없음(롤 ${d.rolls.length}개)`) : w('baro.c1.cannotK', { k: famRolls, n: d.rolls.length }, `가를 수 없음(나온 롤 ${famRolls} / ${d.rolls.length})`)}</b>
        <div className="small muted">{top && nBars > 0 ? w('baro.c1.nearest', { s: `${sideWord(top)} ${sides[top].pct}` }, `가장 가까운 쪽 — ${sideWord(top)} ${sides[top].pct}`) : w('baro.c1.from3', {}, '롤 3 개부터 가름')}</div></div>}
      {!one && top && <div><b style={{ fontSize: 24, color: SIDE_COLOUR[top] }} data-testid="c1-side">{`${sideWord(top)} ${sides[top].pct}`}</b><div className="small muted">{w('baro.c1.sideSub', {}, '고른 것의 가장 그럴듯한 쪽')}</div></div>}
      <div><b style={{ fontSize: 24 }} data-testid="c1-found">{w('baro.c1.found', { n: fams.length }, `찾은 것 ${fams.length}`)}</b>{fams.length > 0 && <div className="small muted">{w('baro.c1.foundSub', {}, '큰 것부터 왼쪽에')}</div>}</div>
      {fam && !one && <div><b style={{ fontSize: 20 }} data-testid="c1-verdict">{fam.verdict}</b><div className="small muted">{w('baro.c1.verdictSub', {}, '고른 것의 판정')}</div></div>}
      <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }} data-png-skip>
        <button type="button" className="btn sm" data-testid="c1-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=c1]'); if (el) void saveCardPng(el, `원인분석_${d.equip_id}`); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
        <button type="button" className="btn sm" data-testid="c1-old" onClick={onOld}>{w('baro.c1.old', {}, '자세히 ▸')}</button>
      </span>
    </div>);
  const where = (
    <PlatePanel testid="c1-where" title={w('baro.c1.where', {}, '어디의 문제인가 — 띠의 길이 = 그쪽일 가능성')}>
      {SIDE_ORDER.some((k) => sides[k]) ? (() => { // (S7-194 B-2: the four sides to 100 % — what the answer leaves = '그 밖 · 모름' grey · only the largest side coloured)
        const segs = SIDE_ORDER.filter((k) => sides[k]).map((k) => ({ k, p: sides[k].p, word: `${sideWord(k)} ${sides[k].pct}` })), rest = Math.max(0, 1 - segs.reduce((a, x) => a + x.p, 0));
        const shown = segs.reduce((a, x) => a + (parseInt(x.word.replace(/^.*?(\d+)\s*%.*$/, '$1'), 10) || 0), 0); // (S7-196 §2: the last piece takes what the shown % leave — the band says 100)
        if (rest > 0.005) segs.push({ k: 'rest' as never, p: rest, word: `${w('baro.c1.side.rest', {}, '그 밖 · 모름')} ${Math.max(0, 100 - shown)} %` });
        const greys = ['rgba(148,163,184,0.55)', 'rgba(100,116,139,0.55)', 'rgba(71,85,105,0.6)', 'rgba(51,65,85,0.7)'];
        return (<div style={{ display: 'flex', height: 30, borderRadius: 4, overflow: 'hidden' }} data-testid="c1-sides">
          {segs.map((x, j) => <div key={x.k} data-testid="c1-side-seg" data-side={x.k} title={x.word}
            style={{ flex: `${Math.max(0.02, x.p)} 0 0`, background: one ? HATCH : x.k === top ? SIDE_COLOUR[top] : greys[j % greys.length], color: !one && x.k === top ? '#111827' : 'inherit', fontSize: 13, fontWeight: !one && x.k === top ? 700 : 500, display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', padding: '0 4px' }}>{x.word}</div>)}
        </div>); })() : <div className="small muted" data-testid="c1-sides-none">{w('baro.c1.noSides', {}, '없음 — 고른 것에 쪽의 수가 없음')}</div>}
      {one && SIDE_ORDER.some((k) => sides[k]) && <div className="small muted" data-testid="c1-where-hatch" style={{ marginTop: 6 }}>{w('baro.c1.hatchFoot', {}, '빗금 = 가를 수 없음 · 롤 3 개부터 색 띠')}</div>}
      {fam && <div className="small muted" data-testid="c1-where-foot" style={{ marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={fam.title}>{w('baro.c1.whereFoot', { f: fam.title }, `고른 것(${fam.title})의 쪽`)}</div>}{/* (S7-194 B-3: one line — '…' when long) */}
    </PlatePanel>);
  // (S7-197 B-11: '등급에 준 영향' · '설비 · 모델끼리 견줌' are always empty in rc7 — not drawn; '어디의 문제인가' takes the width)
  const tiles = (
    <PlatePanel testid="c1-tiles" title={w('baro.c1.tiles', {}, '찾은 것 — 누르면 아래의 판이 그 현상으로 바뀜 · 작은 칸 = 롤 하나(주황 = 그 롤에서 나옴)')}>
      {fams.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
        {fams.map((f) => { const on = f.key === fam?.key, s = ((f as unknown as { sides?: Record<string, Side> }).sides ?? {}) as Record<string, Side>, ts = SIDE_ORDER.filter((k) => s[k]).sort((a, b) => (s[b]?.p ?? 0) - (s[a]?.p ?? 0))[0];
          const tl = tileOf(f, d.rolls.map((r) => r.roll), w), hit = tl.hits, k = hit.filter(Boolean).length;
          return (
            <div key={f.key} role="button" tabIndex={0} data-testid="c1-tile" data-key={f.key} aria-pressed={on} onClick={() => onFam(f.key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFam(f.key); } }}
              style={{ textAlign: 'left', border: `2px solid ${on ? PLATE_OR : 'var(--stroke-1)'}`, borderRadius: 8, padding: '10px 12px', background: 'transparent', color: 'inherit', cursor: 'pointer', minWidth: 0 }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>{GLYPH_KEYS.ph.includes(f.key) && <GlyphPlain set="ph" k={f.key} size={28} />}<b style={{ fontSize: 15 }}>{f.title}</b></div>
              {tl.line != null ? <div style={{ fontSize: 18, fontWeight: 700, margin: '6px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} data-testid="c1-tile-num">{tl.line}</div> : <div style={{ height: 8 }} />}{/* (S7-198 B-13: no head number — no line) */}
              <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {hit.length > 0 && <><span style={{ display: 'inline-flex', gap: 2 }}>{hit.map((h, i) => { const id = d.rolls[i]?.roll, sq = { width: 10, height: 10, borderRadius: 2, background: h ? PLATE_OR : 'rgba(154,160,166,0.35)', padding: 0, border: 0 } as const;
                  return onRolls && id ? <button key={i} type="button" data-testid="c1-tile-roll" data-roll={id} title={w('baro.c1.rollGo', { r: id.split('@')[0] }, `${id.split('@')[0]} 만으로 보기`)} aria-label={w('baro.c1.rollGo', { r: id.split('@')[0] }, `${id.split('@')[0]} 만으로 보기`)}
                    style={{ ...sq, cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); onRolls([id]); }} /> : <span key={i} style={sq} />; })}</span>
                <span className="small muted">{w('baro.c1.rollsK', { k, n: hit.length }, `롤 ${k} / ${hit.length}`)}</span></>}
                {ts && <span className="chip" style={{ marginLeft: 'auto', opacity: one ? 0.6 : 1 }} data-grey={one || undefined}>{sideWord(ts)}</span>}
              </div>
            </div>); })}
      </div> : <div className="small muted" data-testid="c1-tiles-none">{d.none ? w('baro.c1.none', {}, '찾은 것 없음 — 롤마다 경향이 없음') : w('baro.c1.noCand', {}, '사전에 맞는 후보가 없음 — 찾은 모양이 가설의 기대와 맞지 않음')}</div>}
      {notRaised && <div style={{ marginTop: 8 }} data-testid="c1-notraised">{notRaised}</div>}
    </PlatePanel>);
  const card = fam ? cardFor(fam) : null;
  const picked = fam && (
    <div data-testid="c1-picked" data-key={fam.key} style={{ marginTop: 12 }}>
      {card ?? <PlatePanel testid="c1-picked-none" title={w('baro.c1.picked', { f: fam.title }, `고른 것 · ${fam.title}`)}>
        <div className="small muted">{w('baro.c1.noCard', {}, '이 현상의 판은 아직 — [자세히 ▸] 에서 그 탭으로')}</div></PlatePanel>}
    </div>);
  const checks = (fam?.candidates ?? []).map((c) => (c as unknown as { check?: string }).check).filter((x): x is string => !!x).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
  const bottom = (
    <div style={{ marginTop: 12 }}>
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
  // (S7-197 B-10: nothing found — folded: the head · one line · '올리지 않은 것' · more; no empty boxes)
  if (!fams.length) return (
    <div className="panel" data-testid="c1" data-folded="1" style={{ padding: 16, marginTop: 8 }}>
      {head}
      <div data-testid="c1-tiles-none" data-why={nBars === 0 ? 'no_bars' : undefined} style={{ fontSize: 15 }}>{nBars === 0 ? d.verdict : d.none ? w('baro.c1.none', {}, '찾은 것 없음 — 롤마다 경향이 없음') : w('baro.c1.noCand', {}, '사전에 맞는 후보가 없음 — 찾은 모양이 가설의 기대와 맞지 않음')}</div>
      {notRaised && <div style={{ marginTop: 8 }} data-testid="c1-notraised">{notRaised}</div>}
      {more}
    </div>);
  return (
    <div className="panel" data-testid="c1" style={{ padding: 16, marginTop: 8 }}>
      {head}
      {where}
      <div style={{ marginTop: 12 }}>{tiles}</div>
      {picked}{bottom}{more}
      <div className="small muted" style={{ marginTop: 8 }}>{w('baro.c1.foot', {}, '고른 것의 판 = 그 현상의 현장 카드 그대로 · 재료: 이미 셈한 원인 답(쪽 · 롤마다 크기 · 후보) — 새 셈 없음')}</div>
    </div>);
}
