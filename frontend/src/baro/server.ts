// The process side's reads from the server (stage 4 step 2 ① — the datasets for the explorer's roots). The result
// adapter (core/results `Server`) comes with step 3.
export type Dataset = { id: string; name: string; n_bars: number; default?: boolean };

export async function readDatasets(): Promise<Dataset[]> {
  const r = await fetch('/api/datasets');
  if (!r.ok) throw new Error(`${r.status}`);
  const v = (await r.json()) as unknown;
  if (!Array.isArray(v)) throw new Error('not a list');
  return v.map((d) => ({ id: String(d.id), name: String(d.name), n_bars: Number(d.n_bars) || 0, default: !!d.default }));
}
