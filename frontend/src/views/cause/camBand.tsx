// U-183 A (검토 S7-94a): the camera tab's roll band and the pooled value's warning — the answer's per-roll numbers (camera.bands:
// the same relation · readable · own jitter the judgement reads) drawn: a row per camera × axis, a cell per roll in time order.
// 검토 S7-96 §2-1: a cell's state is the judgement's eye — on that roll × axis, how many readable cameras are opposite (≤ FLIP):
// one → red '반대(이 카메라만)'; two or more → purple dots '여럿이 엇갈림 — 카메라 반대가 아님' (a spacing · a turn of the bar
// makes all four opposite to the others' median) · together green · unreadable hatched. One function (camState) — the band,
// the pooled warning, the split by time and the card's period all read it (no −0.6 written in three places).
// Words: the window's terms (useWinWords) — the old frame keeps these Korean words (no core imported here).
import { useWinWords } from '../../lib/winStore';
import { BAND_DOTS, BAND_HATCH, RollBand } from './rollBand';

export type Band = { roll: string; t0: string | null; rel: (number | null)[][] | null; ok: boolean[][] | null; noise: (number | null)[] | null };
export const FLIP = -0.6; // (the judgement's 'opposite' — causeanalysis settings camera.flip)

export type CamState = 'none' | 'unread' | 'together' | 'neutral' | 'flip1' | 'multi';
/** One roll · camera · axis: its state and, when opposite, how many readable cameras are opposite on that axis (k). */
export function camState(b: Band, c: number, ax: number): { s: CamState; k: number } {
  const v = b.rel?.[c]?.[ax];
  if (v == null) return { s: 'none', k: 0 };
  if (!b.ok?.[c]?.[ax]) return { s: 'unread', k: 0 };
  if (v <= FLIP) {
    const k = (b.rel ?? []).filter((row, j) => { const x = row?.[ax]; return x != null && x <= FLIP && !!b.ok?.[j]?.[ax]; }).length;
    return { s: k >= 2 ? 'multi' : 'flip1', k };
  }
  return { s: v > 0 ? 'together' : 'neutral', k: 0 };
}
/** −1 opposite (one camera or several) · 1 together · 0 neither · null not readable — the pooled warning and the split read it. */
const sign = (b: Band, c: number, ax: number): -1 | 1 | 0 | null => {
  const { s } = camState(b, c, ax);
  return s === 'flip1' || s === 'multi' ? -1 : s === 'together' ? 1 : s === 'neutral' ? 0 : null;
};
/** The readable rolls of one camera · axis say both 'opposite' and 'together': the pooled value means nothing. */
export function mixedSign(bands: Band[], c: number, ax: number): boolean {
  const s = bands.map((b) => sign(b, c, ax)).filter((x): x is -1 | 1 => x === -1 || x === 1);
  return s.includes(-1) && s.includes(1);
}
/** In time order, the readable rolls' sign changes once (all opposite, then all together — or back): the first roll after. */
export function oneSplit(bands: Band[], c: number, ax: number): { at: number; before: string[]; after: string[] } | null {
  const seq = bands.map((b, i) => ({ i, s: sign(b, c, ax) })).filter((x) => x.s === -1 || x.s === 1);
  if (seq.length < 2) return null;
  const changes = seq.filter((x, k) => k > 0 && x.s !== seq[k - 1].s);
  if (changes.length !== 1) return null;
  const at = changes[0].i;
  return { at, before: bands.slice(0, at).map((b) => b.roll), after: bands.slice(at).map((b) => b.roll) };
}

const mix = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const GREEN = [46, 125, 50], GREY = [154, 160, 166], RED = [198, 40, 40];
export function relColour(v: number): string {
  const c = v >= 0 ? mix(GREY, GREEN, Math.min(1, v)) : mix(GREY, RED, Math.min(1, -v));
  return `rgb(${c.join(',')})`;
}

export function CamBand({ bands, channels, onRolls }: { bands: Band[]; channels: string[]; onRolls?: (r: string[]) => void }) {
  const w = useWinWords();
  if (bands.length < 2) return null;
  const rows = channels.flatMap((ch, c) => [0, 1].map((ax) => ({ key: `${c}${ax}`, ch, c, ax, name: `${ch} ${'XY'[ax]}` })));
  const day = (b: Band) => (b.t0 ?? '').slice(5, 10).replace('-', '/');
  // (검토 S7-96 §2-1: splits of the same axis on the same roll are one line — several cameras' relation changed there)
  const found = rows.map((r) => ({ r, s: oneSplit(bands, r.c, r.ax) })).filter((x): x is { r: typeof rows[number]; s: NonNullable<ReturnType<typeof oneSplit>> } => !!x.s);
  const groups = [...new Map(found.map((x) => [`${x.r.ax}|${x.s.at}`, found.filter((y) => y.r.ax === x.r.ax && y.s.at === x.s.at)])).values()];
  return (
    <div data-testid="cause-cam-band">
      <RollBand testid="cause-cam-band-grid" cellTestid="cause-cam-band-cell" cols={bands.map((b) => ({ key: b.roll, t0: b.t0 }))} rows={rows}
        title={w('baro.cam.band.title', {}, '롤마다의 관계 — 칸 = 롤(때의 차례) · 풀빛 = 함께 · 붉은빛 = 반대(이 카메라만) · 보랏빛 점 = 여럿이 엇갈림(카메라 반대 아님) · 빗금 = 읽을 수 없음')}
        aria={w('baro.cam.band.aria', {}, '롤마다의 카메라 관계')}
        cell={(r, _c, i) => {
          const b = bands[i], row = rows.find((x) => x.key === r.key)!, v = b.rel?.[row.c]?.[row.ax] ?? null, st = camState(b, row.c, row.ax);
          const head = `${b.roll} · ${r.name}: `;
          if (st.s === 'none') return { state: 'none', fill: BAND_HATCH, v, tip: head + w('baro.cam.band.none', {}, '값 없음') };
          const rel = w('baro.cam.band.rel', { v: (v as number).toFixed(2) }, `관계 ${(v as number).toFixed(2)}`);
          if (st.s === 'unread') return { state: 'unread', fill: BAND_HATCH, v, tip: `${head}${rel} — ${w('baro.cam.band.unread', {}, '움직임이 이 카메라의 층별 흔들림보다 작아 읽을 수 없음')}` };
          if (st.s === 'multi') return { state: 'multi', fill: BAND_DOTS, v, tip: `${head}${rel} — ${w('baro.cam.band.multi', { k: st.k }, `이 축에서 카메라 ${st.k} 대가 서로 반대로 움직임 — bar 의 간격 · 회전 같은 모양일 수 있음`)}` };
          return { state: st.s, fill: relColour(v as number), v, tip: head + rel };
        }} />
      {groups.map((g) => {
        const { r, s } = g[0], d = day(bands[s.at]);
        const words = g.length > 1 ? w('baro.cam.split.many', { ax: 'XY'[r.ax], d, n: g.length }, `${'XY'[r.ax]}: ${d} 부터 카메라 ${g.length} 대의 관계가 달라짐`)
          : w('baro.cam.split', { name: r.name, d }, `${r.name}: ${d} 부터 달라짐`);
        return (
          <div key={`${r.ax}|${s.at}`} className="small" data-testid="cause-cam-split" data-row={g.map((x) => x.r.name).join(',')} data-at={bands[s.at].roll}>
            {words}
            {onRolls && <> {' '}<button type="button" className="core-link t-body" data-testid="cause-cam-split-before" onClick={() => onRolls(s.before)}>{w('baro.cam.split.before', {}, '앞의 롤만')}</button>
              {' · '}<button type="button" className="core-link t-body" data-testid="cause-cam-split-after" onClick={() => onRolls(s.after)}>{w('baro.cam.split.after', {}, '뒤의 롤만')}</button></>}
          </div>);
      })}
    </div>
  );
}
