import type {
  AspectRatioId,
  CameraCapabilities,
  ManualControlState,
} from '@/types/camera';

/** Photos album name where all captures (FILM and RAW DNG) are saved. */
export const PHOTO_ALBUM_NAME = 'Obtura';

export interface AspectRatioOption {
  id: AspectRatioId;
  label: string;
  /** Physical analog film gate equivalent in millimeters shown subtly beneath each ratio. */
  mmEquivalent: string;
  /** Short format designation shown in the control header. */
  formatName: string;
  /** Width / height in portrait viewfinder orientation (e.g. 2/3 for 3:2). */
  portraitRatio: number;
}

export const DEFAULT_ASPECT_RATIO: AspectRatioId = '3:2';

export const ASPECT_RATIO_OPTIONS: readonly AspectRatioOption[] = [
  {
    id: '3:2',
    label: '3:2',
    mmEquivalent: '35mm',
    formatName: '35MM FILM',
    portraitRatio: 2 / 3,
  },
  {
    id: '4:3',
    label: '4:3',
    mmEquivalent: '645',
    formatName: 'MEDIUM 645',
    portraitRatio: 3 / 4,
  },
  {
    id: '4:5',
    label: '4:5',
    mmEquivalent: '4×5',
    formatName: 'LARGE FORMAT',
    portraitRatio: 4 / 5,
  },
  {
    id: '1:1',
    label: '1:1',
    mmEquivalent: '6×6',
    formatName: 'MEDIUM 6×6',
    portraitRatio: 1,
  },
  {
    id: '16:9',
    label: '16:9',
    mmEquivalent: 'CINE',
    formatName: 'CINEMA 16:9',
    portraitRatio: 9 / 16,
  },
  {
    id: '65:24',
    label: '65:24',
    mmEquivalent: 'XPAN',
    formatName: 'XPAN PANORAMA',
    portraitRatio: 65 / 24,
  },
];

export function getAspectRatioOption(id: AspectRatioId): AspectRatioOption {
  return (
    ASPECT_RATIO_OPTIONS.find((opt) => opt.id === id) ?? ASPECT_RATIO_OPTIONS[0]
  );
}

/** Discrete ISO stops available in RAW MANUAL mode (filtered to active lens minISO..maxISO). */
export const ISO_STOPS: readonly number[] = [
  25, 32, 40, 50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000,
  1250, 1600,
];

export const ISO_MIN = 25;
export const ISO_MAX = 1600;

/** Kelvin white balance range & quick presets for RAW MANUAL mode. */
export const KELVIN_MIN = 2500;
export const KELVIN_MAX = 9000;
export const KELVIN_STEP = 100;

export interface WhiteBalancePreset {
  label: string;
  kelvin: number;
}

export const WHITE_BALANCE_PRESETS: readonly WhiteBalancePreset[] = [
  { label: 'Tungsten', kelvin: 3200 },
  { label: 'Fluorescent', kelvin: 4000 },
  { label: 'Daylight', kelvin: 5500 },
  { label: 'Cloudy', kelvin: 6500 },
  { label: 'Shade', kelvin: 7500 },
];

/** Default manual control values when entering RAW MANUAL mode. */
export const DEFAULT_MANUAL_CONTROLS: ManualControlState = {
  focusPosition: 0.5,
  focusMode: 'auto',
  shutterSpeedSeconds: 1 / 125,
  iso: 100,
  exposureMode: 'auto',
  whiteBalanceKelvin: 5500,
  whiteBalanceMode: 'auto',
  flashMode: 'off',
};

/** Fallback hardware capabilities before the native session reports real limits. */
export const DEFAULT_CAPABILITIES: CameraCapabilities = {
  minIso: 50,
  maxIso: 1600,
  minExposureDurationSeconds: 1 / 4000,
  maxExposureDurationSeconds: 1,
  minWhiteBalanceKelvin: KELVIN_MIN,
  maxWhiteBalanceKelvin: KELVIN_MAX,
  supportsRaw: false,
  supportsProRaw: false,
  hasFlash: true,
  supportsManualFocus: true,
};
