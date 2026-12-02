import type { GalleryPhoto } from '@/types/camera';

import {
  STANDARD_FILM_ID,
  STANDARD_FILM_NAME,
  filterPhotosByMode,
  getFilmFilterOptions,
  groupFilmPhotos,
} from '../galleryGrouping';

function makePhoto(overrides: Partial<GalleryPhoto>): GalleryPhoto {
  return {
    id: 'p1',
    assetId: 'a1',
    mode: 'film',
    filmProfileId: null,
    filmProfileName: STANDARD_FILM_NAME,
    format: 'heic',
    isProRaw: false,
    width: 4032,
    height: 3024,
    localUri: 'file:///doc/p1.jpg',
    iso: 100,
    exposureDurationSeconds: 1 / 125,
    createdAt: 1000,
    ...overrides,
  };
}

describe('galleryGrouping', () => {
  const sample: GalleryPhoto[] = [
    makePhoto({ id: 'raw-1', mode: 'raw', format: 'dng', createdAt: 5000 }),
    makePhoto({
      id: 'film-std-1',
      mode: 'film',
      filmProfileId: null,
      filmProfileName: STANDARD_FILM_NAME,
      createdAt: 4000,
    }),
    makePhoto({
      id: 'film-gold-1',
      mode: 'film',
      filmProfileId: 'kodak-gold',
      filmProfileName: 'Kodak Gold 200',
      createdAt: 3000,
    }),
    makePhoto({
      id: 'film-gold-2',
      mode: 'film',
      filmProfileId: 'kodak-gold',
      filmProfileName: 'Kodak Gold 200',
      createdAt: 6000,
    }),
    makePhoto({ id: 'raw-2', mode: 'raw', format: 'dng', createdAt: 2000 }),
  ];

  it('strictly isolates FILM and RAW photos so modes never contaminate each other', () => {
    const raw = filterPhotosByMode(sample, 'raw');
    const film = filterPhotosByMode(sample, 'film');

    expect(raw.map((p) => p.id)).toEqual(['raw-1', 'raw-2']);
    expect(film.map((p) => p.id)).toEqual(['film-gold-2', 'film-std-1', 'film-gold-1']);
  });

  it('groups FILM photos explicitly by film stock and excludes RAW', () => {
    const sections = groupFilmPhotos(sample);

    expect(sections).toHaveLength(2);
    expect(sections[0].filmKey).toBe('kodak-gold');
    expect(sections[0].filmName).toBe('Kodak Gold 200');
    expect(sections[0].photos.map((p) => p.id)).toEqual(['film-gold-2', 'film-gold-1']);

    expect(sections[1].filmKey).toBe(STANDARD_FILM_ID);
    expect(sections[1].filmName).toBe(STANDARD_FILM_NAME);
    expect(sections[1].photos.map((p) => p.id)).toEqual(['film-std-1']);
  });

  it('filters FILM gallery by a specific film stock', () => {
    const onlyGold = groupFilmPhotos(sample, 'kodak-gold');
    expect(onlyGold).toHaveLength(1);
    expect(onlyGold[0].filmName).toBe('Kodak Gold 200');
    expect(onlyGold[0].photos).toHaveLength(2);
  });

  it('builds filter options with photo counts per film', () => {
    const options = getFilmFilterOptions(sample);
    expect(options).toEqual([
      { key: 'kodak-gold', name: 'Kodak Gold 200', count: 2 },
      { key: STANDARD_FILM_ID, name: STANDARD_FILM_NAME, count: 1 },
    ]);
  });

  it('falls back safely to the raw filmProfileId for retired stocks without breaking grouping', () => {
    const retired = makePhoto({
      id: 'legacy-1',
      mode: 'film',
      filmProfileId: 'street-400',
      filmProfileName: '',
      createdAt: 9000,
    });
    const sections = groupFilmPhotos([retired]);
    expect(sections).toHaveLength(1);
    expect(sections[0].filmKey).toBe('street-400');
    expect(sections[0].filmName).toBe('street-400');

    const options = getFilmFilterOptions([retired]);
    expect(options).toEqual([{ key: 'street-400', name: 'street-400', count: 1 }]);
  });
});
