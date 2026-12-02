import { NativeModule, requireNativeModule } from 'expo';

import type {
  CameraCapabilities,
  CameraLens,
  CameraNativeModuleEvents,
  CameraPermissions,
  CaptureAcceptedResult,
  CaptureMode,
  CaptureOptions,
  CaptureResult,
  CaptureToneStats,
  DevelopStatus,
  FilmSelfTestResult,
  LensId,
  NativeFilmRecipe,
} from './CameraNative.types';

declare class CameraNativeModule extends NativeModule<CameraNativeModuleEvents> {
  getPermissionsAsync(): Promise<CameraPermissions>;
  requestPermissionsAsync(): Promise<CameraPermissions>;
  startSessionAsync(lensId: LensId | null): Promise<CameraCapabilities>;
  stopSessionAsync(): Promise<void>;
  getLensesAsync(): Promise<CameraLens[]>;
  selectLensAsync(lensId: LensId): Promise<CameraCapabilities>;
  getCapabilitiesAsync(): Promise<CameraCapabilities>;
  /** Sets hardware digital zoom factor (>= 1.0) on the currently active physical lens. */
  setZoomFactorAsync?(zoomFactor: number): Promise<void>;
  setCaptureModeAsync(mode: CaptureMode): Promise<void>;
  /** Sets manual focus position in [0, 1] (0 = macro, 1 = infinity). */
  setFocusManualAsync(lensPosition: number): Promise<void>;
  /** Returns focus to continuous autofocus. */
  setFocusAutoAsync(): Promise<void>;
  /** Focuses (and meters in auto exposure) at normalized preview coordinates [0..1, 0..1]. */
  focusAtPointAsync(x: number, y: number): Promise<void>;
  /** Sets manual ISO and shutter duration (in seconds). */
  setExposureManualAsync(iso: number, durationSeconds: number): Promise<void>;
  /** Returns exposure to continuous auto exposure. */
  setExposureAutoAsync(): Promise<void>;
  /** Locks sensor ISO to the loaded film's box speed while metering shutter duration automatically. */
  setExposureAutoWithLockedIsoAsync?(iso: number): Promise<void>;
  /** Locks white balance at the given Kelvin temperature (tint = 0). */
  setWhiteBalanceKelvinAsync(kelvin: number): Promise<void>;
  /** Returns white balance to continuous auto white balance. */
  setWhiteBalanceAutoAsync(): Promise<void>;
  /**
   * Phase 1 capture: resolves as soon as sensor bytes are captured and spooled to disk.
   * Phase 2 development runs on a serial background queue and emits `onDevelopComplete`.
   * (Union includes legacy `CaptureResult` for older pre-v0.5 `.ipa` binaries over Metro.)
   */
  capturePhotoAsync(
    options: CaptureOptions,
  ): Promise<CaptureAcceptedResult | CaptureResult>;
  /** Returns pending develop count and any unacknowledged completed results persisted natively. */
  getDevelopStatusAsync?(): Promise<DevelopStatus>;
  /** Acknowledges completed shotIds so native UserDefaults drops them from the unacked queue. */
  ackDevelopResultsAsync?(shotIds: string[]): Promise<void>;
  /** Returns a cached file:// thumbnail URI for the latest photo in the album, or null. */
  getLatestThumbnailAsync(albumName: string): Promise<string | null>;
  /** Renders & caches a high-resolution preview JPEG (up to maxDimension px) from Photos. */
  getAssetPreviewAsync?(assetId: string, maxDimension: number): Promise<string | null>;
  /** Exports the original full-res asset file (HEIC/JPEG or DNG) to a temp URI for Share Sheet. */
  exportAssetForShareAsync?(assetId: string): Promise<string>;
  /** Exports one or more original assets and presents a native multi-item iOS Share Sheet. */
  shareAssetsAsync?(assetIds: string[], fallbackUris: string[]): Promise<number>;
  /** Deletes assets from the iOS Photos library (triggers native confirmation when required). */
  deleteAssetsAsync?(assetIds: string[]): Promise<number>;
  /** Debug-only GPU film pipeline self-test on synthetic charts (and optional 12 MP gradient). */
  runFilmSelfTestAsync?(
    recipes: NativeFilmRecipe[],
    fullRes?: boolean,
  ): Promise<FilmSelfTestResult[]>;
  /** Debug-only recent pre-/post-LUT luminance stats for real FILM Bayer RAW captures. */
  getCaptureToneStatsAsync?(): Promise<CaptureToneStats[]>;
}

export default requireNativeModule<CameraNativeModule>('CameraNative');
