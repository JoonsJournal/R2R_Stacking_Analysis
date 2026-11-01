// e2e (make e2e): API on :8011 with a fixed fixture dataset (scripts/e2e_fixture.py), Vite on :5181.
// Two browser time zones: naive local StackTime / datetime-local values must not shift.
import { defineConfig } from '@playwright/test';

const DS = process.env.R2R_E2E_DATASETS ?? '/tmp/r2r_e2e_datasets';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5181', channel: 'chrome', viewport: { width: 1440, height: 900 } },
  projects: [
    { name: 'seoul', use: { timezoneId: 'Asia/Seoul' } },
    { name: 'utc', use: { timezoneId: 'UTC' } },
  ],
  webServer: [
    {
      command: `cd ../backend && uv run python ../scripts/e2e_fixture.py ${DS} && R2R_DATASETS_DIR=${DS} R2R_RAW_DIR=${DS}/_raw_empty R2R_INCOMING_DIR=${DS}/_incoming uv run uvicorn app.main:app --port 8011`,
      url: 'http://127.0.0.1:8011/health', timeout: 120_000, reuseExistingServer: false,
    },
    {
      command: 'npx vite --host 127.0.0.1 --port 5181 --strictPort', env: { R2R_API_URL: 'http://127.0.0.1:8011' },
      url: 'http://127.0.0.1:5181', timeout: 60_000, reuseExistingServer: false,
    },
  ],
});
