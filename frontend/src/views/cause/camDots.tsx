// rc10 #36 (U-187 · 원인 분석 카메라 탭): the camera table's numbers as one picture — per camera a column: its relation to the
// other three as two dots (X · Y on −1 ~ 1 · a turned axis ringed), its own shake as a bar (the middle = 1 tick · the one T15 saw
// marked) and, with two rolls or more, each axis's start offset over the rolls as a small line (one µm scale for all). The cameras
// stand in their channel order: their corners are not in this answer (the turn card · CamArrows draw the corners) — 정한 것.
import type { CauseCamera } from '../../api';

/** The start offsets of camera c · axis ax over the rolls (the table's column: X = c, Y = c + 4) · nulls left out. */
export function offsetsOf(so: (number | null)[][], c: number, ax: 0 | 1): { i: number; v: number }[] {
  return so.flatMap((row, i) => { const v = row[c + 4 * ax]; return v == null || !Number.isFinite(v) ? [] : [{ i, v }]; });
}

/** One µm scale for every small line: the largest distance of a roll from its column's middle (never 0). */
export function offsetSpan(so: (number | null)[][], n: number): number {
  let m = 0;
  for (let c = 0; c < n; c++) for (const ax of [0, 1] as const) {
    const vs = offsetsOf(so, c, ax); if (!vs.length) continue;
    const mid = vs.reduce((a, x) => a + x.v, 0) / vs.length;
    for (const x of vs) m = Math.max(m, Math.abs(x.v - mid));
  }
  return m || 1;
}

/** The shake bar's top: at least 2 (the middle = 1 at half) — the largest when above. */
export function noiseTop(noise: (number | null)[] | null | undefined): number {
  return (noise ?? []).reduce<number>((a, v) => (v != null && v > a ? v : a), 2);
}

const relFill = (v: number) => (v <= -0.6 ? '#D100B0' : v >= 0.6 ? '#3B82F6' : '#8A93A0');
const CW = 132, RW = 80, NW = 80, SW = 80, SH = 16; // (a camera's column · the relation scale · the shake bar · a small line's width · height)

export function CamDots({ cam, flipped, loud, nRolls }: { cam: CauseCamera; flipped: string[]; loud: number | null; nRolls: number }) {
  const n = Math.min(4, cam.channels.length), so = cam.start_offset ?? [], lines = so.length > 1, span = offsetSpan(so, n), top = noiseTop(cam.noise);
  const kept = new Set(flipped), L = 24, H = 58 + (lines ? 2 * (SH + 6) + 2 : 0);
  const RX = (v: number) => (Math.max(-1, Math.min(1, v)) + 1) / 2 * RW;
  return (
    <div data-testid="cause-cam-dots" data-n={n} style={{ margin: '4px 0 8px' }}>
      <svg width={L + n * CW} height={H + 4} role="img" aria-label="카메라마다 다른 셋과의 관계 · 고유 흔들림 · 롤마다 시작값">
        <text x={0} y={30} fontSize={12} fill="currentColor" fillOpacity={0.7}>X</text>
        <text x={0} y={44} fontSize={12} fill="currentColor" fillOpacity={0.7}>Y</text>
        {cam.channels.slice(0, n).map((ch, c) => { const x0 = L + c * CW, nz = cam.noise?.[c] ?? null, isLoud = loud === c;
          return (
            <g key={ch} data-testid="cause-cam-col" data-ch={ch}>
              <text x={x0} y={12} fontSize={12} fontWeight={700} fill="currentColor">{ch}</text>
              {([0, 1] as const).map((ax) => { const v = cam.relation?.[c]?.[ax] ?? null, y = 26 + ax * 14, ring = kept.has(`${ch} ${'XY'[ax]}`);
                return (<g key={ax} data-testid="cause-cam-rel" data-ax={'XY'[ax]} data-v={v ?? ''} data-flip={ring ? 1 : undefined}>
                  <line x1={x0} x2={x0 + RW} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.15} />
                  <line x1={x0 + RW / 2} x2={x0 + RW / 2} y1={y - 4} y2={y + 4} stroke="currentColor" strokeOpacity={0.3} />
                  {v != null ? <circle cx={x0 + RX(v)} cy={y} r={4} fill={relFill(v)} stroke={ring ? '#D100B0' : 'none'} strokeWidth={ring ? 2.5 : 0} data-cx={x0 + RX(v)} />
                    : <text x={x0 + RW / 2} y={y + 4} fontSize={12} textAnchor="middle" fill="currentColor" fillOpacity={0.5}>–</text>}
                  {v != null && <text x={x0 + RW + 6} y={y + 4} fontSize={12} fill="currentColor" fillOpacity={0.8}>{v.toFixed(2)}</text>}</g>);
              })}
              <g data-testid="cause-cam-noise" data-v={nz ?? ''} data-loud={isLoud ? 1 : undefined}>
                <rect x={x0} y={50} width={NW} height={6} fill="currentColor" fillOpacity={0.1} />
                {nz != null && <rect x={x0} y={50} width={Math.max(1, (nz / top) * NW)} height={6} fill={isLoud ? '#D97706' : 'currentColor'} fillOpacity={isLoud ? 1 : 0.55} data-w={(nz / top) * NW} />}
                <line x1={x0 + NW / top} x2={x0 + NW / top} y1={47} y2={59} stroke="currentColor" strokeOpacity={0.6} />
                <text x={x0 + NW + 6} y={57} fontSize={12} fill={isLoud ? '#D97706' : 'currentColor'} fillOpacity={0.8}>{nz ?? '–'}{isLoud ? ' T15' : ''}</text></g>
              {lines && ([0, 1] as const).map((ax) => { const vs = offsetsOf(so, c, ax), y0 = 66 + ax * (SH + 6), mid = vs.length ? vs.reduce((a, x) => a + x.v, 0) / vs.length : 0;
                const X = (i: number) => x0 + (nRolls > 1 ? (i / (nRolls - 1)) * SW : SW / 2), Y = (v: number) => y0 + SH / 2 - ((v - mid) / span) * (SH / 2);
                return (<g key={ax} data-testid="cause-cam-start" data-ax={'XY'[ax]} data-v={vs.map((x) => x.v).join(',')}>
                  <line x1={x0} x2={x0 + SW} y1={y0 + SH / 2} y2={y0 + SH / 2} stroke="currentColor" strokeOpacity={0.12} />
                  {vs.length > 1 && <polyline points={vs.map((x) => `${X(x.i)},${Y(x.v)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={1.3} strokeOpacity={0.8} />}
                  {vs.map((x) => <circle key={x.i} cx={X(x.i)} cy={Y(x.v)} r={1.6} fill="currentColor" />)}
                  <text x={x0 + SW + 6} y={y0 + SH / 2 + 4} fontSize={12} fill="currentColor" fillOpacity={0.6}>{'XY'[ax]}</text></g>);
              })}
            </g>);
        })}
      </svg>
      <div className="small muted" data-testid="cause-cam-dots-read">{`읽는 법: 점 = 다른 셋과의 관계(가운데 금 0 · 오른쪽 1 = 함께 · 왼쪽 −1 = 반대 · 붉은 고리 = 돌아가 설치됨) · 막대 = 고유 흔들림(금 = 1)${lines ? ` · 선 = 롤마다 시작값(위아래 끝 = 열의 가운데 ± ${span.toFixed(1)} µm)` : ''}`}</div>
    </div>);
}
