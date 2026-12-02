import { FILM_PROFILES } from '@/constants/filmProfiles';
import {
  FILM_DRAWER_FILTERS,
  filterFilmProfiles,
} from '@/utils/filmFilter';

describe('filmFilter', () => {
  it('returns all 21 profiles when filter is "all"', () => {
    expect(filterFilmProfiles(FILM_PROFILES, 'all')).toHaveLength(21);
  });

  it('partitions all 21 profiles cleanly across the category filter tabs with zero uncategorized stocks', () => {
    const categoryFilters = FILM_DRAWER_FILTERS.filter((f) => f.id !== 'all');
    const seenIds = new Set<string>();

    for (const option of categoryFilters) {
      const subset = filterFilmProfiles(FILM_PROFILES, option.id);
      expect(subset.length).toBeGreaterThan(0);
      for (const profile of subset) {
        expect(profile.category).toBe(option.id);
        seenIds.add(profile.id);
      }
    }

    expect(seenIds.size).toBe(FILM_PROFILES.length);
  });

  it('filters each named group accurately (Negative, Cinema, Slide, Instant, B&W, Exp)', () => {
    expect(filterFilmProfiles(FILM_PROFILES, 'color-negative')).toHaveLength(8);
    expect(filterFilmProfiles(FILM_PROFILES, 'cinema')).toHaveLength(4);
    expect(filterFilmProfiles(FILM_PROFILES, 'slide')).toHaveLength(3);
    expect(filterFilmProfiles(FILM_PROFILES, 'instant')).toHaveLength(1);
    expect(filterFilmProfiles(FILM_PROFILES, 'bw')).toHaveLength(4);
    expect(filterFilmProfiles(FILM_PROFILES, 'experimental')).toHaveLength(1);
  });
});
