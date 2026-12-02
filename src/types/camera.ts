/**
 * Core camera domain types shared between the native Swift module,
 * hardware hooks, and isolated UI components.
 */

export type CaptureMode = 'film' | 'raw';

export type AspectRatioId = '3:2' | '4:3' | '4:5' | '1:1' | '16:9' | '65:24';

export type FlashMode = 'auto' | 'on' | 'off';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'limited';

export interface CameraPermissions {
  camera: PermissionStatus;
  photos: PermissionStatus;
}

export type LensId = 'ultraWide' | 'wide' | 'telephoto';

export interface CameraLens {
  id: LensId;
  /** Short UI label like "0.5x", "1x", "3x". */
  label: string;
  /** Zoom factor relative to the wide lens (0.5, 1, 2, 3, 5...). */
  zoomFactor: number;
  /** Whether this lens supports RAW (ProRAW or Bayer RAW) capture. */
  supportsRaw: boolean;
  /** Whether this lens supports Apple ProRAW specifically. */
  supportsProRaw: boolean;
}

export interface CameraCapabilities {
  minIso: number;
  maxIso: number;
  /** Shortest supported exposure duration in seconds (e.g. 1/8000 = 0.000125). */
  minExposureDurationSeconds: number;
  /** Longest supported exposure duration in seconds (e.g. 1.0). */
  maxExposureDurationSeconds: number;
  minWhiteBalanceKelvin: number;
  maxWhiteBalanceKelvin: number;
  supportsRaw: boolean;
  supportsProRaw: boolean;
  hasFlash: boolean;
  supportsManualFocus: boolean;
}

/** Real-time telemetry emitted by the active AVCaptureDevice. */
export interface CameraTelemetry {
  iso: number;
  exposureDurationSeconds: number;
  lensPosition: number;
  whiteBalanceKelvin: number;
  isAdjustingFocus: boolean;
  isAdjustingExposure: boolean;
}

export type ExposureMode = 'auto' | 'manual';

/** User-controlled exposure, focus, white balance, and flash parameters. */
export interface ManualControlState {
  /** Normalized lens position: 0 = macro/closest, 1 = infinity. */
  focusPosition: number;
  focusMode: 'auto' | 'manual';
  /** Exposure duration in seconds (e.g. 1/125 = 0.008). */
  shutterSpeedSeconds: number;
  /** ISO sensitivity (100..1600 clamped to hardware limits). */
  iso: number;
  exposureMode: ExposureMode;
  /** White balance color temperature in Kelvin (e.g. 2500..9000). */
  whiteBalanceKelvin: number;
  whiteBalanceMode: 'auto' | 'manual';
  flashMode: FlashMode;
}

export type CapturedFormat = 'heic' | 'jpeg' | 'dng';

export interface CaptureResult {
  /** Photos library local identifier (PHAsset.localIdentifier). */
  assetId: string;
  format: CapturedFormat;
  /** Whether Apple ProRAW was used when format === 'dng'. */
  isProRaw: boolean;
  width: number;
  height: number;
  /** Local file:// URI of a small JPEG thumbnail written to the cache dir. */
  thumbnailUri: string | null;
  /** ISO and shutter speed actually used for the shot. */
  iso: number;
  exposureDurationSeconds: number;
  /** Native development latency in milliseconds (FILM mode diagnostics). */
  developMs?: number;
  /** Which capture pipeline developed this shot ('raw' in-RAM CIRAWFilter or 'heic' fallback). */
  developPath?: 'raw' | 'heic';
  /** True if in-memory RAW development failed and the untouched DNG safety net was saved. */
  developFailed?: boolean;
}

/** Phase 1 response resolved immediately once raw bytes are captured and spooled to disk. */
export interface CaptureAcceptedResult {
  shotId: string;
  status: 'developing';
  mode: CaptureMode;
  filmProfileId?: string | null;
  iso: number;
  exposureDurationSeconds: number;
}

/** Phase 2 event emitted once background development and Photos library save complete. */
export interface DevelopCompleteEvent extends CaptureResult {
  shotId: string;
  mode: CaptureMode;
  filmProfileId?: string | null;
}

/** Phase 2 event emitted if background development and fallback saving both fail. */
export interface DevelopFailedEvent {
  shotId: string;
  message: string;
}

/** Snapshot returned by `getDevelopStatusAsync` for mount/foreground reconciliation. */
export interface DevelopStatus {
  pendingCount: number;
  completed: DevelopCompleteEvent[];
}

/** Consolidated camera configuration passed to hooks/services. */
export interface CameraConfig {
  mode: CaptureMode;
  activeLensId: LensId;
  flashMode: FlashMode;
  albumName: string;
  selectedFilmProfileId: string | null;
}

/** A photo captured inside Obtura and persisted in the app's own gallery index. */
export interface GalleryPhoto {
  id: string;
  assetId: string;
  mode: CaptureMode;
  /** Film profile id used in FILM mode (`null` = Standard iOS). Always `null` in RAW mode. */
  filmProfileId: string | null;
  /** Human-readable film group name stored at capture time (e.g. "Standard (iOS)", "Kodak Gold"). */
  filmProfileName: string;
  format: CapturedFormat;
  isProRaw: boolean;
  width: number;
  height: number;
  /** Persistent local file:// URI stored inside the app's document directory. */
  localUri: string;
  iso: number;
  exposureDurationSeconds: number;
  createdAt: number;
}
