/**
 * Pure utilities for formatting and snapping camera shutter speeds.
 *
 * All inputs in seconds (matching AVFoundation's CMTimeGetSeconds(exposureDuration)),
 * with an explicit millisecond helper where convenient.
 */

/** Standard full-stop / half-stop camera shutter speeds (in seconds) used by dials. */
export const STANDARD_SHUTTER_SPEEDS_SECONDS: readonly number[] = [
  1 / 4000,
  1 / 2000,
  1 / 1000,
  1 / 500,
  1 / 250,
  1 / 125,
  1 / 60,
  1 / 30,
  1 / 15,
  1 / 8,
  1 / 4,
  1 / 2,
  1,
];

/** Canonical fractional denominators displayed on classic camera LCDs (Canon AE-1 style). */
const CANONICAL_DENOMINATORS: readonly number[] = [
  8000, 6400, 5000, 4000, 3200, 2500, 2000, 1600, 1250, 1000, 800, 640, 500,
  400, 320, 250, 200, 160, 125, 100, 80, 60, 50, 40, 30, 25, 20, 15, 13, 10, 8,
  6, 5, 4, 3, 2,
];

/**
 * Formats an exposure duration in seconds as a classic camera shutter speed string:
 * - Fast speeds (< 0.5s): `"1/60"`, `"1/125"`, `"1/250"`, `"1/500"`, `"1/1000"`...
 * - Slow speeds (>= 0.5s): `'0.5"'`, `'1"'`, `'2"'`...
 * - Invalid / non-positive values: `"--"`
 *
 * When `snapToStandard` is true (default), fractional denominators are snapped to the
 * nearest canonical camera value when within 8% relative tolerance, avoiding jittery
 * LCD readouts like `1/124` or `1/61`.
 */
export function formatShutterSpeed(
  seconds: number,
  options?: { snapToStandard?: boolean },
): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '--';
  }

  const snap = options?.snapToStandard ?? true;

  if (seconds >= 0.5) {
    // Round to 1 decimal place; drop trailing ".0" for whole seconds.
    const rounded = Math.round(seconds * 10) / 10;
    const formatted = Number.isInteger(rounded)
      ? `${rounded}`
      : rounded.toFixed(1);
    return `${formatted}"`;
  }

  const rawDenominator = 1 / seconds;

  if (snap) {
    const snapped = findClosestCanonicalDenominator(rawDenominator, 0.08);
    if (snapped !== null) {
      return `1/${snapped}`;
    }
  }

  const roundedDenominator = Math.max(2, Math.round(rawDenominator));
  return `1/${roundedDenominator}`;
}

/**
 * Convenience wrapper when the caller has exposure duration in milliseconds.
 */
export function formatShutterSpeedFromMs(
  milliseconds: number,
  options?: { snapToStandard?: boolean },
): string {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
    return '--';
  }
  return formatShutterSpeed(milliseconds / 1000, options);
}

/**
 * Finds the nearest shutter speed in `STANDARD_SHUTTER_SPEEDS_SECONDS`
 * clamped within `[minSeconds, maxSeconds]`.
 */
export function clampShutterSpeed(
  seconds: number,
  minSeconds: number,
  maxSeconds: number,
): number {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return Math.min(Math.max(1 / 125, minSeconds), maxSeconds);
  }
  return Math.min(Math.max(seconds, minSeconds), maxSeconds);
}

function findClosestCanonicalDenominator(
  value: number,
  relativeTolerance: number,
): number | null {
  let closest: number | null = null;
  let bestRelativeError = Infinity;

  for (const candidate of CANONICAL_DENOMINATORS) {
    const relativeError = Math.abs(value - candidate) / candidate;
    if (relativeError < bestRelativeError) {
      bestRelativeError = relativeError;
      closest = candidate;
    }
  }

  if (closest !== null && bestRelativeError <= relativeTolerance) {
    return closest;
  }
  return null;
}
