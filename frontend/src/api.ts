// Typed client for backend/app (JSON). Responses are memoised per URL.

export type Features = Record<string, number | string | boolean | null>;

export interface RollInfo { roll_id: string; bar_from: number; bar_to: number }
export interface EpochInfo { epoch_id: string; bar_after: number; source: string; confirmed_by_detection: boolean; jump_um: number[] }
export interface EquipmentSummary {
  equip_id: string; n_bars: number; bar_from: number; bar_to: number;
  rolls: RollInfo[]; epochs: EpochInfo[]; label_counts: Record<string, number>;
}
export interface BarSummary {
  equip_id: string; bar_id: number; roll_id: string; epoch_id: string; shape_label: string;
  shape_kinds: string[]; weak_kinds: string[]; bsi: number; measurement_suspect: boolean; features: Features;
  feature_notes: Record<string, string>;
}
export interface LayerSeries {
  layer_idx: number[]; d: Record<string, number[]>;
  tx: number[]; ty: number[]; theta: number[]; gamma: number[]; sx: number[]; sy: number[];
  residual: number[]; outlier_corner: number[];
}
export interface BarDetail {
  equip_id: string; bar_id: number; roll_id: string; epoch_id: string;
  reference: { kind: 'median' | 'early'; n_layers: number | null; label: string };
  nominal: { a_um: number; b_um: number; layer_pitch_mm: number };
  shape_label: string; shape_kinds: string[]; weak_kinds: string[]; bsi: number; features: Features;
  feature_notes: Record<string, string>;
  quality: Record<string, unknown>; measurement_suspect: boolean; layers: LayerSeries;
}
export interface RibbonBar {
  bar_id: number; roll_id: string; epoch_id: string; value: number | null; shape_label: string; measurement_suspect: boolean;
  significance: 'confirmed' | 'weak' | 'none' | null;
}
export interface RollSummary { roll_id: string; n_bars: number; mean: number | null; median: number | null; p90: number | null; slope_per_bar: number | null; label_counts: Record<string, number> }
export interface Ribbon {
  equip_id: string; metric: string; column: string; unit: string; bars: RibbonBar[]; trend: (number | null)[];
  rolls: RollInfo[]; roll_summary: RollSummary[]; epochs: EpochInfo[];
}
export interface PooledWindow {
  bar_from: number; bar_to: number; n_bars: number; center: number; epoch_id: string; roll_id: string;
  value: number; se: number; t: number; ci95_lo: number; ci95_hi: number; tier: 'confirmed' | 'weak' | 'none';
}
export interface Pooled { equip_id: string; metric: string; unit: string; k: number; note: string; windows: PooledWindow[] }
export interface Heatmap { equip_id: string; param: string; unit: string; bar_ids: number[]; layer_bins: number[]; values: (number | null)[][] }

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api';
const cache = new Map<string, Promise<unknown>>();

export function get<T>(path: string): Promise<T> {
  const url = BASE + path;
  let p = cache.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r.json() as Promise<T>;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

export const api = {
  equipments: () => get<EquipmentSummary[]>('/equipments'),
  bars: (eq: string) => get<{ equip_id: string; bars: BarSummary[] }>(`/equipments/${eq}/bars`),
  bar: (eq: string, bar: number, ref: 'median' | 'early', n: number) =>
    get<BarDetail>(`/bars/${eq}/${bar}?ref=${ref}&n=${n}`),
  ribbon: (eq: string, metric: string) => get<Ribbon>(`/equipments/${eq}/ribbon?metric=${metric}`),
  pooled: (eq: string, metric: string, k: number) => get<Pooled>(`/equipments/${eq}/pooled?metric=${metric}&k=${k}`),
  heatmap: (eq: string, param: string) => get<Heatmap>(`/equipments/${eq}/heatmap?param=${param}`),
  scan: async () => {
    const r = await fetch(BASE + '/datasets/scan', { method: 'POST' });
    cache.clear();
    return r.json();
  },
};
