// e2e (make e2e): API on ports.e2e_api (18011) with a fixed fixture dataset (scripts/e2e_fixture.py), Vite on
// ports.e2e_web (18010) — away from the work-PC ports 8010 / 8011 so a running app does not clash.
// Two browser time zones: naive local StackTime / datetime-local values must not shift.
import { defineConfig } from '@playwright/test';
import ports from '../ports.json' with { type: 'json' };

const WEB = `http://127.0.0.1:${ports.e2e_web}`;
const API = `http://127.0.0.1:${ports.e2e_api}`;
const DS = process.env.R2R_E2E_DATASETS ?? '/tmp/r2r_e2e_datasets';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: WEB, channel: 'chrome', viewport: { width: 1440, height: 900 } },
  projects: [
    { name: 'seoul', use: { timezoneId: 'Asia/Seoul' } },
    { name: 'utc', use: { timezoneId: 'UTC' } },
  ],
  webServer: [
    {
      command: `cd ../backend && uv run python ../scripts/e2e_fixture.py ${DS} && R2R_DATASETS_DIR=${DS} R2R_RAW_DIR=${DS}/_raw_empty R2R_INCOMING_DIR=${DS}/_incoming uv run uvicorn app.main:app --host 127.0.0.1 --port ${ports.e2e_api}`,
      url: `${API}/health`, timeout: 120_000, reuseExistingServer: false,
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${ports.e2e_web} --strictPort`, env: { R2R_API_URL: API },
      url: WEB, timeout: 60_000, reuseExistingServer: false,
    },
  ],
});
