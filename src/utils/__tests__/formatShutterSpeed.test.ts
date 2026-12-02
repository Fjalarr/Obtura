import {
  STANDARD_SHUTTER_SPEEDS_SECONDS,
  clampShutterSpeed,
  formatShutterSpeed,
  formatShutterSpeedFromMs,
} from '../formatShutterSpeed';

describe('formatShutterSpeed', () => {
  it('formats standard fractional shutter speeds cleanly', () => {
    expect(formatShutterSpeed(1 / 60)).toBe('1/60');
    expect(formatShutterSpeed(1 / 125)).toBe('1/125');
    expect(formatShutterSpeed(1 / 250)).toBe('1/250');
    expect(formatShutterSpeed(1 / 500)).toBe('1/500');
    expect(formatShutterSpeed(1 / 1000)).toBe('1/1000');
    expect(formatShutterSpeed(1 / 4000)).toBe('1/4000');
    expect(formatShutterSpeed(1 / 30)).toBe('1/30');
    expect(formatShutterSpeed(1 / 4)).toBe('1/4');
  });

  it('snaps slightly off sensor durations to canonical camera stops by default', () => {
    // AVFoundation often reports 1/124.7s or 1/59.94s
    expect(formatShutterSpeed(1 / 124.7)).toBe('1/125');
    expect(formatShutterSpeed(1 / 59.94)).toBe('1/60');
    expect(formatShutterSpeed(1 / 248)).toBe('1/250');
  });

  it('respects snapToStandard: false', () => {
    expect(formatShutterSpeed(1 / 123, { snapToStandard: false })).toBe('1/123');
    expect(formatShutterSpeed(1 / 61, { snapToStandard: false })).toBe('1/61');
  });

  it('formats long exposures (>= 0.5s) with second marks', () => {
    expect(formatShutterSpeed(0.5)).toBe('0.5"');
    expect(formatShutterSpeed(1)).toBe('1"');
    expect(formatShutterSpeed(1.5)).toBe('1.5"');
    expect(formatShutterSpeed(2.04)).toBe('2"');
  });

  it('returns "--" for zero, negative, NaN, or Infinity', () => {
    expect(formatShutterSpeed(0)).toBe('--');
    expect(formatShutterSpeed(-0.01)).toBe('--');
    expect(formatShutterSpeed(Number.NaN)).toBe('--');
    expect(formatShutterSpeed(Number.POSITIVE_INFINITY)).toBe('--');
  });

  it('formats every value in STANDARD_SHUTTER_SPEEDS_SECONDS without "--"', () => {
    for (const speed of STANDARD_SHUTTER_SPEEDS_SECONDS) {
      expect(formatShutterSpeed(speed)).not.toBe('--');
    }
  });
});

describe('formatShutterSpeedFromMs', () => {
  it('converts milliseconds to shutter speed strings', () => {
    expect(formatShutterSpeedFromMs(8)).toBe('1/125');
    expect(formatShutterSpeedFromMs(4)).toBe('1/250');
    expect(formatShutterSpeedFromMs(2)).toBe('1/500');
    expect(formatShutterSpeedFromMs(1000)).toBe('1"');
    expect(formatShutterSpeedFromMs(0)).toBe('--');
  });
});

describe('clampShutterSpeed', () => {
  it('clamps values within hardware bounds', () => {
    expect(clampShutterSpeed(1 / 16000, 1 / 8000, 1)).toBe(1 / 8000);
    expect(clampShutterSpeed(5, 1 / 8000, 1)).toBe(1);
    expect(clampShutterSpeed(1 / 125, 1 / 8000, 1)).toBe(1 / 125);
  });

  it('falls back safely for invalid numbers', () => {
    expect(clampShutterSpeed(Number.NaN, 1 / 8000, 1)).toBe(1 / 125);
  });
});
