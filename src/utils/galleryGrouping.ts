import type { CaptureMode, GalleryPhoto } from '@/types/camera';

export const STANDARD_FILM_ID = 'standard-ios';
export const STANDARD_FILM_NAME = 'Standard (iOS)';

export interface FilmPhotoSection {
  filmKey: string;
  filmName: string;
  photos: GalleryPhoto[];
}

export interface FilmFilterOption {
  key: string;
  name: string;
  count: number;
}

/**
 * Normalizes a photo's film group key so `null` maps to `standard-ios`.
 */
export function getFilmGroupKey(photo: GalleryPhoto): string {
  return photo.filmProfileId ?? STANDARD_FILM_ID;
}

export function getFilmGroupName(photo: GalleryPhoto): string {
  return photo.filmProfileName || photo.filmProfileId || STANDARD_FILM_NAME;
}

/**
 * Returns only photos captured in the given mode, sorted newest-first.
 * Guarantees strict separation so FILM and RAW never mix.
 */
export function filterPhotosByMode(
  photos: readonly GalleryPhoto[],
  mode: CaptureMode,
): GalleryPhoto[] {
  return photos
    .filter((photo) => photo.mode === mode)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Returns available film filter pills for FILM mode photos (ordered by most recent photo).
 */
export function getFilmFilterOptions(
  filmPhotos: readonly GalleryPhoto[],
): FilmFilterOption[] {
  const counts = new Map<string, { name: string; count: number; latestAt: number }>();

  for (const photo of filmPhotos) {
    if (photo.mode !== 'film') continue;
    const key = getFilmGroupKey(photo);
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
      existing.latestAt = Math.max(existing.latestAt, photo.createdAt);
    } else {
      counts.set(key, {
        name: getFilmGroupName(photo),
        count: 1,
        latestAt: photo.createdAt,
      });
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1].latestAt - a[1].latestAt)
    .map(([key, info]) => ({
      key,
      name: info.name,
      count: info.count,
    }));
}

/**
 * Groups FILM photos by their film profile name (with optional single-film filter).
 * RAW photos are always excluded.
 */
export function groupFilmPhotos(
  photos: readonly GalleryPhoto[],
  selectedFilmKey: string | null = null,
): FilmPhotoSection[] {
  const filmOnly = filterPhotosByMode(photos, 'film');
  const sectionsMap = new Map<string, FilmPhotoSection>();

  for (const photo of filmOnly) {
    const key = getFilmGroupKey(photo);
    if (selectedFilmKey !== null && key !== selectedFilmKey) {
      continue;
    }
    const existing = sectionsMap.get(key);
    if (existing) {
      existing.photos.push(photo);
    } else {
      sectionsMap.set(key, {
        filmKey: key,
        filmName: getFilmGroupName(photo),
        photos: [photo],
      });
    }
  }

  return Array.from(sectionsMap.values());
}
