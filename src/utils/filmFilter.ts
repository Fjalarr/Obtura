import type { FilmCategory, FilmProfile } from '@/constants/filmProfiles';

export type FilmDrawerFilterId = 'all' | FilmCategory;

export interface FilmDrawerFilterOption {
  id: FilmDrawerFilterId;
  label: string;
}

/**
 * Ordered category filter chips shown in `FilmSelectorDrawer`:
 * All, Negative, Cinema, Slide, Instant, B&W, and Experimental.
 */
export const FILM_DRAWER_FILTERS: readonly FilmDrawerFilterOption[] = [
  { id: 'all', label: 'ALL' },
  { id: 'color-negative', label: 'NEGATIVE' },
  { id: 'cinema', label: 'CINEMA' },
  { id: 'slide', label: 'SLIDE' },
  { id: 'instant', label: 'INSTANT' },
  { id: 'bw', label: 'B&W' },
  { id: 'experimental', label: 'EXP' },
];

/** Pure filter helper for the film selector drawer. */
export function filterFilmProfiles(
  profiles: readonly FilmProfile[],
  filter: FilmDrawerFilterId,
): readonly FilmProfile[] {
  if (filter === 'all') {
    return profiles;
  }
  return profiles.filter((profile) => profile.category === filter);
}
