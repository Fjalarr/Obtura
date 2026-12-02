import type { CameraLens } from '@/types/camera';
import {
  formatZoomLabel,
  getOpticalStops,
  getRulerScaleMarks,
  getZoomBounds,
  resolveZoomForValue,
  resolveZoomFromProgress,
  zoomToProgress,
} from '@/utils/zoomScale';

const IPHONE_13_LENSES: CameraLens[] = [
  { id: 'ultraWide', label: '0.5x', zoomFactor: 0.5, supportsRaw: false, supportsProRaw: false },
  { id: 'wide', label: '1x', zoomFactor: 1.0, supportsRaw: true, supportsProRaw: false },
];

const IPHONE_PRO_5X_LENSES: CameraLens[] = [
  { id: 'ultraWide', label: '0.5x', zoomFactor: 0.5, supportsRaw: true, supportsProRaw: true },
  { id: 'wide', label: '1x', zoomFactor: 1.0, supportsRaw: true, supportsProRaw: true },
  { id: 'telephoto', label: '5x', zoomFactor: 5.0, supportsRaw: true, supportsProRaw: true },
];

describe('zoomScale', () => {
  test('formats whole and fractional zoom labels cleanly', () => {
    expect(formatZoomLabel(0.5)).toBe('0.5x');
    expect(formatZoomLabel(1)).toBe('1x');
    expect(formatZoomLabel(2.0)).toBe('2x');
    expect(formatZoomLabel(2.4)).toBe('2.4x');
    expect(formatZoomLabel(5)).toBe('5x');
  });

  test('classifies iPhone 13 stops: 0.5x and 1x optical, 2x+ digital on wide lens', () => {
    const stops = getOpticalStops(IPHONE_13_LENSES);

    const z05 = resolveZoomForValue(0.5, stops);
    expect(z05.isOptical).toBe(true);
    expect(z05.modeTag).toBe('OPTICAL');
    expect(z05.lensId).toBe('ultraWide');
    expect(z05.deviceZoomFactor).toBe(1.0);

    const z1 = resolveZoomForValue(1.0, stops);
    expect(z1.isOptical).toBe(true);
    expect(z1.lensId).toBe('wide');

    const z2 = resolveZoomForValue(2.0, stops);
    expect(z2.isOptical).toBe(false);
    expect(z2.modeTag).toBe('DIGITAL');
    expect(z2.lensId).toBe('wide');
    expect(z2.deviceZoomFactor).toBeCloseTo(2.0, 2);

    const z07 = resolveZoomForValue(0.7, stops);
    expect(z07.isOptical).toBe(false);
    expect(z07.lensId).toBe('ultraWide');
    expect(z07.deviceZoomFactor).toBeCloseTo(1.4, 2);
  });

  test('magnetically snaps near 5x telephoto on Pro iPhones and marks as OPTICAL', () => {
    const stops = getOpticalStops(IPHONE_PRO_5X_LENSES);
    const { minZoom, maxZoom } = getZoomBounds(stops);
    const exact5xProgress = zoomToProgress(5.0, minZoom, maxZoom);

    // Slightly off from 5x (within snap tolerance) should snap cleanly to 5x optical.
    const snapped = resolveZoomFromProgress(exact5xProgress - 0.02, stops);
    expect(snapped.isOptical).toBe(true);
    expect(snapped.modeTag).toBe('OPTICAL');
    expect(snapped.effectiveZoom).toBe(5.0);
    expect(snapped.lensId).toBe('telephoto');
    expect(snapped.deviceZoomFactor).toBe(1.0);
    expect(snapped.formattedZoom).toBe('5x');

    // Beyond 5x uses telephoto lens with digital crop.
    const digitalTele = resolveZoomForValue(7.5, stops);
    expect(digitalTele.isOptical).toBe(false);
    expect(digitalTele.modeTag).toBe('DIGITAL');
    expect(digitalTele.lensId).toBe('telephoto');
    expect(digitalTele.deviceZoomFactor).toBeCloseTo(1.5, 2);
  });

  test('generates non-overlapping ruler scale marks with optical stops preserved', () => {
    const stops = getOpticalStops(IPHONE_PRO_5X_LENSES);
    const marks = getRulerScaleMarks(stops);

    const opticalLabels = marks.filter((m) => m.isOptical).map((m) => m.label);
    expect(opticalLabels).toEqual(['0.5x', '1x', '5x']);
    expect(marks.some((m) => m.label === '2x' && !m.isOptical)).toBe(true);
    expect(marks.some((m) => m.label === '10x' && !m.isOptical)).toBe(true);
  });
});
