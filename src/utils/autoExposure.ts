export const HANDHELD_MAX_AUTO_SHUTTER_SECONDS = 1 / 30;
export const AUTO_PUSH_ISO_CEILING = 3200;

export interface AutoExposureInput {
  meteredIso: number;
  meteredDurationSeconds: number;
  boxIso: number;
  minIso: number;
  maxIso: number;
  minDurationSeconds: number;
  maxDurationSeconds: number;
}

export interface AutoExposureResult {
  iso: number;
  durationSeconds: number;
  didPushIso: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Pure FILM AUTO exposure solver matching `CameraSessionController.resolveAutoExposure` in Swift.
 *
 * Prefers the loaded film stock's `boxIso` while capping shutter at `1/30 s` to prevent
 * hand-shake blur. When metered light requires a slower shutter than `1/30 s`, pins shutter
 * at `1/30 s` and pushes ISO up to `min(maxIso, 3200)` instead of silently underexposing.
 */
export function resolveAutoExposure(input: AutoExposureInput): AutoExposureResult {
  const safeMinIso = Number.isFinite(input.minIso) && input.minIso > 0 ? input.minIso : 25;
  const safeMaxIso = Math.max(
    safeMinIso,
    Number.isFinite(input.maxIso) ? input.maxIso : 1600,
  );
  const effectiveBoxIso = clamp(input.boxIso, safeMinIso, safeMaxIso);
  const effectiveMaxPushIso = Math.max(
    effectiveBoxIso,
    Math.min(safeMaxIso, AUTO_PUSH_ISO_CEILING),
  );

  const safeMinSec =
    Number.isFinite(input.minDurationSeconds) && input.minDurationSeconds > 0
      ? input.minDurationSeconds
      : 1 / 8000;
  const hardwareMaxSec =
    Number.isFinite(input.maxDurationSeconds) && input.maxDurationSeconds > 0
      ? input.maxDurationSeconds
      : HANDHELD_MAX_AUTO_SHUTTER_SECONDS;
  const safeMaxSec = Math.max(
    safeMinSec,
    Math.min(hardwareMaxSec, HANDHELD_MAX_AUTO_SHUTTER_SECONDS),
  );

  if (
    !Number.isFinite(input.meteredIso) ||
    input.meteredIso <= 0 ||
    !Number.isFinite(input.meteredDurationSeconds) ||
    input.meteredDurationSeconds <= 0
  ) {
    return {
      iso: effectiveBoxIso,
      durationSeconds: clamp(1 / 125, safeMinSec, safeMaxSec),
      didPushIso: false,
    };
  }

  const evProduct = input.meteredIso * input.meteredDurationSeconds;
  const idealDuration = evProduct / effectiveBoxIso;

  if (idealDuration <= safeMaxSec) {
    return {
      iso: effectiveBoxIso,
      durationSeconds: clamp(idealDuration, safeMinSec, safeMaxSec),
      didPushIso: false,
    };
  }

  const requiredIso = evProduct / safeMaxSec;
  const pushedIso = clamp(requiredIso, effectiveBoxIso, effectiveMaxPushIso);
  return {
    iso: pushedIso,
    durationSeconds: safeMaxSec,
    didPushIso: pushedIso > effectiveBoxIso + 0.5,
  };
}
