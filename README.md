# Obtura 📷

**A classic 35mm film camera experience for iPhone — with a real digital darkroom inside.**

Obtura is an open-source iOS camera app inspired by the legendary **Canon AE-1**: brushed-metal top plate, matte vulcanite leatherette grip, glowing optical-viewfinder LED numbers, and a tactile shutter button. It is built for anyone who loves the look and feel of real film photography without subscriptions, gimmicky fake borders, or over-processed smartphone HDR.

> **Current release: `v1.0.0`** · Open-source (**GPL-3.0**) · Strictly non-commercial / non-profit · iOS (iPhone) · SideStore Release & Debug Sources

---

## Table of Contents

**For Photographers & Everyday Users**
- [What Obtura Does](#what-obtura-does)
- [What Makes Obtura Different](#what-makes-obtura-different)
- [Two Shooting Modes: FILM & RAW MANUAL](#two-shooting-modes-film--raw-manual)
- [Built-In Film Catalog (21 Stocks)](#built-in-film-catalog-21-stocks)
- [Classic Analog Frame Formats](#classic-analog-frame-formats)
- [Screenshots](#screenshots)

**Technical Documentation (Developers & Contributors)**
- [Technical Status & Milestone History](#technical-status--milestone-history)
- [Feature Matrix](#feature-matrix)
- [Tech Stack & Rationale](#tech-stack--rationale)
- [Project Architecture](#project-architecture)
- [Prerequisites & Windows Setup](#prerequisites--windows-setup)
- [Building iOS via GitHub Actions](#building-ios-via-github-actions)
- [Install with SideStore](#install-with-sidestore)
- [Branches & Releases](#branches--releases)
- [Installing on iPhone with Sideloadly](#installing-on-iphone-with-sideloadly)
- [Running Metro & Connecting the Dev Client](#running-metro--connecting-the-dev-client)
- [Testing & On-Device GPU Self-Test](#testing--on-device-gpu-self-test)
- [Known Limitations](#known-limitations)
- [Alternative Build Options](#alternative-build-options)
- [Roadmap](#roadmap)
- [Commit Conventions](#commit-conventions)
- [License & Non-Commercial Notice](#license--non-commercial-notice)

---

## What Obtura Does

Most smartphone photos look overly sharp, overly bright, and heavily "cooked" by automatic HDR algorithms. **Obtura brings back the calm, deliberate feeling of shooting a real film camera:**

1. **You compose through a completely clean viewfinder** — no distracting filters on the live screen. Just like a real 35mm camera, you look at the real world as it is and discover the developed photograph after you press the shutter.
2. **You pick a film roll from the drawer** — 21 handcrafted film stocks (everyday color negatives, Hollywood cinema rolls, vivid slides, peel-apart instant film, and sculptural black-and-white emulsions), or choose **Standard (iOS)** whenever you just want a clean natural shot.
3. **You press the shutter and keep shooting** — Obtura develops your photo right away in a quiet background "darkroom" and saves it straight to a dedicated **Obtura** album in Apple Photos and to its own built-in gallery.

---

## What Makes Obtura Different

- **Real film look without the "smartphone look":** Instead of slapping a filter on top of Apple's already over-sharpened HDR photo, Obtura reads raw light directly from the iPhone sensor in memory, skips Apple's aggressive Smart HDR and artificial sharpening, develops the photo using real film color science, and still saves a **lightweight normal-sized HEIC file** so it won't fill up your storage.
- **Authentic film texture (not flat digital noise):**
  - Highlights glow naturally (*bloom*) and bright night lights get subtle red-amber cinema halos (*halation*).
  - **Black-and-white stocks** get pure monochrome silver grain with zero stray color speckles.
  - **Color stocks** get softer dye-cloud grain that scales naturally with film speed (almost invisible on ISO 50–100 slides, lush and expressive on ISO 800–1600 night films), appearing strongest in midtones just like real film.
- **Instant shutter with a crash-safe background darkroom:** Pressing the shutter never freezes the camera while your photo develops. You can fire multiple shots back-to-back or even switch film rolls right after clicking — each shot remembers the exact film you shot it with. If you lock your iPhone or the app closes mid-development, Obtura automatically recovers and finishes developing your photo next time you open it.
- **Tactile analog controls when you want them:** Shoot effortlessly on `AUTO` (which locks into each loaded film's box ISO while automatically metering shutter speed for any light — sunny outdoors or dim rooms), or switch to `MANUAL` to dial shutter speed, focus, flash, and white balance yourself.
- **Clean, separated in-app gallery & searchable Photos metadata:** Your **FILM** photos (organized and filterable by film roll) stay completely separate from your **RAW** negatives, with pinch-to-zoom, original-file sharing, synced deletion with Apple Photos, and **embedded film stock metadata** inside every HEIC so the film roll shows up right inside iOS Photos' **"i"** info sheet and search bar.
- **100% open-source & ad-free:** No paywalls, no accounts, no cloud tracking.

---

## Two Shooting Modes: FILM & RAW MANUAL

| Mode | Best For | How It Works |
| --- | --- | --- |
| **FILM** | Everyday shooting, travel, portraits, street, and nightlife with ready-to-share analog character. | Pick any of the 21 built-in film stocks (filtered by Negative, Cinema, Slide, Instant, B&W, or Exp — plus Standard iOS). Developed automatically post-capture from raw sensor light into a lightweight HEIC photo. `AUTO` locks ISO to the film's box speed and meters shutter automatically; `MANUAL` lets you dial shutter freely. |
| **RAW MANUAL** | Photographers who want total control and plan to edit in **Adobe Lightroom**, Capture One, or Darkroom. | Captures a **100% untouched pure Bayer RAW (`.dng`)** negative — no Apple ProRAW baked-in processing, full manual shutter/ISO/focus/Kelvin controls, plus `0.5x` ultra-wide lens access. |

---

## Built-In Film Catalog (21 Stocks)

Every film in Obtura has its own curated color science, print curve, highlight glow, and grain character. Long-press any film inside the app drawer to open its story card with a **real 3:2 analog sample photograph** (with photographer and camera credits), history, box ISO, and best shooting scenarios.

### Color Negative (8)
| Stock | Box ISO | Inspired By | Look & Best For |
| --- | --- | --- | --- |
| **Aurum 200** | 200 | Kodak Gold 200 | Warm sunlit nostalgia with golden highlights — golden hour, travel, everyday memories. |
| **Atelier 160** | 160 | Kodak Portra 160 | Ultra-fine grain and delicate pastel skin tones — daylight portraits, studio, soft overcast. |
| **Atelier 400** | 400 | Kodak Portra 400 | Natural skin tones and gentle highlight roll-off — versatile all-day portraits and lifestyle. |
| **Amber 800** | 800 | Kodak Portra 800 | Golden-orange party glow and flattering flash skin — bars, concerts, direct-flash portraits. |
| **Chroma 100** | 100 | Kodak Ektar 100 | Vivid reds, cobalt blues, and razor-fine grain — sunlit landscapes, architecture, coastal sun. |
| **Solstice 400** | 400 | Kodak Ultramax 400 | Snappy consumer warmth and classic 35mm energy — street photography and casual snapshots. |
| **Verdant 400** | 400 | Fujicolor Pro 400H | Airy cyan-green shadows and cool pastel light — overcast portraits, botanicals, coastal mist. |
| **Yoru 1600** | 1600 | Fujicolor Natura 1600 | Cult Japanese low-light stock with rich grain — intimate cafés, night walks, no-flash interiors. |

### Cinema (4)
| Stock | Box ISO | Inspired By | Look & Best For |
| --- | --- | --- | --- |
| **Cinema 250D** | 250 | Kodak Vision3 250D | Balanced Hollywood daylight cinema negative — outdoor storytelling and XPAN panoramas. |
| **Ember 500T** | 500 | Kodak Vision3 500T | Warm orange-amber night cinema with expressive glow — parties, tungsten bars, live music. |
| **Eterna 500** | 500 | Fuji Eterna Vivid 500 | Lush emerald greens and silky Japanese cinema depth — rainy cities, foliage, widescreen frames. |
| **Halogen 800T** | 800 | CineStill 800T | Electric night shadows with iconic crimson halation — neon signs, wet streets, gas stations. |

### Slide / Reversal (3)
| Stock | Box ISO | Inspired By | Look & Best For |
| --- | --- | --- | --- |
| **Archive 64** | 64 | Kodak Kodachrome 64 | Archival documentary slide with dense blacks and crimson reds — classic street and reportage. |
| **Velvet 50** | 50 | Fujichrome Velvia 50 | Hyper-vivid greens, glowing sunsets, microscopic grain — dramatic landscapes and fine-art color. |
| **Lumen 100F** | 100 | Fujichrome Provia 100F | Crisp, true-to-life neutral daylight slide — architecture, travel, design objects. |

### Instant (1)
| Stock | Box ISO | Inspired By | Look & Best For |
| --- | --- | --- | --- |
| **Opal 100** | 100 | Fujifilm FP-100C | Cool, low-key peel-apart instant color with soft glassy highlights — overcast street and nostalgic snapshots. |

### Black & White (4)
| Stock | Box ISO | Inspired By | Look & Best For |
| --- | --- | --- | --- |
| **Noir 5222** | 250 | Kodak Eastman Double-X 5222 | Dramatic cinema monochrome with expressive silver grain — hard shadows and moody night streets. |
| **Obsidian 100** | 100 | Fujifilm Neopan Acros 100 | Razor-sharp architectural monochrome with sculpted blacks — geometry, dark skies, fine-art B&W. |
| **Velour 400** | 400 | Ilford XP2 Super 400 | Silky, forgiving everyday monochrome — flattering portraits and soft window light. |
| **Ortho 25** | 25 | Rollei Ortho 25 | Ultra-fine orthochromatic sculptural monochrome — dramatic portraits, stone textures, bright sun. |

### Experimental (1)
| Stock | Box ISO | Inspired By | Look & Best For |
| --- | --- | --- | --- |
| **Metropolis 200** | 200 | LomoChrome Metropolis XR | Muted desaturated urban cinema with cool olive shadows — brutalist architecture and industrial moods. |

---

## Classic Analog Frame Formats

Available in both **FILM** and **RAW MANUAL** (without ever altering raw sensor pixels in DNG):

- **`3:2 · 35mm`** *(default)* — Classic 35mm full-frame proportion.
- **`4:3 · 645`** — Full iPhone sensor / medium-format 645 framing.
- **`4:5 · 4×5`** — Large-format portrait frame.
- **`1:1 · 6×6`** — Square medium-format (Hasselblad / Rolleiflex) frame.
- **`16:9 · CINE`** — Widescreen cinema framing.
- **`65:24 · XPAN`** — Ultra-wide panoramic film strip inspired by the Hasselblad XPan.

## Screenshots

> Placeholders — to be replaced with final on-device screenshots in `docs/screenshots/`.

| FILM | RAW MANUAL | Isolated Gallery |
|---|---|---|
| `docs/screenshots/film.png` (pending) | `docs/screenshots/raw.png` (pending) | `docs/screenshots/gallery.png` (pending) |

---
---

# Technical Documentation

> The sections below document Obtura's native Swift/Metal architecture, color-science pipeline, build workflow, automated test suite, and on-device GPU diagnostics for developers and contributors.

## Technical Status & Milestone History

> **Status: `v1.0.0` — Standalone iOS Release & side-by-side Debug builds with auto-updating SideStore sources (`72/72` Jest tests passing).**
> - **`v0.1.0` — Prototype Foundation:** Expo SDK 58, local Swift `camera-native` module, FILM & RAW MANUAL modes, first unsigned `.ipa` sideloaded and verified on physical iPhone.
> - **`v0.2.0` — UX Polish, In-App Gallery & Native Film Foundation:** Full English UI/UX, brushed-metal **Obtura Camera** app icon & textures, centered LED top plate, animated `ModeSwitcher`, corner-expanding drawers, fluid 60fps optical/digital `ZoomRuler`, 6 analog frame formats (`3:2`, `4:3`, `4:5`, `1:1`, `16:9`, `65:24 XPAN`), 21-stock film catalog with 10 illustrated canisters/reels, card-origin `FilmInfoModal`, unified semantic colors/glow, mode-isolated fullscreen gallery with pinch/pan/double-tap zoom, pure **Bayer RAW (DNG)** only (`#14`), and initial post-capture Metal `FilmRenderer.swift`.
> - **`v0.3.0` — RAW Film Engine & Color Science:** Swapped `street-400` for `opal-100` (Fujifilm FP-100C, `instant`), added in-RAM Bayer RAW capture via `CIRAWFilter` outputting lightweight HEIC (bypassing Apple Smart HDR / Deep Fusion / oversharpening), IEC 61966-2-1 linear working-space calibration for `fade`/`bloom`/`halation`, 21 re-exported `.cube` LUTs with embedded per-stock print curves (`docs/LUT_EXPORT_SETTINGS.md`), and Stage 0 optical softening.
> - **`v0.4.0` — Analog Texture, Grain Science & Quality Verification:** Calibrated optical vignette, perceptual luminance-weighted silver (B&W) vs. dye-cloud (color) grain, automated Jest integrity suite (`lutIntegrity`, `filmProfiles`, `nativeRecipe`), and Debug-only GPU `FilmSelfTest` diagnostics screen with 12 MP benchmarking.
> - **`v0.5.0` — Async Capture Queue & Resilience:** Two-phase capture contract releasing the shutter immediately after disk spooling, serial background develop queue (max 3 pending; thermal throttle to 1), `beginBackgroundTask`, `UserDefaults` unacked persistence, crash/background spool recovery, idempotent gallery indexing, semantic `LcdHeader` colors, and pulsing amber developing indicator on `LastPhotoThumbnail`.
> - **`v0.6.0–v0.6.2` — Grain Calibration, Film Filters & ISO-Priority Auto-Shutter:** Analytical 2D Gaussian variance-compensated film grain + opaque noise normalization (`FilmRenderer.swift`), category filter bar in `FilmSelectorDrawer` (`ALL`, `NEGATIVE`, `CINEMA`, `SLIDE`, `INSTANT`, `B&W`, `EXP`), and closed-loop `exposureTargetOffset` auto-shutter metering locked to each loaded film's box ISO (`setExposureAutoWithLockedIsoAsync`).
> - **`v0.7.0` — Film Sample Previews & Artist Attribution:** 21 curated `960×640` (3:2) analog sample photographs (`assets/films/samples/`), seamless quadratic bottom fade in `FilmInfoModal`, and flat warm-orange (`#FFAF52`, zero glow) photographer + analog camera attribution (`FilmSampleCredit`).
> - **`v0.8.0` — Embedded HEIC Film Stock Metadata:** Standard TIFF (`Software`, `ImageDescription`), EXIF (`UserComment`), and IPTC (`CaptionAbstract`, `Keywords`) film stock tagging written into every developed HEIC photo (visible natively in iOS Photos **"i"** info sheet & searchable).
> - **`v0.9.0–v0.9.3` — Pre-1.0 Release Candidates:** Consolidated RC (`v0.9.0`), RC2 (`v0.9.1`) polish (smooth 256px fade, native multi-photo Share `shareAssetsAsync`, zero-bias `CIRandomGenerator` grain, decoupled 30fps viewfinder, two-scale Black Mist Stage 0 softness), RC3 (`v0.9.2`) Phase A RAW tone fix & Debug pre-/post-LUT telemetry (`getCaptureToneStatsAsync`, real hardware `minISO` down to 25), and RC4 (`v0.9.3`) RAW `boostAmount = 0.60`, `1/30 s` handheld AUTO shutter cap with ISO push (`<= 3200`), actual EXIF ISO/shutter logging, and perceptual sRGB film grain.
> - **`v1.0.0` — First Standalone Release & Dual SideStore Sources:** Optional per-film pre-LUT RAW exposure offsets (`ortho-25: -1.0 EV`, `obsidian-100: -0.6 EV`, `noir-5222: -0.6 EV`), standalone Release `.ipa` (`com.miguelbarreto.obtura`, embedded JS bundle, zero Metro required) + side-by-side Debug `.ipa` (`com.miguelbarreto.obtura.debug`), GitHub Releases publishing, and auto-updating SideStore source feeds (`sidestore/release.json` & `sidestore/debug.json`).

## Feature Matrix

| Feature | Status |
|---|---|
| Native camera preview (local Swift module, `AVCaptureSession`, 100% clean viewfinder) | ✅ validated on iPhone |
| **FILM** mode (`v0.3.0–v0.8.0`): in-memory Bayer RAW (`CIRAWFilter`) → Metal GPU `FilmRenderer.swift` (`Optical Softening → Halation → Bloom → 33pt 3D LUT with print curve → Linear-calibrated Tone/Fade/Vignette → Variance-Compensated Perceptual Silver/Dye-Cloud Grain`) → clean HEIC with embedded film stock TIFF/EXIF/IPTC metadata, automatic HEIC fallback & untouched DNG safety net | ✅ (`v0.8.0`) |
| **Async Background Develop Queue (`v0.5.0`)**: shutter releases as soon as bytes are spooled to `Application Support/obtura-pending/`, serial GPU develop queue (max 3 pending; 1 under serious/critical thermals), `beginBackgroundTask`, unacked `UserDefaults` recovery, pulsing amber indicator on thumbnail | ✅ validated on iPhone |
| **RAW MANUAL** mode: pure, unprocessed **Bayer RAW (DNG)** capture with `0.5x` ultra-wide & non-destructive in-place DNG crop tags (Apple ProRAW completely excluded) | ✅ |
| Classic analog frame formats (`3:2 · 35mm` default, `4:3 · 645`, `4:5 · 4×5`, `1:1 · 6×6`, `16:9 · CINE`, `65:24 · XPAN`) in both `FILM` and `RAW MANUAL` modes | ✅ |
| Fluid 60fps horizontal `ZoomRuler`: logarithmic ticks, magnetic snap onto native optical lenses (`0.5x`, `1x`, telephoto `2x/3x/5x`), LED orange glow on optical stops, on-demand `OPTICAL` / `DIGITAL` badge, hardware `setZoomFactorAsync` | ✅ |
| Controls & unified semantic colors: `AUTO` (green + glow), fixed non-manual presets (orange + glow), `MANUAL` (white), `FLASH ON` (red + glow); 2-mode FILM `SHUTTER` (`AUTO` = ISO-priority auto-shutter locked to film box ISO via `setExposureAutoWithLockedIsoAsync` / `MANUAL` free shutter dial) | ✅ (`v0.6.2`) |
| Illustrated 21-film drawer (`FilmSelectorDrawer` with category filter tabs) + long-press `FilmInfoModal` expanding from card origin with 21 curated 3:2 sample photos, seamless fade & photographer/camera credits | ✅ (`v0.7.0`) |
| Mode-isolated fullscreen in-app gallery (**FILM** grouped & filterable by film stock with legacy ID fallback; **RAW** DNG-only), idempotent indexing by `assetId`, drag-to-select, horizontal pager, pinch/pan/double-tap zoom, 1600px HD previews, original-file Share Sheet, synced Photos deletion | ✅ |
| Debug-only **GPU Film Self-Test** (`/diagnostics`, 1.5s long-press on `OBTURA` nameplate): runs all 21 stocks on Metal GPU, verifies gray-ramp monotonicity, tonal floors, B&W grain separation, 12 MP render latency & thermal state, with JSON Share export | ✅ (`v0.4.0`) |
| Optical-viewfinder LED top plate, fine matte vulcanite grip, brushed-metal shutter knob, rule-of-thirds grid, `-180°..+180°` horizon level | ✅ validated on iPhone |

## Tech Stack & Rationale

| Layer | Choice | Why |
|---|---|---|
| UI & state | **TypeScript + React Native + Expo Router** (Expo SDK 58) | Fast live iteration via Metro without rebuilding native binaries for UI/UX work. |
| Camera, RAW & Film Engine | **Single local Swift module** (`modules/camera-native`, Expo Modules API) | Direct `AVFoundation` control, `CIRAWFilter` linear demosaic, Metal `CoreImage` film rendering, disk spooling + `beginBackgroundTask`, and `PhotoKit` asset management. |
| Gallery storage | `expo-file-system` (v58, bundled with SDK) | Persists Obtura's own gallery index (`obtura-gallery-index.json`) with strict FILM/RAW isolation and idempotent `assetId` recording. |
| Sensors | `expo-sensors` (Accelerometer, isolated in `LiveLevelOverlay`) | Full `-180°..+180°` horizon level with no gyro drift, no motion permission prompt, and zero full-screen re-renders. |
| Tests & Diagnostics | `jest-expo` + native `FilmSelfTest.swift` | **9 test suites (63 unit tests)** protecting LUTs, catalog, sample/credit parity, category filters, TS↔Swift parity, and async queue tracking, plus on-device Debug GPU self-test. |
| CI / iOS builds | GitHub Actions (`macos-26`, Xcode 26.6) → unsigned `.ipa` → Sideloadly | Enables iOS development from Windows with a free Apple ID and no Mac. |

See [`DECISIONS.md`](DECISIONS.md) for full architectural decision records and [`docs/LUT_EXPORT_SETTINGS.md`](docs/LUT_EXPORT_SETTINGS.md) for the 21-film Dehancer export table.

## Project Architecture

```
modules/
  camera-native/        Local Swift module (Expo Modules API): session, preview, async develop queue,
                        disk spool recovery, CIRAWFilter + Metal FilmRenderer, Debug FilmSelfTest, Photos
    ios/                CameraNativeModule.swift, CameraSessionController.swift, CameraPreviewView.swift,
                        PhotoLibrarySaver.swift, FilmRenderer.swift, FilmSelfTest.swift,
                        Resources/luts/*.cube (21 bundled 33pt LUTs with embedded print curves)
    src/                TypeScript bindings and shared native types
docs/
  LUT_EXPORT_SETTINGS.md  Dehancer 7.4.0 export matrix for all 21 bundled LUTs
assets/
  icon.png              Full-bleed 1024px brushed-metal Obtura Camera app icon
  textures/             brushed-metal.png (anodized aluminum) and leatherette.png (fine vulcanite grain)
  films/                icons/*.png (+ svg/) for 10 brand film canisters/reels; samples/*.jpg for all 21 3:2 film preview frames
src/
  app/                  Routes and screen composition only
    _layout.tsx         Global configuration (hidden status bar, dark canvas)
    index.tsx           Camera screen: composes hardware hooks, UI components, and interactive gestures
    diagnostics.tsx     Debug-only (__DEV__) GPU film self-test & 12 MP benchmark screen
  components/           Isolated UI components with zero hardware access
                        (LcdHeader, ShutterButton, RuleOfThirdsGrid, LevelIndicator, ModeSwitcher,
                         ModeActionBadge, LastPhotoThumbnail, ZoomRuler, ShutterSpeedDial, ManualSlider,
                         ManualControlsSheet, FilmSelectorDrawer, FilmInfoModal, ObturaGalleryModal,
                         FocusReticle, PermissionPrompt)
  hooks/                Hardware/storage communication with zero UI rendering
                        (useCameraSetup, useGyroscope, useManualControls, useCapture, useGallery)
  constants/            colors.ts (Canon AE-1 palette), filmProfiles.ts (21 curated film stocks & recipes), cameraOptions.ts
  types/                Shared TypeScript interfaces (camera.ts, ImageProcessor.ts extension contract)
  utils/                Pure functions + 9 Jest test suites (63 unit tests):
                        buildNativeFilmRecipe.ts, developTracking.ts, filmFilter.ts, formatShutterSpeed.ts,
                        galleryGrouping.ts, levelAngle.ts, zoomScale.ts
.github/workflows/
  ios-build.yml         Manual GitHub Actions workflow producing an unsigned Debug .ipa
```

**Layer Rules**
- `components/` **never access hardware** — they receive data and callbacks via props.
- `hooks/` **never render UI** — they interface with native modules, sensors, and filesystem.
- `app/` **only composes** hooks and components.
- `utils/` are **pure, unit-tested functions**.
- Strict TypeScript with **zero `any`**.

**Native Module API** (`modules/camera-native/src/CameraNativeModule.ts`):
`getPermissionsAsync`, `requestPermissionsAsync`, `startSessionAsync`, `stopSessionAsync`, `getLensesAsync`, `selectLensAsync`, `getCapabilitiesAsync`, `setZoomFactorAsync`, `setCaptureModeAsync`, `setFocusManualAsync`, `setFocusAutoAsync`, `focusAtPointAsync`, `setExposureManualAsync`, `setExposureAutoAsync`, `setExposureAutoWithLockedIsoAsync`, `setWhiteBalanceKelvinAsync`, `setWhiteBalanceAutoAsync`, `capturePhotoAsync` (Phase 1), `getDevelopStatusAsync`, `ackDevelopResultsAsync`, `getLatestThumbnailAsync`, `getAssetPreviewAsync`, `exportAssetForShareAsync`, `shareAssetsAsync`, `deleteAssetsAsync`, `runFilmSelfTestAsync` (Debug), plus `onCameraState`, `onCameraError`, `onDevelopComplete`, and `onDevelopFailed` events.

## Prerequisites & Windows Setup

- Windows with **Node.js 20.19+** (tested on Node 24) and **Git**.
- **GitHub CLI (`gh`)** authenticated with `repo` and `workflow` scopes.
- iPhone running **iOS 16.4+** and a data-capable USB cable (needed once to pair and enable Wi-Fi sync).
- **Sideloadly (64-bit)** + **iTunes desktop** + **iCloud desktop** (direct Apple web installers, **not** Microsoft Store).
- A **free Apple ID**.
- PC and iPhone on the **same Wi-Fi network** (or `--tunnel`).

```powershell
git clone https://github.com/Fjalarr/Obtura.git
cd Obtura
npm ci
npm run check      # tsc --noEmit + expo lint + jest
```

> Do not run `expo run:ios` locally or EAS Build — iOS binaries are built exclusively via GitHub Actions.

## Building iOS via GitHub Actions

iOS builds run on GitHub Actions (`macos-26`) producing unsigned `.ipa` binaries (signed on-device by SideStore or Sideloadly — no Apple certificates or secrets in CI):

- **[`.github/workflows/ci.yml`](.github/workflows/ci.yml):** Runs `npm run check` (`tsc`, `expo lint`, `jest`) on every push to `dev` and every PR to `main`.
- **[`.github/workflows/build-debug.yml`](.github/workflows/build-debug.yml):** Runs on pushes to `dev` (and manually), builds `Obtura-Debug.ipa` (`com.miguelbarreto.obtura.debug`), replaces the rolling `debug-latest` pre-release, updates `debug.json` on `gh-pages`, and validates the live feed + download URL.
- **[`.github/workflows/build-release.yml`](.github/workflows/build-release.yml):** Runs on `v*` tags on `main` (and manually as a pre-release), builds standalone `Obtura-Release.ipa` (`com.miguelbarreto.obtura`) with embedded JS bundle, publishes the GitHub Release, updates `release.json` on `gh-pages`, and validates the live feed + download URL.

## Install with SideStore

Obtura publishes two separate SideStore sources hosted on GitHub Pages so **Obtura (Release)** and **Obtura Debug** can coexist side-by-side:

| Channel | App / Bundle ID | Source URL | One-Tap SideStore Link |
| --- | --- | --- | --- |
| **Release** *(standalone — no Metro)* | `Obtura` (`com.miguelbarreto.obtura`) | `https://fjalarr.github.io/Obtura/release.json` | `sidestore://source?url=https%3A%2F%2Ffjalarr.github.io%2FObtura%2Frelease.json` |
| **Debug** *(dev client + `/diagnostics`)* | `Obtura Debug` (`com.miguelbarreto.obtura.debug`) | `https://fjalarr.github.io/Obtura/debug.json` | `sidestore://source?url=https%3A%2F%2Ffjalarr.github.io%2FObtura%2Fdebug.json` |

**How to add & install:**
1. Open **SideStore** on iPhone (with its VPN active) and open **Browse → Sources → `+`**.
2. Paste the **Release** source URL above (and optionally the **Debug** URL), or tap the one-tap button at `https://fjalarr.github.io/Obtura/`.
3. Open the added source, select **Obtura** (or **Obtura Debug**), and tap **GET / Install**.

**How updates work:**
- Every new build increments `buildVersion` (`CFBundleVersion`). SideStore checks the source feed and shows an **Update** notification/button — **updates are not installed silently**; tap **Update** inside SideStore to install in place while keeping your photos and settings.

**Release vs. Debug & Free Apple ID limits:**
- **Release (`Obtura`):** Fully standalone with embedded JS bundle — works offline/on the street with zero PC or Metro server.
- **Debug (`Obtura Debug`):** Includes `expo-dev-client` (requires Metro on PC to load JS) and the Debug `/diagnostics` GPU self-test screen.
- **Free Apple ID limits:** Sideloaded apps must be refreshed every **7 days** in SideStore and count toward Apple's **3 active sideloaded app limit** (SideStore itself counts as 1, leaving 2 slots — enough for Release + Debug side-by-side).

## Branches & Releases

- **`dev`:** Everyday development branch (unprotected). Every push runs `ci` and rebuilds the rolling `debug-latest` pre-release + `debug.json`.
- **`main`:** Protected default branch (requires PR from `dev` with green `ci` check; direct pushes, force pushes, and deletion are blocked).
- **Releases:** Pushing a `v*` tag (e.g. `v1.0.0`) on `main` builds and publishes a standalone Release + `release.json`. Manual `workflow_dispatch` runs and `-rc` tags publish as GitHub Pre-releases until confirmed on-device.

## Installing on iPhone with Sideloadly

1. Install **Sideloadly (64-bit)**, **iTunes desktop**, and **iCloud desktop** (non-Store versions).
2. Connect the iPhone over USB, unlock it, and tap **Trust This Computer** *(tip: enable "Sync with this iPhone over Wi-Fi" in iTunes so future updates don't need a cable)*.
3. Open Sideloadly, drag `build/Obtura-debug-unsigned.ipa` onto the IPA slot, enter your free Apple ID, and click **Start**.
4. On iPhone: **Settings → General → VPN & Device Management → your Apple ID → Trust**.
5. Enable **Developer Mode** (iOS 16+): **Settings → Privacy & Security → Developer Mode → On** → reboot and confirm.
6. Launch **Obtura**.

> ⚠️ **Free Apple ID signatures expire every 7 days.** Simply re-sign the same `.ipa` with Sideloadly — no new GitHub Actions build is needed.

## Running Metro & Connecting the Dev Client

```powershell
$env:REACT_NATIVE_PACKAGER_HOSTNAME = "<YOUR_PC_LAN_IP>"
npm start                 # same Wi-Fi network
# or:
npm run start:tunnel      # across networks / strict firewalls
```

In the iOS development client, tap **Enter URL manually** and enter `http://<YOUR_PC_LAN_IP>:8081`.

## Testing & On-Device GPU Self-Test

### Local Automated Suite (Jest + TypeScript + ESLint)

```powershell
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint (ESLint + React Compiler + no-explicit-any)
npm test            # jest (9 suites, 63 unit tests under src/utils/__tests__)
npm run check       # all of the above
```

Test suites cover:
- `lutIntegrity.test.ts` — structural, privacy-header, finite-range, and gray-ramp checks on all 21 `.cube` files.
- `filmProfiles.test.ts` — 21-stock catalog invariants, 1-to-1 `.cube` & 3:2 sample photo matching, artist/camera credits, grain/halation/bloom/tone ranges, B&W silver vs. color dye rules, and `opal-100` instant stock.
- `filmFilter.test.ts` — film drawer category filter logic across all 21 stocks.
- `nativeRecipe.test.ts` — exact `buildNativeFilmRecipe` key parity cross-checked directly against `CameraNativeModule.swift` (`FilmRecipeRecord`) and `FilmRenderer.swift` (`struct FilmRecipe`).
- `developTracking.test.ts` — pure state reducer for Phase 1/2 counts, `queueFull` at 3, duplicate event idempotency, and `statusSync`.
- `formatShutterSpeed.test.ts`, `galleryGrouping.test.ts`, `levelAngle.test.ts`, `zoomScale.test.ts`.

### On-Device GPU Film Self-Test (Debug Builds Only)

1. Launch a **Debug** `.ipa` build on iPhone (`__DEV__ === true`; completely disabled and redirected in Release builds).
2. **Press and hold the `OBTURA` nameplate** on the top-left of `LcdHeader` for **1.5 seconds** to open `/diagnostics`.
3. The screen renders a synthetic 24-patch chart (`1008×256`: 17 sRGB grays + 7 color/skin patches) through all 21 stocks on the real Metal GPU and displays:
   - **Summary card:** `N/21 OK`, total elapsed time, device `thermalState`, and **B&W Grain Separation** (`Noir/Obsidian ≥ 1.5x`, `Obsidian/Ortho ≥ 1.2x`).
   - **Per-film table:** `OK` (`✅` = non-null, matching dims, monotonic within `2/255`, `black <= 0.10`, `mid` in `0.35..0.80`, `white >= 0.78`), `BLK / MID / WHT` luminances, `GRAIN σ` (mid-gray luminance diff std-dev), and small-chart `MS`.
   - **`Measure 12 MP (3 films)`:** sequentially renders a `4032×3024` gradient through `Halogen 800T`, `Atelier 400`, and `Noir 5222` (freeing each 12 MP `CGImage` between runs) and reports `fullResMs` + `thermalState`.
   - **`Export JSON`:** shares the full structured telemetry report via the native iOS Share Sheet.

## Known Limitations

- **Pure Bayer RAW only (no Apple ProRAW):** Obtura intentionally targets unprocessed Bayer RAW (DNG) sensor data instead of Apple ProRAW's proprietary computational pipeline. Availability depends on what the active physical lens exposes via AVFoundation.
- **Fixed aperture:** iPhone lenses have fixed apertures, so `f/` is intentionally omitted from the LCD.
- **RAW white balance:** Kelvin locking sets the DNG "As Shot" neutral metadata rather than baking color shifts into raw sensor pixels.
- **Aspect/zoom crop math lives purely in Swift:** `CameraSessionController.swift` owns even-aligned Bayer/CIImage/DNG crop geometry (not duplicated in TypeScript).
- **7-day free signing limit** (free Apple ID restriction; no push/iCloud/paid entitlements).
- **App-scoped gallery:** The in-app gallery intentionally lists only photos captured inside Obtura.

## Alternative Build Options

- **EAS Build:** Cloud signing and builds, but requires a paid Apple Developer Program membership (\$99/year).
- **macOS + Xcode:** `npx expo run:ios --device` builds and signs directly with a free Apple ID locally.
- **GitHub Actions (current):** Free within Actions quota, unsigned `.ipa` + Sideloadly.

## Roadmap

Tracked via GitHub **Milestones & Issues**:
- [x] **`v0.1.0` — Prototype Foundation:** Expo SDK 58, local Swift `camera-native` module, FILM & RAW MANUAL modes, first `.ipa` validated on physical iPhone.
- [x] **`v0.2.0` — UX Polish, In-App Gallery & Native Film Foundation:** AE-1 materials, centered LED top plate, `ZoomRuler`, 6 analog aspect ratios, 21-film catalog + icons, card-origin `FilmInfoModal`, 3-mode FILM `SHUTTER`, unified semantic colors/glow, mode-isolated gallery, pure Bayer RAW (`#14`), initial `FilmRenderer.swift`.
- [x] **`v0.3.0` — RAW Film Engine & Color Science:** `opal-100` instant stock, in-RAM Bayer RAW (`CIRAWFilter`) FILM pipeline, IEC 61966-2-1 linear calibration, 21 print-curve `.cube` LUTs, Stage 0 optical softening.
- [x] **`v0.4.0` — Analog Texture, Grain Science & Quality Verification:** Calibrated vignette, silver vs. dye-cloud grain with perceptual sRGB bell mask, 59 Jest tests, Debug-only GPU `FilmSelfTest` diagnostics screen.
- [x] **`v0.5.0` — Async Capture Queue & Resilience:** Two-phase capture contract, serial background develop queue (cap 3 / thermal 1), `beginBackgroundTask`, `UserDefaults` unacked store, crash/background disk spool recovery, idempotent gallery, pulsing amber indicator.
- [x] **`v0.6.0–v0.6.2` — Grain Calibration, Film Filters & ISO-Priority Auto-Shutter:** Analytical 2D Gaussian variance-compensated film grain, category filter bar in `FilmSelectorDrawer`, and closed-loop ISO-locked auto-shutter metering (`setExposureAutoWithLockedIsoAsync`).
- [x] **`v0.7.0` — Film Sample Previews & Artist Attribution:** 21 curated `960×640` 3:2 sample photographs (`assets/films/samples/`), seamless bottom fade in `FilmInfoModal`, and flat `#FFAF52` photographer/camera credits.
- [x] **`v0.8.0` — Embedded HEIC Film Stock Metadata:** Standard TIFF/EXIF/IPTC film stock attribution embedded in developed HEIC files (visible in iOS Photos **"i"** info sheet & searchable).
- [ ] **`v0.9.0` — Pre-1.0 Release Candidate & Final Review:** Build & sideload `v0.9.0` `.ipa`, review sample previews + HEIC film metadata on iPhone, validate Bayer DNG in Lightroom Mobile (`#7`), and capture final README screenshots (`#9`) prior to `v1.0.0`.

## Commit Conventions

[Conventional Commits](https://www.conventionalcommits.org/), imperative English: `feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `test:`, `refactor:`.

## License & Non-Commercial Notice

Obtura's source code is licensed under the **GNU General Public License v3.0 ([LICENSE](LICENSE))**.

Obtura is a **strictly non-commercial, non-profit personal & community open-source project** — it is free, has no monetization, no subscriptions, and is not sold on the App Store. Film stock names are original Obtura creations inspired by classic analog emulsions; sample photographs in `assets/films/samples/` credit their respective photographers and cameras.
