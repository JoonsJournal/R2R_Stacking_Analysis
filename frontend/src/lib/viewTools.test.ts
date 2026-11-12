import { describe, expect, it } from 'vitest';
import { azOf, dirFor, FACE_NAMES, isFree, PRESET_AZ, snapAz, stepAz } from './viewAngle';
import { camsOf, chipLayout, depth, drawnCams, frontLabel } from './cameraLines';
import { AXIS, CAM_COLORS } from './palette';
import { initialSetting, STICKY_SETTINGS } from './analysisSettings';

const close = (a: number[], b: number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 6));

describe('90° steps about the layer axis (D2 2.9)', () => {
  it('presets: 정면 = az 0 (camera on +z), 측면 = az 90 (camera on +x, the old side view), 상면 from above', () => {
    close(dirFor('front', 0), [0, 0, 1]);
    close(dirFor('front', PRESET_AZ.side), [1, 0, 0]);
    close(dirFor('side', 90), [1, 0, 0]);
    expect(dirFor('top', 0)[1]).toBeGreaterThan(0.999);
    const iso = dirFor('iso', 0), n = Math.hypot(30, 24, 34);
    close(iso, [30 / n, 24 / n, 34 / n]); // today's 등각 direction
  });
  it('steps, snapping a free angle first, face names', () => {
    expect([0, 1, 2, 3].reduce((az) => stepAz(az, 1), 0)).toBe(0); // ⟳ four times → back to 0°
    expect(stepAz(37, 1)).toBe(90); // 37° free → snap 0 → ⟳ 90
    expect(stepAz(-10, -1)).toBe(270);
    expect(stepAz(50, -1)).toBe(0); // 50 → 90 → ⟲ 0
    expect(snapAz(359)).toBe(0);
    expect(isFree(37)).toBe(true);
    expect(isFree(90.5)).toBe(false);
    expect(azOf('front', dirFor('front', 180))).toBeCloseTo(180, 6);
    expect(azOf('iso', dirFor('iso', 270))).toBeCloseTo(270, 6);
    expect(FACE_NAMES[90]).toBe('오른쪽면');
  });
});

const corners = [
  { channel: 'FP1', pos: 'TL', xy: [-6000, 4000] as [number, number] }, { channel: 'FP3', pos: 'TR', xy: [6000, 4000] as [number, number] },
  { channel: 'FP4', pos: 'BR', xy: [6000, -4000] as [number, number] }, { channel: 'FP2', pos: 'BL', xy: [-6000, -4000] as [number, number] },
];
const mids6 = [{ channel: 'FP2m', pos: 'mid', xy: [-6000, 0] as [number, number] }, { channel: 'FP5', pos: 'mid', xy: [6000, 0] as [number, number] }];

describe('camera lines: chips laid out like the equipment, 앞쪽만', () => {
  it('chip grid 4 = 2×2, 5 = 2/1/2, 6 = 2×3; colours are not the axis colours', () => {
    const four = camsOf(corners), five = camsOf([...corners, mids6[0]]), six = camsOf([...corners, ...mids6]);
    expect(chipLayout(four).map((r) => r.map((c) => c?.pos ?? null))).toEqual([['TL', 'TR'], ['BL', 'BR']]);
    expect(chipLayout(five).map((r) => r.map((c) => c?.pos ?? null))).toEqual([['TL', 'TR'], ['ML', null], ['BL', 'BR']]);
    expect(chipLayout(six).map((r) => r.map((c) => c?.pos ?? null))).toEqual([['TL', 'TR'], ['ML', 'MR'], ['BL', 'BR']]);
    for (const c of Object.values(CAM_COLORS)) expect([AXIS.md, AXIS.cd]).not.toContain(c);
  });
  it('front cameras at 0 / 90 / 180 / 270 and 등각; a middle camera seen side-on is on the boundary', () => {
    const six = camsOf([...corners, ...mids6]);
    const at = (az: number, p: 'front' | 'iso' = 'front') => drawnCams(six, 'front', [], dirFor(p, az)).sort();
    expect(at(0)).toEqual(['BL', 'BR', 'ML', 'MR']); // camera on +z = the −y side; ML / MR at depth 0
    expect(at(90)).toEqual(['BR', 'MR', 'TR']);
    expect(at(180)).toEqual(['ML', 'MR', 'TL', 'TR']);
    expect(at(270)).toEqual(['BL', 'ML', 'TL']);
    expect(at(0, 'iso')).toEqual(['BR', 'MR', 'TR']); // 등각 looks from +x · −y: with a 6000 × 4000 frame BL is behind the centre
    expect(depth([0, 0], [0, 1, 0])).toBe(0);
    expect(frontLabel(camsOf(corners), dirFor('front', 0))).toBe('FP4·FP2');
  });
  it('모두 / 없음 and chips switched off', () => {
    const four = camsOf(corners);
    expect(drawnCams(four, 'all', ['TL'], dirFor('front', 0))).toEqual(['TR', 'BR', 'BL']);
    expect(drawnCams(four, 'none', [], dirFor('front', 0))).toEqual([]);
    expect(drawnCams(four, 'front', ['BL'], dirFor('front', 0))).toEqual(['BR']);
  });
});

describe('the new analysis settings', () => {
  it('az / fpmode / fpoff / hidden: URL first, invalid values ignored', () => {
    expect(initialSetting('az', '?az=180')).toBe('180');
    expect(initialSetting('az', '?az=45')).toBe('0');
    expect(initialSetting('fpmode', '?fpmode=all')).toBe('all');
    expect(initialSetting('fpoff', '?fpoff=TL,BR')).toBe('TL,BR');
    expect(initialSetting('fpoff', '?fpoff=XX')).toBe('');
    expect(initialSetting('hidden', '')).toBe('1');
    expect(STICKY_SETTINGS).toEqual(expect.arrayContaining(['az', 'fpmode', 'fpoff', 'hidden']));
  });
});
