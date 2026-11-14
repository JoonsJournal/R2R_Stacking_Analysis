// rc4 10 별도 창으로 떼기: the FP chart windows in their own browser window (a second monitor). It shows the bar ④ shows
// and the cameras open there, side by side; the selected layer, the layer range, the parity view and the coordinate
// kind stay the same both ways (lib/fpWindows startFpSync — this browser only). [▢ 떠 있는 창] · [▤ 아래에 붙이기]
// bring them back to ④ and close this window.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { startFpSync } from '../../lib/fpWindows';
import { useUI } from '../../store';
import { FpWindow } from './FpWindow';

export default function FpDetached() {
  const [sp] = useSearchParams();
  const ui = useUI();
  useEffect(() => {
    const cams = (sp.get('cams') ?? '').split(',').filter((c) => /^FP\d+$/.test(c));
    useUI.getState().set({ fpBar: sp.get('uid'), fpOpen: cams.map((cam, i) => ({ cam, pin: null, z: i + 1 })) });
    document.title = 'FP 차트 (별도 창)';
    return startFpSync('detached');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [size, setSize] = useState(() => [window.innerWidth, window.innerHeight]);
  useEffect(() => {
    const on = () => setSize([window.innerWidth, window.innerHeight]);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const uid = ui.fpBar;
  const [detail, err, , retry] = useAsync(() => (uid ? api.barByUid(uid, ui.ref, null, ui.parity) : Promise.resolve(null)), [uid, ui.ref, ui.parity]);
  const wins = ui.fpOpen;
  const back = (place: 'float' | 'dock') => {  // ④ takes them back (its own setting), this window closes
    if (typeof BroadcastChannel !== 'undefined') { const ch = new BroadcastChannel('r2r-fp'); ch.postMessage({ from: 'detached', place }); ch.close(); }
    window.close();
  };
  const cols = Math.min(3, Math.max(1, wins.length)), rows = Math.ceil(wins.length / cols) || 1;
  const w = Math.floor((size[0] - 24 - 8 * (cols - 1)) / cols), h = Math.max(240, Math.floor((size[1] - 56 - 8 * (rows - 1)) / rows));
  return (
    <div className="fp-detached-page" data-testid="fp-detached" style={{ padding: 8 }}>
      <div className="row small" style={{ gap: 6, marginBottom: 6 }}>
        <b>FP 차트 — {detail?.label ?? ''}</b><span className="muted">{detail ? `${detail.equip_id} · ${detail.roll_id}` : ''} · ④ 와 연동 (층·범위·홀짝·좌표)</span>
        <span style={{ marginLeft: 'auto' }} />
        <button type="button" className="btn sm" data-testid="fp-back-float" onClick={() => back('float')}>▢ ④ 로 (떠 있는 창)</button>
        <button type="button" className="btn sm" data-testid="fp-back-dock" onClick={() => back('dock')}>▤ ④ 아래에 붙이기</button>
      </div>
      {!detail ? <LoadState err={err} onRetry={retry} label="bar 를 불러오는 중…" /> : !wins.length ? <div className="empty small">④ 에서 카메라의 FP 창을 여세요</div> : (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${w}px)`, gap: 8 }}>
          {wins.map((x) => <FpWindow key={x.cam} win={x} detail={detail} n={wins.length} docked={{ w, h }} here="detach" />)}
        </div>
      )}
    </div>
  );
}
