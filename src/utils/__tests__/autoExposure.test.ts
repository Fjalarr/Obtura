import {
  AUTO_PUSH_ISO_CEILING,
  HANDHELD_MAX_AUTO_SHUTTER_SECONDS,
  resolveAutoExposure,
} from '../autoExposure';

const IPHONE_WIDE = {
  minIso: 34,
  maxIso: 3264,
  minDurationSeconds: 1 / 76000,
  maxDurationSeconds: 1.0,
};

describe('resolveAutoExposure (FILM AUTO 1/30s cap + ISO push)', () => {
  it('keeps film box ISO when metered shutter is faster than 1/30s', () => {
    const result = resolveAutoExposure({
      ...IPHONE_WIDE,
      meteredIso: 200,
      meteredDurationSeconds: 1 / 60,
      boxIso: 400,
    });

    expect(result.iso).toBe(400);
    expect(result.durationSeconds).toBeCloseTo(1 / 120, 6);
    expect(result.didPushIso).toBe(false);
  });

  it('allows real low sensor minISO (Ortho 25 -> ISO 34) in bright light', () => {
    const result = resolveAutoExposure({
      ...IPHONE_WIDE,
      meteredIso: 34,
      meteredDurationSeconds: 1 / 500,
      boxIso: 25,
    });

    expect(result.iso).toBe(34);
    expect(result.durationSeconds).toBeCloseTo(1 / 500, 6);
    expect(result.didPushIso).toBe(false);
  });

  it('caps shutter at 1/30s and pushes ISO for low-speed stock in indoor light', () => {
    // Equivalent to Opal 100 needing 1/11s at ISO 100 -> push to ~ISO 273 at 1/30s
    const result = resolveAutoExposure({
      ...IPHONE_WIDE,
      meteredIso: 100,
      meteredDurationSeconds: 1 / 11,
      boxIso: 100,
    });

    expect(result.durationSeconds).toBeCloseTo(HANDHELD_MAX_AUTO_SHUTTER_SECONDS, 6);
    expect(result.iso).toBeCloseTo((100 * (1 / 11)) / (1 / 30), 4);
    expect(result.didPushIso).toBe(true);
  });

  it('pushes Ortho 25 in dim room instead of falling back to 1/8s blur', () => {
    const result = resolveAutoExposure({
      ...IPHONE_WIDE,
      meteredIso: 34,
      meteredDurationSeconds: 1 / 8,
      boxIso: 25,
    });

    expect(result.durationSeconds).toBeCloseTo(1 / 30, 6);
    expect(result.iso).toBeCloseTo(127.5, 4);
    expect(result.didPushIso).toBe(true);
  });

  it('clamps pushed ISO at min(format.maxISO, 3200) in very dark scenes', () => {
    const result = resolveAutoExposure({
      ...IPHONE_WIDE,
      meteredIso: 1600,
      meteredDurationSeconds: 1 / 4,
      boxIso: 400,
    });

    expect(result.durationSeconds).toBeCloseTo(1 / 30, 6);
    expect(result.iso).toBe(AUTO_PUSH_ISO_CEILING);
    expect(result.didPushIso).toBe(true);
  });

  it('respects a lower hardware maxISO than 3200 when pushing', () => {
    const result = resolveAutoExposure({
      ...IPHONE_WIDE,
      maxIso: 1600,
      meteredIso: 800,
      meteredDurationSeconds: 1 / 4,
      boxIso: 200,
    });

    expect(result.durationSeconds).toBeCloseTo(1 / 30, 6);
    expect(result.iso).toBe(1600);
    expect(result.didPushIso).toBe(true);
  });

  it('falls back safely to 1/125s at box ISO on invalid meter input', () => {
    const result = resolveAutoExposure({
      ...IPHONE_WIDE,
      meteredIso: 0,
      meteredDurationSeconds: Number.NaN,
      boxIso: 200,
    });

    expect(result.iso).toBe(200);
    expect(result.durationSeconds).toBeCloseTo(1 / 125, 6);
    expect(result.didPushIso).toBe(false);
  });
});
