import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';

import CameraNative from '../../modules/camera-native';

import { findFilmProfile } from '@/constants/filmProfiles';
import type { CaptureMode, CaptureResult, GalleryPhoto } from '@/types/camera';
import {
  STANDARD_FILM_NAME,
  filterPhotosByMode,
} from '@/utils/galleryGrouping';

const GALLERY_DIR_NAME = 'obtura-gallery';
const INDEX_FILE_NAME = 'obtura-gallery-index.json';
const HIGH_RES_PREVIEW_MAX_SIDE = 1600;

function getGalleryDirectory(): Directory {
  const dir = new Directory(Paths.document, GALLERY_DIR_NAME);
  if (!dir.exists) {
    dir.create({ idempotent: true, intermediates: true });
  }
  return dir;
}

function getIndexFile(): File {
  return new File(Paths.document, INDEX_FILE_NAME);
}

export interface GalleryController {
  photos: GalleryPhoto[];
  highResPreviews: Record<string, string>;
  isLoaded: boolean;
  recordCapture: (
    result: CaptureResult,
    meta: { mode: CaptureMode; filmProfileId: string | null },
  ) => Promise<GalleryPhoto | null>;
  getLatestForMode: (mode: CaptureMode) => GalleryPhoto | null;
  loadHighResPreview: (photo: GalleryPhoto) => Promise<void>;
  sharePhoto: (photo: GalleryPhoto) => Promise<void>;
  sharePhotos: (photos: readonly GalleryPhoto[]) => Promise<void>;
  deletePhotos: (photoIds: readonly string[]) => Promise<void>;
}

/**
 * Hardware/storage hook managing Obtura's own photo gallery index stored in
 * the app's document directory via `expo-file-system`.
 * - Keeps FILM and RAW captures strictly separated.
 * - Loads crisp high-resolution previews (~1600px) on demand via PhotoKit.
 * - Exports the original HEIC/DNG asset for the native iOS Share Sheet.
 * - Synchronizes deletion with both Obtura's index and the iOS Photos library.
 */
export function useGallery(): GalleryController {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const photosRef = useRef<GalleryPhoto[]>([]);
  const [highResPreviews, setHighResPreviews] = useState<Record<string, string>>(
    {},
  );
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Load persisted app-only photo catalog on startup.
  useEffect(() => {
    let active = true;

    async function loadCatalog() {
      try {
        const indexFile = getIndexFile();
        if (!indexFile.exists) {
          if (active) setIsLoaded(true);
          return;
        }
        const raw = await indexFile.text();
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = (parsed as GalleryPhoto[]).filter((item) => {
            if (!item || typeof item.localUri !== 'string') return false;
            try {
              return new File(item.localUri).exists;
            } catch {
              return false;
            }
          });
          if (active) {
            setPhotos(valid);
          }
        }
      } catch {
        // Start fresh if index file is missing or unreadable.
      } finally {
        if (active) setIsLoaded(true);
      }
    }

    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const persistCatalog = useCallback((nextPhotos: GalleryPhoto[]) => {
    try {
      const indexFile = getIndexFile();
      indexFile.write(JSON.stringify(nextPhotos));
    } catch {
      // Non-fatal persistence error.
    }
  }, []);

  const recordCapture = useCallback(
    async (
      result: CaptureResult,
      meta: { mode: CaptureMode; filmProfileId: string | null },
    ): Promise<GalleryPhoto | null> => {
      // Idempotent by assetId: background recovery + event delivery must never duplicate an entry.
      if (result.assetId) {
        const existing = photosRef.current.find(
          (item) => item.assetId === result.assetId,
        );
        if (existing) {
          return existing;
        }
      }

      if (!result.thumbnailUri) return null;

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      let persistedUri = result.thumbnailUri;

      try {
        const dir = getGalleryDirectory();
        const destFile = new File(dir, `${id}.jpg`);
        const srcFile = new File(result.thumbnailUri);
        if (srcFile.exists) {
          await srcFile.copy(destFile);
          persistedUri = destFile.uri;
        }
      } catch {
        // Fallback to original cached thumbnail URI if copy fails.
      }

      const resolvedFilmProfile =
        meta.mode === 'film' ? findFilmProfile(meta.filmProfileId) : undefined;
      const filmProfileId =
        meta.mode === 'film'
          ? (resolvedFilmProfile?.id ?? meta.filmProfileId ?? null)
          : null;
      const filmProfileName =
        meta.mode === 'film'
          ? (resolvedFilmProfile?.name ?? meta.filmProfileId ?? STANDARD_FILM_NAME)
          : result.isProRaw
            ? 'ProRAW DNG'
            : 'Bayer DNG';

      const entry: GalleryPhoto = {
        id,
        assetId: result.assetId,
        mode: meta.mode,
        filmProfileId,
        filmProfileName,
        format: result.format,
        isProRaw: result.isProRaw,
        width: result.width,
        height: result.height,
        localUri: persistedUri,
        iso: result.iso,
        exposureDurationSeconds: result.exposureDurationSeconds,
        createdAt: Date.now(),
      };

      let resolvedEntry: GalleryPhoto = entry;
      setPhotos((prev) => {
        if (entry.assetId) {
          const dup = prev.find((item) => item.assetId === entry.assetId);
          if (dup) {
            resolvedEntry = dup;
            return prev;
          }
        }
        const next = [entry, ...prev];
        photosRef.current = next;
        persistCatalog(next);
        return next;
      });

      return resolvedEntry;
    },
    [persistCatalog],
  );

  const getLatestForMode = useCallback(
    (mode: CaptureMode): GalleryPhoto | null => {
      const filtered = filterPhotosByMode(photos, mode);
      return filtered[0] ?? null;
    },
    [photos],
  );

  const loadHighResPreview = useCallback(
    async (photo: GalleryPhoto) => {
      if (!photo.assetId || highResPreviews[photo.id]) return;
      if (typeof CameraNative.getAssetPreviewAsync !== 'function') return;

      try {
        const uri = await CameraNative.getAssetPreviewAsync(
          photo.assetId,
          HIGH_RES_PREVIEW_MAX_SIDE,
        );
        if (uri) {
          setHighResPreviews((prev) =>
            prev[photo.id] === uri ? prev : { ...prev, [photo.id]: uri },
          );
        }
      } catch {
        // Keep local thumbnail as fallback if Photos lookup fails.
      }
    },
    [highResPreviews],
  );

  const sharePhotos = useCallback(async (selectedPhotos: readonly GalleryPhoto[]) => {
    if (selectedPhotos.length === 0) return;

    if (typeof CameraNative.shareAssetsAsync === 'function') {
      try {
        await CameraNative.shareAssetsAsync(
          selectedPhotos.map((p) => p.assetId ?? ''),
          selectedPhotos.map((p) => p.localUri),
        );
        return;
      } catch {
        // Fall back to single-photo Share Sheet if native batch share fails.
      }
    }

    const first = selectedPhotos[0];
    let shareUrl = first.localUri;

    if (first.assetId && typeof CameraNative.exportAssetForShareAsync === 'function') {
      try {
        shareUrl = await CameraNative.exportAssetForShareAsync(first.assetId);
      } catch {
        // Fall back to local preview URI if original asset export fails.
      }
    }

    try {
      await Share.share({
        url: shareUrl,
      });
    } catch {
      // User cancelled or share sheet failed.
    }
  }, []);

  const sharePhoto = useCallback(
    async (photo: GalleryPhoto) => {
      await sharePhotos([photo]);
    },
    [sharePhotos],
  );

  const deletePhotos = useCallback(
    async (photoIds: readonly string[]) => {
      if (photoIds.length === 0) return;
      const idSet = new Set(photoIds);

      const assetIdsToDelete = photos
        .filter((item) => idSet.has(item.id) && Boolean(item.assetId))
        .map((item) => item.assetId);

      if (
        assetIdsToDelete.length > 0 &&
        typeof CameraNative.deleteAssetsAsync === 'function'
      ) {
        try {
          await CameraNative.deleteAssetsAsync(assetIdsToDelete);
        } catch {
          // If user cancels Photos deletion or asset was already deleted, still clean local index.
        }
      }

      setPhotos((prev) => {
        for (const item of prev) {
          if (idSet.has(item.id)) {
            try {
              const localFile = new File(item.localUri);
              if (localFile.exists) {
                localFile.delete();
              }
            } catch {
              // Ignore file deletion errors.
            }
          }
        }
        const remaining = prev.filter((item) => !idSet.has(item.id));
        persistCatalog(remaining);
        return remaining;
      });
    },
    [persistCatalog, photos],
  );

  return {
    photos,
    highResPreviews,
    isLoaded,
    recordCapture,
    getLatestForMode,
    loadHighResPreview,
    sharePhoto,
    sharePhotos,
    deletePhotos,
  };
}
