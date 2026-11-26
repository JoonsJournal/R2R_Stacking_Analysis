// v0.7.0 G2 (docs/v070/V070_10 3 · 4장): what the title bar's ? and ⚙ open in rc1 — 바뀐 것 · 정보 (version, dataset, this
// PC) and the settings that exist now. The help documents and the other settings come after the demo (U-46).
import { useEffect, useState } from 'react';
import { api, useDatasetId } from '../api';
import { Md } from '../components/Changelog';
import { Icon } from '../icons/Icon';
import { browserName } from '../lib/browserName';
import { setShellMode } from '../lib/shellMode';

export type PanelKind = 'help' | 'about' | 'changes' | 'settings';

function pcInfo() {
  const n = navigator as Navigator & { deviceMemory?: number };
  return [
    ['브라우저', browserName(navigator.userAgent)], // (rc1 field F7: not the agent's last token — a Chrome's is "Safari/537.36")
    ['화면', `${screen.width} × ${screen.height} · 창 ${window.innerWidth} × ${window.innerHeight} · 배율 ${window.devicePixelRatio}`],
    ['코어 · 메모리', `${navigator.hardwareConcurrency ?? '?'} 코어 · ${n.deviceMemory ? `${n.deviceMemory} GB 이상` : '알 수 없음'}`],
  ] as const;
}

export function HelpPanel({ which, onClose }: { which: PanelKind; onClose: () => void }) {
  const [cl, setCl] = useState<{ version: string; markdown: string } | null>(null);
  const [dsName, setDsName] = useState<string | null>(null);
  const ds = useDatasetId();
  useEffect(() => { api.changelog().then(setCl).catch(() => setCl(null)); }, []);
  useEffect(() => { api.datasets().then((l) => setDsName(l.find((d) => d.id === ds)?.name ?? null)).catch(() => undefined); }, [ds]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const title = which === 'settings' ? '설정' : which === 'changes' ? '바뀐 것' : which === 'about' ? '정보' : '도움말';
  return (
    <div className="modal-back" role="dialog" aria-label={title} data-testid="ns-panel" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal ns-panel" style={{ width: 'min(720px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b style={{ fontSize: 16 }}>{title}</b>
          <button type="button" className="btn sm" onClick={onClose} aria-label="닫기"><Icon name="x" size={12} /></button>
        </div>
        {(which === 'about' || which === 'help') && (
          <table className="ns-kv"><tbody>
            <tr><th>버전</th><td data-testid="about-version">{cl?.version ?? '…'}</td></tr>
            <tr><th>데이터 세트</th><td>{dsName ?? ds ?? '없음'}</td></tr>
            {pcInfo().map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
          </tbody></table>
        )}
        {which === 'help' && <div className="muted">도움말 문서(시작하기 · 형상 지표 · 분석 방법 · 조작)는 시연 뒤에 엽니다. 지금은 아래의 바뀐 것과 화면마다의 [?] 를 보세요.</div>}
        {(which === 'changes' || which === 'help') && <div className="ns-md">{cl?.markdown ? <Md text={cl.markdown} /> : '…'}</div>}
        {which === 'settings' && (
          <table className="ns-kv"><tbody>
            <tr><th>화면</th><td>밝게 <span className="muted">(어둡게는 다음 시험판 rc2)</span></td></tr>
            <tr><th>언어</th><td>한국어 <span className="muted">(영어 · 중국어는 시연 뒤)</span></td></tr>
            <tr><th>틀</th><td><button type="button" className="btn sm" onClick={() => setShellMode('old')}>옛 틀로</button> <span className="muted">주소 끝 ?shell=new 로 다시 새 틀</span></td></tr>
            {pcInfo().map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
            <tr><th>판정 기준</th><td className="muted">서버의 설정 파일에 있습니다(화면에서 바꾸지 않음)</td></tr>
          </tbody></table>
        )}
      </div>
    </div>
  );
}
