// v0.7.0 G2 (docs/v070/V070_04 1장 · V070_10): the title bar — program mark · name · "개발 버전 <version>" · the search
// box's place (search = rc3 J3) · language (U-46: after the demo) · theme (H5: light · dark, the new frame only) · help · settings.
import { setTheme, useTheme } from '../lib/theme';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { Icon } from '../icons/Icon';
import { appSettings } from '../lib/appSettings';
import { setShellMode } from '../lib/shellMode';

export function TitleBar({ onHelp, onSettings }: { onHelp: () => void; onSettings: () => void }) {
  const th = useTheme();
  const [ver, setVer] = useState<string | null>(null);
  useEffect(() => { api.changelog().then((r) => setVer(r.version)).catch(() => setVer(null)); }, []);
  const name = appSettings().app_name || 'Sherlock BARo ANDA';
  return (
    <header className="ns-title">
      <div className="ns-brand" title={appSettings().app_tagline || undefined}>
        <Icon name="a-mark" size={20} /><span data-testid="app-name">{name}</span>
      </div>
      <span className="ns-dev" data-testid="dev-version" title="개발 중인 판입니다 — 시연용">개발 버전{ver ? ` ${ver.replace(/^v/, '')}` : ''}</span>
      <span className="ns-fill" />
      <label className="ns-find" aria-disabled title="찾기(설비 · 제품 모델 · 롤 · Bar · 기능)는 다음 시험판(rc3)에서 엽니다">
        <Icon name="search" size={16} />
        <input type="search" disabled placeholder="검색 — 설비 · 제품 모델 · 롤 · Bar · 기능" aria-label="검색 (준비 중)" />
        <kbd>Ctrl K</kbd>
      </label>
      <span className="ns-fill" />
      <button type="button" className="ns-tbtn" aria-disabled title="언어 바꾸기(영어 · 중국어)는 시연 뒤에 엽니다 (U-46)" data-testid="tb-lang">
        <Icon name="globe" size={16} />한국어
      </button>
      <button type="button" className="ns-tbtn" aria-label="테마" aria-pressed={th === 'dark'} title={th === 'dark' ? '밝게로' : '어둡게로'} data-testid="tb-theme"
        data-theme-now={th} onClick={() => setTheme(th === 'dark' ? 'light' : 'dark')}>
        <Icon name={th === 'dark' ? 'sun' : 'moon'} size={16} />
      </button>
      <button type="button" className="ns-tbtn" aria-label="도움말" title="도움말 — 바뀐 것 · 정보" data-testid="tb-help" onClick={onHelp}>
        <Icon name="help" size={16} />
      </button>
      <button type="button" className="ns-tbtn" aria-label="설정" title="설정" data-testid="tb-settings" onClick={onSettings}>
        <Icon name="gear" size={16} />
      </button>
      <button type="button" className="ns-tbtn" data-testid="shell-to-old" title="v0.6 의 옛 틀로 돌아갑니다 — 이 브라우저에 기억 (주소 끝의 ?shell=new 로 다시 새 틀)"
        onClick={() => setShellMode('old')}>옛 틀</button>
    </header>
  );
}
