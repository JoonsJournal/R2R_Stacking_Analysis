// rc1 field F7: 도움말 › 정보 named a Chrome "Safari" — the agents of the site's browsers, named as a person names them.
import { describe, expect, it } from 'vitest';
import { browserName } from './browserName';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70';
const HEADLESS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

describe('the browser named', () => {
  it('Chrome · Edge · Firefox — never "Safari"', () => {
    expect([CHROME, EDGE, FIREFOX, HEADLESS].map(browserName)).toEqual(['Chrome 131.0.0.0', 'Edge 131.0.2903.70', 'Firefox 133.0', 'Chrome 131.0.0.0']);
    for (const ua of [CHROME, EDGE, FIREFOX, 'Mozilla/5.0 (X) AppleWebKit/605 Version/17.0 Safari/605.1.15']) expect(browserName(ua)).not.toMatch(/Safari/);
  });
});
