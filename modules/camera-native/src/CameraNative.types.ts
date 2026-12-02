import type { StyleProp, ViewStyle } from 'react-native';

import type {
  AspectRatioId,
  CameraCapabilities,
  CameraLens,
  CameraPermissions,
  CameraTelemetry,
  CaptureAcceptedResult,
  CaptureMode,
  CaptureResult,
  DevelopCompleteEvent,
  DevelopFailedEvent,
  DevelopStatus,
  FlashMode,
  LensId,
} from '@/types/camera';

export interface CameraErrorEvent {
  code: string;
  message: string;
}

export type CameraNativeModuleEvents = {
  onCameraState: (state: CameraTelemetry) => void;
  onCameraError: (error: CameraErrorEvent) => void;
  onDevelopComplete: (event: DevelopCompleteEvent) => void;
  onDevelopFailed: (event: DevelopFailedEvent) => void;
};

export interface NativeFilmRecipe {
  lutId: string;
  lutIntensity: number;
  grainAmount: number;
  grainSize: number;
  grainMonochrome: boolean;
  grainLuminanceWeighted: boolean;
  grainChroma?: number;
  halationAmount: number;
  halationThreshold: number;
  halationRadius: number;
  halationWarmth: number;
  bloomAmount: number;
  bloomThreshold: number;
  bloomRadius: number;
  preLutExposure: number;
  exposure: number;
  contrast: number;
  saturation: number;
  temperatureShift: number;
  fade: number;
  vignette: number;
}

export interface CaptureOptions {
  mode: CaptureMode;
  flashMode: FlashMode;
  albumName: string;
  aspectRatio?: AspectRatioId;
  filmProfileId?: string | null;
  filmProfileName?: string | null;
  filmRecipe?: NativeFilmRecipe;
}

export interface CameraPreviewViewProps {
  style?: StyleProp<ViewStyle>;
}

export interface FilmSelfTestResult {
  filmId: string;
  grayRamp: number[];
  blackLuma: number;
  midLuma: number;
  whiteLuma: number;
  monotonic: boolean;
  skinRGB: [number, number, number];
  grainStdDev: number;
  elapsedMs: number;
  fullResMs?: number | null;
  thermalState: number;
  ok: boolean;
}

export interface LuminanceStats {
  p1: number;
  p5: number;
  p50: number;
  p95: number;
  p99: number;
  p99_5: number;
  pctGte1: number;
  pctLt0: number;
}

export interface CaptureToneStats {
  timestamp: number;
  filmId: string;
  filmName: string;
  boostAmount: number;
  iso: number;
  exposureDurationSeconds: number;
  preLut: LuminanceStats;
  postLut: LuminanceStats;
}

export type {
  AspectRatioId,
  CameraCapabilities,
  CameraLens,
  CameraPermissions,
  CameraTelemetry,
  CaptureAcceptedResult,
  CaptureMode,
  CaptureResult,
  DevelopCompleteEvent,
  DevelopFailedEvent,
  DevelopStatus,
  FlashMode,
  LensId,
};
