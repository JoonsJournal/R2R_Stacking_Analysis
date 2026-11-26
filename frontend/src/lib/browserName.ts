// The browser as a person names it, from the user agent (rc1 field F7: a Chrome's agent ends in "Safari/537.36" — the last
// token was read, and the site has no Mac). Edge before Chrome (Edge says both) before Firefox; "Safari" is never said.
const KNOWN: [RegExp, string][] = [[/\bEdg(?:e|A|iOS)?\/([\d.]+)/, 'Edge'], [/\b(?:Headless)?Chrome\/([\d.]+)/, 'Chrome'], [/\bFirefox\/([\d.]+)/, 'Firefox']];

export function browserName(ua: string): string {
  for (const [re, name] of KNOWN) {
    const m = re.exec(ua);
    if (m) return `${name} ${m[1]}`;
  }
  return ua.replace(/^Mozilla\/5\.0 /, '').replace(/\s*\S*Safari\/[\d.]+/g, '').slice(0, 60) || '알 수 없음';
}
