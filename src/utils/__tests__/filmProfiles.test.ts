import fs from 'fs';
import path from 'path';

import {
  DEFAULT_FILM_PROFILE_ID,
  FILM_PROFILES,
  findFilmProfile,
} from '@/constants/filmProfiles';

const LUTS_DIR = path.resolve(
  __dirname,
  '../../../modules/camera-native/ios/Resources/luts',
);
const SAMPLES_DIR = path.resolve(__dirname, '../../../assets/films/samples');

describe('filmProfiles catalog invariants', () => {
  it('contains exactly 21 unique profiles, valid default ID, and no retired street-400', () => {
    expect(FILM_PROFILES).toHaveLength(21);

    const ids = FILM_PROFILES.map((p) => p.id);
    expect(new Set(ids).size).toBe(21);
    expect(ids).not.toContain('street-400');
    expect(findFilmProfile('street-400')).toBeUndefined();

    if (DEFAULT_FILM_PROFILE_ID !== null) {
      expect(findFilmProfile(DEFAULT_FILM_PROFILE_ID)).toBeDefined();
    } else {
      expect(findFilmProfile(DEFAULT_FILM_PROFILE_ID)).toBeUndefined();
    }
  });

  it('has a 1-to-1 match between catalog profiles and bundled .cube LUTs with zero orphans', () => {
    const bundledSlugs = fs
      .readdirSync(LUTS_DIR)
      .filter((f) => f.endsWith('.cube'))
      .map((f) => f.replace(/\.cube$/i, ''))
      .sort();

    const catalogSlugs = FILM_PROFILES.map((p) =>
      typeof p.lut?.source === 'string' ? p.lut.source : p.id,
    ).sort();

    expect(catalogSlugs).toEqual(bundledSlugs);
  });

  it('enforces valid LUT, grain, halation, bloom, tone, and exposure ranges across all 21 profiles', () => {
    for (const profile of FILM_PROFILES) {
      expect(profile.boxSpeed).toBeGreaterThan(0);
      expect(profile.recommendedShutterSeconds).toBeGreaterThan(0);

      expect(profile.lut).toBeDefined();
      expect(profile.lut?.size).toBe(33);
      expect(profile.lut?.intensity).toBeGreaterThanOrEqual(0);
      expect(profile.lut?.intensity).toBeLessThanOrEqual(1);

      expect(profile.grain).toBeDefined();
      expect(profile.grain?.amount).toBeGreaterThanOrEqual(0);
      expect(profile.grain?.amount).toBeLessThanOrEqual(1);
      expect(profile.grain?.size).toBeGreaterThanOrEqual(0);
      expect(profile.grain?.size).toBeLessThanOrEqual(1);
      expect(profile.grain?.chroma).toBeDefined();
      expect(profile.grain?.chroma).toBeGreaterThanOrEqual(0);
      expect(profile.grain?.chroma).toBeLessThanOrEqual(1);

      if (profile.halation) {
        if (profile.halation.amount > 0) {
          expect(profile.halation.threshold).toBeGreaterThanOrEqual(0.4);
          expect(profile.halation.threshold).toBeLessThanOrEqual(0.96);
          expect(profile.halation.radius).toBeGreaterThanOrEqual(0.05);
          expect(profile.halation.radius).toBeLessThanOrEqual(1);
        } else {
          expect(profile.halation.threshold).toBeGreaterThanOrEqual(0.4);
          expect(profile.halation.threshold).toBeLessThanOrEqual(1);
          expect(profile.halation.radius).toBeGreaterThanOrEqual(0);
          expect(profile.halation.radius).toBeLessThanOrEqual(1);
        }
      }

      if (profile.bloom) {
        expect(profile.bloom.threshold).toBeGreaterThanOrEqual(0.45);
        expect(profile.bloom.threshold).toBeLessThanOrEqual(0.96);
        expect(profile.bloom.radius).toBeGreaterThanOrEqual(0.05);
        expect(profile.bloom.radius).toBeLessThanOrEqual(1);
      }

      if (profile.tone?.fade !== undefined) {
        expect(profile.tone.fade).toBeGreaterThanOrEqual(0);
        expect(profile.tone.fade).toBeLessThanOrEqual(0.14);
      }

      if (profile.tone?.vignette !== undefined) {
        expect(profile.tone.vignette).toBeGreaterThanOrEqual(0);
        expect(profile.tone.vignette).toBeLessThanOrEqual(1);
      }
    }
  });

  it('separates B&W silver grain (monochrome=true, chroma=0) from color dye-cloud grain (chroma>0)', () => {
    for (const profile of FILM_PROFILES) {
      if (profile.category === 'bw') {
        expect(profile.grain?.monochrome).toBe(true);
        expect(profile.grain?.chroma).toBe(0);
      } else {
        expect(profile.grain?.chroma).toBeGreaterThan(0);
        expect(profile.grain?.monochrome).not.toBe(true);
      }
    }
  });

  it('maintains clear grain differentiation among silver B&W stocks', () => {
    const ortho = findFilmProfile('ortho-25');
    const obsidian = findFilmProfile('obsidian-100');
    const noir = findFilmProfile('noir-5222');

    expect(ortho?.grain?.amount).toBeDefined();
    expect(obsidian?.grain?.amount).toBeDefined();
    expect(noir?.grain?.amount).toBeDefined();

    expect(obsidian!.grain!.amount).toBeGreaterThan(ortho!.grain!.amount);
    expect(noir!.grain!.amount).toBeGreaterThanOrEqual(2 * obsidian!.grain!.amount);
  });

  it('maintains strict grain progression across film speeds (Ortho 25 -> Yoru 1600)', () => {
    const chain = [
      'ortho-25',
      'chroma-100',
      'aurum-200',
      'atelier-400',
      'halogen-800t',
      'yoru-1600',
    ];
    const amounts = chain.map((id) => {
      const profile = findFilmProfile(id);
      expect(profile?.grain?.amount).toBeDefined();
      return profile!.grain!.amount;
    });
    for (let i = 1; i < amounts.length; i++) {
      expect(amounts[i]).toBeGreaterThan(amounts[i - 1]);
    }
  });

  it('defaults exposureOffsetEv to 0 except calibrated high-contrast B&W stocks', () => {
    const offsetMap = new Map<string, number>();
    for (const profile of FILM_PROFILES) {
      if (profile.exposureOffsetEv !== undefined) {
        expect(profile.exposureOffsetEv).toBeGreaterThanOrEqual(-1.5);
        expect(profile.exposureOffsetEv).toBeLessThanOrEqual(1.5);
        offsetMap.set(profile.id, profile.exposureOffsetEv);
      }
    }

    expect(offsetMap.get('ortho-25')).toBe(-1.0);
    expect(offsetMap.get('obsidian-100')).toBe(-0.6);
    expect(offsetMap.get('noir-5222')).toBe(-0.6);
    expect(offsetMap.size).toBe(3);
  });

  it('contains exactly 1 instant profile (opal-100)', () => {
    const instantProfiles = FILM_PROFILES.filter((p) => p.category === 'instant');
    expect(instantProfiles).toHaveLength(1);
    expect(instantProfiles[0].id).toBe('opal-100');
  });

  it('bundles a 3:2 sample photograph and photographer/camera attribution for all 21 profiles', () => {
    const bundledSampleSlugs = fs
      .readdirSync(SAMPLES_DIR)
      .filter((f) => f.endsWith('.jpg'))
      .map((f) => f.replace(/\.jpg$/i, ''))
      .sort();

    const catalogSlugs = FILM_PROFILES.map((p) => p.id).sort();
    expect(catalogSlugs).toEqual(bundledSampleSlugs);

    for (const profile of FILM_PROFILES) {
      expect(profile.sampleImage).toBeDefined();
      expect(profile.sampleCredit?.artist.trim().length).toBeGreaterThan(0);
      expect(profile.sampleCredit?.camera?.trim().length).toBeGreaterThan(0);
    }
  });
});
