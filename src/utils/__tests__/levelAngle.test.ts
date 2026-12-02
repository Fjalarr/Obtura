import {
  computeRollAngleDegrees,
  formatLevelAngle,
  isAngleLevel,
  normalizeAngleDegrees,
  smoothAngleDegrees,
} from '../levelAngle';

describe('computeRollAngleDegrees', () => {
  it('returns 0 when upright and level (x=0, y=-1, z=0)', () => {
    expect(computeRollAngleDegrees(0, -1, 0)).toBeCloseTo(0, 5);
  });

  it('returns full-range angles up to ±180° without clamping at 45°', () => {
    expect(computeRollAngleDegrees(0.5, -0.8660254, 0)).toBeCloseTo(30, 1);
    expect(computeRollAngleDegrees(-0.5, -0.8660254, 0)).toBeCloseTo(-30, 1);
    expect(computeRollAngleDegrees(1, 0, 0)).toBeCloseTo(90, 1);
    expect(computeRollAngleDegrees(-1, 0, 0)).toBeCloseTo(-90, 1);
    expect(computeRollAngleDegrees(0, 1, 0)).toBeCloseTo(180, 1);
    expect(computeRollAngleDegrees(0.7071, 0.7071, 0)).toBeCloseTo(135, 1);
  });

  it('returns null when device is held flat (|z| >= 0.92)', () => {
    expect(computeRollAngleDegrees(0, 0, 0.98)).toBeNull();
    expect(computeRollAngleDegrees(0.1, -0.1, -0.95)).toBeNull();
  });
});

describe('isAngleLevel & formatLevelAngle', () => {
  it('marks cardinal angles (0°, ±90°, ±180°) within tolerance as level', () => {
    expect(isAngleLevel(0)).toBe(true);
    expect(isAngleLevel(0.6)).toBe(true);
    expect(isAngleLevel(-90.4)).toBe(true);
    expect(isAngleLevel(89.5)).toBe(true);
    expect(isAngleLevel(179.6)).toBe(true);
    expect(isAngleLevel(-179.5)).toBe(true);
    expect(isAngleLevel(15)).toBe(false);

    expect(formatLevelAngle(0.4)).toBe('0.0°');
    expect(formatLevelAngle(-90.3)).toBe('-90.0°');
    expect(formatLevelAngle(179.7)).toBe('180.0°');
  });

  it('formats non-level angles with dot decimal separator and sign', () => {
    expect(formatLevelAngle(2.34)).toBe('+2.3°');
    expect(formatLevelAngle(-124.56)).toBe('-124.6°');
  });
});

describe('smoothAngleDegrees & normalizeAngleDegrees', () => {
  it('interpolates along the shortest path across ±180°', () => {
    expect(smoothAngleDegrees(0, 10, 0.2)).toBeCloseTo(2, 5);
    // Crossing +179° -> -179° is +2°, so 50% step should land at 180°
    expect(smoothAngleDegrees(179, -179, 0.5)).toBeCloseTo(180, 5);
    expect(normalizeAngleDegrees(-180)).toBe(180);
  });
});
