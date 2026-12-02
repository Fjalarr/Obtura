import type { FilmProfile } from '@/constants/filmProfiles';

import type { NativeFilmRecipe } from '../../modules/camera-native/src/CameraNative.types';

/**
 * Converts a catalog `FilmProfile` into the flat, numeric/boolean `NativeFilmRecipe`
 * payload consumed by `FilmRecipeRecord` -> `FilmRecipe` in Swift (`FilmRenderer.swift`).
 *
 * Pure utility using `import type` only so unit tests never load `expo-modules-core`.
 */
export function buildNativeFilmRecipe(profile: FilmProfile): NativeFilmRecipe {
  const lutId =
    typeof profile.lut?.source === 'string' ? profile.lut.source : profile.id;

  return {
    lutId,
    lutIntensity: profile.lut?.intensity ?? 1.0,
    grainAmount: profile.grain?.amount ?? 0.0,
    grainSize: profile.grain?.size ?? 0.35,
    grainMonochrome: profile.grain?.monochrome ?? false,
    grainLuminanceWeighted: profile.grain?.luminanceWeighted ?? true,
    grainChroma: profile.grain?.chroma ?? 0.0,
    halationAmount: profile.halation?.amount ?? 0.0,
    halationThreshold: profile.halation?.threshold ?? 0.82,
    halationRadius: profile.halation?.radius ?? 0.35,
    halationWarmth: profile.halation?.warmth ?? 0.5,
    bloomAmount: profile.bloom?.amount ?? 0.0,
    bloomThreshold: profile.bloom?.threshold ?? 0.82,
    bloomRadius: profile.bloom?.radius ?? 0.35,
    preLutExposure: Math.min(Math.max(profile.exposureOffsetEv ?? 0.0, -2.0), 2.0),
    exposure: profile.tone?.exposure ?? 0.0,
    contrast: profile.tone?.contrast ?? 1.0,
    saturation: profile.tone?.saturation ?? 1.0,
    temperatureShift: profile.tone?.temperatureShift ?? 0.0,
    fade: profile.tone?.fade ?? 0.0,
    vignette: profile.tone?.vignette ?? 0.0,
  };
}
