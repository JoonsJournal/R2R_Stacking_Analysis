// ④ 원인 패널 (PLAN A6 · A10 · F1 · F3, 3.1 · 3.4): opened from the [MARGIN·GRADE] card — the one-line
// conclusion, the factor waterfall from 100 % down to the decisive point's rate (factors that gave margin back go
// up, µm and %p side by side, the grade limit lines), the decisive camera on the camera-chip layout, the layers
// where the grade dropped. A factor focuses its profile column, a camera its pillar line, a layer the layer.
// The numbers: GET /bars/u/{uid}/margin-cause (barshape.cause — the same arrays as the margin table).
import { useMemo, useState } from 'react';
import { api, type BarDetail, type MarginCause } from '../../api';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { gradeColor, gradeFromDb } from '../../lib/grade';
import { useUI } from '../../store';
import { chipLayout, camsOf } from '../../lib/cameraLines';

const W = 300, ROW = 18, LABEL = 92;

export function CausePanel({ detail, onClose }: { detail: BarDetail; onClose: () => void }) {
  const [layer, setLayer] = useState<number | null>(null);
  const [r, err] = useAsync(() => api.marginCause(detail.uid, layer), [detail.uid, layer]);
  const set = useUI((s) => s.set);
  const focusCol = useUI((s) => s.focusCol);
  const focusCam = useUI((s) => s.focusCam);
  const cams = useMemo(() => camsOf((detail.nominal.cameras?.points ?? []).map((p) => ({ channel: p.channel, pos: p.pos, xy: p.xy_um as [number, number], off: p.off }))
    .concat(detail.nominal.cameras ? [] : (detail.nominal.corners ?? []).map((c) => ({ channel: c.channel, pos: c.corner, xy: c.xy_um as [number, number], off: false })))),
  [detail.nominal]);
  const goLayer = (n: number) => {
    const i = detail.layers.layer_idx.indexOf(n);
    if (i >= 0) set({ selectedLayer: i });
  };
  const lastDb = (() => {  // the DB's own MARGIN / GRADE of the last layer (shown whatever we can split)
    const m = detail.margin;
    if (!m) return null;
    const k = detail.layers.layer_idx.length - 1;
    return { margin: m.margin_db[k], grade: gradeFromDb(detail.layers.grade?.[k] ?? null) };
  })();
  return (
    <div className="panel cause-panel" data-testid="cause-panel">
      <div className="row">
        <span className="panel-title">원인 — 등급 변화</span>
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} aria-label="원인 패널 닫기" onClick={onClose}>✕</button>
      </div>
      {err && <div className="small warn-txt">{err}</div>}
      {!r && !err && <div className="small muted">원인 계산 중…</div>}
      {r && r.status !== 'ok' && (
        <div className="small" data-testid="cause-none">
          {r.status === 'no_margin'
            ? '1~20층이 데이터셋에 없어 원인 분해 불가 — 앞 시간대를 추가 로드하면 표시됨'
            : '우리 계산 마진이 없는 bar(파일 데이터 등) — 원인 분해 불가'}
          {lastDb && <div data-testid="cause-db">DB: MARGIN {fmt(lastDb.margin, 0)} % · GRADE {lastDb.grade ?? '없음'}</div>}
        </div>
      )}
      {r && r.status === 'ok' && (
        <>
          {r.e_grade && <div className="small chip warn" data-testid="cause-e">DB 판정(경사 불량) — 분해 대상 아님</div>}
          {r.kind === 'min_margin' && (
            <div className="small" data-testid="cause-nochange">등급 변화 없음 — 마진을 가장 많이 쓴 층 {r.layer}(MARGIN {fmt(r.margin, 1)} %)</div>
          )}
          <div className="cause-line" data-testid="cause-conclusion">{r.conclusion}</div>
          {r.drops.length > 0 && (
            <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }} data-testid="cause-drops">
              등급 변화 층:
              {r.drops.map((x) => (
                <button key={x.layer} type="button" className={`btn sm${x.layer === r.layer ? ' on' : ''}`}
                  data-testid="cause-drop" onClick={() => { setLayer(x.layer); goLayer(x.layer); }}>
                  {x.layer}층 {x.from}→{x.to}
                </button>
              ))}
            </div>
          )}
          {!r.e_grade && <Waterfall r={r} focus={focusCol} onFactor={(col) => set({ focusCol: focusCol === col ? null : col })} />}
          <div className="row small" style={{ gap: 8, alignItems: 'flex-start' }}>
            <div>
              <div className="muted">결정 카메라 · {r.decisive.lw} 방향</div>
              <div data-testid="cause-cams">
                {chipLayout(cams).map((row, ri) => (
                  <div key={ri} className="row" style={{ gap: 4 }}>
                    {row.map((c, ci) => {
                      if (!c) return <span key={ci} style={{ width: 52 }} />;
                      const dec = c.channel === r.decisive.point;
                      return (
                        <button key={c.pos} type="button" data-testid="cause-cam" data-pos={c.pos} data-decisive={dec ? 1 : 0}
                          className={`chip${dec ? ' hit' : ''}${focusCam === c.pos ? ' on' : ''}`}
                          style={{ borderColor: dec ? c.color : undefined, minWidth: 52 }}
                          onClick={() => set({ focusCam: focusCam === c.pos ? null : c.pos })}>
                          {c.channel}{dec ? ' ◆' : ''}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            {r.datum_bias && (
              <div data-testid="cause-datum" title="21층 이후 추세를 Datum 중심으로 거꾸로 연장한 값과 Datum 의 차이 (HAC 95% CI) — 판정은 항상 회사 Datum">
                <div className="muted">초기 20층 치우침(Datum)</div>
                {fmt(r.datum_bias.bias_um, 2)} µm [{fmt(r.datum_bias.ci95[0], 2)}, {fmt(r.datum_bias.ci95[1], 2)}]
                {r.datum_bias.pct_p != null ? ` · 마진 ${fmt(r.datum_bias.pct_p, 1)} %p` : ''}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Waterfall({ r, focus, onFactor }: { r: MarginCause; focus: string | null; onFactor: (col: string) => void }) {
  const fs = r.factors.filter((f) => f.pct_p != null && Math.abs(f.pct_p) >= 0.05).sort((a, b) => (b.pct_p ?? 0) - (a.pct_p ?? 0));
  const lims = Object.entries(r.limits).filter(([, v]) => v != null) as [string, number][];
  const lo = Math.min(r.rate, ...lims.map(([, v]) => v), 100 - fs.reduce((s, f) => s + Math.max(0, f.pct_p ?? 0), 0)) - 2;
  const hi = 100 + Math.max(0, ...fs.map((f) => -(f.pct_p ?? 0))) + 1;
  const x = (v: number) => LABEL + ((v - lo) / (hi - lo)) * (W - LABEL - 4);
  let at = 100;
  const H = (fs.length + 2) * ROW + 14;
  return (
    <svg width={W} height={H} className="waterfall" data-testid="cause-waterfall" role="img" aria-label="요인 폭포 — 100 %에서 결정 점의 마진율까지">
      {lims.map(([g, v]) => (
        <g key={g}>
          <line x1={x(v)} x2={x(v)} y1={0} y2={H - 12} stroke={gradeColor(g as 'A')} strokeDasharray="3 2" />
          <text x={x(v) + 2} y={H - 2} fontSize={9} fill="var(--muted)">{g} {v}</text>
        </g>
      ))}
      <text x={0} y={ROW - 5} fontSize={10}>설계 마진</text>
      <rect x={x(lo)} y={4} width={x(100) - x(lo)} height={ROW - 8} fill="#C8CDD3" />
      {fs.map((f, i) => {
        const a = at, b = at - (f.pct_p ?? 0);
        at = b;
        const y = (i + 1) * ROW;
        const gave = (f.pct_p ?? 0) < 0;
        const on = focus === f.column;
        return (
          <g key={f.name} data-testid="cause-factor" data-name={f.name} data-col={f.column} style={{ cursor: 'pointer' }} onClick={() => onFactor(f.column)}>
            <text x={0} y={y + ROW - 5} fontSize={10} fontWeight={on ? 700 : 400}>{f.name}</text>
            <rect x={x(Math.min(a, b))} y={y + 3} width={Math.max(1, Math.abs(x(a) - x(b)))} height={ROW - 6}
              fill={gave ? '#2E7D32' : '#D9480F'} opacity={on ? 1 : 0.75} stroke={on ? '#1C1F24' : 'none'} />
            <title>{`${f.name}: ${fmt(f.um, 2)} µm · ${gave ? '되돌림 ' : ''}${fmt(Math.abs(f.pct_p ?? 0), 1)} %p · 변위의 ${fmt(f.share * 100, 0)} %`}</title>
            <text x={W - 2} y={y + ROW - 5} fontSize={9} textAnchor="end" fill="var(--muted)">{fmt(f.um, 1)} µm · {gave ? '+' : '−'}{fmt(Math.abs(f.pct_p ?? 0), 1)} %p</text>
          </g>
        );
      })}
      <text x={0} y={(fs.length + 1) * ROW + ROW - 5} fontSize={10} fontWeight={700}>결정 점 마진율</text>
      <rect x={x(lo)} y={(fs.length + 1) * ROW + 4} width={Math.max(1, x(r.rate) - x(lo))} height={ROW - 8} fill={gradeColor((r.grade ?? null) as 'A' | null)} />
      <text x={x(r.rate) + 3} y={(fs.length + 1) * ROW + ROW - 5} fontSize={10} data-testid="cause-rate">{fmt(r.rate, 1)} %</text>
    </svg>
  );
}
