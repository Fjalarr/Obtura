# DECISIONS — Architecture Decision Records

Format: **Date — Decision** · Rationale · Alternatives discarded.

## 2026-11-26 — Phase 0

1. **App, album, and repository name: `Obtura` (`Fjalarr/Obtura`, private).**
   Rationale: Short, ASCII-safe (avoids Xcode scheme/target encoding issues), evocative of a mechanical shutter, and free of third-party trademarks (Canon/AE-1). Photos album is also named `Obtura`.
   Discarded: `ae1-camera` (trademark), `analog-cam` (generic).

2. **Expo SDK 58 (React Native 0.88, React 19.3).**
   Rationale: Greenfield project; minimizes near-term upgrade debt. Requires Xcode ≥ 26.4 and iOS ≥ 16.4.
   Discarded: Older SDKs.

3. **`blank-typescript` template + manual Expo Router installation (`src/app`).**
   Rationale: Avoids unused default template dependencies (tabs, reanimated, haptics, expo-image).
   Discarded: `default` template.

4. **Explicit `react-dom@19.3.0` dependency.**
   Rationale: `expo-router` pulls `@radix-ui/*` (web tabs) whose peer range resolved `react-dom@19.3.1`, conflicting with `react@19.3.0` (ERESOLVE). Pinning `19.3.0` resolves cleanly without `--legacy-peer-deps` and does not enter the iOS binary.
   Discarded: `.npmrc` with `legacy-peer-deps=true`.

5. **`app.json` with `"platforms": ["ios"]`.** Rationale: iOS-only prototype.

6. **`expo-sensors` configured with `motionPermission: false`.**
   Rationale: The horizon level reads only the accelerometer, which does not require `NSMotionUsageDescription` on iOS. (`expo-dev-client` adds `NSLocalNetworkUsageDescription`/Bonjour for local Metro discovery; no paid entitlements.)

7. **Unit testing with `jest-expo` (Jest 30).** Rationale: Official Expo preset. Discarded: raw `node --test`.

8. **GitHub Actions runner `macos-26` + `setup-xcode@latest-stable`, Node 24, `timeout-minutes: 60`, `workflow_dispatch` only.**
   Rationale: SDK 58 requires Xcode ≥ 26.4; manual trigger protects the free-tier macOS 10x minute budget.
   Discarded: `macos-latest` (moving target) and push triggers.

9. **Local reference PDFs (`*.pdf`) ignored in `.gitignore`.** Rationale: Personal study notes kept outside source control. Reversible.

10. **Removed Expo template MIT `LICENSE`.** Rationale: Does not reflect this private project's licensing. Reversible.

11. **Temporarily staged `ios-build.yml` under `ci/` until `gh` had the `workflow` OAuth scope (resolved and moved to `.github/workflows/ios-build.yml`).**
    Rationale: Unblocked early commits/pushes before refreshing `gh auth refresh -s workflow`.

## 2026-11-26 — Phase 2

12. **Individual physical back cameras (`builtInUltraWideCamera`, `builtInWideAngleCamera`, `builtInTelephotoCamera`) instead of virtual multi-camera.**
    Rationale: AVFoundation requires physical devices for unrestricted manual focus/ISO/shutter and Bayer RAW. Telephoto optical zoom multiplier (`2x`/`3x`/`5x`) is derived once from `virtualDeviceSwitchOverVideoZoomFactors`.
    Discarded: `builtInTripleCamera` as primary capture input.

13. **Keep default `photoOutput.maxPhotoDimensions` (12MP) in prototype.**
    Rationale: On 48MP iPhones (14 Pro+), forcing 48MP can throw when switching between ProRAW and 12MP Bayer RAW. Default ensures uniform compatibility across HEIC, ProRAW, and Bayer RAW. Reversible in one line.

14. **Lightweight cached JPEG thumbnails via `previewPhotoFormat`.**
    Rationale: Instant thumbnail generation for both HEIC and 15–40 MB DNG files without decoding raw data on the JS side.

## 2026-11-26 — Phase 4

15. **`useGyroscope` uses `Accelerometer` from `expo-sensors` (preserving the architecture's hook name).**
    Rationale: Gravity vector provides absolute tilt with zero gyro drift and no `NSMotionUsageDescription` prompt.
    Discarded: Raw `Gyroscope` (angular velocity drifts over time).

## 2026-11-26 — Phase 6

16. **Pure React Native drawers and sliders (`Animated` + `PanResponder` / Responder system).**
    Rationale: Zero extra native dependencies (`reanimated`, `gesture-handler`, `@gorhom/bottom-sheet`), keeping the iOS binary lean (~24.5 MB) and builds under 6 minutes. Fully reversible.

## 2026-11-30 — `v0.2.0` (UX, In-App Gallery & Native v0.2)

17. **Full English UI, `Info.plist` prompts, repository docs, Milestones, and Issues.**
    Rationale: Consistent international developer/open-source standard across code, UI, and repository history.

18. **Full-bleed `1024px` procedural textures with `resizeMode="cover"` instead of `resizeMode="repeat"`.**
    Rationale: On React Native Fabric (0.88), `resizeMode="repeat"` with `width: '100%'` inside padded containers clipped the right edge. Full-width `1024px` textures (`brushed-metal.png` and bump-shaded fine vulcanite `leatherette.png`) with `StyleSheet.absoluteFill` fill edge-to-edge cleanly.

19. **Optical-viewfinder LED glow rendered with layered CoreText `textShadow` (no `CALayer` `shadowColor`).**
    Rationale: `shadowColor` on `<Text>` casts a rectangular box shadow on iOS. Layered `textShadowRadius` glows strictly along glyph contours, matching real SLR viewfinder LEDs.

20. **Full `-180°..+180°` horizon level with circular smoothing and isolated `LiveLevelOverlay`.**
    Rationale: Removes the artificial `±45°` clamp and isolates the 20 Hz accelerometer subscription so tilt updates never re-render the rest of `CameraScreen`.

21. **App-owned gallery catalog (`useGallery` + `expo-file-system`) with strict FILM/RAW isolation and film-stock grouping.**
    Rationale: Guarantees non-Obtura photos never appear in-app and RAW/FILM modes never cross-contaminate, while supporting explicit per-stock grouping and filtering (`Standard (iOS)`, future `Kodak Gold`, etc.).

22. **`ownerToken` in `CameraSessionController` + PhotoKit HD previews (`1600px`), original file export (`PHAssetResourceManager`), synced Photos deletion (`PHAssetChangeRequest`), and dedicated background I/O queues in Swift.**
    Rationale: Eliminates the `OnDestroy` reload race condition that silenced ISO/shutter telemetry, replaces blurry 240px gallery detail views with crisp 1600px previews, shares full original HEIC/DNG files via the iOS Share Sheet, syncs deletions with Camera Roll, and reduces shutter stutter.

23. **Pure Bayer RAW (DNG) only — no Apple ProRAW.**
    Rationale: Obtura aims to be as open-source and transparent as possible. Apple ProRAW bakes in proprietary computational processing (multi-frame fusion, tone mapping, sharpening) rather than preserving true raw sensor data. `RAW MANUAL` is standardized on pure Bayer RAW (DNG) across all supported iPhones; issue `#8` (ProRAW toggle) was closed as `not_planned`, and issue `#14` tracks removing the legacy ProRAW path in Swift on the next native `.ipa` build.

24. **End-of-round GitHub progress sync protocol recorded in `AGENTS.md`.**
    Rationale: Ensures every development round consistently updates `README.md`, `PLAN.md`, `DECISIONS.md`, `HANDOFF.md`, and GitHub Milestones/Issues in English.

25. **Post-capture film emulation only — no live viewfinder filter/LUT preview.**
    Rationale: Avoids an unnecessary real-time GPU rendering pass on the live camera feed (`AVCaptureVideoPreviewLayer` stays pure and zero-overhead at native frame rate, matching Halide and Dazz Cam). Future film stocks in `filmProfiles.ts` / `ImageProcessor` will strictly process photos after capture.
    Discarded: Real-time Metal/CIImage viewfinder LUT preview.

26. **Artistic analog frame formats (`3:2 · 35mm` default, `4:3 · 645`, `4:5 · 4×5`, `1:1 · 6×6`, `16:9 · CINE`, `65:24 · XPAN`) in both FILM and RAW MANUAL modes, with non-destructive DNG crop metadata.**
    Rationale: Gives photographers authentic analog framing freedom in both modes while defaulting to classic 35mm (`3:2`). HEIC/JPEG captures center-crop via `ImageIO` (preserving full EXIF and Display P3 color space), whereas Bayer DNG captures patch existing `DefaultCropOrigin` / `DefaultCropSize` TIFF tags in-place with even-pixel Bayer alignment so 100% pure raw sensor pixels remain untouched.

27. **Unified fluid `ZoomRuler` with optical magnetic snapping and `0.5x` ultra-wide restricted to RAW MANUAL.**
    Rationale: Keeps `FILM` mode faithful to classic `1x` (35mm) and longer focal lengths while preserving `0.5x` ultra-wide in `RAW MANUAL`. Logarithmic ruler scaling gives equal travel per 2x focal doubling, snaps magnetically onto physical lenses (`0.5x`, `1x`, telephoto `2x`/`3x`/`5x`) with LED orange glow, drives the needle on the native `Animated` driver for 60fps fluidity, and uses free-finger `pageX` tracking so touches never drop outside the ruler bounds.

28. **Repository and project renamed to `Obtura` (`Fjalarr/Obtura`).**
    Rationale: Aligns GitHub repository, CocoaPods podspec, documentation, and local folder name with the app brand.

## 2026-11-30 — `v0.2.0` Round 3 (21-Film Catalog, Metal `FilmRenderer`, Pure Bayer RAW & Unified Semantic UI)

29. **Curated 21-stock film catalog with original Obtura names, illustrated canister/reel PNG icons, and `"Inspired by ..."` editorial cards.**
    Rationale: Keeps `FilmSelectorDrawer` focused and artistically diverse across 6 brand families (`Kodak: 10`, `Fujifilm: 6`, `Ilford: 2`, `CineStill: 1`, `Lomography: 1`, `Rollei: 1`), including custom vector/PNG icons rendered natively via `<Image>` without adding `react-native-svg` overhead. Tapping a card loads the stock immediately; long-pressing expands `FilmInfoModal` from the card's exact window bounds with a `3:2` sample frame placeholder, box ISO, recommended shutter speed, history, and use cases.

30. **Post-capture Metal/CoreImage `FilmRenderer.swift` + `CameraNativeLUTs.bundle` (21 × 33-point `.cube` LUTs).**
    Rationale: Implements physical-order post-capture film development (`Halation → Bloom → 33pt 3D LUT via CIColorCubeWithColorSpace → Tone/Fade/Vignette → Clumped Soft-Light Film Grain`) on the Metal GPU while keeping `AVCaptureVideoPreviewLayer` 100% clean. All parameters are passed from TypeScript (`NativeFilmRecipe`) so grain, halation, bloom, and tone can be calibrated live over Metro without rebuilding the `.ipa`. (`33×33×33` matches Apple Core Image's 64-point cube limit while remaining visually indistinguishable from 65pt on iPhone stills.)

31. **Pure Bayer RAW (DNG) enforced natively in Swift (`#14`).**
    Rationale: Removed all legacy Apple ProRAW code paths in `CameraSessionController.swift` (`isAppleProRAWEnabled = false`; RAW capture and capabilities strictly query `AVCapturePhotoOutput.isBayerRAWPixelFormat`).

32. **Analog 2-mode `SHUTTER` exposure (`AUTO` / `MANUAL`) in both `FILM` and `RAW`, and `LENS` tab removed.**
    Rationale: Mirrors real 35mm cameras where ISO is fixed to the loaded film canister (`boxSpeed`): in `FILM` mode with a film loaded, **`AUTO`** directly applies that film's recommended box ISO and recommended shutter speed (`AUTO · <speed>` in green), while **`MANUAL`** keeps the film's box ISO locked and exposes the free `ShutterSpeedDial` (in Standard iOS and `RAW MANUAL`, `AUTO` uses continuous sensor auto-exposure). Physical lens switching lives exclusively on the viewfinder `ZoomRuler`, eliminating the redundant `LENS` tab.

33. **Unified semantic color and LED glyph-glow system across controls and LCD.**
    Rationale: Eliminates inconsistent active highlights: every `AUTO` mode (`SHUTTER`, `ISO`, `FOCUS`, `WB`, `FLASH AUTO`, `Standard iOS`) renders in **green (`#73FF8E`) with subtle glow**, fixed non-manual modes/presets (`FILM REC`, `WB` presets, `RATIO`, `FLASH OFF`, loaded film badge) render in **orange (`#FFAF52`) with subtle glow**, `MANUAL` modes render in **crisp white (`#F5F5F7`)**, and `FLASH ON` remains **glowing red (`#FF453A`)**.

## 2026-12-01 — `v0.3.0` (Prompts 0–3 — RAW Film Pipeline & Color Science)

34. **Replaced `street-400` (Ilford HP5 Plus 400) with `opal-100` (Opal 100, inspired by Fujifilm FP-100C, `instant` category).**
    Rationale: `street-400` and `obsidian-100` (Neopan Acros 100) had nearly identical 3D LUTs (mean cube delta 0.014), while the existing `instant` category had zero profiles. `opal-100` brings the catalog to 4 B&W + 1 instant (21 total stocks) and uses a 33-point `.cube` exported with Dehancer Print Linear (`Tonal Contrast +5`, `Color Density +10`, `Analogue Range Limiter Off`). Legacy gallery entries referencing `street-400` fall back safely to displaying the raw ID without altering user indexes.

35. **In-memory Bayer RAW development (`CIRAWFilter`) for `FILM` mode with lightweight HEIC output.**
    Rationale: Eliminates Apple's Smart HDR / Deep Fusion local tone mapping and aggressive oversharpening on film photos without saving heavy `.dng` files. `FILM` mode captures pure Bayer RAW in RAM (`isFilmRawBacked = true`, `.speed` prioritization), demosaics linearly via `CIRAWFilter` (`boostAmount = 0.20`, `boostShadowAmount = 0.0`, `localToneMapAmount = 0.0`, `sharpnessAmount = 0.0`, `luminanceNoiseReductionAmount = 0.15`, `colorNoiseReductionAmount = 0.50`), applies proportional digital zoom and aspect-ratio crops directly on the `CIImage`, and feeds the linear `CIImage` straight into `FilmRenderer` on the Metal GPU before encoding clean HEIC/JPEG (preserving EXIF, non-DNG TIFF, GPS, and orientation). Devices or lenses without Bayer RAW fall back seamlessly to HEIC; if `CIRAWFilter` fails, untouched `.dng` bytes are saved as a safety net (`developFailed: true`).

36. **IEC 61966-2-1 linear working-space calibration for `fade`, `bloom`, and `halation`.**
    Rationale: Core Image evaluates filters in linear working space (Extended Linear sRGB), whereas profile thresholds and `fade` values in `filmProfiles.ts` are calibrated in perceptual sRGB. Converting `fade` and highlight-isolation thresholds through `srgbToLinear` keeps `fade = 0.02` at an authentic ~5/255 black lift instead of washing shadows out to ~39/255, lowers linear highlight thresholds accurately, and pairs with recalibrated bloom (`0.82` opacity, `0.026` radius) and halation (`0.72` opacity) gains.

37. **Embedded per-emulsion print curves in all 21 3D LUTs + Stage 0 optical softening (no synthetic `CIToneCurve`).**
    Rationale: All 21 `.cube` files were re-exported in Dehancer Film Pro 7.4.0 with stock-appropriate print media (`Kodak Endura Glossy`, `Kodak 2383`, `Fujifilm 3513`, or `Linear` + Tonal Contrast/Color Density — see `docs/LUT_EXPORT_SETTINGS.md`). Because each LUT already carries its characteristic print curve, `FilmRenderer.swift` intentionally omits any synthetic `CIToneCurve` to prevent double contrast. Stage 0 (`applyOpticalSoftening`) runs before halation, bloom, LUT, and grain to gently remove digital micro-acutance (`maxSide * 0.00014` at `0.30` dissolve on Bayer RAW; `maxSide * 0.00024` at `0.55` dissolve on HEIC fallback where Apple ISP sharpening persists).

## 2026-12-01 — `v0.4.0` (Prompts 4–7 — Analog Texture, Grain Science, Automated Tests & GPU Self-Test)

38. **Calibrated optical vignette (`vignette * 2.6` clamped to `1.0`, radius `1.55`) and perceptual luminance-weighted silver vs. dye-cloud grain.**
    Rationale: Previously `vignette * 1.05` at radius `1.85` was barely perceptible at catalog values (`0.10–0.22`), and `grain.luminanceWeighted` was not wired natively. `FilmRecipe` now receives both `grainLuminanceWeighted` and `grainChroma` end-to-end. B&W stocks (`chroma = 0.0`) render pure monochrome silver-halide grain with zero color contamination or extra pass; color stocks (`chroma = 0.10–0.42`) blend a softer complementary dye-cloud layer (`clumpRadius * 1.45`) on top of the monochrome base. When `grainLuminanceWeighted` is enabled, the desaturated source image passes through `CILinearToSRGBToneCurve` before the bell-shaped `CIToneCurve` (`0.0→0.25, 0.25→0.85, 0.5→1.0, 0.8→0.55, 1.0→0.12`) so peak grain aligns with true perceptual ~50% midtones rather than ~73% sRGB.

39. **Automated Jest integrity suite (`59` tests) + Debug-only on-device GPU `FilmSelfTest` screen.**
    Rationale: Extracting `buildNativeFilmRecipe` into a pure `import type`-only utility enables Jest to validate all 21 bundled `.cube` files (size, domain, privacy headers, 35,937 triples, gray-ramp monotonicity and tonal floors), all 21 `filmProfiles.ts` invariants, and exact field parity against `CameraNativeModule.swift` (`FilmRecipeRecord`) and `FilmRenderer.swift` (`struct FilmRecipe`). On physical iPhones in Debug builds (`__DEV__ === true`), a 1.5s long-press on the `OBTURA` nameplate opens `/diagnostics` (`FilmSelfTest.swift`) to verify all 21 stocks on the Metal GPU, check B&W grain separation, benchmark 12 MP full-res latency + thermal state, and export JSON via the native Share sheet.

## 2026-12-01 — `v0.5.0` (Prompt 8 — Two-Phase Async Capture, Background Develop Queue & Disk Spool)

40. **Two-phase capture contract (`captured` → `developed`) with bounded serial queue (`max 3`, thermal throttle to `1`), `beginBackgroundTask`, disk spool recovery, and `UserDefaults` unacked persistence.**
    Rationale: In-memory Bayer RAW development + 12 MP Metal film rendering can take several hundred milliseconds per frame; blocking `ShutterButton` until Photos saving finishes ruins camera responsiveness. `capturePhotoAsync` now writes raw bytes + `Codable` job metadata to `Application Support/obtura-pending/<shotId>.{bin,json}` (`isExcludedFromBackup = true`) and resolves immediately (Phase 1) so the shutter releases right away. A serial background queue develops one photo at a time wrapped in `UIApplication.shared.beginBackgroundTask` (limit `3` pending; `1` under `.serious`/`.critical` thermal state; rejects excess bursts with `DEVELOP_QUEUE_FULL`). Completed results are saved in `UserDefaults` (`obtura.develop.unacked`, cap 200, plist-safe omitting `nil`/`NSNull`), emitted via `onDevelopComplete`/`onDevelopFailed`, reconciled on mount and foreground resume via `getDevelopStatusAsync`, acknowledged via `ackDevelopResultsAsync`, and deduplicated idempotently by `assetId` in `useGallery`. Pending disk spools are automatically recovered on module `OnCreate` and `startSession`.

## 2026-12-01 — `v0.6.0–v0.6.2` (Calibrated Grain, Film Filters & ISO-Priority Auto-Shutter)

41. **Opaque noise normalization, analytical 2D Gaussian variance compensation, and premultiplied-safe `CIDissolveTransition` grain blending in `FilmRenderer.swift`.**
    Rationale: On-device `v0.5.0` GPU self-test telemetry (`21/21 OK`, `191–319 ms` at 12 MP) revealed three physical/Core Image grain attenuation issues: (1) `CIRandomGenerator` emits random alpha `[0, 1]` (halving energy and perturbing blur), (2) 2D `CIGaussianBlur` attenuates uncorrelated white noise by `sum(w_k^2) / (sum(w_k))^2` (collapsing high-ISO stocks with larger `size` such as `Halogen 800T`, `Noir 5222`, and `Yoru 1600`, and reducing grain 3–4× further at 12 MP vs. the 1008px chart), and (3) unpremultiplied `scaleOpacity` into `CISoftLightBlendMode` suppressed final grain to `0.000–0.005` (`0–1.3 / 255`). Forcing `alpha = 1.0`, compensating both mono and dye-cloud layers analytically via `gaussianNoiseCompensation(radius:)`, clamping `[0, 1]`, and dissolving full-strength `CISoftLightBlendMode` by `amount * 0.78` restores true 35mm grain hierarchy (`~0.004` on `Ortho 25` up to `~0.038` on `Yoru 1600`) identically across resolutions without altering `filmProfiles.ts`.

42. **Film category filter bar (`v0.6.1`) & ISO-priority auto-shutter metering (`v0.6.2`).**
    Rationale: `FilmSelectorDrawer` now groups the 21 stocks behind a horizontal filter bar (`ALL`, `NEGATIVE`, `CINEMA`, `SLIDE`, `INSTANT`, `B&W`, `EXP`) via pure `src/utils/filmFilter.ts`. In `FILM` mode with a stock loaded, locking both fixed box ISO and fixed recommended shutter on a fixed-aperture iPhone caused severe underexposure indoors and overexposure in sunlight. `setExposureAutoWithLockedIsoAsync(iso)` now locks sensor ISO to the loaded film's `boxSpeed` while running a critically damped `AVCaptureDevice.exposureTargetOffset` metering loop (`120 ms` interval, `0.08 EV` deadband, `0.65` gain, `1/8000s..1/8s` handheld range, instant EV-matched start, and tap-to-focus metering support), preserving full `MANUAL` shutter dial override.

## 2026-12-01 — `v0.7.0–v0.9.0` (Sample Previews, Embedded HEIC Film Metadata & Pre-1.0 RC)

43. **Bundled 3:2 sample photographs with zero-dependency fade and flat orange attribution (`v0.7.0`).**
    Rationale: All 21 stocks in `FilmInfoModal` now include curated `960×640` (3:2 Retina, `2.83 MB` total) sample photographs (`assets/films/samples/<id>.jpg`) paired with explicit `FilmSampleCredit` (`artist` and analog `camera`). A multi-stop quadratic alpha overlay blends the photo seamlessly into the `#121215` card background with zero new npm dependencies (avoiding `expo-linear-gradient` native bloat), and attribution sits cleanly at the bottom in flat `#FFAF52` orange without glow. Automated Jest invariants in `filmProfiles.test.ts` enforce 1-to-1 sample matching and non-empty credits across all 21 stocks.

44. **Standard TIFF/EXIF/IPTC film stock metadata in developed HEIC files (`v0.8.0`).**
    Rationale: Photographers reviewing shots in iOS Photos, macOS Preview, or Lightroom want to see which film stock captured each frame without opening Obtura. `CameraSessionController.swift` (`applyObturaMetadata`) embeds `TIFF Software = "Obtura"` on all developed HEICs, and when a film stock is active writes `TIFF ImageDescription` & `IPTC CaptionAbstract` (`"Obtura · <Film Name>"`, displayed directly in Apple Photos' **"i"** info sheet and indexed by Photos search), `EXIF UserComment` (`"Obtura Film: <Film Name>"`), and `IPTC Keywords` (`["Obtura", "<Film Name>"]`). Pure Bayer DNG captures in `RAW MANUAL` remain untouched.

45. **Keep GitHub Actions iOS runner pinned to `macos-26` (Xcode 26.6).**
    Rationale: Testing `macos-15` (run `46756367651`) failed because `macos-15` ships Xcode 26.3 whose Swift concurrency compiler rejects Expo SDK 58's `ExpoModulesJSI/Runtime/Values/JavaScriptObject.swift`. `macos-26` (Xcode 26.6) builds Obtura cleanly in ~5 minutes.

## 2026-12-01 — `v0.9.1` (RC2 — Smooth 30fps Preview, Multi-Photo Share, True Zero-Bias Grain & Vintage Optical Softness)

46. **Smooth 256px RGBA gradient PNG (`card-fade-bottom.png`) replacing discrete view bands in `FilmInfoModal`.**
    Rationale: On-device `v0.9.0` RC review revealed visible horizontal banding across 8 discrete alpha views. A `4×256` cubic-smoothstep RGBA PNG (`706 bytes`) stretched via `<Image resizeMode="stretch" />` renders a hardware-interpolated, zero-banding fade with zero new npm dependencies.

47. **Native multi-photo Share Sheet (`shareAssetsAsync` via `UIActivityViewController`).**
    Rationale: React Native's built-in `Share.share({ url })` accepts only a single URL. `PhotoLibrarySaver.shareAssets` exports all selected original HEIC/DNG files via `PHAssetResourceManager` into a temporary batch folder and presents a native `UIActivityViewController` on the topmost presented view controller, cleaning up temporary files on dismiss.

48. **Zero-bias `CIRandomGenerator` alpha-channel grain extraction (`FilmRenderer.swift`).**
    Rationale: On-device `v0.9.0` `/diagnostics` telemetry uncovered that `CIRandomGenerator` emits premultiplied RGB (`mean = 0.25`), causing contrast compensation around `0.50` to clip high-ISO grain layers (`Noir 5222`, `Yoru 1600`, `Halogen 800T`) to black (`0.0`). Extracting `CIRandomGenerator`'s unpremultiplied alpha channel (`w ~ U[0, 1]`, exact `mean = 0.5000`, `std = 0.2887`) via `CIColorMatrix` for monochrome silver grain — and 3 spatially shifted alpha slices for RGB dye clouds — and scaling variance explicitly around `0.5` restores accurate, resolution-independent 35mm grain hierarchy across all 21 stocks.

49. **Decoupled 30fps live viewfinder from capture-time slow shutter (`CameraSessionController.swift`).**
    Rationale: Applying `1/8s` exposure live on the preview sensor dropped `AVCaptureVideoPreviewLayer` to 8fps in dim rooms. `FILM AUTO` now keeps the live viewfinder on smooth 30fps `.continuousAutoExposure` while reporting the live film-equivalent shutter on the LCD, locking exact `(filmIso, meteredShutter)` only for the still capture and restoring 30fps immediately inside `didCapturePhotoFor`. Slow manual shutters (`> 1/30s`) likewise cap live preview at `1/30s` (with ISO preview compensation) and apply the exact dialed duration strictly at capture time.

50. **Filmic tonal & optical polish (`boostAmount = 0.05`, `-0.35 EV` auto-shutter bias, two-scale Black Mist 1/8 Stage 0 softness, `vignette * 3.1`).** *(Partially superseded by #51: `boostAmount` and `-0.35 EV` revised; Stage 0 optical softening and vignette kept intact for Phase A.)*
    Rationale: Side-by-side histogram comparison against real 35mm / Dazz Cam FXN R reference captures showed Apple's `0.0 EV` AE + `CIRAWFilter.boostAmount = 0.20` washed indoor shadows to `0.13–0.15` and clipped bright LEDs, while `0.56px` Stage 0 softening was invisible at 12 MP. Lowering `boostAmount` to `0.05`, applying a `-0.35 EV` highlight-protecting filmic bias in `FILM AUTO`, adding two-scale Stage 0 optical softness (`maxSide * 0.00028` micro-acutance break + `maxSide * 0.0030` 10% Black Mist diffusion), and nudging vignette to `3.1` delivers deep velvety blacks, saturated highlights, and authentic vintage 35mm optical softness.

## 2026-12-01 — `v0.9.2` (Phase A Surgical RAW Tone Fix & Debug Pre-/Post-LUT Telemetry)

51. **Restore `CIRAWFilter.boostAmount = 0.85`, remove `-0.35 EV` FILM AUTO bias, unlock real sensor `minISO` (`ISO_MIN = 25`), and add `#if DEBUG` pre-/post-LUT capture luminance stats — superseding #50's RAW tone parameters.**
    **Findings table (v0.9.1 baseline & controlled torch-lit lily test):**
    - **A0 (`FilmSelfTest` baseline):** Confirmed — all 21 stocks pass (`21/21 OK`, `whiteLuma 0.83–0.996`, `grainDifferentiation: passed`, `Noir/Obsidian 2.33×`, `Obsidian/Ortho 12.82×`). LUTs and recipes are healthy; compression was strictly upstream in RAW development.
    - **H5 (RAW tone flattening — CONFIRMED):** With `boostAmount = 0.05` + `-0.35 EV`, torch-lit white petals capped at `P90 = 0.53–0.69`, `P99 = 0.62–0.77` across colour stocks (vs. Dazz Cam `P90 = 0.852 / P99 = 0.912`, Apple Native `P90 = 0.738 / P99 = 0.896`). Leaving `0.70–1.00` empty prevented Bloom (`0.74–0.88`), Halation (`0.72–0.90`), and the upper highlight third of the 21 LUTs from engaging.
    - **A3 (ISO floor bug — CONFIRMED):** `ISO_MIN = 100` in `cameraOptions.ts` clamped `Archive 64`, `Velvet 50`, `Ortho 25`, and `RAW MANUAL` to ISO 100 before reaching Swift.
    - **H1/H2/H3/H4/H6/H7 & Stage 0 (DEFERRED TO GATE):** Intentionally unchanged in `v0.9.2` (zero edits to `.cube` LUTs, `filmProfiles.ts`, or `FilmRenderer.swift`); `CaptureToneDiagnostics` (`#if DEBUG`, `getCaptureToneStatsAsync`) now logs exact pre-LUT extended-linear and post-LUT sRGB percentiles (`p1/p5/p50/p95/p99/p99_5/%>=1/%<0`) per real FILM capture in `/diagnostics` to drive any remaining Phase 1–3 work only if measured on the `v0.9.2` re-shoot.
    Rationale: `CIRAWFilter.boostAmount` (default `1.0`) is Apple's base linear-to-display tonal curve, not HDR. Raising `boostAmount` to `0.85` (while keeping `boostShadowAmount = 0.0`, `localToneMapAmount = 0.0`, `sharpnessAmount = 0.0`) and removing the blanket `-0.35 EV` bias restores full display-ready light input to every film stock without touching film character. Rollback point tagged `v0.9.1-pre-tone-fix`.

## 2026-12-01 — `v0.9.3` (RAW Boost Calibration, 1/30s Handheld Auto-Exposure Push & Perceptual Film Grain)

52. **Calibrate `CIRAWFilter.boostAmount` (`0.85 → 0.60`), cap FILM AUTO shutter at `1/30 s` with ISO push (`<= min(maxISO, 3200)`), log actual captured EXIF ISO/shutter, and apply film grain in perceptual sRGB space.**
    **Findings table (`v0.9.2` 12-shot physical iPhone validation & `/diagnostics` `captureToneStats`):**
    - **A0 (`FilmSelfTest` baseline):** Confirmed unchanged (`21/21 OK`, `Noir/Obsidian 2.50×`, `Obsidian/Ortho 22.73×`).
    - **A1 (`boostAmount = 0.85` overshoot — CONFIRMED):** Across the 8 non-flash torch-lit shots, `preLut` hit `p50 = 0.75–0.80`, `p99 = 0.96–0.99`, and `pctGte1 = 0.58%–1.02%` (above A1's `< 0.5%` target and ~0.5–0.7 EV hotter than Dazz Cam `p50 = 0.655 / p99 = 0.910` and Apple Native `p50 = 0.604 / p99 = 0.894`), pushing `Halogen 800T`'s bright wall above its `0.72` halation threshold and clipping `Ortho 25`'s petals. By contrast, the 3 color flash shots landed at `preLut p99 = 0.86–0.88`, `pctGte1 = 0.21%–0.43%` with clean, textured petals. Lowering `boostAmount` to `0.60` targets `p50 ~ 0.60–0.66`, `p99 ~ 0.89–0.93`, `< 0.5% >= 1.0`.
    - **H4 (Slow shutter hand-shake risk — CONFIRMED):** Non-flash low-ISO stocks dropped to `1/8s` (`Ortho 25`), `1/11s` (`Opal 100`), and `1/22s` (`Metropolis 200`). `CameraSessionController.resolveAutoExposure` (mirrored and unit-tested in `src/utils/autoExposure.ts`) now caps FILM AUTO shutter at `1/30 s` and raises ISO up to `min(format.maxISO, 3200)` ("push the roll") when metered light is insufficient.
    - **Flash EXIF ISO discrepancy (CONFIRMED & FIXED):** On the 4 flash shots (`Flash = 9`), iOS pre-flash AE hardware-overrode custom exposure to `ISO 32, ~1/55s` (recorded in HEIC EXIF), while `PhotoCaptureProcessor` logged the pre-flash requested `ISO 200/400`. `PhotoCaptureProcessor` now extracts actual `ISOSpeedRatings` and `ExposureTime` from `photo.metadata` so `DevelopJob` and `captureToneStats` match hardware EXIF.
    - **Stage 5 grain linear-space crush (CONFIRMED & FIXED):** Applying `CISoftLightBlendMode` in Core Image's linear working space compressed grain ~5× on bright walls/midtones (`Aurum 200` measured only `1.25 / 255` and `Halogen 800T` only `0.65 / 255` at 100% crop). `FilmRenderer.applyFilmGrain` now converts `linear → sRGB` (`CILinearToSRGBToneCurve`), blends zero-bias grain in perceptual sRGB (`strength = min(1.0, amount * 0.90)`, `clumpRadius = (0.65 + size * 1.65) * scaleFactor`, luminance bell `(0.8, 0.65)` / `(1.0, 0.15)`), and converts back (`CISRGBToneCurveToLinear`) without an 8-bit intermediate, preserving strict ISO ordering (`Ortho 25 < Chroma 100 < Aurum 200 < Atelier 400 < Halogen 800T < Yoru 1600`) without modifying any `.cube` LUT or `filmProfiles.ts`.
    - **H3 (White Balance) & H7 (8-bit Banding):** Refuted on `v0.9.2` real captures.
    - **Deliberately deferred:** Highlight shoulder (Phase 1.2), automatic `CIRAWFilter.exposure` trim (Phase 2.4), and ISO-scaled NR (Phase 3.2) are held back until `v0.9.3` is measured on-device so each variable is evaluated cleanly.

## 2026-12-02 — `v1.0.0` (Per-Film Pre-LUT Exposure Offset, Standalone Release & Dual SideStore Sources)

53. **Add optional per-film pre-LUT exposure offset (`exposureOffsetEv?: number`, default `0`) for high-contrast B&W stocks (`Ortho 25`, `Obsidian 100`, `Noir 5222`) without modifying any `.cube` LUT.**
    **Findings table (`v0.9.3` 8-shot real iPhone validation & full 21-stock bright-scene ramp simulation):**
    - **`v0.9.3` color & soft B&W stocks (VALIDATED):** With `boostAmount = 0.60`, `Standard`, `Aurum 200`, `Velour 400`, `Eterna 500`, and `Yoru 1600` landed cleanly at `preLut p50 = 0.586–0.707`, `p99 = 0.880–0.908`, **`0.00% >= 1.0`**, with `1/30s` ISO push confirmed (`Ortho 25` pushed to `ISO 200, 1/30s`), flash EXIF synced (`ISO 40, 1/57–1/60s`), and perceptual sRGB grain strictly ordered (`Ortho 25 < Chroma 100 < Aurum 200 < Atelier 400 < Halogen 800T < Yoru 1600`; `Aurum 200` 100% wall grain doubled `1.25 → 2.43 / 255`).
    - **High-contrast B&W highlight clipping (CONFIRMED):** On bright white-notebook/wall scenes, `Ortho 25` (`midLuma = 0.747`) measured `postLut p50 = 0.791, p95 = 0.947, p99 = 0.958`. Simulating all 21 stocks' real `grayRamp` curves at the exact same `v0.9.3` bright-scene input (`preLut p50 = 0.672, p95 = 0.859`) showed only three stocks exceeded `p95 >= 0.95`: `Obsidian 100` (`0.984`), `Ortho 25` (`0.958`), and `Noir 5222` (`0.953`).
    - **Fix:** Added optional `exposureOffsetEv?: number` (default `0`) on `FilmProfile`, forwarded as `preLutExposure` through `buildNativeFilmRecipe` → `FilmRecipeRecord` → `FilmRecipe` (with backward-compatible `Codable` decoding defaulting to `0.0`) and applied strictly **pre-LUT** via `CIRAWFilter.exposure` (RAW path) / `CIExposureAdjust` (HEIC fallback): `ortho-25 = -1.0 EV`, `obsidian-100 = -0.6 EV`, `noir-5222 = -0.6 EV` (targeting `postLut p50 <= ~0.65`, `p95 <= ~0.88` in bright scenes while leaving all 21 `.cube` LUTs byte-identical).

54. **Dual Release & Debug iOS CI builds with auto-updating SideStore sources (`sidestore/release.json` & `sidestore/debug.json`).** *(Superseded by #55: sources moved to `gh-pages` and workflows split into `ci`, `build-debug`, and `build-release`.)*
    Rationale: Upgrading `.github/workflows/ios-build.yml` (`workflow_dispatch`, `variant: both|release|debug`) builds a standalone `Release` `.ipa` (`com.miguelbarreto.obtura`, `"Obtura"`, verified embedded `main.jsbundle`, zero Metro required) and/or a `Debug` `.ipa` (`com.miguelbarreto.obtura.debug`, `"Obtura Debug"`, `expo-dev-client` + `/diagnostics`) in a single macOS run, publishes `.ipa` binaries to GitHub Releases (`v<ver>` and `debug-v<ver>`), and runs `scripts/update-sidestore-source.mjs` to update `sidestore/release.json` and `sidestore/debug.json` with exact byte size, `buildVersion` (`github.run_number`), and permanent HTTPS `downloadURL` so SideStore delivers automatic in-app updates.

55. **Public repository (GPL-3.0, non-commercial), `dev` + protected `main` branching, split CI/Release/Debug workflows, `app.config.ts` variants, and `gh-pages` SideStore feeds.**
    Rationale: Purged pre-v0.5.0 git history (`384b69a` Dehancer license headers, personal Gmail, local Windows paths) before switching `Fjalarr/Obtura` to public under GNU GPL-3.0. Protected `main` (PR required, 0 approvals, no force push/delete, `ci` required check) and moved day-to-day work to `dev` (`AGENTS.md` updated). Replaced the combined workflow with `ci.yml` (`npm run check`), `build-debug.yml` (push to `dev` → rolling `debug-latest` pre-release + `Obtura-Debug.ipa`), and `build-release.yml` (`v*` tags on `main` / manual pre-release → `Obtura-Release.ipa`) driven by `APP_VARIANT` in `app.config.ts` (`com.miguelbarreto.obtura` vs. `com.miguelbarreto.obtura.debug` with distinct `assets/icon-debug.png`). SideStore feeds (`release.json`, `debug.json`, icons, `index.html`) now publish exclusively to `gh-pages` (`https://fjalarr.github.io/Obtura/`) — never committing to protected `main` — and are validated post-publish by `scripts/validate-source.mjs` (JSON parse, HTTP 200 redirect check, byte-exact `size`, strictly increasing `buildVersion`).
