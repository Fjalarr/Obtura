# HANDOFF — Obtura (`v1.0.0` — Standalone Release, Pre-LUT B&W Calibration & SideStore Sources)

> **Status:** Local checks green (`tsc --noEmit`: 0 errors, `expo lint`: 0 warnings, `jest`: **10 suites / 72 tests passing**). App version is **`1.0.0`** (`app.json` & `package.json`), shipping standalone **Release** (`com.miguelbarreto.obtura`) and side-by-side **Debug** (`com.miguelbarreto.obtura.debug`) `.ipa` builds with auto-updating SideStore source JSONs (`sidestore/release.json` & `sidestore/debug.json`) and optional per-film pre-LUT exposure offsets (`ortho-25: -1.0 EV`, `obsidian-100: -0.6 EV`, `noir-5222: -0.6 EV`, all 21 `.cube` LUTs untouched).

---

## 1. Milestone Progression Summary

### `v0.1.0` — Prototype Foundation (validated on physical iPhone)
- Expo SDK 58 + strict TypeScript + Expo Router + ESLint + Jest.
- Local Swift module `modules/camera-native/` (AVFoundation + Bayer DNG + Photos `Obtura` album).

### `v0.2.0` — UX Polish, In-App Gallery & Native Film Foundation (Build 4 `46521038342`)
- Canon AE-1 materials (brushed-metal plate & knob, fine vulcanite grip, new Obtura Camera icon), glyph-contoured LED glow, centered LCD, animated `ModeSwitcher`, corner-expanding drawers, fluid 60fps `ZoomRuler`, 6 analog frame ratios (`3:2`, `4:3`, `4:5`, `1:1`, `16:9`, `65:24 XPAN`), 21-stock catalog with 10 canister/reel icons, card-origin `FilmInfoModal`, 3-mode FILM `SHUTTER`, unified semantic colors/glow, mode-isolated gallery with pinch/pan/double-tap zoom, pure Bayer RAW enforced (`#14`), and initial post-capture Metal `FilmRenderer.swift`.

### `v0.3.0` — RAW Film Engine & Color Science (Prompts 0–3)
- **Catalog swap (Prompt 0):** replaced `street-400` with `opal-100` (Opal 100, inspired by Fujifilm FP-100C, `instant` category); hardened `galleryGrouping.ts` and `useGallery.ts` so retired IDs fall back gracefully without altering user indexes.
- **In-memory Bayer RAW FILM pipeline (Prompt 1):** `FILM` mode captures pure Bayer RAW in RAM (`isFilmRawBacked = true`, `.speed`), demosaics linearly via `CIRAWFilter` (`boostAmount = 0.20`, `boostShadowAmount = 0.0`, `localToneMapAmount = 0.0`, `sharpnessAmount = 0.0`, `luminanceNoiseReductionAmount = 0.15`, `colorNoiseReductionAmount = 0.50`), applies even-aligned zoom + aspect crops directly on the `CIImage`, grades via `FilmRenderer` on Metal GPU with zero 8-bit intermediate, and writes clean HEIC/JPEG (preserving EXIF, non-DNG TIFF, GPS, and orientation). Automatic HEIC fallback on non-RAW lenses; untouched DNG safety net (`developFailed: true`) on failure. `mode == "raw"` untouched.
- **Linear working-space calibration (Prompt 2):** added IEC 61966-2-1 `srgbToLinear` for `fade` and highlight-isolation thresholds; recalibrated `applyBloom` (`0.82` opacity, `0.026` radius) and `applyHalation` (`0.72` opacity).
- **21 print-curve LUTs + Stage 0 optical softening (Prompt 3):** audited, header-sanitized (`TITLE "Obtura - <Name>"`, LF, zero personal/license comments), and replaced all 21 `.cube` files in `modules/camera-native/ios/Resources/luts/`; documented Dehancer 7.4.0 export settings in `docs/LUT_EXPORT_SETTINGS.md`; added Stage 0 `applyOpticalSoftening` (`0.00014` / `0.30` dissolve for RAW-backed; `0.00024` / `0.55` for HEIC fallback).

### `v0.4.0` — Analog Texture, Grain Science & Quality Verification (Prompts 4–7)
- **Calibrated vignette + luminance-weighted grain (Prompt 4):** wired `grainLuminanceWeighted` end-to-end; updated vignette (`min(vignette * 2.6, 1.0)`, radius `1.55`), grain clump radius (`0.55 + size * 1.35`), and opacity ceiling (`0.42`).
- **Silver vs. dye-cloud grain + perceptual luminance mask (Prompt 5):** added `grain.chroma` across all 21 profiles (`0.0` for B&W pure silver; `0.10–0.42` for color dye clouds) and wired `grainChroma` end-to-end; inserted `CILinearToSRGBToneCurve` before the bell `CIToneCurve` so midtone peak lands at true ~50% perceptual midtones.
- **Automated Jest test suite (Prompt 6):** extracted pure `src/utils/buildNativeFilmRecipe.ts`; added `lutIntegrity.test.ts`, `filmProfiles.test.ts`, and `nativeRecipe.test.ts` (cross-checking Swift `FilmRecipeRecord` and `struct FilmRecipe`).
  - *Note on crop math:* aspect-ratio and digital-zoom crop calculations (`centeredCropRect`, `patchDngDefaultCrop`) live strictly in Swift (`CameraSessionController.swift`) and were intentionally not duplicated into TypeScript.
- **Debug-only GPU self-test screen (Prompt 7):** created `modules/camera-native/ios/FilmSelfTest.swift`, exposed `runFilmSelfTestAsync`, and added `src/app/diagnostics.tsx` accessible only in `__DEV__` via a **1.5s long-press on the `OBTURA` nameplate** in `LcdHeader`.

### `v0.5.0` — Async Capture Queue & Resilience (Prompt 8, Build 5 `46719310521`)
- **Two-phase capture contract:** `capturePhotoAsync` now writes bytes + `Codable` `DevelopJobMetadata` to `Application Support/obtura-pending/<shotId>.{bin,json}` (`isExcludedFromBackup`) and resolves immediately with `{ shotId, status: "developing", mode, filmProfileId, iso, exposureDurationSeconds }`.
- **Bounded serial develop queue + background protection:** `maxPendingDevelops = 3` (1 under `.serious`/`.critical` thermal state; rejects excess with `DEVELOP_QUEUE_FULL` before `photoOutput.capturePhoto`); each job runs serially wrapped in `UIApplication.shared.beginBackgroundTask`.
- **Unacked completion persistence & crash recovery:** completed plist-safe payloads persist in `UserDefaults` (`obtura.develop.unacked`, cap 200), emit `onDevelopComplete`/`onDevelopFailed`, reconcile on mount and foreground resume via `getDevelopStatusAsync` + `ackDevelopResultsAsync`, and automatically recover orphaned spools on `OnCreate` and `startSession`.
- **UI & gallery resilience:** pure `src/utils/developTracking.ts` + `developTracking.test.ts`, idempotent `useGallery.recordCapture` by `assetId`, `ShutterButton` disabled on `queueFull` (while `ModeSwitcher` unlocks right after Phase 1), and pulsing amber developing indicator on `LastPhotoThumbnail`.

### `v0.6.0–v0.6.2` — Calibrated Grain, Film Filters & ISO-Priority Auto-Shutter (Build 6 `46757786174`)
- **Variance-compensated grain (`v0.6.0`):** `FilmRenderer.swift` forces opaque noise (`alpha = 1`), applies analytical 2D Gaussian variance compensation (`gaussianNoiseCompensation(radius:)`), clamps `[0, 1]`, and dissolves opaque `CISoftLightBlendMode` by `amount * 0.78` for resolution-independent 35mm grain hierarchy.
- **Category filter tabs (`v0.6.1`):** Added horizontal filter pills (`ALL`, `NEGATIVE`, `CINEMA`, `SLIDE`, `INSTANT`, `B&W`, `EXP`) to `FilmSelectorDrawer` backed by pure `src/utils/filmFilter.ts` + `filmFilter.test.ts`.
- **ISO-priority auto-shutter (`v0.6.2`):** Added `setExposureAutoWithLockedIsoAsync(iso)` in `CameraSessionController.swift` locking sensor ISO to each film's `boxSpeed` while metering shutter duration continuously via `AVCaptureDevice.exposureTargetOffset` (`120 ms`, `0.08 EV` deadband, `0.65` damping, `1/8000s..1/8s`, tap-to-focus metering), while keeping `MANUAL` shutter dial override intact.

### `v0.7.0` — Film Sample Previews & Artist Attribution
- **21 optimized 3:2 sample frames:** Curated and converted all 21 sample photographs to `960×640` Retina JPEGs in `assets/films/samples/<id>.jpg` (`2.83 MB` total, white peel-apart border trimmed on `opal-100.jpg`).
- **Seamless fade & attribution UI:** `FilmInfoModal.tsx` renders an 8-stop quadratic bottom fade from the sample photo directly into `#121215` (zero extra npm dependencies) and places `Sample photo by <artist> · Shot on <camera>` at the bottom in flat `#FFAF52` orange with zero glow.
- **Catalog integrity guard:** `filmProfiles.test.ts` enforces a 1-to-1 match between all 21 stocks and `assets/films/samples/*.jpg` plus non-empty `artist` & `camera` credits (`63/63` tests passing).

### `v0.8.0` — Embedded HEIC Film Stock Metadata
- **Native metadata pipeline:** Passed `filmProfileName` end-to-end (`useCapture.ts` → `CaptureOptions` → `CameraNativeModule.swift` → `DevelopJob` & disk spool → `applyObturaMetadata`).
- **Standard TIFF / EXIF / IPTC tags:** Every developed HEIC receives `TIFF Software = "Obtura"`, and when a film stock is active receives `TIFF ImageDescription` & `IPTC CaptionAbstract` (`"Obtura · <Film Name>"`, displayed directly in iOS Photos' **"i"** info sheet & searchable), `EXIF UserComment` (`"Obtura Film: <Film Name>"`), and `IPTC Keywords` (`["Obtura", "<Film Name>"]`). Pure Bayer DNG captures in `RAW MANUAL` remain untouched. Validated on physical iPhone across 5 HEIC test shots in `v0.9.0` (Build 8 `46772238414`).

### `v0.9.1` — RC2 Polish (Smooth 30fps Viewfinder, Multi-Photo Share, True Grain & Filmic Optical Softness)
- **Zero-banding modal fade:** Replaced 8 discrete alpha views in `FilmInfoModal.tsx` with `assets/textures/card-fade-bottom.png` (`4×256` smoothstep RGBA PNG, 706 bytes).
- **Native multi-photo Share (`shareAssetsAsync`):** Added `PhotoLibrarySaver.shareAssets` presenting a native `UIActivityViewController` with all selected original HEIC/DNG files at once, wired through `useGallery.sharePhotos` and `ObturaGalleryModal`.
- **Zero-bias film grain (`FilmRenderer.swift`):** Fixed `CIRandomGenerator` premultiplied RGB mean (`0.25` vs `0.50`) by extracting the unpremultiplied alpha channel (`w ~ U[0, 1]`, exact `mean = 0.5000`) for both mono silver and 3-slice RGB dye-cloud layers, with explicit `CIColorMatrix` variance compensation around `0.5`.
- **Always-smooth 30fps viewfinder (`CameraSessionController.swift`):** Removed the 120ms servo loop; `FILM AUTO` previews on smooth 30fps `.continuousAutoExposure` while reporting film-equivalent shutter on the LCD, locking exact `(filmIso, meteredShutter)` strictly during capture and restoring 30fps inside `didCapturePhotoFor`. Slow manual shutters (`> 1/30s`) likewise preview at `1/30s` and apply exact slow duration only during capture.
- **Filmic tonal & optical polish:** Reduced `CIRAWFilter.boostAmount` (`0.20 → 0.05`), added `-0.35 EV` highlight-protecting filmic bias in `FILM AUTO`, upgraded Stage 0 `applyOpticalSoftening` to two-scale vintage lens / Black Mist 1/8 diffusion (`maxSide * 0.00028` at `34%` + `maxSide * 0.0030` at `10%`), and nudged optical vignette (`2.6 → 3.1`).

### `v0.9.2` — Phase A Surgical RAW Tone Fix & Debug Capture Telemetry (Build 10 `46790708203`)
- Restored `CIRAWFilter.boostAmount = 0.85` (keeping `boostShadowAmount`/`localToneMapAmount`/`sharpnessAmount` at `0.0`) and `0.0 EV` FILM AUTO metering, unlocked real sensor `minISO` (`ISO_MIN = 25`), and added `#if DEBUG` pre-/post-LUT capture luminance percentiles (`CaptureToneDiagnostics` / `getCaptureToneStatsAsync`) in `/diagnostics` — zero edits to `.cube` LUTs, `filmProfiles.ts`, or `FilmRenderer.swift`.

### `v0.9.3` — Boost 0.60 Calibration, 1/30s Handheld Auto ISO Push & Perceptual Grain (Build 11 `46797942973`)
- Lowered `CIRAWFilter.boostAmount` (`0.85 → 0.60`) based on `v0.9.2` 12-shot telemetry, capped FILM AUTO shutter at `1/30 s` with ISO push up to `min(format.maxISO, 3200)`, fixed `PhotoCaptureProcessor` to read actual captured EXIF `ISOSpeedRatings`/`ExposureTime` (verified `ISO 40` on flash shots), and moved `FilmRenderer.applyFilmGrain` into perceptual sRGB space. Validated on iPhone: `0.00% >= 1.0` across all 12 captures, `p99 = 0.880–0.908`, `Ortho 25` auto-pushed to `ISO 200, 1/30s`, strict grain progression confirmed (`Ortho 25 < Chroma 100 < Aurum 200 < Atelier 400 < Halogen 800T < Yoru 1600`).

### `v1.0.0` — Standalone Release, Pre-LUT B&W Highlight Offset & Auto-Updating SideStore Sources
- Added optional per-film `exposureOffsetEv` (default `0`, forwarded as `preLutExposure` to `CIRAWFilter.exposure` / HEIC fallback pre-LUT) calibrated for the 3 high-contrast B&W stocks (`ortho-25: -1.0 EV`, `obsidian-100: -0.6 EV`, `noir-5222: -0.6 EV`) without modifying any `.cube` LUT; removed obsolete Recommended Shutter chip/box from `FilmInfoModal.tsx`.
- Upgraded `.github/workflows/ios-build.yml` (`variant: both|release|debug`) to produce standalone `Release` (`com.miguelbarreto.obtura`, embedded `main.jsbundle`) and side-by-side `Debug` (`com.miguelbarreto.obtura.debug`) `.ipa` packages, publish them to GitHub Releases, and auto-update `sidestore/release.json` and `sidestore/debug.json` via `scripts/update-sidestore-source.mjs`.
- **Public repo + SideStore infra (`dev` → protected `main`):** Purged legacy git history, adopted GNU GPL-3.0 (non-commercial), made `Fjalarr/Obtura` public with GitHub Pages (`gh-pages`), protected `main`, split CI into `ci.yml` + `build-debug.yml` (`debug-latest`) + `build-release.yml` (`v*`), added `app.config.ts` (`APP_VARIANT`) + `assets/icon-debug.png`, and hosted validated SideStore feeds at `https://fjalarr.github.io/Obtura/{release,debug}.json`.

---

## 2. How to Use the On-Device GPU Self-Test (`__DEV__` only)

1. Press and hold the **`OBTURA`** nameplate on the top-left of the top chrome plate for **1.5 seconds**.
2. Review the top summary (`21/21 OK`, total ms, thermal state, and B&W grain separation ratios: `Noir/Obsidian >= 1.5x`, `Obsidian/Ortho >= 1.2x`).
3. Inspect the table per film: `OK` (`✅`/`❌`), `BLK / MID / WHT` gray-ramp luminances, `GRAIN σ` (mid-gray std-dev), and small-chart latency (`MS`).
4. Tap **`Measure 12 MP (3 films)`** to benchmark `4032×3024` Metal render latency (`fullResMs`) and thermal state sequentially on `Halogen 800T`, `Atelier 400`, and `Noir 5222`.
5. Tap **`Export JSON`** to share the full report via iOS Share Sheet.

---

## 3. Pre-1.0 Release Candidate Review Checklist (`v0.9.0`)

1. **Sideload the `v0.9.0` `.ipa` via Sideloadly** and verify on iPhone:
   - [ ] Long-press several stocks across categories in `FilmSelectorDrawer`: confirm crisp 3:2 sample photos, smooth fade into description, and flat orange photographer + camera attribution without glow.
   - [ ] Capture a FILM photo (e.g., `Aurum 200` and `Noir 5222`), open Apple Photos, swipe up (**"i"** info sheet), and verify `"Obtura · <Film Name>"` appears in Caption and is searchable in Apple Photos.
   - [ ] Verify calibrated grain hierarchy (`Ortho 25` vs. `Aurum 200` vs. `Yoru 1600`) and ISO-priority auto-shutter indoors vs. outdoors (plus `MANUAL` shutter override).
   - [ ] Validate pure Bayer DNG in Adobe Lightroom Mobile (`#7`).
   - [ ] Capture final README screenshots (`#9`) before tagging `v1.0.0`.

---

## 4. GitHub Actions Runs Used

1. Run `45828271634` (`v0.1.0` — failed, fixed in `0f90faa`).
2. Run `45829476870` (`v0.1.0` — **passed**, 5m47s).
3. Run `46352166061` (`v0.2.0` Round 1 — **passed**, 5m34s).
4. Run `46521038342` (`v0.2.0` Round 3 — **passed**, 5m06s).
5. Run `46719310521` (`v0.5.0` — **passed**, saved to `build/Obtura-v0.5.0-debug-unsigned.ipa`).
6. Run `46756367651` (`macos-15` test — failed on Xcode 26.3 Swift compiler; reverted to `macos-26`).
7. Run `46757786174` (`v0.6.2` on `macos-26` — **passed**, 5m05s, saved to `build/Obtura-v0.6.2-debug-unsigned.ipa`).
8. Run `46772238414` (`v0.9.0` RC1 on `macos-26` — **passed**, 4m19s, saved to `build/Obtura-v0.9.0-debug-unsigned.ipa`).
9. Run `46780947330` (`v0.9.1` RC2 on `macos-26` — **passed**, 5m35s, saved to `build/Obtura-v0.9.1-debug-unsigned.ipa`).
10. Run `46790708203` (`v0.9.2` Phase A on `macos-26` — **passed**, 4m54s, saved to `build/Obtura-v0.9.2-debug-unsigned.ipa`).
11. Run `46797942973` (`v0.9.3` Boost 0.60 / 1/30s ISO Push / Perceptual Grain on `macos-26` — **passed**, 5m48s, saved to `build/Obtura-v0.9.3-debug-unsigned.ipa`).
12. Build 12 (`v1.0.0` Release + Debug + SideStore sources on `macos-26` — triggered with this release).
