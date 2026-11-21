// v0.7.0 H1 (docs/v070/V070_07): the detail window on the right — one chosen thing explained: the path (설비 › 제품 모델 ›
// 롤 › Bar › 층), tabs, and 결론 → 숫자 → 근거 → 확인할 것 → 한계. Made of what the screens already have (U-50): ④'s
// conclusion strip and index table for a bar, ③'s diagnosis panel (with its [Markdown 받기]) for rolls.
import { type PointerEvent as RPointerEvent, useEffect, useState } from 'react';
import { api, type BarDetail, useDatasetId } from '../api';
import { useAsync } from '../hooks';
import { Icon } from '../icons/Icon';
import { barHref, fmt, rollCode, shapeName } from '../lib/format';
import { gradeColor, layerGrade } from '../lib/grade';
import { choose, useSelection } from '../lib/link';
import { useDiagnosis } from '../lib/rollTrend';
import { ConclusionStrip } from '../views/bar/ConclusionLine';
import { DetailIndices } from '../views/bar/Panels';
import { DiagPanel } from '../views/roll/DiagPanel';
import type { CmdCtx } from './cmdCore';
import { detail, useDetailState } from './detailState';

function Path({ parts }: { parts: [string, (() => void) | null][] }) {
  return (
    <div className="dp-path" data-testid="detail-path">
      {parts.map(([t, go], i) => (
        <span key={i}>{i > 0 && <Icon name="cr" size={12} />}{go ? <button type="button" onClick={go}>{t}</button> : <b>{t}</b>}</span>
      ))}
    </div>
  );
}

function Tabs({ tabs, cur, set }: { tabs: string[]; cur: string; set: (t: string) => void }) {
  return <div className="dp-tabs" role="tablist">{tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={t === cur} className={t === cur ? 'on' : ''} onClick={() => set(t)}>{t}</button>)}</div>;
}

function BarDetailView({ uid, layer, ctx }: { uid: string; layer: number | null; ctx: CmdCtx }) {
  const [d, err, , retry] = useAsync(() => api.barByUid(uid, 'datum', 20), [uid]);
  const [tab, setTab] = useState('요약');
  const [eq, product] = uid.split('|');
  // B-12: the one selection may carry a bar of the dataset looked at before (rc8 keeps the bar across datasets) — not an error here
  if (err && /404/.test(err)) return <div className="dp-empty" data-testid="detail-gone">고른 bar 가 이 데이터 세트에 없습니다 — 탐색기나 차트에서 고르세요.</div>;
  if (err) return <div className="dp-empty">이 bar 를 읽지 못했습니다 — {err} <button type="button" className="btn sm" onClick={retry}>다시 시도</button></div>;
  if (!d || d.uid !== uid) return <div className="dp-empty">bar 를 읽는 중…</div>;
  const b: BarDetail = d;
  const k = b.layers.layer_idx.length - 1;
  const m = b.margin ? (b.margin.margin_db[k] ?? b.margin.margin_calc[k]) : null;
  const g = b.margin ? layerGrade(b, k).grade : null;
  const roll = String(b.roll_id);
  const lab = b.label.replace(/^Bar(\d)/, 'Bar $1');
  const toRoll = (tab2: string) => ctx.go(`/roll/${encodeURIComponent(eq)}?product=${encodeURIComponent(product)}&rolls=${encodeURIComponent(roll)}&sel=${encodeURIComponent(uid)}&tab=${tab2}`);
  return (
    <>
      <Path parts={[[eq, () => choose({ eq, product, rolls: null })], [product, null], [rollCode(roll), () => choose({ eq, product, rolls: [roll] })], [lab, null], ...(layer != null ? [[`${layer}층`, null] as [string, null]] : [])]} />
      <Tabs tabs={['요약', '지수']} cur={tab} set={setTab} />
      {tab === '요약' ? (
        <div className="dp-body" data-testid="detail-bar">
          <section className="dp-concl" data-testid="detail-conclusion">
            {g && <span className="dp-grade" style={{ background: gradeColor(g) }}>{g}</span>}
            <b>{m != null ? `마진율 ${fmt(m, 1)} %` : '마진 없음'}{g ? ` · 등급 ${g}` : ''}</b>
            <ConclusionStrip detail={b} />
          </section>
          <h4>숫자</h4>
          <table className="ns-kv" data-testid="detail-numbers"><tbody>
            <tr><th>형상</th><td>{shapeName(b.shape_label, b.shape_kinds)}</td></tr>
            <tr><th>층 수</th><td>{b.layers.layer_idx.length.toLocaleString()}층{b.status !== 'valid' ? ` · ${b.status}` : ''}</td></tr>
            <tr><th>마진율 · 등급 (끝 층)</th><td>{m != null ? `${fmt(m, 1)} % · ${g ?? '–'}` : '없음 (설계 마진이 없는 자료)'}</td></tr>
            <tr><th>BSI</th><td>{b.bsi != null ? fmt(b.bsi, 2) : '–'}</td></tr>
            <tr><th>기준</th><td>{b.reference.label}</td></tr>
            <tr><th>카메라</th><td>{b.cams?.points?.length ?? '–'}</td></tr>
            <tr><th>측정 의심</th><td>{b.measurement_suspect ? '있음' : '없음'}</td></tr>
          </tbody></table>
          <h4>근거</h4>
          <div className="dp-links">
            <button type="button" data-testid="detail-ev-fprun" onClick={() => toRoll('fprun')}><Icon name="a-fprun" size={16} />FP 연속 차트 · {lab} 의 층들<Icon name="cr" size={12} /></button>
            <button type="button" onClick={() => toRoll('trend')}><Icon name="a-trend" size={16} />롤 경향 · {rollCode(roll)}<Icon name="cr" size={12} /></button>
            <button type="button" onClick={() => ctx.go(barHref(uid))}><Icon name="a-3d" size={16} />3D 보기 · {lab}<Icon name="cr" size={12} /></button>
          </div>
          <h4>확인할 것</h4>
          <div className="row g6 dp-next">
            <button type="button" className="btn primary" data-testid="detail-to-bar" onClick={() => ctx.go(barHref(uid))}>Bar 분석으로</button>
            <button type="button" className="btn" data-testid="detail-to-roll" onClick={() => toRoll('fprun')}>롤 분석으로</button>
            <button type="button" className="btn" data-testid="detail-to-cause" onClick={() => ctx.go(`/cause?eq=${encodeURIComponent(eq)}&rolls=${encodeURIComponent(roll)}`)}>원인 분석으로</button>
          </div>
          <p className="dp-limit">측정값은 고치지 않습니다. 마진율 · 등급은 Datum 상대값(처음 20층 기준)에서 계산했습니다. 3D 는 변위를 키워 그립니다.</p>
        </div>
      ) : <div className="dp-body"><DetailIndices detail={b} /></div>}
    </>
  );
}

function RollDetailView({ eq, product, rolls, ctx }: { eq: string; product: string | null; rolls: string[]; ctx: CmdCtx }) {
  const { diag, diagErr, diagRetry } = useDiagnosis(eq, product, rolls);
  const [tab, setTab] = useState('진단');
  const toRoll = (t: string) => ctx.go(`/roll/${encodeURIComponent(eq)}?${product ? `product=${encodeURIComponent(product)}&` : ''}rolls=${encodeURIComponent(rolls.join(','))}&tab=${t}`);
  return (
    <>
      <Path parts={[[eq, null], [product ?? '제품 모델', null], [rolls.length === 1 ? rollCode(rolls[0]) : `롤 ${rolls.length}개`, null]]} />
      <Tabs tabs={['진단', '요약']} cur={tab} set={setTab} />
      {tab === '진단' ? (
        <div className="dp-body dp-diag" data-testid="detail-roll">
          <DiagPanel diag={diag} err={diagErr} onRetry={diagRetry} onTab={(t) => toRoll(t)} onBar={(uid) => choose({ uid })} />
        </div>
      ) : (
        <div className="dp-body">
          <table className="ns-kv"><tbody>
            <tr><th>설비 · 제품 모델</th><td className="mono">{eq} · {product ?? '–'}</td></tr>
            <tr><th>롤</th><td className="mono">{rolls.map(rollCode).join(', ')}</td></tr>
            <tr><th>근거 수준</th><td>{diag ? `${'●'.repeat(diag.level)}${'○'.repeat(5 - diag.level)}` : '…'}</td></tr>
          </tbody></table>
          <h4>확인할 것</h4>
          <div className="row g6 dp-next">
            <button type="button" className="btn primary" onClick={() => toRoll('fprun')}>롤 분석으로</button>
            <button type="button" className="btn" onClick={() => ctx.go(`/cause?eq=${encodeURIComponent(eq)}&rolls=${encodeURIComponent(rolls.join(','))}`)}>원인 분석으로</button>
          </div>
          <p className="dp-limit">진단은 ③ 의 진단 패널과 같은 계산입니다. 판정은 Datum 상대값에서 합니다.</p>
        </div>
      )}
    </>
  );
}

export function DetailPane({ ctx }: { ctx: CmdCtx }) {
  const st = useDetailState();
  const live = useSelection();
  const ds = useDatasetId();
  const s = st.pinned ?? live;
  const mine = !s.ds || s.ds === ds;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && document.activeElement?.closest('.ns-detail')) detail.close(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const startResize = (e: RPointerEvent) => {
    const x0 = e.clientX, w0 = st.width;
    const mv = (ev: PointerEvent) => detail.width(w0 - (ev.clientX - x0));
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  if (!st.open) return null;
  const eq = mine ? s.eq ?? null : null;
  return (
    <aside className="ns-detail" style={{ width: st.width }} aria-label="상세" data-testid="detail" tabIndex={-1}>
      <div className="dp-resize" onPointerDown={startResize} title="끌어서 넓이 (360 ~ 560)" />
      <div className="ph">
        <span>상세</span><span className="grow" />
        <button type="button" className={`ib${st.pinned ? ' on' : ''}`} aria-pressed={!!st.pinned} aria-label="고정" data-testid="detail-pin"
          title={st.pinned ? '고정 풀기 — 고른 것을 다시 따라감' : '고정 — 다른 것을 눌러도 지금 내용을 붙들어 둠'} onClick={() => detail.pin(!st.pinned)}><Icon name="pin" size={16} /></button>
        <button type="button" className="ib" aria-label="상세 창 닫기" data-testid="detail-close" title="닫기 (Esc)" onClick={() => detail.close()}><Icon name="x" size={12} /></button>
      </div>
      {mine && s.uid ? <BarDetailView key={s.uid} uid={s.uid} layer={s.layer} ctx={ctx} />
        : mine && eq && (s.rolls?.length ?? 0) > 0 ? <RollDetailView key={`${eq}|${(s.rolls ?? []).join(',')}`} eq={eq} product={s.product ?? null} rolls={s.rolls ?? []} ctx={ctx} />
          : <div className="dp-empty" data-testid="detail-empty">탐색기나 차트에서 고르세요 — 롤이면 그 진단, bar 면 그 결론 · 숫자 · 근거가 여기에 나옵니다.</div>}
    </aside>
  );
}
