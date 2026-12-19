import { describe, expect, it } from 'vitest';

// 검토 S7-190 §3: 'an old part read the analysis settings before they came and the window fell' — four times (barindex S7-140 ·
// DB 연결 s8b1211e · Bar 3D · 만약 보기 M1 12/12), each time with the gate green. A 2판 file that draws the old parts (../views/) or
// the colours (../lib/colors — colorValues reads them) waits for the settings itself (useOldSettings — its SettingsSay until then),
// or is listed here with why it need not (read at 12/12 from the code: no render-time read · the parent waits).
const SRC = import.meta.glob(['/src/baro/*.tsx', '!/src/baro/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const text = (f: string): string => SRC[`/src/baro/${f}`] ?? '';
const WAITS = 'useOldSettings(';
const ALLOWED: Record<string, string> = {
  'barConclBody.tsx': 'no render-time read (labels guards its own: lib/labels entry)',
  'barDetailParts.tsx': 'no render-time read (MarginCard only — not IndexCards)',
  'barOverlapBody.tsx': 'no render-time read (OverlapView reads none)',
  'causeflowBody.tsx': 'no render-time read (SankeyTab · chartPaint read none)',
  'datasetsPanel.tsx': 'no render-time read (DatasetOps · RecentLoads read none)',
  'impactBody.tsx': 'PlatePanel only (a titled box — reads no settings) · rc8 판 6',
  'conclOnePage.tsx': 'the parent waits (barConclBody — its chain part is the old ChainPanel as before) · PlatePanel only',
  'whatifBody.tsx': 'PlatePanel only (a titled box — reads no settings) · rc8 판 7',
  'whatifFirst.tsx': 'PlatePanel only (a titled box — reads no settings) · rc8 판 7 ⑤',
  'diagOnePage.tsx': 'the parent waits (diagBody — SettingsSay until the settings are ready)',
  'dbSteps.tsx': 'the parent waits (DbRange — lagMinutes · useDbLoad — only inside dbConnect, which waits)',
  'eqcandBody.tsx': 'no render-time read (CompareView reads none)',
  'effectBar.tsx': 'no render-time read (CompareView\'s CLS_COLOR — a constant) · rc10 #8 · #14',
  'eqcontrolBody.tsx': 'no render-time read (useChartNav → interaction() guards its own)',
  'eqparetoBody.tsx': 'no render-time read (timeline rows read none)',
  'fileModal.tsx': 'no render-time read (FileLoad reads none · DbProgress reads none)',
  'rollcmpBody.tsx': 'no render-time read (useChartNav → interaction() guards its own)',
  'settingsPanel.tsx': 'no render-time read (the settings panels load what they show themselves)',
  'tunePanel.tsx': 'no render-time read (RolltrendSummary reads none)',
};

describe('settings before they are read (S7-190 §3)', () => {
  const files = Object.keys(SRC).map((p) => p.replace('/src/baro/', ''));
  const risky = files.filter((f) => { const s = text(f); return /from '\.\.\/views\//.test(s) || /from '\.\.\/lib\/colors'/.test(s); });
  it('every 2판 file drawing old parts or colours waits for the settings, or is listed with its reason', () => {
    const missing = risky.filter((f) => !text(f).includes(WAITS) && !ALLOWED[f]);
    expect(missing).toEqual([]);
  });
  it('the list holds no file that now waits itself or draws no old part (kept short)', () => {
    const stale = Object.keys(ALLOWED).filter((f) => !risky.includes(f) || text(f).includes(WAITS));
    expect(stale).toEqual([]);
  });
});
