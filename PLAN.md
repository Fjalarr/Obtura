# PLAN — Obtura (iOS Analog Camera)

> Concise execution plan. Architectural decisions are recorded in `DECISIONS.md`; session status and handoff instructions live in `HANDOFF.md`.

## Goal
Build an iOS-only iPhone camera app inspired by the **Canon AE-1**, using **TypeScript (Expo + Expo Router)** for UI/state and a **single local Swift Expo module** (`modules/camera-native/`) owning `AVCaptureSession`, Metal Core Image film development, background disk spooling, and PhotoKit integration.

## Milestone Progression

- [x] **`v0.1.0` — Prototype Foundation (Phases 0–7):** Expo SDK 58 + strict TypeScript + Expo Router, local Swift `camera-native` module, Canon AE-1 UI shell, horizon level, FILM & RAW MANUAL modes, first verified unsigned `.ipa` build on GitHub Actions (`45829476870`), sideloaded via Sideloadly.
- [x] **`v0.2.0` — UX Polish, In-App Gallery & Native Film Foundation:** Full English UI/UX, brushed-metal Obtura app icon & textures, centered LED top plate with glyph-contoured glow, animated `ModeSwitcher`, corner-expanding drawers with tap-outside & swipe-down dismissal, fluid 60fps optical/digital `ZoomRuler`, 6 classic analog frame formats (`3:2`, `4:3`, `4:5`, `1:1`, `16:9`, `65:24 XPAN`), 21-stock curated catalog with 10 illustrated canisters/reels, card-origin `FilmInfoModal`, 3-mode FILM `SHUTTER` (`AUTO` / `FILM REC` / `MANUAL` with locked film ISO), unified semantic color/glow system, mode-isolated fullscreen gallery with pinch/pan/double-tap zoom, pure **Bayer RAW (DNG)** enforced (`#14`), and initial post-capture Metal `FilmRenderer.swift`.
- [x] **`v0.3.0` — RAW Film Engine & Color Science (Prompts 0–3):**
  - Replaced `street-400` with `opal-100` (Fujifilm FP-100C, `instant` category) with legacy gallery fallback.
  - Added in-memory Bayer RAW capture (`CIRAWFilter`) for FILM mode bypassing Apple Smart HDR / Deep Fusion / oversharpening, outputting lightweight clean HEIC (with automatic HEIC fallback and untouched DNG safety net).
  - Calibrated `fade`, `bloom`, and `halation` for Core Image's linear working space (IEC 61966-2-1 `srgbToLinear`).
  - Replaced all 21 `.cube` LUTs with Dehancer 7.4.0 exports containing per-stock print curves (`docs/LUT_EXPORT_SETTINGS.md`) and added Stage 0 optical softening in `FilmRenderer.swift`.
- [x] **`v0.4.0` — Analog Texture, Grain Science & Quality Verification (Prompts 4–7):**
  - Calibrated optical vignette (`vignette * 2.6` clamped to `1.0`, radius `1.55`) and wired `grainLuminanceWeighted` & `grainChroma` end-to-end.
  - Differentiated monochrome silver-halide grain (B&W, `chroma = 0`) from softer color dye-cloud grain (`chroma = 0.10–0.42`) with a perceptual sRGB-converted bell luminance mask (`CILinearToSRGBToneCurve` → `CIToneCurve`).
  - Extracted pure `buildNativeFilmRecipe` and expanded Jest coverage to **8 suites / 59 unit tests** (LUT integrity, catalog invariants, TS↔Swift recipe parity, and develop state tracking).
  - Built Debug-only GPU `FilmSelfTest.swift` + `/diagnostics` screen (1.5s long-press on `OBTURA` nameplate) with 21-film GPU validation, B&W grain separation check, 12 MP full-res benchmark, thermal telemetry, and JSON Share export.
- [x] **`v0.5.0` — Async Capture Queue & Resilience (Prompt 8):**
  - Two-phase capture contract (`captured` → `developed`) releasing the shutter immediately after writing bytes + `Codable` job metadata to `Application Support/obtura-pending/` (`isExcludedFromBackup`).
  - Serial background develop queue capped at 3 pending shots (1 under `.serious`/`.critical` thermal state; `DEVELOP_QUEUE_FULL` backpressure), wrapped in `UIApplication.shared.beginBackgroundTask`.
  - Unacknowledged completion persistence in `UserDefaults` (`obtura.develop.unacked`, cap 200), foreground/mount sync via `getDevelopStatusAsync` + `ackDevelopResultsAsync`, automatic crash/background spool recovery, idempotent `useGallery.recordCapture`, and pulsing amber developing indicator on `LastPhotoThumbnail`.
- [x] **`v0.6.0–v0.6.2` — Grain Calibration, Film Filters & ISO-Priority Auto-Shutter:**
  - Analytical 2D Gaussian variance-compensated grain & opaque noise normalization in `FilmRenderer.swift` (`v0.6.0`).
  - Category filter bar in `FilmSelectorDrawer` (`ALL`, `NEGATIVE`, `CINEMA`, `SLIDE`, `INSTANT`, `B&W`, `EXP`) with `src/utils/filmFilter.ts` (`v0.6.1`).
  - Closed-loop `AVCaptureDevice.exposureTargetOffset` auto-shutter metering locked to each loaded film's box ISO (`setExposureAutoWithLockedIsoAsync`) while keeping `MANUAL` shutter override (`v0.6.2`). Verified via Build 6 (`46757786174`, `macos-26`).
- [x] **`v0.7.0` — Film Sample Previews & Artist Attribution:**
  - Curated and optimized all 21 `960×640` (3:2 Retina) film sample photographs (`assets/films/samples/*.jpg`, 2.83 MB total).
  - Seamless 8-stop quadratic bottom fade into the description in `FilmInfoModal` and flat warm-orange (`#FFAF52`, zero glow) photographer + analog camera attribution (`FilmSampleCredit`), verified by `filmProfiles.test.ts` (`63/63` tests).
- [x] **`v0.8.0` — Embedded HEIC Film Stock Metadata:**
  - Passed `filmProfileName` through `CaptureOptions` → `CameraNativeModule` → `DevelopJob` (with disk-spool persistence) → `applyObturaMetadata`.
  - Embedded `TIFF Software` (`"Obtura"`), `TIFF ImageDescription` & `IPTC CaptionAbstract` (`"Obtura · <Film Name>"`, visible natively in iOS Photos **"i"** sheet & searchable), `EXIF UserComment` (`"Obtura Film: <Film Name>"`), and `IPTC Keywords` (`["Obtura", "<Film Name>"]`) on both Bayer RAW and HEIC fallback paths while keeping pure Bayer DNG untouched.
- [x] **`v0.9.3` — Pre-1.0 Release Candidate 4 (Boost 0.60, 1/30s Handheld Auto ISO Push & Perceptual Grain):**
  - Calibrated `CIRAWFilter.boostAmount = 0.60`, `1/30 s` handheld AUTO shutter cap with ISO push (`<= 3200`), actual EXIF ISO/shutter logging, and perceptual sRGB film grain; validated on iPhone (`0.00% >= 1.0`, `p99 = 0.88–0.91`, strict ISO grain progression).
- [x] **`v1.0.0` — Standalone Release, Pre-LUT B&W Calibration & Auto-Updating SideStore Sources:**
  - Added optional per-film `exposureOffsetEv` (default `0`, applied pre-LUT via `CIRAWFilter.exposure`) calibrated for high-contrast B&W stocks (`ortho-25: -1.0 EV`, `obsidian-100: -0.6 EV`, `noir-5222: -0.6 EV`) with all 21 `.cube` LUTs untouched, and cleaned `FilmInfoModal.tsx`.
  - Upgraded `.github/workflows/ios-build.yml` to build standalone `Release` (`com.miguelbarreto.obtura`) and side-by-side `Debug` (`com.miguelbarreto.obtura.debug`) `.ipa`s, publish to GitHub Releases, and auto-update `sidestore/release.json` and `sidestore/debug.json`.

## Working Rules
- Run `npm run check` (`tsc --noEmit` + `expo lint` + `jest`) before every commit/build.
- Small Conventional Commits in English.
- Strictly post-capture film emulation (zero live viewfinder LUT/shader passes) and pure Bayer RAW only (never Apple ProRAW).
- Keep the Swift layer minimal, well-commented, and strictly based on official Apple/Expo APIs.
