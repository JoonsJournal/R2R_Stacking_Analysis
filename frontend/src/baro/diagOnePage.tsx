// S7-196a D · 판 10 (시안 S7b G10_Diag): 진단 한 장 — behind the switch '진단 한 장' (off at first). Head (the rolls · 진단 · evidence
// level · roll n · what grows · back each bar · ρ) → the film (what grows, as its mode's picture letter in six steps — the answer has
// no values per layer: 'shape only', said) → along the roll (the answer's line; its sawtooth drawn as shape only when it returns each
// bar) · the margin used (the answer's lines) · where (the sides as one band · the verdict) → the evidence as a 6 × 2 grid (✔ ✖ ? ·
// pressed → its tab · its bar, as now) → trust · the requests copy · Markdown · [자세히 ▸] (the old panel). Nothing reckoned here.
import { useState } from 'react';
import type { Diagnosis } from '../api';
import { useWinWords } from '../lib/winStore';
import { useWinLink } from '../lib/winLink';
import { Glyph } from './glyphs/Glyph';
import { diagMarkdown, localDay, saveMarkdown } from '../lib/diagMarkdown';
import { Lko } from '../lib/labels';
import { PLATE_BL, PLATE_OR } from '../lib/cardPlate';
import { saveCardPng } from '../lib/cardPng';
import { PlatePanel } from '../views/cause/platePanel';

// (the mode the answer names → its solid picture letter — by the word, as the head says it)
const MODE_GLYPH: [RegExp, string][] = [[/회전|twist/i, 'twist'], [/경사|기울|tilt/i, 'tilt'], [/배율|scale/i, 'scale_drift'], [/전단|shear/i, 'shear_drift'], [/휨|bow/i, 'bow'], [/이방/i, 'anisotropy']];
const SIDE_COLOUR: Record<string, string> = { equip: PLATE_OR, roll: PLATE_BL, camera: 'rgba(203,213,225,0.85)' };
const KIND: Record<string, { mark: string; colour: string }> = { support: { mark: '✔', colour: '#4ade80' }, oppose: { mark: '✖', colour: PLATE_OR }, unknown: { mark: '?', colour: 'currentColor' }, info: { mark: '·', colour: 'currentColor' } }; // (the text's colour — light and dark)

export function DiagOnePage({ diag, onTab, onBar, onOld }: { diag: Diagnosis; onTab: (tab: string, row?: string) => void; onBar: (uid: string) => void; onOld: () => void }) {
  const w = useWinWords();
  const Lk = useWinLink(); // (the window's clipboard — as the old panel's [요청서 복사])
  const copy = (text: string): Promise<boolean> => (Lk.hosted ? Lk.copy(text) : Promise.resolve(false)); // (the frame's clipboard — C-3: no secure-only feature outside core/platform)
  const [copied, setCopied] = useState(false);
  const one = diag.level <= 1;
  const mode = MODE_GLYPH.find(([re]) => re.test(diag.head.inside))?.[1] ?? 'normal';
  const title = diag.rolls.length === 1 ? diag.rolls[0].split('@')[0] : diag.equip_id;
  const sides = (['equip', 'roll', 'camera'] as const).filter((s) => diag.sides[s]);
  const top = [...sides].sort((a, b) => diag.sides[b].p - diag.sides[a].p)[0];
  const reqLeft = diag.requests.filter((r) => !r.received);
  const reqText = () => [`[롤 경향 진단 — 더 필요한 자료] ${diag.equip_id} · ${diag.rolls.length}롤`, ...reqLeft.map((r, i) => `${i + 1}. ${r.what} — ${r.why}${r.ready ? ` (넣는 곳: ${r.where})` : ''}`)].join('\n');
  // (12/13 seen on the big copy: head.rho carries the back-each-bar share ('되돌아감 100 %') · inside carries the roll's name before ':')
  const back = /되돌아|처음으로/.test(`${diag.head.rho ?? ''} ${diag.head.along}`);
  const inside = diag.head.inside.replace(/^[^:]*@[^:]*:\s*/, '');
  // (the margin line's own buckets — '작음(2 ~ 5) 31 %' … — drawn as the band the line says; none read: the line alone)
  const buckets = [...(diag.margin_line ?? '').matchAll(/([^\s·:(]+)\(([^)]*)\)\s*(\d+)\s*%/g)].map((m) => ({ name: m[1], range: m[2], pct: Number(m[3]) })).filter((b) => b.pct > 0);
  const head = (
    <div className="row" style={{ gap: 22, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }} data-testid="d1-head">
      <span style={{ display: 'inline-flex' }}><Glyph set="solid" k={mode} size={40} level={2} title={false} /></span>
      <b style={{ fontSize: 24 }} data-testid="d1-title">{w('baro.d1.title', { t: title }, `${title} · 진단`)}</b>
      <span className="chip warn" data-testid="d1-chip">{w('baro.d1.chip', { dots: `${'●'.repeat(diag.level)}${'○'.repeat(Math.max(0, 5 - diag.level))}`, n: diag.rolls.length }, `근거 ${'●'.repeat(diag.level)}${'○'.repeat(Math.max(0, 5 - diag.level))} · 롤 ${diag.rolls.length} 개`)}</span>
      <div style={{ maxWidth: 360 }}><b style={{ fontSize: 20 }} data-testid="d1-inside">{inside}</b><div className="small muted">{w('baro.d1.insideSub', {}, 'bar 안에서 자라는 것')}</div></div>
      <div style={{ maxWidth: 300 }}><b style={{ fontSize: 20 }} data-testid="d1-head-along">{diag.head.along}</b><div className="small muted">{w('baro.d1.alongSub', {}, '롤을 따라')}</div></div>
      {diag.head.rho && <div><b style={{ fontSize: 20 }} data-testid="d1-rho">{diag.head.rho}</b><div className="small muted">{w('baro.d1.rhoSub', {}, 'bar 마다 처음으로')}</div></div>}
      <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }} data-png-skip>
        <button type="button" className="btn sm" data-testid="d1-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=d1]'); if (el) void saveCardPng(el, `진단_${diag.equip_id}`, 1.5); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
        <button type="button" className="btn sm" data-testid="d1-old" onClick={onOld}>{w('baro.c1.old', {}, '자세히 ▸')}</button>
      </span>
    </div>);
  const film = (
    <PlatePanel testid="d1-film" title={w('baro.d1.film', {}, '필름 띠 — bar 하나가 쌓이는 동안(첫 층 → 맨 위) · 꼴 = 자라는 모드의 그림 · 층마다의 값은 이 답에 없어 꼴만(과장)')}>
      <div className="row" style={{ gap: 12, justifyContent: 'space-around', flexWrap: 'wrap' }}>
        {[0, 20, 40, 60, 80, 100].map((p, j) => <div key={p} data-testid="d1-scene" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, color: j === 5 ? PLATE_OR : undefined }}>
          <Glyph set="solid" k={j === 0 ? 'normal' : mode} size={64 + j * 4} level={j <= 1 ? 1 : j <= 3 ? 2 : 3} title={false} />
          <span className="small">{j === 0 ? w('baro.d1.first', {}, '첫 층') : j === 5 ? w('baro.d1.top', {}, '맨 위') : `${p} %`}</span></div>)}
      </div></PlatePanel>);
  const along = (
    <PlatePanel testid="d1-along" title={w('baro.d1.alongT', {}, '롤을 따라 — bar 마다 되풀이되는가 · 롤 전체로 커지는가')} foot={back ? w('baro.d1.alongFoot', {}, '주황 = bar 마다 처음으로 돌아감(꼴만 — 값은 롤 경향 창) · 파란 점선 = 롤 방향의 흐름') : undefined}>
      <div className="small" data-testid="d1-along-line" style={{ marginBottom: 6 }}>{diag.head.along}</div>
      {back && <svg viewBox="0 0 360 110" width="100%" height={110} role="img" aria-label={diag.head.along} data-testid="d1-saw">
        <path d={Array.from({ length: 7 }, (_, i) => `${i ? 'L' : 'M'}${20 + i * 46},95 L${20 + i * 46 + 40},20`).join(' ')} fill="none" stroke={PLATE_OR} strokeWidth={2} />
        <line x1={20} x2={350} y1={60} y2={60} stroke={PLATE_BL} strokeWidth={1.6} strokeDasharray="5 4" />
      </svg>}
    </PlatePanel>);
  const margin = (
    <PlatePanel testid="d1-margin" title={w('baro.d1.marginT', {}, '자란 양이 쓴 설계 마진')}>
      {buckets.length > 0 && <div style={{ display: 'flex', height: 30, borderRadius: 4, overflow: 'hidden', marginBottom: 4 }} data-testid="d1-margin-band">
        {buckets.map((b, j) => <div key={j} data-testid="d1-margin-seg" title={`${b.name} ${b.range} · ${b.pct} %`} style={{ flex: `${Math.max(0.03, b.pct)} 0 0`, background: ['#4ade80', '#fbbf24', '#f87171', '#ef4444'][Math.min(3, j)], color: '#111827', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', whiteSpace: 'nowrap' }}>{b.pct >= 8 ? `${b.pct} %` : ''}</div>)}
      </div>}
      {buckets.length > 0 && <div className="row small muted" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>{buckets.map((b, j) => <span key={j}>{`${b.name} ${b.range}`}</span>)}</div>}
      {diag.margin_line ? <div data-testid="d1-margin-line" style={{ fontSize: 14, marginBottom: 8 }}>{diag.margin_line}</div> : <div className="small muted">{w('baro.d1.noMargin', {}, '없음 — 이 답에 마진의 줄이 없음')}</div>}
      <div className="small muted" data-testid="d1-impact">{diag.impact}</div>
    </PlatePanel>);
  const where = (
    <PlatePanel testid="d1-where" title={w('baro.c1.where', {}, '어디의 문제인가 — 띠의 길이 = 그쪽일 가능성')} foot={one ? w('baro.d1.whereFoot', {}, '빗금 = 가를 수 없음 · 롤 3 개부터 색 띠') : undefined}>
      {sides.length ? <div style={{ display: 'flex', height: 30, borderRadius: 4, overflow: 'hidden' }} data-testid="d1-sides">
        {sides.map((s) => <div key={s} data-testid="d1-side-seg" title={`${s} ${diag.sides[s].pct}`} style={{ flex: `${Math.max(0.02, diag.sides[s].p)} 0 0`, background: one ? 'repeating-linear-gradient(135deg, rgba(154,160,166,0.35) 0 6px, rgba(154,160,166,0.15) 6px 12px)' : s === top ? SIDE_COLOUR[s] : 'rgba(100,116,139,0.55)',
          color: !one && s === top ? '#111827' : 'inherit', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>{`${w(`baro.c1.side.${s}`, {}, s)}${one ? '' : ` ${diag.sides[s].pct}`}`}</div>)}
      </div> : <div className="small muted">{w('baro.c1.noSides', {}, '없음 — 고른 것에 쪽의 수가 없음')}</div>}
      <div style={{ marginTop: 8, fontWeight: 600 }} data-testid="d1-verdict">{diag.verdict}</div>
    </PlatePanel>);
  const ev = (
    <PlatePanel testid="d1-evidence" title={w('baro.d1.evT', { n: diag.evidence.length }, `근거 ${diag.evidence.length} 줄 — ✔ 받침 · ✖ 어긋남 · ? 가를 수 없음 · · 알림 — 누르면 그 창 · 그 bar`)}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8 }}>
        {diag.evidence.map((e, i) => { const k = KIND[e.kind] ?? KIND.info, go = e.link && (e.link.tab || e.link.bar);
          return <button key={i} type="button" data-testid="d1-ev" data-id={e.id} data-kind={e.kind} disabled={!go} title={e.text}
            onClick={() => { if (e.link?.tab) onTab(e.link.tab, e.link.row); if (e.link?.bar) onBar(e.link.bar); }}
            style={{ textAlign: 'left', border: '1px solid var(--stroke-1)', borderRadius: 6, padding: '8px 10px', background: 'transparent', color: 'inherit', cursor: go ? 'pointer' : 'default', display: 'flex', gap: 8, minWidth: 0 }}>
            <span style={{ color: k.colour, fontWeight: 700, fontSize: 16 }}>{k.mark}</span>
            <span style={{ minWidth: 0 }}><span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 13 }}>{e.text}</span><span className="small muted">{e.id}</span></span>
          </button>; })}
      </div></PlatePanel>);
  const foot = (
    <div className="row" style={{ gap: 10, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }} data-testid="d1-foot">
      <b>{w('baro.d1.trust', {}, '믿을 만한 정도')}</b>
      <span className="small muted" style={{ flex: 1, minWidth: 0 }}>{`${w('baro.dg.trust', { r: diag.trust.rolls, u: diag.trust.used, b: diag.trust.bars }, `롤 ${diag.trust.rolls}개 · bar ${diag.trust.used} / ${diag.trust.bars}개 사용`)}${diag.trust.limits[0] ? ` · ${diag.trust.limits[0]}` : ''}${diag.trust.limits.length > 1 ? ` · ${w('baro.d1.more', { n: diag.trust.limits.length - 1 }, `한계 ${diag.trust.limits.length - 1} 줄 더`)}` : ''}`}</span>
      <span data-png-skip style={{ display: 'inline-flex', gap: 8 }}>
        {reqLeft.length > 0 && <button type="button" className="btn sm" data-testid="d1-copy" onClick={() => void copy(reqText()).then(setCopied)}>{copied ? w('baro.dg.copied', {}, '복사함') : w('baro.d1.copy', { n: reqLeft.length }, `더 필요한 자료 ${reqLeft.length} · 요청서 복사`)}</button>}
        <button type="button" className="btn sm" data-testid="d1-md" onClick={() => saveMarkdown(diagMarkdown(diag, (id) => Lko(`hyp_${id}`)), `진단_${diag.equip_id}_${localDay()}.md`)}>{w('baro.dg.md', {}, 'Markdown 받기')}</button>
      </span>
    </div>);
  return (
    <div className="panel" data-testid="d1" data-level={diag.level} style={{ padding: 16 }}>
      {head}{film}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 12 }}>{along}{margin}{where}</div>
      <div style={{ marginTop: 12 }}>{ev}</div>
      {foot}
      <div className="small muted" style={{ marginTop: 8 }}>{w('baro.d1.src', {}, '재료: 이 창이 이미 받는 진단의 줄(자라는 것 · 롤을 따라 · 마진 · 근거 · 쪽) — 새 셈 없음 · 값이 답에 없는 그림은 꼴만')}</div>
    </div>);
}
