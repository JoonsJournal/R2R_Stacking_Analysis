import { describe, expect, it, vi } from 'vitest';
import { xlsxJob } from './exportJob';
import { qualityReportUrl } from './qualityReport';

const r = (kind: string, id: string) => ({ root: 'D', kind, id });
describe('the 2판 quality report (차례 8 걸음 2)', () => {
  it('nothing picked, no filter: the data set whole with the 2판 sheets — as a job', () => {
    const u = qualityReportUrl('D', [], undefined)!;
    expect(u).toBe('/api/reports/quality.xlsx?extra=1&dataset=D');
    vi.stubGlobal('window', { location: { origin: 'http://h' } }); // (the test runs without a page)
    expect(xlsxJob(u)?.start).toBe('/api/jobs/xlsx/quality?extra=1&dataset=D');
    vi.unstubAllGlobals();
  });
  it('the picked equipment ∩ the filter · models · period', () => {
    const u = qualityReportUrl('D', [r('roll', 'EQ2|M1|R9'), r('eq', 'EQ1'), r('eq', 'EQ3')], { only: { eq: ['EQ1', 'EQ2'], model: ['M2', 'M1'] }, period: ['2026-11-01', '2026-11-30'] })!;
    const q = new URL(u, 'http://x').searchParams;
    expect([q.get('eqs'), q.get('models'), q.get('from'), q.get('to')]).toEqual(['EQ2,EQ1', 'M1,M2', '2026-11-01T00:00:00', '2026-11-30T23:59:59']);
  });
  it('nothing picked: the filter\'s equipment · all picked outside the filter: none', () => {
    expect(new URL(qualityReportUrl('D', [r('dataset', 'D')], { only: { eq: ['EQ5', 'EQ4'] } })!, 'http://x').searchParams.get('eqs')).toBe('EQ4,EQ5');
    expect(qualityReportUrl('D', [r('eq', 'EQ9')], { only: { eq: ['EQ1'] } })).toBeNull();
  });
});
