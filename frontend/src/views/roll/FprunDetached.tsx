// RC5 2.6 ③ FP 연속 차트 in its own browser window (/roll-fp): the rolls ③ shows (followed unless 📌), the chosen bar
// given back to ③, the parity · zoom · bar width · mouse position kept the same both ways (lib/link). Its head:
// 🔗 · 📌 (RC6 MULTIWINDOW 2.4) · [▢ 떠 있는 창으로] · [▤ ③ 에 붙이기] (this window closes).
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { backFromFprunDetached, pickFromDetached, reopenOn, startFprunSync } from '../../lib/fprunWindow';
import { setPinned, useSelection } from '../../lib/link';
import { useUI } from '../../store';
import { currentDataset } from '../../api';
import { LinkButtons } from '../../components/LinkButtons';
import { RollFpRun } from './RollFpRun';
import { DiagDrawer } from './DiagPanel';
import { useRememberWindow } from '../../lib/windowLayout';
import { appSettings } from '../../lib/appSettings';

export default function FprunDetached() {
  useRememberWindow(); // RC6 7-4 창 배치
  const [sp] = useSearchParams();
  const ctx = useUI((s) => s.fprunCtx);
  const sel = useSelection();
  const selUid = sel.uid && ctx && sel.uid.startsWith(`${ctx.eq}|`) ? sel.uid : ctx?.sel ?? null; // (RC7 2-1: a choice made in any window, else the main window's)
  const fromBar = sp.get('from') === 'bar'; // (RC7 5-3: opened from ④'s 3D corner — stays on that roll)
  const [pin, setPin] = useState(fromBar);
  const pinned = useRef(false);
  pinned.current = pin;
  useEffect(() => {  // the first context from the address, then ③'s
    if (!useUI.getState().fprunCtx) useUI.getState().set({ fprunCtx: { eq: sp.get('eq') ?? '', product: sp.get('product'), rolls: (sp.get('rolls') ?? '').split(',').filter(Boolean),
      sel: sp.get('sel'), dataset: sp.get('dataset') } });
    if (fromBar) setPinned(true);
    document.title = `${appSettings().app_name || 'Sherlock BARo ANDA'} — FP 연속 차트`;
    return startFprunSync('detached', () => pinned.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ctx?.eq) return <div className="empty">③ 롤 보기에서 FP 연속 차트를 [별도 창] 으로 여세요</div>;
  return (
    <div className="fprun-detached-page" data-testid="fprun-detached" data-rolls={ctx.rolls.join(',')} style={{ padding: 8 }}>
      <div className="row small" style={{ gap: 6, marginBottom: 6 }}>
        <b>FP 연속 차트 — {ctx.eq}</b><span className="muted">{ctx.rolls.join(' · ')} · ③ 와 연동 (롤·가리킴·선택·홀짝·확대)</span>
        <span style={{ marginLeft: 'auto' }} />
        <span data-testid="fprun-detached-pin" data-on={pin ? 1 : 0} className="row" style={{ gap: 4 }}><LinkButtons onPin={setPin} /></span>
        <button type="button" className="btn sm" data-testid="fprun-back-float" onClick={() => backFromFprunDetached('float')}>▢ 떠 있는 창으로</button>
        <button type="button" className="btn sm" data-testid="fprun-back-dock-w" onClick={() => backFromFprunDetached('dock')}>▤ ③ 에 붙이기</button>
      </div>
      {sel.ds && currentDataset() && sel.ds !== currentDataset() && (  // (RC8 묶음 A · rc6 #18: 📌 or 🔗 off kept the old dataset — said)
        <div className="row small warn" style={{ gap: 6, marginBottom: 6 }} data-testid="fprun-ds-differs">본 창과 데이터셋이 다름 — 이 창은 이전 데이터셋을 보고 있음
          <button type="button" className="btn sm" data-testid="fprun-ds-sync" onClick={() => reopenOn(sel.ds!, sel.eq ?? null, sel.rolls ?? null, sel.product)}>다시 맞추기</button></div>)}
      <div className="lower-body"><div className="lower-main">
        <RollFpRun eq={ctx.eq} product={ctx.product} rolls={ctx.rolls} selUid={selUid} onBar={(u) => pickFromDetached(u)} here="detach" onlyCam={sp.get('cam')} />
      </div><DiagDrawer eq={ctx.eq} product={ctx.product} rolls={ctx.rolls} onTab={() => {}} onBar={(u) => pickFromDetached(u)} /></div>{/* (RC6 4-6) */}
    </div>
  );
}
