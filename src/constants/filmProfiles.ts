import type { ImageSourcePropType } from 'react-native';

/**
 * Film profiles catalog for Obtura.
 *
 * Defines each film stock's metadata (name, category, brand family, release
 * year, characteristics, best use cases, illustrated canister/reel icon,
 * optional sample photo) and its post-capture rendering recipe (33-point 3D
 * LUT, grain, halation, bloom, and fine tone).
 *
 * Architectural rule: Film emulation runs strictly post-capture (never as a
 * live filter pass on `AVCaptureVideoPreviewLayer`). RAW MANUAL always saves an
 * untouched pure Bayer DNG.
 */

export type FilmCategory =
  | 'color-negative'
  | 'cinema'
  | 'slide'
  | 'bw'
  | 'instant'
  | 'experimental';

export type FilmBrandFamily =
  | 'kodak'
  | 'fujifilm'
  | 'ilford'
  | 'cinestill'
  | 'lomography'
  | 'rollei';

/** Reference to a 3D LUT asset bundled inside `CameraNativeLUTs.bundle`. */
export interface FilmLutReference {
  /** Bundled LUT slug/filename (without extension, e.g. `"aurum-200"`). */
  source: number | string;
  /** Edge size of the LUT cube (33 for iOS Core Image compatibility). */
  size: number;
  /** Blend between the original (0) and the fully graded image (1). */
  intensity: number;
}

/** Organic film grain recipe applied last in the post-capture pipeline. */
export interface FilmGrainSettings {
  /** 0 = none, 1 = heavy. */
  amount: number;
  /** Relative grain clump size, 0..1. */
  size: number;
  /** Stronger grain in shadows/midtones than in blown highlights. */
  luminanceWeighted: boolean;
  /** True for monochrome silver-halide stocks; false for subtle chroma grain. */
  monochrome?: boolean;
  /** Dye-cloud chromatic grain strength (0.0 = pure silver B&W, up to 1.0). */
  chroma?: number;
}

/** Red-orange light scatter around high-contrast highlights. */
export interface FilmHalationSettings {
  /** 0 = off, 1 = strong (e.g. remjet-removed tungsten cinema stock). */
  amount: number;
  /** Luminance threshold (0..1) where halation begins. */
  threshold: number;
  /** Relative spread radius (0..1). */
  radius: number;
  /** Warmth tilt (0 = deep crimson, 1 = warm orange-amber). */
  warmth?: number;
}

/** Soft highlight diffusion preserving the original light color. */
export interface FilmBloomSettings {
  /** 0 = off, 1 = dreamy haze. */
  amount: number;
  /** Luminance threshold (0..1) for highlight bloom. */
  threshold: number;
  /** Relative blur radius (0..1). */
  radius: number;
}

/** Fine tone adjustments layered cleanly after the 3D LUT. All fields optional. */
export interface FilmToneAdjustments {
  exposure?: number;
  contrast?: number;
  saturation?: number;
  /** Kelvin delta relative to neutral (e.g. +380 for warm party tungsten). */
  temperatureShift?: number;
  tintShift?: number;
  /** Subtle black-point lift (0..0.15). */
  fade?: number;
  /** Subtle optical vignette (0..1). */
  vignette?: number;
}

/** Attribution metadata for the bundled sample photograph shown in FilmInfoModal. */
export interface FilmSampleCredit {
  /** Photographer or artist name credited for the sample photograph. */
  artist: string;
  /** Analog camera body used to shoot the sample photograph, if known. */
  camera?: string;
}

/** Complete catalog entry for an Obtura film stock. */
export interface FilmProfile {
  /** Stable slug identifier matching `<id>.cube` in `CameraNativeLUTs.bundle`. */
  id: string;
  /** Original Obtura stock name shown in the UI. */
  name: string;
  /** Compact uppercase label shown on the bottom-right camera button. */
  shortLabel: string;
  /** Photographic family used for filtering and drawer organization. */
  category: FilmCategory;
  /** Visual brand family (used to group canister illustrations). */
  brandFamily: FilmBrandFamily;
  /** Nominal box ISO printed on the canister. */
  boxSpeed: number;
  /**
   * Optional pre-LUT RAW exposure offset in EV (default `0`).
   * Applied before the 3D LUT (via `CIRAWFilter.exposure`) so high-contrast B&W
   * print curves retain bright-scene highlight detail without modifying any `.cube` LUT.
   */
  exposureOffsetEv?: number;
  /** Recommended shutter speed (in seconds) paired with boxSpeed in FILM REC mode. */
  recommendedShutterSeconds: number;
  /** Reference stock that inspired the color look. */
  inspiredBy: string;
  /** Year the inspiring film stock was originally introduced. */
  yearIntroduced: number;
  /** Short 1–2 line summary shown on the drawer card. */
  description: string;
  /** Full editorial description shown in the long-press info sheet. */
  detailDescription: string;
  /** Ideal lighting and subject scenarios for this stock. */
  bestFor: readonly string[];
  /** Accent hex color matching the stock's visual identity on dark UI. */
  accentColor: string;
  /** Bundled canister/reel illustration (`require(...)`). */
  iconAsset?: ImageSourcePropType;
  /** Optional bundled sample photograph (`require(...)`). */
  sampleImage?: ImageSourcePropType;
  /** Optional photographer & camera attribution for `sampleImage`. */
  sampleCredit?: FilmSampleCredit;
  lut?: FilmLutReference;
  grain?: FilmGrainSettings;
  halation?: FilmHalationSettings;
  bloom?: FilmBloomSettings;
  tone?: FilmToneAdjustments;
}

const FILM_ICONS = {
  kodak: require('../../assets/films/icons/kodak.png') as ImageSourcePropType,
  kodakCinema:
    require('../../assets/films/icons/kodak-cinema.png') as ImageSourcePropType,
  fujicolor:
    require('../../assets/films/icons/fujicolor.png') as ImageSourcePropType,
  fujichrome:
    require('../../assets/films/icons/fujichrome.png') as ImageSourcePropType,
  fujifilm:
    require('../../assets/films/icons/fujifilm.png') as ImageSourcePropType,
  fujifilmCinema:
    require('../../assets/films/icons/fujifilm-cinema.png') as ImageSourcePropType,
  ilford: require('../../assets/films/icons/ilford.png') as ImageSourcePropType,
  cinestill:
    require('../../assets/films/icons/cinestill.png') as ImageSourcePropType,
  lomochrome:
    require('../../assets/films/icons/lomochrome.png') as ImageSourcePropType,
  rollei: require('../../assets/films/icons/rollei.png') as ImageSourcePropType,
} as const;

const FILM_SAMPLES = {
  'aurum-200':
    require('../../assets/films/samples/aurum-200.jpg') as ImageSourcePropType,
  'atelier-160':
    require('../../assets/films/samples/atelier-160.jpg') as ImageSourcePropType,
  'atelier-400':
    require('../../assets/films/samples/atelier-400.jpg') as ImageSourcePropType,
  'amber-800':
    require('../../assets/films/samples/amber-800.jpg') as ImageSourcePropType,
  'chroma-100':
    require('../../assets/films/samples/chroma-100.jpg') as ImageSourcePropType,
  'solstice-400':
    require('../../assets/films/samples/solstice-400.jpg') as ImageSourcePropType,
  'cinema-250d':
    require('../../assets/films/samples/cinema-250d.jpg') as ImageSourcePropType,
  'ember-500t':
    require('../../assets/films/samples/ember-500t.jpg') as ImageSourcePropType,
  'archive-64':
    require('../../assets/films/samples/archive-64.jpg') as ImageSourcePropType,
  'noir-5222':
    require('../../assets/films/samples/noir-5222.jpg') as ImageSourcePropType,
  'verdant-400':
    require('../../assets/films/samples/verdant-400.jpg') as ImageSourcePropType,
  'yoru-1600':
    require('../../assets/films/samples/yoru-1600.jpg') as ImageSourcePropType,
  'eterna-500':
    require('../../assets/films/samples/eterna-500.jpg') as ImageSourcePropType,
  'velvet-50':
    require('../../assets/films/samples/velvet-50.jpg') as ImageSourcePropType,
  'lumen-100f':
    require('../../assets/films/samples/lumen-100f.jpg') as ImageSourcePropType,
  'obsidian-100':
    require('../../assets/films/samples/obsidian-100.jpg') as ImageSourcePropType,
  'opal-100':
    require('../../assets/films/samples/opal-100.jpg') as ImageSourcePropType,
  'velour-400':
    require('../../assets/films/samples/velour-400.jpg') as ImageSourcePropType,
  'halogen-800t':
    require('../../assets/films/samples/halogen-800t.jpg') as ImageSourcePropType,
  'metropolis-200':
    require('../../assets/films/samples/metropolis-200.jpg') as ImageSourcePropType,
  'ortho-25':
    require('../../assets/films/samples/ortho-25.jpg') as ImageSourcePropType,
} as const;

export const FILM_CATEGORY_LABELS: Readonly<Record<FilmCategory, string>> = {
  'color-negative': 'COLOR NEG',
  cinema: 'CINEMA',
  slide: 'SLIDE',
  bw: 'B&W',
  instant: 'INSTANT',
  experimental: 'EXPERIMENTAL',
};

export const FILM_PROFILES: readonly FilmProfile[] = [
  // ── Kodak Family (10) ───────────────────────────────────────────────────────
  {
    id: 'aurum-200',
    name: 'Aurum 200',
    shortLabel: 'AURUM',
    category: 'color-negative',
    brandFamily: 'kodak',
    boxSpeed: 200,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Kodak Gold 200',
    yearIntroduced: 1988,
    description:
      'Inspired by Kodak Gold 200. Warm sunlit nostalgia with golden highlights.',
    detailDescription:
      'Inspired by Kodak Gold 200, introduced in 1988. Known for its warm amber highlights, nostalgic golden cast, forgiving exposure latitude, and lively everyday contrast. Commonly used for golden hour strolls, sunny vacations, and candid warm memories.',
    bestFor: ['Golden hour', 'Travel & vacations', 'Warm daylight', 'Everyday memories'],
    accentColor: '#E8B03C',
    iconAsset: FILM_ICONS.kodak,
    sampleImage: FILM_SAMPLES['aurum-200'],
    sampleCredit: { artist: 'kzaytseva', camera: 'Contax T2' },
    lut: { source: 'aurum-200', size: 33, intensity: 1.0 },
    grain: { amount: 0.24, size: 0.34, luminanceWeighted: true, monochrome: false, chroma: 0.22 },
    halation: { amount: 0.14, threshold: 0.84, radius: 0.3, warmth: 0.65 },
    bloom: { amount: 0.14, threshold: 0.82, radius: 0.35 },
    tone: { vignette: 0.14 },
  },
  {
    id: 'atelier-160',
    name: 'Atelier 160',
    shortLabel: 'ATEL 160',
    category: 'color-negative',
    brandFamily: 'kodak',
    boxSpeed: 160,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Kodak Portra 160',
    yearIntroduced: 1998,
    description:
      'Inspired by Kodak Portra 160. Ultra-fine grain and delicate pastel skin tones.',
    detailDescription:
      'Inspired by Kodak Portra 160, originally introduced in 1998. Features ultra-fine grain, low restrained contrast, soft pastel hues, and remarkably smooth skin reproduction. Commonly used for daylight portraits, studio fashion, soft overcast scenes, and serene minimalism.',
    bestFor: ['Daylight portraits', 'Soft overcast light', 'Editorial fashion', 'Minimal architecture'],
    accentColor: '#E5B88B',
    iconAsset: FILM_ICONS.kodak,
    sampleImage: FILM_SAMPLES['atelier-160'],
    sampleCredit: { artist: 'buenobruno', camera: 'Yashica Electro 35 GSN' },
    lut: { source: 'atelier-160', size: 33, intensity: 1.0 },
    grain: { amount: 0.14, size: 0.24, luminanceWeighted: true, monochrome: false, chroma: 0.16 },
    halation: { amount: 0.08, threshold: 0.88, radius: 0.25, warmth: 0.5 },
    bloom: { amount: 0.12, threshold: 0.84, radius: 0.32 },
    tone: { vignette: 0.1 },
  },
  {
    id: 'atelier-400',
    name: 'Atelier 400',
    shortLabel: 'ATEL 400',
    category: 'color-negative',
    brandFamily: 'kodak',
    boxSpeed: 400,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Kodak Portra 400',
    yearIntroduced: 1998,
    description:
      'Inspired by Kodak Portra 400. Natural skin tones and gentle highlight roll-off.',
    detailDescription:
      'Inspired by Kodak Portra 400, originally introduced in 1998. Celebrated for natural skin tones, massive highlight latitude, balanced pastel saturation, and refined medium grain. Commonly used for portraits, weddings, lifestyle editorials, and versatile all-day shooting.',
    bestFor: ['Portraits', 'Weddings & lifestyle', 'Mixed daylight', 'All-around shooting'],
    accentColor: '#D99B66',
    iconAsset: FILM_ICONS.kodak,
    sampleImage: FILM_SAMPLES['atelier-400'],
    sampleCredit: { artist: 'gerald10', camera: 'Rollei 35' },
    lut: { source: 'atelier-400', size: 33, intensity: 1.0 },
    grain: { amount: 0.28, size: 0.38, luminanceWeighted: true, monochrome: false, chroma: 0.24 },
    halation: { amount: 0.12, threshold: 0.86, radius: 0.28, warmth: 0.55 },
    bloom: { amount: 0.14, threshold: 0.82, radius: 0.36 },
    tone: { vignette: 0.12 },
  },
  {
    id: 'amber-800',
    name: 'Amber 800',
    shortLabel: 'AMBER',
    category: 'color-negative',
    brandFamily: 'kodak',
    boxSpeed: 800,
    recommendedShutterSeconds: 1 / 60,
    inspiredBy: 'Kodak Portra 800',
    yearIntroduced: 1998,
    description:
      'Inspired by Kodak Portra 800. Golden-orange party glow and flattering flash skin.',
    detailDescription:
      'Inspired by Kodak Portra 800, introduced in 1998. Combines daylight color balance with high-speed warmth, punchier saturation, glowing orange indoor highlights, and organic night grain. Commonly used for parties, bars, direct-flash portraits, concerts, and dusk-to-night scenes.',
    bestFor: ['Night parties & bars', 'Direct flash portraits', 'Concerts & warm lamps', 'Dusk to night'],
    accentColor: '#F07D2E',
    iconAsset: FILM_ICONS.kodak,
    sampleImage: FILM_SAMPLES['amber-800'],
    sampleCredit: { artist: 'zhuoyan_kevin_liu', camera: 'Pentax LX' },
    lut: { source: 'amber-800', size: 33, intensity: 1.0 },
    grain: { amount: 0.42, size: 0.52, luminanceWeighted: true, monochrome: false, chroma: 0.34 },
    halation: { amount: 0.26, threshold: 0.78, radius: 0.42, warmth: 0.8 },
    bloom: { amount: 0.24, threshold: 0.76, radius: 0.45 },
    tone: { temperatureShift: 260, vignette: 0.18 },
  },
  {
    id: 'chroma-100',
    name: 'Chroma 100',
    shortLabel: 'CHROMA',
    category: 'color-negative',
    brandFamily: 'kodak',
    boxSpeed: 100,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Kodak Ektar 100',
    yearIntroduced: 2008,
    description:
      'Inspired by Kodak Ektar 100. Vivid reds, cobalt blues, and razor-fine grain.',
    detailDescription:
      'Inspired by Kodak Ektar 100, introduced in 2008. Distinguished by the finest grain structure in color negative film, bold punchy contrast, and rich saturated reds and blues. Commonly used for sunlit landscapes, bold architecture, coastal trips, and graphic color compositions.',
    bestFor: ['Landscapes', 'Architecture', 'Bright coastal sun', 'Vibrant color scenes'],
    accentColor: '#D94B3D',
    iconAsset: FILM_ICONS.kodak,
    sampleImage: FILM_SAMPLES['chroma-100'],
    sampleCredit: { artist: 'benjamin1910', camera: 'Canon EOS 300' },
    lut: { source: 'chroma-100', size: 33, intensity: 1.0 },
    grain: { amount: 0.12, size: 0.2, luminanceWeighted: true, monochrome: false, chroma: 0.14 },
    halation: { amount: 0.1, threshold: 0.86, radius: 0.25, warmth: 0.45 },
    bloom: { amount: 0.08, threshold: 0.86, radius: 0.25 },
    tone: { vignette: 0.12 },
  },
  {
    id: 'solstice-400',
    name: 'Solstice 400',
    shortLabel: 'SOLSTICE',
    category: 'color-negative',
    brandFamily: 'kodak',
    boxSpeed: 400,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Kodak Ultramax 400',
    yearIntroduced: 2007,
    description:
      'Inspired by Kodak Ultramax 400. Snappy consumer warmth and classic 35mm energy.',
    detailDescription:
      'Inspired by Kodak Ultramax 400, introduced in 2007. Delivers energetic warmth, punchy yellows and blues, snappy contrast, and authentic point-and-shoot grain character. Commonly used for street photography, candid travel, casual flash snapshots, and sunny afternoons.',
    bestFor: ['Street photography', 'Candid travel', 'Casual flash snapshots', 'Sunny afternoons'],
    accentColor: '#F2C12E',
    iconAsset: FILM_ICONS.kodak,
    sampleImage: FILM_SAMPLES['solstice-400'],
    sampleCredit: { artist: 'kzaytseva', camera: 'Contax T2' },
    lut: { source: 'solstice-400', size: 33, intensity: 1.0 },
    grain: { amount: 0.34, size: 0.44, luminanceWeighted: true, monochrome: false, chroma: 0.26 },
    halation: { amount: 0.15, threshold: 0.84, radius: 0.3, warmth: 0.6 },
    bloom: { amount: 0.14, threshold: 0.82, radius: 0.34 },
    tone: { vignette: 0.16 },
  },
  {
    id: 'cinema-250d',
    name: 'Cinema 250D',
    shortLabel: '250D',
    category: 'cinema',
    brandFamily: 'kodak',
    boxSpeed: 250,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Kodak Vision3 250D',
    yearIntroduced: 2009,
    description:
      'Inspired by Kodak Vision3 250D. Balanced Hollywood daylight cinema negative.',
    detailDescription:
      'Inspired by Kodak Vision3 250D, introduced in 2009. A staple daylight motion-picture negative with wide dynamic range, creamy highlight retention, and rich cinema color separation. Commonly used for outdoor storytelling, narrative street frames, and XPAN panoramas.',
    bestFor: ['Cinematic daylight', 'Outdoor storytelling', 'XPAN panoramas', 'Mixed sun & shade'],
    accentColor: '#D4A24C',
    iconAsset: FILM_ICONS.kodakCinema,
    sampleImage: FILM_SAMPLES['cinema-250d'],
    sampleCredit: { artist: 'rafaelbaptista', camera: 'Olympus XA' },
    lut: { source: 'cinema-250d', size: 33, intensity: 1.0 },
    grain: { amount: 0.24, size: 0.34, luminanceWeighted: true, monochrome: false, chroma: 0.22 },
    halation: { amount: 0.18, threshold: 0.82, radius: 0.36, warmth: 0.6 },
    bloom: { amount: 0.18, threshold: 0.8, radius: 0.4 },
    tone: { vignette: 0.16 },
  },
  {
    id: 'ember-500t',
    name: 'Ember 500T',
    shortLabel: '500T',
    category: 'cinema',
    brandFamily: 'kodak',
    boxSpeed: 500,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Kodak Vision3 500T',
    yearIntroduced: 2007,
    description:
      'Inspired by Kodak Vision3 500T. Warm orange-amber night cinema for parties.',
    detailDescription:
      'Inspired by Kodak Vision3 500T, introduced in 2007. Tuned here toward glowing warm orange-amber highlights, soft lifted cinema shadows, and expressive halation and bloom. Commonly used for night parties, tungsten bars, live music, and moody after-dark storytelling.',
    bestFor: ['Parties & nightlife', 'Warm tungsten interiors', 'Live music & bars', 'Moody low-light cinema'],
    accentColor: '#FF6B2B',
    iconAsset: FILM_ICONS.kodakCinema,
    sampleImage: FILM_SAMPLES['ember-500t'],
    sampleCredit: { artist: 'jpedro_rod', camera: 'Nikon FM2' },
    lut: { source: 'ember-500t', size: 33, intensity: 1.0 },
    grain: { amount: 0.38, size: 0.48, luminanceWeighted: true, monochrome: false, chroma: 0.3 },
    halation: { amount: 0.42, threshold: 0.74, radius: 0.52, warmth: 0.88 },
    bloom: { amount: 0.3, threshold: 0.74, radius: 0.5 },
    tone: { temperatureShift: 380, fade: 0.02, vignette: 0.2 },
  },
  {
    id: 'archive-64',
    name: 'Archive 64',
    shortLabel: 'ARCH 64',
    category: 'slide',
    brandFamily: 'kodak',
    boxSpeed: 64,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Kodak Kodachrome 64',
    yearIntroduced: 1974,
    description:
      'Inspired by Kodak Kodachrome 64. Archival slide look with rich crimson reds.',
    detailDescription:
      'Inspired by Kodak Kodachrome 64, introduced in 1974. One of photography’s most revered reversal stocks, defined by dense velvety blacks, unmistakable archival reds, crisp sharpness, and timeless magazine color. Commonly used for documentary reportage, sunlit streets, and classic travel essays.',
    bestFor: ['Documentary storytelling', 'Classic street color', 'Bright sun', 'Vintage editorial'],
    accentColor: '#C94435',
    iconAsset: FILM_ICONS.kodak,
    sampleImage: FILM_SAMPLES['archive-64'],
    sampleCredit: { artist: 'guth', camera: 'Minolta XD11' },
    lut: { source: 'archive-64', size: 33, intensity: 1.0 },
    grain: { amount: 0.15, size: 0.22, luminanceWeighted: true, monochrome: false, chroma: 0.14 },
    halation: { amount: 0.08, threshold: 0.88, radius: 0.24, warmth: 0.5 },
    bloom: { amount: 0.1, threshold: 0.86, radius: 0.28 },
    tone: { vignette: 0.18 },
  },
  {
    id: 'noir-5222',
    name: 'Noir 5222',
    shortLabel: '5222',
    category: 'bw',
    brandFamily: 'kodak',
    boxSpeed: 250,
    exposureOffsetEv: -0.6,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Kodak Eastman Double-X 5222',
    yearIntroduced: 1959,
    description:
      'Inspired by Kodak Eastman Double-X 5222. Classic dramatic cinema B&W.',
    detailDescription:
      'Inspired by Kodak Eastman Double-X 5222, introduced in 1959. The legendary monochrome motion-picture stock behind decades of cinema classics, prized for dramatic tonal contrast and luminous silver highlights. Commonly used for moody night streets, hard shadows, and expressive cinema portraits.',
    bestFor: ['Cinematic B&W', 'Hard shadows', 'Night street', 'Dramatic portraiture'],
    accentColor: '#B5B8BD',
    iconAsset: FILM_ICONS.kodakCinema,
    sampleImage: FILM_SAMPLES['noir-5222'],
    sampleCredit: { artist: 'aciano', camera: 'Nikon F2' },
    lut: { source: 'noir-5222', size: 33, intensity: 1.0 },
    grain: { amount: 0.36, size: 0.44, luminanceWeighted: true, monochrome: true, chroma: 0.0 },
    halation: { amount: 0.0, threshold: 1.0, radius: 0.0 },
    bloom: { amount: 0.16, threshold: 0.8, radius: 0.38 },
    tone: { vignette: 0.2 },
  },

  // ── Fujifilm Family (6) ─────────────────────────────────────────────────────
  {
    id: 'verdant-400',
    name: 'Verdant 400',
    shortLabel: 'VERDANT',
    category: 'color-negative',
    brandFamily: 'fujifilm',
    boxSpeed: 400,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Fujicolor Pro 400H',
    yearIntroduced: 2004,
    description:
      'Inspired by Fujicolor Pro 400H. Airy cyan-green shadows and pastel light.',
    detailDescription:
      'Inspired by Fujicolor Pro 400H, introduced in 2004. Famous for its fourth color-sensitive layer producing airy cyan-green shadows, clean whites, and delicate cool pastels. Commonly used for overcast portraits, botanicals, coastal mist, and calm minimalist interiors.',
    bestFor: ['Overcast portraits', 'Botanicals & nature', 'Coastal mist', 'Minimalist interiors'],
    accentColor: '#3BA37A',
    iconAsset: FILM_ICONS.fujicolor,
    sampleImage: FILM_SAMPLES['verdant-400'],
    sampleCredit: { artist: 'film_yna', camera: 'Kodak KB10' },
    lut: { source: 'verdant-400', size: 33, intensity: 1.0 },
    grain: { amount: 0.24, size: 0.34, luminanceWeighted: true, monochrome: false, chroma: 0.24 },
    halation: { amount: 0.1, threshold: 0.86, radius: 0.28, warmth: 0.45 },
    bloom: { amount: 0.16, threshold: 0.82, radius: 0.36 },
    tone: { vignette: 0.12 },
  },
  {
    id: 'yoru-1600',
    name: 'Yoru 1600',
    shortLabel: 'YORU',
    category: 'color-negative',
    brandFamily: 'fujifilm',
    boxSpeed: 1600,
    recommendedShutterSeconds: 1 / 60,
    inspiredBy: 'Fujicolor Natura 1600',
    yearIntroduced: 2005,
    description:
      'Inspired by Fujicolor Natura 1600. Cult Japanese low-light stock with rich grain.',
    detailDescription:
      'Inspired by Fujicolor Natura 1600, introduced in 2005 for Japan’s domestic market. Built to shoot without flash in dim ambient light, producing soft dreamy shadows and unmistakable high-speed grain. Commonly used for intimate cafés, quiet night walks, and dim indoor candids.',
    bestFor: ['No-flash interiors', 'Night walks', 'Cafés & dim rooms', 'Atmospheric candid shots'],
    accentColor: '#5B9E8A',
    iconAsset: FILM_ICONS.fujicolor,
    sampleImage: FILM_SAMPLES['yoru-1600'],
    sampleCredit: { artist: 'milaguerreiro', camera: 'Pentax ME Super' },
    lut: { source: 'yoru-1600', size: 33, intensity: 1.0 },
    grain: { amount: 0.54, size: 0.62, luminanceWeighted: true, monochrome: false, chroma: 0.42 },
    halation: { amount: 0.2, threshold: 0.8, radius: 0.38, warmth: 0.55 },
    bloom: { amount: 0.22, threshold: 0.78, radius: 0.44 },
    tone: { fade: 0.02, vignette: 0.18 },
  },
  {
    id: 'eterna-500',
    name: 'Eterna 500',
    shortLabel: 'ETERNA',
    category: 'cinema',
    brandFamily: 'fujifilm',
    boxSpeed: 500,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Fuji Eterna Vivid 500',
    yearIntroduced: 2009,
    description:
      'Inspired by Fuji Eterna Vivid 500. Lush greens and cinematic Japanese depth.',
    detailDescription:
      'Inspired by Fuji Eterna Vivid 500, introduced in 2009. A celebrated Japanese motion-picture negative pairing rich emerald greens and deep shadow gradation with restrained, silky highlights. Commonly used for rainy urban streets, lush foliage, and widescreen cinema framing.',
    bestFor: ['Rainy cities', 'Forests & foliage', 'Narrative street frames', 'Cinematic 16:9 / XPAN'],
    accentColor: '#2E8B63',
    iconAsset: FILM_ICONS.fujifilmCinema,
    sampleImage: FILM_SAMPLES['eterna-500'],
    sampleCredit: { artist: 'modern_nmt', camera: 'Pentax Espio 835' },
    lut: { source: 'eterna-500', size: 33, intensity: 1.0 },
    grain: { amount: 0.32, size: 0.42, luminanceWeighted: true, monochrome: false, chroma: 0.32 },
    halation: { amount: 0.16, threshold: 0.82, radius: 0.34, warmth: 0.55 },
    bloom: { amount: 0.18, threshold: 0.8, radius: 0.4 },
    tone: { vignette: 0.16 },
  },
  {
    id: 'velvet-50',
    name: 'Velvet 50',
    shortLabel: 'VELVET',
    category: 'slide',
    brandFamily: 'fujifilm',
    boxSpeed: 50,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Fujichrome Velvia 50',
    yearIntroduced: 1990,
    description:
      'Inspired by Fujichrome Velvia 50. Ultra-saturated slide film for bold color.',
    detailDescription:
      'Inspired by Fujichrome Velvia 50, introduced in 1990. A legendary reversal slide film famed for hyper-vivid emerald greens, glowing sunset magentas, crisp contrast, and microscopic grain. Commonly used for dramatic landscapes, sunsets, botanicals, and bold fine-art color.',
    bestFor: ['Landscapes', 'Sunsets & twilight', 'Lush greenery', 'Bold fine-art color'],
    accentColor: '#24A16B',
    iconAsset: FILM_ICONS.fujichrome,
    sampleImage: FILM_SAMPLES['velvet-50'],
    sampleCredit: { artist: 'djmusician', camera: 'Olympus XA' },
    lut: { source: 'velvet-50', size: 33, intensity: 1.0 },
    grain: { amount: 0.1, size: 0.18, luminanceWeighted: true, monochrome: false, chroma: 0.1 },
    halation: { amount: 0.08, threshold: 0.88, radius: 0.22, warmth: 0.4 },
    bloom: { amount: 0.1, threshold: 0.86, radius: 0.26 },
    tone: { vignette: 0.14 },
  },
  {
    id: 'lumen-100f',
    name: 'Lumen 100F',
    shortLabel: 'LUMEN',
    category: 'slide',
    brandFamily: 'fujifilm',
    boxSpeed: 100,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Fujichrome Provia 100F',
    yearIntroduced: 1999,
    description:
      'Inspired by Fujichrome Provia 100F. Crisp, true-to-life daylight slide.',
    detailDescription:
      'Inspired by Fujichrome Provia 100F, introduced in 1999. The gold standard of neutral daylight slide film, delivering accurate refined colors, crisp micro-detail, and clean shadow depth. Commonly used for architecture, bright travel photography, design objects, and clean natural scenes.',
    bestFor: ['Architecture', 'Clean daylight travel', 'Product & design', 'True-color landscapes'],
    accentColor: '#4BA3C7',
    iconAsset: FILM_ICONS.fujichrome,
    sampleImage: FILM_SAMPLES['lumen-100f'],
    sampleCredit: { artist: 'francislee', camera: 'Rollei 35S' },
    lut: { source: 'lumen-100f', size: 33, intensity: 1.0 },
    grain: { amount: 0.12, size: 0.2, luminanceWeighted: true, monochrome: false, chroma: 0.12 },
    halation: { amount: 0.06, threshold: 0.9, radius: 0.2, warmth: 0.45 },
    bloom: { amount: 0.08, threshold: 0.88, radius: 0.24 },
    tone: { vignette: 0.1 },
  },
  {
    id: 'obsidian-100',
    name: 'Obsidian 100',
    shortLabel: 'OBSIDIAN',
    category: 'bw',
    brandFamily: 'fujifilm',
    boxSpeed: 100,
    exposureOffsetEv: -0.6,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Fujifilm Neopan Acros 100',
    yearIntroduced: 2000,
    description:
      'Inspired by Fujifilm Neopan Acros 100. Razor-sharp architectural B&W.',
    detailDescription:
      'Inspired by Fujifilm Neopan Acros 100, introduced in 2000. Orthopanchromatic silver-halide emulsion prized for silky micro-contrast, deep sculpted blacks, and virtually grainless clarity. Commonly used for architecture, geometric shadows, dark skies, and fine-art monochrome.',
    bestFor: ['Architecture', 'Geometric shadows', 'Fine-art B&W', 'Long-exposure mood'],
    accentColor: '#7A8C85',
    iconAsset: FILM_ICONS.fujifilm,
    sampleImage: FILM_SAMPLES['obsidian-100'],
    sampleCredit: { artist: 'flamingoid', camera: 'Konica Acom-1' },
    lut: { source: 'obsidian-100', size: 33, intensity: 1.0 },
    grain: { amount: 0.14, size: 0.22, luminanceWeighted: true, monochrome: true, chroma: 0.0 },
    halation: { amount: 0.0, threshold: 1.0, radius: 0.0 },
    bloom: { amount: 0.08, threshold: 0.86, radius: 0.26 },
    tone: { vignette: 0.16 },
  },

  // ── Instant & Ilford Family ─────────────────────────────────────────────────
  {
    id: 'opal-100',
    name: 'Opal 100',
    shortLabel: 'OPAL',
    category: 'instant',
    brandFamily: 'fujifilm',
    boxSpeed: 100,
    recommendedShutterSeconds: 1 / 125,
    inspiredBy: 'Fujifilm FP-100C',
    yearIntroduced: 1984,
    description:
      'Inspired by Fujifilm FP-100C. Cool, low-key instant color with soft, glassy highlights.',
    detailDescription:
      'Inspired by Fujifilm FP-100C, a daylight-balanced ISO 100 peel-apart instant color film that Fujifilm described as having fine grain and rich tonal gradation, discontinued in 2016. In Obtura it renders with a cool cast, lowered mid-tones and soft, non-clipping highlights. Commonly used for overcast street scenes, travel snapshots, muted palettes, and nostalgic instant-print moods.',
    bestFor: ['Overcast daylight', 'Street & travel snapshots', 'Cool muted palettes', 'Nostalgic instant look'],
    accentColor: '#7FB4C9',
    iconAsset: FILM_ICONS.fujifilm,
    sampleImage: FILM_SAMPLES['opal-100'],
    sampleCredit: { artist: 'cedricpola', camera: 'Polaroid EE100' },
    lut: { source: 'opal-100', size: 33, intensity: 1.0 },
    grain: { amount: 0.12, size: 0.2, luminanceWeighted: true, monochrome: false, chroma: 0.14 },
    halation: { amount: 0.06, threshold: 0.88, radius: 0.25, warmth: 0.4 },
    bloom: { amount: 0.14, threshold: 0.84, radius: 0.35 },
    tone: { vignette: 0.12 },
  },
  {
    id: 'velour-400',
    name: 'Velour 400',
    shortLabel: 'VELOUR',
    category: 'bw',
    brandFamily: 'ilford',
    boxSpeed: 400,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Ilford XP2 Super 400',
    yearIntroduced: 1998,
    description:
      'Inspired by Ilford XP2 Super 400. Silky everyday B&W built for portraits.',
    detailDescription:
      'Inspired by Ilford XP2 Super 400, introduced in 1998. A chromogenic C-41 black-and-white emulsion beloved for velvety grain, forgiving contrast, and exceptionally flattering skin transitions. Commonly used for everyday portraits, soft window light, and natural family candids.',
    bestFor: ['Everyday portraits', 'Soft window light', 'Family & candid moments', 'Gentle B&W contrast'],
    accentColor: '#E6E2DC',
    iconAsset: FILM_ICONS.ilford,
    sampleImage: FILM_SAMPLES['velour-400'],
    sampleCredit: { artist: 'serluk71', camera: 'Olympus OM-10' },
    lut: { source: 'velour-400', size: 33, intensity: 1.0 },
    grain: { amount: 0.2, size: 0.28, luminanceWeighted: true, monochrome: true, chroma: 0.0 },
    halation: { amount: 0.0, threshold: 1.0, radius: 0.0 },
    bloom: { amount: 0.14, threshold: 0.82, radius: 0.34 },
    tone: { fade: 0.015, vignette: 0.12 },
  },

  // ── CineStill Family (1) ────────────────────────────────────────────────────
  {
    id: 'halogen-800t',
    name: 'Halogen 800T',
    shortLabel: '800T',
    category: 'cinema',
    brandFamily: 'cinestill',
    boxSpeed: 800,
    recommendedShutterSeconds: 1 / 60,
    inspiredBy: 'Cinestill 800T',
    yearIntroduced: 2013,
    description:
      'Inspired by Cinestill 800T. Neon nights with glowing crimson halation.',
    detailDescription:
      'Inspired by Cinestill 800T, introduced in 2013. Created from remjet-removed tungsten cinema stock, famous for vivid crimson halation halos around bright light sources and electric teal-cyan night shadows. Commonly used for neon signs, wet night streets, gas stations, and night portraits.',
    bestFor: ['Neon signs & wet streets', 'Gas stations at night', 'Night rain & reflections', 'Cinematic night portraits'],
    accentColor: '#FF453A',
    iconAsset: FILM_ICONS.cinestill,
    sampleImage: FILM_SAMPLES['halogen-800t'],
    sampleCredit: { artist: 'filmbybing', camera: 'Mamiya 7 II' },
    lut: { source: 'halogen-800t', size: 33, intensity: 1.0 },
    grain: { amount: 0.44, size: 0.54, luminanceWeighted: true, monochrome: false, chroma: 0.36 },
    halation: { amount: 0.68, threshold: 0.72, radius: 0.62, warmth: 0.25 },
    bloom: { amount: 0.26, threshold: 0.75, radius: 0.46 },
    tone: { vignette: 0.2 },
  },

  // ── Lomography Family (1) ───────────────────────────────────────────────────
  {
    id: 'metropolis-200',
    name: 'Metropolis 200',
    shortLabel: 'METRO',
    category: 'experimental',
    brandFamily: 'lomography',
    boxSpeed: 200,
    recommendedShutterSeconds: 1 / 250,
    inspiredBy: 'Lomochrome Metropolis XR',
    yearIntroduced: 2019,
    description:
      'Inspired by Lomochrome Metropolis XR. Muted desaturated urban cinema.',
    detailDescription:
      'Inspired by Lomochrome Metropolis XR, introduced in 2019. An experimental formula that mutes colors into stark urban grays, cool olive shadows, and gritty desaturated highlights. Commonly used for brutalist architecture, overcast cities, fashion editorials, and industrial moods.',
    bestFor: ['Brutalist architecture', 'Overcast urban streets', 'Editorial fashion', 'Moody industrial scenes'],
    accentColor: '#8F9B8C',
    iconAsset: FILM_ICONS.lomochrome,
    sampleImage: FILM_SAMPLES['metropolis-200'],
    sampleCredit: { artist: 'bcpleung', camera: 'Pentax Spotmatic SP' },
    lut: { source: 'metropolis-200', size: 33, intensity: 1.0 },
    grain: { amount: 0.34, size: 0.44, luminanceWeighted: true, monochrome: false, chroma: 0.24 },
    halation: { amount: 0.14, threshold: 0.84, radius: 0.3, warmth: 0.5 },
    bloom: { amount: 0.1, threshold: 0.84, radius: 0.3 },
    tone: { fade: 0.03, vignette: 0.22 },
  },

  // ── Rollei Family (1) ───────────────────────────────────────────────────────
  {
    id: 'ortho-25',
    name: 'Ortho 25',
    shortLabel: 'ORTHO',
    category: 'bw',
    brandFamily: 'rollei',
    boxSpeed: 25,
    exposureOffsetEv: -1.0,
    recommendedShutterSeconds: 1 / 60,
    inspiredBy: 'Rollei Ortho 25',
    yearIntroduced: 2005,
    description:
      'Inspired by Rollei Ortho 25. Ultra-fine orthochromatic sculptural B&W.',
    detailDescription:
      'Inspired by Rollei Ortho 25, introduced in 2005. An orthochromatic black-and-white emulsion insensitive to red light, rendering ultra-fine detail, darkened warm tones, and bold sculptural contrast. Commonly used for dramatic fine-art portraits, stone textures, and graphic daylight studies.',
    bestFor: ['Dramatic fine-art portraits', 'Bright daylight textures', 'Graphic skies & stone', 'High-contrast studies'],
    accentColor: '#F24236',
    iconAsset: FILM_ICONS.rollei,
    sampleImage: FILM_SAMPLES['ortho-25'],
    sampleCredit: { artist: 'megalithicmatt', camera: 'Olympus XA2' },
    lut: { source: 'ortho-25', size: 33, intensity: 1.0 },
    grain: { amount: 0.08, size: 0.16, luminanceWeighted: true, monochrome: true, chroma: 0.0 },
    halation: { amount: 0.0, threshold: 1.0, radius: 0.0 },
    bloom: { amount: 0.06, threshold: 0.88, radius: 0.22 },
    tone: { vignette: 0.16 },
  },
];

/** Profile used by default in FILM mode. `null` = Apple's processing untouched. */
export const DEFAULT_FILM_PROFILE_ID: string | null = null;

export function findFilmProfile(id: string | null): FilmProfile | undefined {
  if (id === null) return undefined;
  return FILM_PROFILES.find((profile) => profile.id === id);
}
