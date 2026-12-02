import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import CameraNative from '../../modules/camera-native';

import { PHOTO_ALBUM_NAME } from '@/constants/cameraOptions';
import {
  DEFAULT_FILM_PROFILE_ID,
  findFilmProfile,
} from '@/constants/filmProfiles';
import type { ImageProcessor } from '@/types/ImageProcessor';
import type {
  AspectRatioId,
  CaptureAcceptedResult,
  CaptureMode,
  CaptureResult,
  DevelopCompleteEvent,
  DevelopFailedEvent,
  FlashMode,
  PermissionStatus,
} from '@/types/camera';
import { buildNativeFilmRecipe } from '@/utils/buildNativeFilmRecipe';
import {
  INITIAL_DEVELOP_TRACKING_STATE,
  reduceDevelopState,
} from '@/utils/developTracking';

export type DevelopedCaptureResult = CaptureResult & {
  shotId: string;
  mode: CaptureMode;
  filmProfileId: string | null;
};

export interface UseCaptureOptions {
  photosPermission: PermissionStatus;
  /** Future film-emulation processor extension point. */
  imageProcessor?: ImageProcessor;
  /** Selected profile id from `constants/filmProfiles.ts` (`null` = Standard iOS). */
  filmProfileId?: string | null;
  /** Invoked on Phase 2 once background development and Photos library save finish. */
  onDeveloped?: (result: DevelopedCaptureResult) => void;
}

export interface CaptureState {
  isCapturing: boolean;
  developingCount: number;
  queueFull: boolean;
  lastCapture: CaptureResult | null;
  thumbnailUri: string | null;
  captureError: string | null;
  captureCount: number;
  capture: (params: {
    mode: CaptureMode;
    flashMode: FlashMode;
    aspectRatio: AspectRatioId;
  }) => Promise<CaptureAcceptedResult | null>;
  clearError: () => void;
}

function isQueueFullError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybeErr = err as { code?: unknown; message?: unknown };
  if (maybeErr.code === 'DEVELOP_QUEUE_FULL') return true;
  if (
    typeof maybeErr.message === 'string' &&
    maybeErr.message.includes('DEVELOP_QUEUE_FULL')
  ) {
    return true;
  }
  return false;
}

function isPhase1Accepted(
  value: CaptureAcceptedResult | CaptureResult,
): value is CaptureAcceptedResult {
  return 'shotId' in value && value.status === 'developing';
}

/**
 * Hardware hook responsible for two-phase photo capture (FILM or RAW DNG):
 * - Phase 1 (`capture`): releases the shutter as soon as sensor bytes are spooled to disk.
 * - Phase 2 (`onDevelopComplete` / `onDevelopFailed` + `getDevelopStatusAsync` reconciliation):
 *   tracks background serial development, updates thumbnails, notifies gallery, and acks native store.
 */
export function useCapture({
  photosPermission,
  imageProcessor,
  filmProfileId = DEFAULT_FILM_PROFILE_ID,
  onDeveloped,
}: UseCaptureOptions): CaptureState {
  const [isCapturing, setIsCapturing] = useState(false);
  const [developState, dispatchDevelop] = useReducer(
    reduceDevelopState,
    INITIAL_DEVELOP_TRACKING_STATE,
  );
  const [lastCapture, setLastCapture] = useState<CaptureResult | null>(null);
  const [thumbnailUri, setThumbnailUri] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [captureCount, setCaptureCount] = useState(0);

  const onDevelopedRef = useRef(onDeveloped);
  const imageProcessorRef = useRef(imageProcessor);
  const handledShotIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    onDevelopedRef.current = onDeveloped;
  }, [onDeveloped]);

  useEffect(() => {
    imageProcessorRef.current = imageProcessor;
  }, [imageProcessor]);

  const handleDevelopComplete = useCallback(
    async (event: DevelopCompleteEvent, shouldAck: boolean) => {
      const normalizedFilmId = event.filmProfileId ?? null;
      dispatchDevelop({ type: 'completed', shotId: event.shotId });

      if (handledShotIdsRef.current.has(event.shotId)) {
        if (shouldAck && typeof CameraNative.ackDevelopResultsAsync === 'function') {
          void CameraNative.ackDevelopResultsAsync([event.shotId]).catch(() => {});
        }
        return;
      }
      handledShotIdsRef.current.add(event.shotId);
      if (handledShotIdsRef.current.size > 250) {
        const oldest = handledShotIdsRef.current.values().next().value;
        if (typeof oldest === 'string') {
          handledShotIdsRef.current.delete(oldest);
        }
      }

      let finalThumbnail = event.thumbnailUri ?? null;

      // Optional JS extension point for external ImageProcessor plugins
      const processor = imageProcessorRef.current;
      if (event.mode === 'film' && processor) {
        const profile = findFilmProfile(normalizedFilmId);
        if (profile && processor.supportedInputFormats.includes(event.format)) {
          try {
            const processed = await processor.process(
              {
                assetId: event.assetId,
                format: event.format,
                width: event.width,
                height: event.height,
              },
              profile,
              { albumName: PHOTO_ALBUM_NAME },
            );
            if (processed.thumbnailUri) {
              finalThumbnail = processed.thumbnailUri;
            }
          } catch {
            // Non-fatal: keep native developed result.
          }
        }
      }

      const settled: DevelopedCaptureResult = {
        ...event,
        thumbnailUri: finalThumbnail,
        filmProfileId: normalizedFilmId,
      };

      setLastCapture(settled);
      if (finalThumbnail) {
        setThumbnailUri(finalThumbnail);
      }
      onDevelopedRef.current?.(settled);

      if (shouldAck && typeof CameraNative.ackDevelopResultsAsync === 'function') {
        void CameraNative.ackDevelopResultsAsync([event.shotId]).catch(() => {});
      }
    },
    [],
  );

  const syncDevelopStatus = useCallback(async () => {
    if (typeof CameraNative.getDevelopStatusAsync !== 'function') return;
    try {
      const status = await CameraNative.getDevelopStatusAsync();
      const completed = Array.isArray(status.completed) ? status.completed : [];
      dispatchDevelop({
        type: 'statusSync',
        pendingCount: typeof status.pendingCount === 'number' ? status.pendingCount : 0,
        completedShotIds: completed.map((item) => item.shotId),
      });

      if (completed.length > 0) {
        const shotIdsToAck: string[] = [];
        for (const item of completed) {
          await handleDevelopComplete(item, false);
          shotIdsToAck.push(item.shotId);
        }
        if (
          shotIdsToAck.length > 0 &&
          typeof CameraNative.ackDevelopResultsAsync === 'function'
        ) {
          await CameraNative.ackDevelopResultsAsync(shotIdsToAck);
        }
      }
    } catch {
      // Non-fatal: next event or foreground resume will re-sync.
    }
  }, [handleDevelopComplete]);

  // Subscribe to native Phase 2 develop completion & failure events.
  useEffect(() => {
    const completeSub = CameraNative.addListener(
      'onDevelopComplete',
      (event: DevelopCompleteEvent) => {
        void handleDevelopComplete(event, true);
      },
    );
    const failedSub = CameraNative.addListener(
      'onDevelopFailed',
      (event: DevelopFailedEvent) => {
        dispatchDevelop({ type: 'failed', shotId: event.shotId });
        setCaptureError(event.message || 'Failed to develop photo.');
      },
    );

    return () => {
      completeSub.remove();
      failedSub.remove();
    };
  }, [handleDevelopComplete]);

  // Reconcile pending count & unacknowledged completed shots on mount and foreground resume.
  useEffect(() => {
    void syncDevelopStatus();

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void syncDevelopStatus();
      }
    });

    return () => {
      appStateSub.remove();
    };
  }, [syncDevelopStatus]);

  // Load latest thumbnail from the Obtura album once Photos permission is granted.
  useEffect(() => {
    if (photosPermission !== 'granted' && photosPermission !== 'limited') {
      return;
    }

    let cancelled = false;
    async function loadThumbnail() {
      try {
        const uri = await CameraNative.getLatestThumbnailAsync(PHOTO_ALBUM_NAME);
        if (!cancelled && uri) {
          setThumbnailUri(uri);
        }
      } catch {
        // Non-fatal: thumbnail stays empty until the first capture.
      }
    }

    void loadThumbnail();
    return () => {
      cancelled = true;
    };
  }, [photosPermission]);

  const capture = useCallback(
    async ({
      mode,
      flashMode,
      aspectRatio,
    }: {
      mode: CaptureMode;
      flashMode: FlashMode;
      aspectRatio: AspectRatioId;
    }): Promise<CaptureAcceptedResult | null> => {
      if (isCapturing || developState.queueFull) return null;

      setIsCapturing(true);
      setCaptureError(null);

      try {
        const selectedProfile =
          mode === 'film' ? findFilmProfile(filmProfileId) : undefined;
        const filmRecipe = selectedProfile
          ? buildNativeFilmRecipe(selectedProfile)
          : undefined;
        const resolvedProfileId =
          mode === 'film' ? (selectedProfile?.id ?? null) : null;
        const resolvedProfileName =
          mode === 'film' ? (selectedProfile?.name ?? null) : null;

        const response = await CameraNative.capturePhotoAsync({
          mode,
          flashMode,
          albumName: PHOTO_ALBUM_NAME,
          aspectRatio,
          filmProfileId: resolvedProfileId,
          filmProfileName: resolvedProfileName,
          ...(filmRecipe ? { filmRecipe } : {}),
        });

        // Increment captureCount on Phase 1 so the shutter blackout flash fires immediately.
        setCaptureCount((count) => count + 1);

        if (isPhase1Accepted(response)) {
          dispatchDevelop({ type: 'captured', shotId: response.shotId });
          return response;
        }

        // Legacy compatibility path for pre-v0.5 `.ipa` binaries that resolve synchronously.
        const syntheticShotId = `legacy-${response.assetId}`;
        await handleDevelopComplete(
          {
            ...response,
            shotId: syntheticShotId,
            mode,
            filmProfileId: resolvedProfileId,
          },
          false,
        );
        return {
          shotId: syntheticShotId,
          status: 'developing',
          mode,
          filmProfileId: resolvedProfileId,
          iso: response.iso,
          exposureDurationSeconds: response.exposureDurationSeconds,
        };
      } catch (err) {
        if (isQueueFullError(err)) {
          setCaptureError('Still developing — wait a moment');
          void syncDevelopStatus();
          return null;
        }
        const message =
          err instanceof Error ? err.message : 'Failed to capture photo.';
        setCaptureError(message);
        return null;
      } finally {
        setIsCapturing(false);
      }
    },
    [
      developState.queueFull,
      filmProfileId,
      handleDevelopComplete,
      isCapturing,
      syncDevelopStatus,
    ],
  );

  const clearError = useCallback(() => {
    setCaptureError(null);
  }, []);

  return {
    isCapturing,
    developingCount: developState.developingCount,
    queueFull: developState.queueFull,
    lastCapture,
    thumbnailUri,
    captureError,
    captureCount,
    capture,
    clearError,
  };
}
