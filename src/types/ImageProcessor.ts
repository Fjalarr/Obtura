import type { FilmProfile } from '@/constants/filmProfiles';
import type { CapturedFormat } from '@/types/camera';

/**
 * ImageProcessor — EXTENSION POINT (no implementation in the prototype).
 *
 * Contract for a future film-emulation step that takes a saved capture and
 * produces a graded copy according to a `FilmProfile`.
 *
 * Guidelines for the future implementation:
 * - **Post-capture only (no live viewfinder preview):** Never attach a live
 *   LUT/shader rendering pass to `AVCaptureVideoPreviewLayer`. Keep the live
 *   camera viewfinder clean and overhead-free (like Halide and Dazz Cam), and
 *   develop the film look strictly after capture.
 * - Never modify the original asset. RAW (DNG) files must stay untouched; write
 *   the graded result as a NEW asset (e.g. HEIC/JPEG) in the same album.
 * - Heavy pixel work belongs in native code. Prefer Core Image (`CIColorCube`
 *   / `CIColorCubeWithColorSpace` for 3D LUTs) or Metal before considering
 *   C/C++. Expose it through the existing `camera-native` module so JS only
 *   orchestrates.
 * - Keep it asynchronous and cancellable; report progress if it is slow.
 *
 * Suggested wiring: `useCapture` receives an optional `ImageProcessor` and,
 * after a successful capture in FILM mode, calls `process()` with the
 * selected profile from `constants/filmProfiles.ts`.
 */

/** Description of an image already saved by the camera module. */
export interface ImageProcessorInput {
  /** Photos library local identifier of the source asset. */
  assetId: string;
  format: CapturedFormat;
  width: number;
  height: number;
}

/** Result of processing: a new asset, never an in-place edit. */
export interface ImageProcessorOutput {
  /** Photos library local identifier of the newly created asset. */
  assetId: string;
  /** Optional file URI of a small preview for the thumbnail. */
  thumbnailUri: string | null;
}

export interface ImageProcessorOptions {
  /** Album where the processed copy should be saved. */
  albumName: string;
  /** Optional cancellation signal. */
  signal?: AbortSignal;
}

export interface ImageProcessor {
  /** Unique id, e.g. `"core-image-lut"`. */
  readonly id: string;
  /** Formats this processor can read. */
  readonly supportedInputFormats: readonly CapturedFormat[];
  /** Applies `profile` to `input` and saves the result as a new asset. */
  process(
    input: ImageProcessorInput,
    profile: FilmProfile,
    options: ImageProcessorOptions,
  ): Promise<ImageProcessorOutput>;
}
