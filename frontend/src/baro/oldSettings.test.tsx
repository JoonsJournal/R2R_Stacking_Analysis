// Review S4-34: the window reads the server's settings before its chart — reading is said, a failure is said with its
// reason and [다시 읽기], asked again it draws (never a silent empty window).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import './terms';
import { appSettings } from '../lib/appSettings';
import { SettingsSay } from './SettingsSay';
import { askSettings, resetSettings, settingsState } from './oldSettings';

const settle = () => new Promise((f) => setTimeout(f, 0));

describe('the server\'s settings before the chart (S4-34)', () => {
  it('reading → said · failed → why and [다시 읽기] · asked again → ready (the chart)', async () => {
    resetSettings();
    expect(renderToStaticMarkup(<SettingsSay st={settingsState()} retry={() => {}} />)).toContain('분석 설정을 읽는 중');
    askSettings(() => Promise.reject(new Error('500 /settings')));
    await settle();
    expect(settingsState()).toEqual({ k: 'failed', why: '500 /settings' });
    const html = renderToStaticMarkup(<SettingsSay st={settingsState()} retry={() => {}} />);
    expect(html).toContain('분석 설정을 읽지 못함 — 500 /settings');
    expect(html).toContain('다시 읽기');
    askSettings(() => Promise.resolve({ names: { value_measured: { ko: '측정값', en: 'Measured', short: 'Meas', tip: '' } } }));
    await settle();
    expect(settingsState()).toEqual({ k: 'ready' });
    expect(appSettings().names?.value_measured?.ko).toBe('측정값');
    expect(renderToStaticMarkup(<SettingsSay st={settingsState()} retry={() => {}} />)).toBe('');
  });
  it('read once — a second window does not ask again', async () => {
    let n = 0;
    askSettings(() => { n++; return Promise.resolve({}); });
    await settle();
    expect(n).toBe(0); // (ready from the test before)
  });
});
