// ① 설비 규격 (PLAN I7): the optional design side per equipment (220 · 330 · 440 mm …) — pasted from a sheet or loaded
// from a text / csv file, checked by the server (line numbers of the bad ones), then saved to the config folder
// (config/equipment_sizes.yaml). Only display references depend on it (ppm · µrad next to µm); no value is invented.
import { shared } from '../lib/sharedSettings';
import { useState } from 'react';
import { api, ApiError } from '../api';
import { useAsync } from '../hooks';
import { useUI } from '../store';

export function SizesPanel() {
  const notify = useUI((s) => s.notify);
  const [nonce, setNonce] = useState(0);
  const [cur] = useAsync(() => api.equipmentSizes(), [nonce]);
  const [text, setText] = useState<string | null>(null);
  const [check, setCheck] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const t = text ?? cur?.text ?? '';
  const run = (dry: boolean) => (dry ? shared.sizesCheck(t) : shared.sizes(t, cur ? `설비 ${Object.keys(cur.config.equipments ?? {}).length}개 · 규칙 ${(cur.config.rules ?? []).length}개` : '—', '붙여 넣은 표')).then((r) => {
    if (!r) return; // ([그만둠])
    const n = Object.keys(r.config.equipments).length, m = r.config.rules.length;
    setCheck({ ok: true, lines: [`설비 ${n}개 · 규칙 ${m}개${dry ? ' — 확인만 (저장 안 함)' : ' — 저장함'}`] });
    if (!dry) { setText(null); setNonce((x) => x + 1); }
  }).catch((e: unknown) => {
    if (e instanceof ApiError && e.status === 422) { setCheck({ ok: false, lines: e.detail.split('\n') }); return; }
    notify(e instanceof Error ? e.message : String(e));
  });
  return (
    <details className="panel small" data-testid="sizes-panel">
      <summary><b>설비 규격 (선택)</b> — {cur ? `설비 ${Object.keys(cur.config.equipments ?? {}).length}개 · 규칙 ${(cur.config.rules ?? []).length}개` : '…'}
        <span className="muted"> · 넣으면 µm 옆에 ppm·µrad 참고값</span></summary>
      <div className="muted" style={{ margin: '4px 0' }}>한 줄에 "설비 이름 규격(mm)" — 표에서 붙여넣거나 파일을 불러옵니다. 이름에 * ? 가 있으면 규칙(위에서부터 첫 일치). # 뒤는 주석.</div>
      <textarea className="input" data-testid="sizes-text" rows={6} style={{ width: '100%', fontFamily: 'monospace' }} value={t}
        placeholder={'EQ01\t330\nEQ1*\t220'} onChange={(e) => { setText(e.target.value); setCheck(null); }} />
      <div className="row" style={{ gap: 6, marginTop: 4 }}>
        <label className="btn sm" style={{ cursor: 'pointer' }}>파일 불러오기
          <input type="file" accept=".txt,.csv,.tsv,.yaml" data-testid="sizes-file" style={{ display: 'none' }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) f.text().then((x) => { setText(x); setCheck(null); }); }} /></label>
        <button type="button" className="btn sm" data-testid="sizes-check" onClick={() => run(true)}>확인</button>
        <button type="button" className="btn sm primary" data-testid="sizes-save" disabled={text == null} onClick={() => run(false)}>저장</button>
      </div>
      {check && <div data-testid="sizes-result" className={check.ok ? 'muted' : 'warn-txt'}>{check.lines.map((l) => <div key={l}>{l}</div>)}</div>}
    </details>
  );
}
