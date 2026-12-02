import type { CameraLens, LensId } from '@/types/camera';

export interface OpticalStop {
  lensId: LensId;
  zoomFactor: number;
  label: string;
}

export interface ZoomState {
  /** Effective display zoom relative to the 1x wide lens (e.g. 0.5, 1, 2.4, 5). */
  effectiveZoom: number;
  /** Physical lens handling this zoom level. */
  lensId: LensId;
  /** Hardware videoZoomFactor (>= 1.0) applied to the active physical lens. */
  deviceZoomFactor: number;
  /** True when locked onto a native optical lens focal length with zero digital crop. */
  isOptical: boolean;
  modeTag: 'OPTICAL' | 'DIGITAL';
  formattedZoom: string;
}

export interface ZoomScaleMark {
  zoom: number;
  label: string;
  progress: number;
  isOptical: boolean;
}

const DEFAULT_SNAP_TOLERANCE = 0.032;
const REFERENCE_SCALE_MARKS = [0.5, 1, 2, 3, 5, 10] as const;

/**
 * Formats a zoom multiplier cleanly:
 * whole numbers omit `.0` (`1x`, `2x`, `5x`), fractional values show 1 decimal (`0.5x`, `2.4x`).
 */
export function formatZoomLabel(zoom: number): string {
  const safe = Math.max(0.1, zoom);
  const roundedInt = Math.round(safe);
  if (Math.abs(safe - roundedInt) < 0.05) {
    return `${roundedInt}x`;
  }
  return `${safe.toFixed(1)}x`;
}

/**
 * Extracts ascending native optical stops from the discovered physical back cameras.
 */
export function getOpticalStops(lenses: readonly CameraLens[]): OpticalStop[] {
  if (lenses.length === 0) {
    return [{ lensId: 'wide', zoomFactor: 1, label: '1x' }];
  }

  return [...lenses]
    .sort((a, b) => a.zoomFactor - b.zoomFactor)
    .map((lens) => ({
      lensId: lens.id,
      zoomFactor: lens.zoomFactor,
      label: formatZoomLabel(lens.zoomFactor),
    }));
}

/**
 * Returns the continuous [minZoom, maxZoom] range for the zoom ruler.
 */
export function getZoomBounds(stops: readonly OpticalStop[]): {
  minZoom: number;
  maxZoom: number;
} {
  const minZoom = stops[0]?.zoomFactor ?? 1;
  const highestOptical = stops[stops.length - 1]?.zoomFactor ?? 1;
  const maxZoom = Math.max(10, Math.round(highestOptical * 2));
  return { minZoom, maxZoom };
}

/**
 * Logarithmic mapping from zoom factor to normalized slider progress [0..1],
 * giving equal visual spacing to each 2x focal doubling (0.5x -> 1x -> 2x -> 4x -> 8x).
 */
export function zoomToProgress(
  zoom: number,
  minZoom: number,
  maxZoom: number,
): number {
  if (maxZoom <= minZoom || minZoom <= 0) return 0;
  const clamped = Math.min(Math.max(zoom, minZoom), maxZoom);
  const progress = Math.log(clamped / minZoom) / Math.log(maxZoom / minZoom);
  return Math.min(Math.max(progress, 0), 1);
}

/**
 * Inverse logarithmic mapping from slider progress [0..1] to raw zoom factor.
 */
export function progressToZoom(
  progress: number,
  minZoom: number,
  maxZoom: number,
): number {
  if (maxZoom <= minZoom || minZoom <= 0) return minZoom;
  const clamped = Math.min(Math.max(progress, 0), 1);
  return minZoom * Math.pow(maxZoom / minZoom, clamped);
}

/**
 * Resolves a concrete zoom multiplier into physical lens + hardware digital crop +
 * optical/digital classification.
 */
export function resolveZoomForValue(
  zoom: number,
  stops: readonly OpticalStop[],
): ZoomState {
  const safeStops =
    stops.length > 0
      ? stops
      : [{ lensId: 'wide' as LensId, zoomFactor: 1, label: '1x' }];
  const { minZoom, maxZoom } = getZoomBounds(safeStops);
  const clamped = Math.min(Math.max(zoom, minZoom), maxZoom);

  // Check for an exact match with any native optical stop.
  for (const stop of safeStops) {
    if (Math.abs(clamped - stop.zoomFactor) <= 0.02) {
      return {
        effectiveZoom: stop.zoomFactor,
        lensId: stop.lensId,
        deviceZoomFactor: 1.0,
        isOptical: true,
        modeTag: 'OPTICAL',
        formattedZoom: formatZoomLabel(stop.zoomFactor),
      };
    }
  }

  // Keep continuous precision (0.01x) for buttery-smooth needle & camera zoom
  // without stair-stepping, while formattedZoom displays clean 0.1x increments.
  const smoothZoom = Math.round(clamped * 100) / 100;

  // Re-check optical match after 0.01x rounding.
  for (const stop of safeStops) {
    if (Math.abs(smoothZoom - stop.zoomFactor) <= 0.02) {
      return {
        effectiveZoom: stop.zoomFactor,
        lensId: stop.lensId,
        deviceZoomFactor: 1.0,
        isOptical: true,
        modeTag: 'OPTICAL',
        formattedZoom: formatZoomLabel(stop.zoomFactor),
      };
    }
  }

  // Pick the highest physical lens whose native focal length is <= target zoom.
  let chosenStop = safeStops[0];
  for (const stop of safeStops) {
    if (stop.zoomFactor <= smoothZoom + 0.001) {
      chosenStop = stop;
    }
  }

  const deviceZoomFactor = Math.max(1.0, smoothZoom / chosenStop.zoomFactor);

  return {
    effectiveZoom: smoothZoom,
    lensId: chosenStop.lensId,
    deviceZoomFactor,
    isOptical: false,
    modeTag: 'DIGITAL',
    formattedZoom: formatZoomLabel(smoothZoom),
  };
}

/**
 * Resolves a normalized horizontal slider progress [0..1] into a ZoomState,
 * applying magnetic snapping whenever the finger comes close to a native optical lens.
 */
export function resolveZoomFromProgress(
  rawProgress: number,
  stops: readonly OpticalStop[],
  snapTolerance = DEFAULT_SNAP_TOLERANCE,
): ZoomState {
  const safeStops =
    stops.length > 0
      ? stops
      : [{ lensId: 'wide' as LensId, zoomFactor: 1, label: '1x' }];
  const { minZoom, maxZoom } = getZoomBounds(safeStops);
  const clampedProgress = Math.min(Math.max(rawProgress, 0), 1);

  let closestStop: OpticalStop | null = null;
  let closestDist = Number.POSITIVE_INFINITY;

  for (const stop of safeStops) {
    const stopProgress = zoomToProgress(stop.zoomFactor, minZoom, maxZoom);
    const dist = Math.abs(clampedProgress - stopProgress);
    if (dist <= snapTolerance && dist < closestDist) {
      closestDist = dist;
      closestStop = stop;
    }
  }

  if (closestStop) {
    return {
      effectiveZoom: closestStop.zoomFactor,
      lensId: closestStop.lensId,
      deviceZoomFactor: 1.0,
      isOptical: true,
      modeTag: 'OPTICAL',
      formattedZoom: formatZoomLabel(closestStop.zoomFactor),
    };
  }

  const rawZoom = progressToZoom(clampedProgress, minZoom, maxZoom);
  return resolveZoomForValue(rawZoom, safeStops);
}

/**
 * Generates clean non-overlapping scale labels along the zoom ruler, always
 * prioritizing native optical stops (0.5x, 1x, 2x/3x/5x) plus clean digital markers.
 */
export function getRulerScaleMarks(
  stops: readonly OpticalStop[],
): ZoomScaleMark[] {
  const safeStops =
    stops.length > 0
      ? stops
      : [{ lensId: 'wide' as LensId, zoomFactor: 1, label: '1x' }];
  const { minZoom, maxZoom } = getZoomBounds(safeStops);

  const marks: ZoomScaleMark[] = safeStops.map((stop) => ({
    zoom: stop.zoomFactor,
    label: formatZoomLabel(stop.zoomFactor),
    progress: zoomToProgress(stop.zoomFactor, minZoom, maxZoom),
    isOptical: true,
  }));

  for (const refZoom of REFERENCE_SCALE_MARKS) {
    if (refZoom < minZoom - 0.01 || refZoom > maxZoom + 0.01) continue;
    const progress = zoomToProgress(refZoom, minZoom, maxZoom);
    // Skip reference digital marks that sit too close to an existing optical mark.
    const tooClose = marks.some((m) => Math.abs(m.progress - progress) < 0.08);
    if (tooClose) continue;
    marks.push({
      zoom: refZoom,
      label: formatZoomLabel(refZoom),
      progress,
      isOptical: false,
    });
  }

  return marks.sort((a, b) => a.zoom - b.zoom);
}
