// RC6 MULTIWINDOW 1 · 2-3: ③ 층 히트맵 · 품질 사슬 · Datum 추세 in its own browser window (/roll-chart?kind=…): the rolls ③
// shows (followed unless 📌), the bar chosen here given back to ③, the pointer · parity · zoom shared (lib/link). It never
// goes to another screen itself: every "go to …" is asked of the main window (the app navigation on this page → openInMain).
// Its head: 🔗 · 📌 · [▢ 떠 있는 창으로] · [▤ ③ 에 붙이기] (this window closes).
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LinkButtons } from '../../components/LinkButtons';
import { backFromChartDetached, CHART_KINDS, CHART_TITLE, type ChartKind } from '../../lib/chartWindow';
import { pickFromDetached, startFprunSync } from '../../lib/fprunWindow';
import { choose, useSelection } from '../../lib/link';
import { appSettings } from '../../lib/appSettings';
import { useUI } from '../../store';
import LayerHeatmaps from './LayerHeatmaps';
import { QualityChainTab } from './QualityChain';
import { RollDatum } from './RollDatum';
import { RollTrend } from './RollTrend';
import { DiagDrawer } from './DiagPanel';
import { useRememberWindow } from '../../lib/windowLayout';

export default function ChartDetached() {
  useRememberWindow(); // RC6 7-4 창 배치
  const [sp] = useSearchParams();
  const kind = (CHART_KINDS.find((k) => k === sp.get('kind')) ?? 'layers') as ChartKind;
  const ctx = useUI((s) => s.fprunCtx);
  const sel = useSelection();
  const selUid = sel.uid && ctx && sel.uid.startsWith(`${ctx.eq}|`) ? sel.uid : ctx?.sel ?? null; // (RC7 2-1: a choice made in any window, else the main window's)
  const [pin, setPin] = useState(false);
  const pinned = useRef(false);
  pinned.current = pin;
  useEffect(() => {  // the first context from the address, then ③'s
    if (!useUI.getState().fprunCtx) useUI.getState().set({ fprunCtx: { eq: sp.get('eq') ?? '', product: sp.get('product'), rolls: (sp.get('rolls') ?? '').split(',').filter(Boolean),
      sel: sp.get('sel'), dataset: sp.get('dataset') } });
    document.title = `${appSettings().app_name || 'Sherlock BARo ANDA'} — ${CHART_TITLE[kind]}${sp.get('eq') ? ` · ${sp.get('eq')}` : ''}`;
    return startFprunSync('detached', () => pinned.current, kind);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ctx?.eq || !ctx.product) return <div className="empty">③ 롤 보기에서 {CHART_TITLE[kind]} 을 [별도 창] 으로 여세요</div>;
  const onBar = (u: string) => { pickFromDetached(u); choose({ uid: u }); }; // (RC7 2-1: the one selection)
  return (
    <div className="chart-detached-page" data-testid="chart-detached" data-kind={kind} data-rolls={ctx.rolls.join(',')} style={{ padding: 8 }}>
      <div className="row small" style={{ gap: 6, marginBottom: 6 }}>
        <b>{CHART_TITLE[kind]} — {ctx.eq}</b><span className="muted">{ctx.rolls.join(' · ')} · ③ 와 연동 (롤·가리킴·선택·홀짝·확대)</span>
        <span style={{ marginLeft: 'auto' }} />
        <span className="row" style={{ gap: 4 }}><LinkButtons onPin={setPin} /></span>
        <button type="button" className="btn sm" data-testid="chart-back-float" onClick={() => backFromChartDetached(kind, 'float')}>▢ 떠 있는 창으로</button>
        <button type="button" className="btn sm" data-testid="chart-back-dock" onClick={() => backFromChartDetached(kind, 'dock')}>▤ ③ 에 붙이기</button>
      </div>
      <div className="lower-body"><div className="lower-main">
      {kind === 'layers' ? <LayerHeatmaps eq={ctx.eq} product={ctx.product} rolls={ctx.rolls} fallback={false} selUid={selUid} onBar={onBar} />
        : kind === 'chain' ? <QualityChainTab eq={ctx.eq} product={ctx.product} rolls={ctx.rolls} selUid={selUid} onBar={onBar} />
          : kind === 'trend' ? <RollTrend eq={ctx.eq} product={ctx.product} rolls={ctx.rolls} selUid={selUid} onBar={onBar} />
            : <RollDatum eq={ctx.eq} product={ctx.product} rolls={ctx.rolls} selUid={selUid} onBar={onBar} />}
      </div><DiagDrawer eq={ctx.eq} product={ctx.product} rolls={ctx.rolls} onTab={() => {}} onBar={onBar} /></div>
    </div>
  );
}
