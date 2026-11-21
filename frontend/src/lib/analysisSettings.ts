// The analysis settings a viewer chooses on ② ③ ④ — one description each (#10 #16, D5): URL key (and the
// older keys still read), values, default, kept in this browser or not, carried by in-app links or not.
// One way to keep them: the URL first, then this browser, then the default (initialSetting); a screen
// writes back the keys it shows (useAnalysisSync). The moving average (with its dataset default) and the
// Datum (N = 20, fixed) live in lib/viewSettings. The badges every screen shows come from here too.
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { store, stored } from './browserStore';
import { appSettings } from './appSettings';

export type Parity = 'all' | 'odd' | 'even';
export type RangeMode = 'auto' | 'fixed' | 'all';

interface Spec { url: string; legacy: readonly string[]; values: readonly string[]; dflt: string; browser: boolean; sticky: boolean; valid?: (v: string) => boolean }

export const SETTINGS = {
  // one meaning on ③ and ④: the indices of that parity's layers only; the pictures show only that parity (D2 2.8)
  parity: { url: 'parity', legacy: ['mode', 'hm_m'], values: ['all', 'odd', 'even'], dflt: 'all', browser: false, sticky: true },
  // ④ 3D and profiles: [나머지 층 흐리게 겹치기] — the other parity faint (never on the ③ heatmap)
  ghost: { url: 'ghost', legacy: [], values: ['0', '1'], dflt: '0', browser: true, sticky: true },
  coord: { url: 'coord', legacy: [], values: ['rel', 'abs', 'both'], dflt: 'rel', browser: true, sticky: true },
  off: { url: 'off', legacy: [], values: ['est', 'zero', 'raw'], dflt: 'est', browser: true, sticky: true },
  section: { url: 'section', legacy: [], values: ['section', 'full', 'range'], dflt: 'full', browser: true, sticky: false },
  // ② ③ ④ colour range: auto = the data shown, fixed = the display table (GET /settings), all = ③ matrix only
  range: { url: 'range', legacy: ['hm_r'], values: ['auto', 'fixed', 'all'], dflt: 'auto', browser: true, sticky: true },
  // ④ 3D (D2 2.9): azimuth step about the layer axis; camera lines mode, chips switched off (positions), hidden part dashed
  az: { url: 'az', legacy: [], values: ['0', '90', '180', '270'], dflt: '0', browser: true, sticky: true },
  fpmode: { url: 'fpmode', legacy: [], values: ['front', 'all', 'none'], dflt: 'front', browser: true, sticky: true },
  fpoff: { url: 'fpoff', legacy: [], values: [], dflt: '', browser: true, sticky: true,
    valid: (v: string) => v === '' || /^(TL|TR|ML|MR|BL|BR)(,(TL|TR|ML|MR|BL|BR))*$/.test(v) },
  hidden: { url: 'hidden', legacy: [], values: ['1', '0'], dflt: '1', browser: true, sticky: true },
} as const satisfies Record<string, Spec>;
export type SettingKey = keyof typeof SETTINGS;

/** URL keys carried from page to page by every in-app link (lib/nav withSticky). */
export const STICKY_SETTINGS = (Object.keys(SETTINGS) as SettingKey[]).filter((k) => SETTINGS[k].sticky).map((k) => SETTINGS[k].url);

const ok = (k: SettingKey, v: string | null | undefined): v is string => {
  if (v == null) return false;
  const s: Spec = SETTINGS[k];
  return s.valid ? s.valid(v) : (s.values as readonly string[]).includes(v);
};

/** The value to start with: URL (its key, then the older ones) → this browser → default. */
export function initialSetting(k: SettingKey, search: string = typeof window === 'undefined' ? '' : window.location.search): string {
  const sp = new URLSearchParams(search);
  const s = SETTINGS[k];
  for (const key of [s.url, ...s.legacy]) if (ok(k, sp.get(key))) return sp.get(key)!;
  const mine = s.browser ? stored(`ui.${k}`) : null;
  return ok(k, mine) ? mine : s.dflt;
}

/** Writes the given settings back: the URL (default → no key, the older keys dropped) and this browser. */
export function useAnalysisSync(values: Partial<Record<SettingKey, string>>): void {
  const [, setSp] = useSearchParams();
  const sig = JSON.stringify(values);
  useEffect(() => {
    const cur = new URLSearchParams(window.location.search);
    let changed = false;
    for (const [k, v] of Object.entries(values) as [SettingKey, string][]) {
      const s = SETTINGS[k];
      if (s.browser) store(`ui.${k}`, v);
      for (const old of s.legacy) if (cur.has(old)) { cur.delete(old); changed = true; }
      const want = v === s.dflt ? null : v;
      if (cur.get(s.url) === want) continue;
      // (RC8 5장: a value of this key that is not this setting's belongs to another — ④'s range=100-200 (its layers) and the
      // colour range share "range"; the colour's default sync deleted ④'s layer range from an address that named it)
      if (cur.has(s.url) && !ok(k, cur.get(s.url))) continue;
      changed = true;
      if (want == null) cur.delete(s.url); else cur.set(s.url, want);
    }
    if (changed) setSp(cur, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}

export const PARITY_LABELS: [Parity, string][] = [['all', '전체'], ['odd', '홀수층'], ['even', '짝수층']];
export const PARITY_MEANING = '지수는 이 홀짝 층만으로 계산 — 그림도 이 홀짝 층만 보입니다(④ 는 [나머지 층 흐리게 겹치기] 로 다른 층을 흐리게)';
export const GHOST_LABEL = '나머지 층 흐리게 겹치기';

export type Screen = 'timeline' | 'matrix' | 'heatmap' | 'bar';
export interface Badge { key: string; text: string; title: string; accent?: boolean }

/** The badges of a screen, from the current settings (D5): the Datum always; the others only when not the
 *  default and only where the setting acts. */
export function badges(screen: Screen, st: { parity: Parity; coord: string; offMode: string; rangeMode: RangeMode }, ctx: { off?: boolean } = {}): Badge[] {
  const n = appSettings().datum_n;
  const out: Badge[] = [{ key: 'datum', text: `Datum N=${n}`, title: `표준 Datum: 처음 ${n}층의 홀수층 평균·짝수층 평균을 각 홀짝 층의 기준점으로. 저장 지수·마진율·GRADE·모든 화면이 이 값` }];
  if ((screen === 'heatmap' || screen === 'bar') && st.parity !== 'all') {
    out.push({ key: 'parity', text: st.parity === 'odd' ? '홀수층만' : '짝수층만', title: PARITY_MEANING, accent: true });
  }
  if (screen === 'bar' && st.coord !== 'rel') out.push({ key: 'coord', text: st.coord === 'abs' ? '보정값' : '둘 다 (보정값 + Datum 상대값)', title: '좌표 표시만 바뀝니다 — 지수는 항상 Datum 기준' });
  if (screen === 'bar' && ctx.off && st.offMode !== 'est') out.push({ key: 'off', text: st.offMode === 'zero' ? 'OFF 0,0' : 'OFF 측정값', title: 'OFF 카메라를 그리는 방법만 바뀝니다 — 계산은 OFF 채널을 뺌' });
  if (st.rangeMode === 'fixed' || (st.rangeMode === 'all' && screen === 'matrix')) {
    out.push({ key: 'range', text: st.rangeMode === 'fixed' ? '색 범위 고정' : '색 범위 = 설비·제품 모델 전체', title: '색 범위 고정 = 표시 범위 표(display.json)의 값' });
  }
  return out;
}
