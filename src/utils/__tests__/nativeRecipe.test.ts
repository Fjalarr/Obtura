import fs from 'fs';
import path from 'path';

import { FILM_PROFILES } from '@/constants/filmProfiles';
import { buildNativeFilmRecipe } from '@/utils/buildNativeFilmRecipe';

const CAMERA_NATIVE_MODULE_SWIFT = path.resolve(
  __dirname,
  '../../../modules/camera-native/ios/CameraNativeModule.swift',
);
const FILM_RENDERER_SWIFT = path.resolve(
  __dirname,
  '../../../modules/camera-native/ios/FilmRenderer.swift',
);

const EXPECTED_RECIPE_KEYS = [
  'bloomAmount',
  'bloomRadius',
  'bloomThreshold',
  'contrast',
  'exposure',
  'fade',
  'grainAmount',
  'grainChroma',
  'grainLuminanceWeighted',
  'grainMonochrome',
  'grainSize',
  'halationAmount',
  'halationRadius',
  'halationThreshold',
  'halationWarmth',
  'lutId',
  'lutIntensity',
  'preLutExposure',
  'saturation',
  'temperatureShift',
  'vignette',
] as const;

describe('buildNativeFilmRecipe & TS <-> Swift contract', () => {
  it('returns the exact explicit key set with finite numbers, booleans, and non-empty lutId for all 21 profiles', () => {
    for (const profile of FILM_PROFILES) {
      const recipe = buildNativeFilmRecipe(profile);
      const keys = Object.keys(recipe).sort();
      expect(keys).toEqual([...EXPECTED_RECIPE_KEYS]);

      for (const [key, value] of Object.entries(recipe)) {
        expect(value).toBeDefined();
        if (key === 'lutId') {
          expect(typeof value).toBe('string');
          expect((value as string).length).toBeGreaterThan(0);
        } else if (typeof value === 'boolean') {
          expect(['grainMonochrome', 'grainLuminanceWeighted']).toContain(key);
        } else {
          expect(typeof value).toBe('number');
          expect(Number.isFinite(value as number)).toBe(true);
        }
      }
    }
  });

  it('matches every recipe key against FilmRecipeRecord in CameraNativeModule.swift', () => {
    const swiftSource = fs.readFileSync(CAMERA_NATIVE_MODULE_SWIFT, 'utf8');
    const recordMatch = /struct FilmRecipeRecord:\s*Record\s*\{([\s\S]*?)func toFilmRecipe/.exec(
      swiftSource,
    );
    expect(recordMatch).not.toBeNull();
    const recordBody = recordMatch![1];

    for (const key of EXPECTED_RECIPE_KEYS) {
      expect(recordBody).toMatch(new RegExp(`\\bvar\\s+${key}\\s*:`));
    }
  });

  it('matches every recipe key against struct FilmRecipe and grain usage in FilmRenderer.swift', () => {
    const swiftSource = fs.readFileSync(FILM_RENDERER_SWIFT, 'utf8');
    const structMatch = /struct FilmRecipe(?:\s*:\s*[^{]+)?\s*\{([\s\S]*?)\n\}/.exec(
      swiftSource,
    );
    expect(structMatch).not.toBeNull();
    const structBody = structMatch![1];

    for (const key of EXPECTED_RECIPE_KEYS) {
      expect(structBody).toMatch(new RegExp(`\\blet\\s+${key}\\s*:`));
    }

    // Verify apply(...) forwards both grainLuminanceWeighted and grainChroma into applyFilmGrain
    expect(swiftSource).toMatch(/applyFilmGrain\([\s\S]*?recipe\.grainLuminanceWeighted/);
    expect(swiftSource).toMatch(/applyFilmGrain\([\s\S]*?recipe\.grainChroma/);
  });
});
