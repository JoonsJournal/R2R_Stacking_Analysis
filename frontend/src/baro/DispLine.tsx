// 검토 S7-165c 라 · 마: the data set's equipments whose layer values are there but whose computed displacement table is empty —
// said above the map (not an empty map with no word): '셈한 층 값이 없는 설비 n / N'. Asked once per data set (parquet headers only).
import { useEffect, useState } from 'react';
import { t } from '../core/terms';

export function DispLine({ root, testid = 'disp-missing' }: { root: string | null; testid?: string }) {
  const [d, setD] = useState<{ n: number; of: number; eqs: string[] } | null>(null);
  useEffect(() => {
    if (!root) return;
    let live = true;
    void fetch(`/api/eqview/disp-missing?dataset=${encodeURIComponent(root)}`).then((r) => (r.ok ? r.json() : null))
      .then((x) => { if (live) setD(x as typeof d); }).catch(() => {});
    return () => { live = false; };
  }, [root]);
  if (!d || !d.n) return null;
  return (
    <div className="small" data-testid={testid} data-n={d.n} data-of={d.of} title={d.eqs.slice(0, 40).join(' · ')}
      style={{ padding: '4px 6px', color: 'var(--status-warn)', borderBottom: '1px solid var(--line, rgba(127,127,127,0.25))' }}>
      {t('baro.disp.missing', { n: d.n.toLocaleString(), of: d.of.toLocaleString() })}
    </div>);
}
