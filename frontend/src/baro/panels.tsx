// The 1판's two panels in the 2판 frame (UI_08 R-17 · R-27): 바뀐 것 (this version's part of the change log) and 정보 (the
// version · the data set in use · this browser). Read from the server when shown.
import { browserName } from '../lib/browserName';
import { useEffect, useState } from 'react';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { notMoved } from './ribbon';

export function Changes() {
  const [md, setMd] = useState<string | null>(null);
  useEffect(() => { void fetch('/api/changelog').then((r) => r.json()).then((j: { markdown: string }) => setMd(j.markdown || t('baro.panel.none')), () => setMd(t('baro.panel.failed'))); }, []);
  return <div className="t-body" style={{ whiteSpace: 'pre-wrap' }} data-testid="panel-changes">{md ?? t('baro.panel.reading')}</div>;
}

export function About({ root }: { root: string | null }) {
  const [info, setInfo] = useState<Record<string, string | null> | null>(null);
  useEffect(() => { void fetch('/api/server-info').then((r) => r.json()).then(setInfo, () => setInfo({})); }, []);
  const rows: [string, string][] = [
    [t('baro.about.version'), info?.version ?? '…'], [t('baro.about.dataset'), root ?? '–'],
    [t('baro.about.browser'), browserName(navigator.userAgent)], // (rc1 field F7 — the name, not the agent)
    // (step 15 · C-18: what still opens in the old frame — from the registries)
    [t('baro.about.notMoved', { n: notMoved(KINDS.list).length }), notMoved(KINDS.list).map((k) => t(k)).join(' · ')], // (read when shown — ribbon.ts and this file import each other)
  ];
  return (
    <dl className="core-detail-rows" data-testid="panel-about">
      {rows.map(([k, v]) => [<dt key={`k${k}`} className="t-label">{k}</dt>, <dd key={`v${k}`} className="t-value">{v}</dd>])}
    </dl>
  );
}
