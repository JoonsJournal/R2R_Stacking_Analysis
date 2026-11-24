// e2e (make e2e): API on ports.e2e_api (18011) with a fixed fixture dataset (scripts/e2e_fixture.py), Vite on
// ports.e2e_web (18010) — away from the work-PC ports 8010 / 8011 so a running app does not clash.
// Two browser time zones: naive local StackTime / datetime-local values must not shift.
import { readFileSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
import ports from '../ports.json' with { type: 'json' };

const WEB = `http://127.0.0.1:${ports.e2e_web}`;
const API = `http://127.0.0.1:${ports.e2e_api}`;
const DS = process.env.R2R_E2E_DATASETS ?? '/tmp/r2r_e2e_datasets';
// DB e2e: the seeded test SQL Server (make db-up && make db-seed); its SA password stays in docker/.env
const DB_PW = (() => {
  try { return /^MSSQL_SA_PASSWORD=(.*)$/m.exec(readFileSync(new URL('../docker/.env', import.meta.url), 'utf8'))?.[1]?.trim() ?? ''; } catch { return ''; }
})();

export default defineConfig({
  testDir: 'e2e',
  // S4-58: the API server is stopped with SIGTERM and waited for here — before Playwright's own stop (a SIGKILL of the group)
  globalTeardown: './e2e/global-teardown.ts',
  timeout: 60_000,
  globalTimeout: 40 * 60_000, // 검토 R1-4: about twice a usual run (~17 min) — a hang names where it stopped instead of running on
  // O10 (rc4): the full check runs pytest's DB loads and the e2e servers on one PC — a locator waits up to 10 s (5 s
  // timed out now and then under that load), and a test that fails once is run once more and reported "flaky"
  // (never hidden: the list shows it; a second failure fails the run)
  expect: { timeout: 10_000 },
  retries: 1,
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
      command: `cd ../backend && uv run python ../scripts/e2e_fixture.py ${DS} && R2R_DATASETS_DIR=${DS} R2R_RAW_DIR=${DS}/_raw_empty R2R_INCOMING_DIR=${DS}/_incoming R2R_CONFIG_DIR=${DS}/_config R2R_CACHE_DIR=${DS}/_cache uv run uvicorn app.main:app --host 127.0.0.1 --port ${ports.e2e_api}`,
      // RC6 N2-2 meant SIGTERM and a wait — but Playwright 1.49 does not read `gracefulShutdown` (it SIGKILLs the group, which
      // leaks the pools' named semaphores on macOS): the gentle stop is `e2e/global-teardown.ts` (S4-58)
      url: `${API}/health`, timeout: 120_000, reuseExistingServer: false, gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 }, env: { R2R_DB_PW_TEST: DB_PW, R2R_DB_PW_MERGE: DB_PW, R2R_DB_PW_TEST2: DB_PW, R2R_DB_PW_CLOSED: DB_PW },
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${ports.e2e_web} --strictPort`, env: { R2R_API_URL: API, VITE_R2R_SHELL: 'old' }, // v0.7.0 (plan 2.2): the rc8 specs run on the old frame; the v070_* specs ask for the new one (?shell=new)
      url: WEB, timeout: 60_000, reuseExistingServer: false, gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
    },
  ],
});
