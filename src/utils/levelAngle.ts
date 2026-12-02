/**
 * Pure helpers for the horizon level indicator.
 *
 * Uses accelerometer gravity vector (x, y, z) in portrait orientation where
 * holding the iPhone upright and level yields approximately x = 0, y = -1, z = 0.
 * Supports full -180°..+180° rotation (portrait, landscape, inverted).
 */

export const LEVEL_TOLERANCE_DEGREES = 0.8;
export const FLAT_Z_THRESHOLD = 0.92;

/**
 * Normalizes any angle in degrees into (-180, 180].
 */
export function normalizeAngleDegrees(degrees: number): number {
  let normalized = ((degrees + 180) % 360 + 360) % 360 - 180;
  if (normalized <= -180) {
    normalized += 360;
  }
  return normalized;
}

/**
 * Computes full-circle roll angle in degrees in range (-180, 180]:
 * - 0° = upright portrait
 * - +90° / -90° = landscape
 * - 180° = upside down
 * Returns `null` when the device is nearly flat (pointing straight up/down).
 */
export function computeRollAngleDegrees(
  x: number,
  y: number,
  z: number,
): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return null;
  }
  if (Math.abs(z) >= FLAT_Z_THRESHOLD) {
    return null;
  }
  if (Math.abs(x) < 1e-4 && Math.abs(y) < 1e-4) {
    return null;
  }
  const radians = Math.atan2(x, -y);
  const degrees = radians * (180 / Math.PI);
  return normalizeAngleDegrees(degrees);
}

/**
 * Circular exponential moving average smoothing that takes the shortest path
 * across the ±180° boundary without spinning around.
 */
export function smoothAngleDegrees(
  previous: number,
  next: number,
  alpha = 0.22,
): number {
  const shortestDelta = normalizeAngleDegrees(next - previous);
  return normalizeAngleDegrees(previous + shortestDelta * alpha);
}

/**
 * Returns true when the camera is level at any cardinal orientation
 * (0° portrait, ±90° landscape, or ±180° inverted) within tolerance.
 */
export function isAngleLevel(angleDegrees: number): boolean {
  if (!Number.isFinite(angleDegrees)) return false;
  const distToNearestCardinal = Math.min(
    Math.abs(normalizeAngleDegrees(angleDegrees)),
    Math.abs(normalizeAngleDegrees(angleDegrees - 90)),
    Math.abs(normalizeAngleDegrees(angleDegrees + 90)),
    Math.abs(normalizeAngleDegrees(angleDegrees - 180)),
  );
  return distToNearestCardinal <= LEVEL_TOLERANCE_DEGREES;
}

/**
 * Returns the snapped angle for rendering when within cardinal level tolerance.
 */
export function snapCardinalAngle(angleDegrees: number): number {
  const cardinals = [0, 90, -90, 180];
  for (const target of cardinals) {
    if (Math.abs(normalizeAngleDegrees(angleDegrees - target)) <= LEVEL_TOLERANCE_DEGREES) {
      return target;
    }
  }
  return angleDegrees;
}

/**
 * Formats the angle in English decimal style (`0.0°`, `+45.0°`, `-90.0°`, `180.0°`).
 */
export function formatLevelAngle(angleDegrees: number): string {
  if (!Number.isFinite(angleDegrees)) {
    return '0.0°';
  }
  const snapped = snapCardinalAngle(angleDegrees);
  const rounded = Math.round(snapped * 10) / 10;
  if (rounded === 0) {
    return '0.0°';
  }
  if (Math.abs(rounded) === 180) {
    return '180.0°';
  }
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(1)}°`;
}
