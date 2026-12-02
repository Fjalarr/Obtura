This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Obtura Project Rules & Persistent Workflow Memory

- **English everywhere in Git & GitHub:** All code, comments, commit messages (Conventional Commits), `README.md`, `PLAN.md`, `DECISIONS.md`, `HANDOFF.md`, workflow files, GitHub Milestones, Issues, and Labels MUST be written in **English** so the open-source repository stays accessible to everyone.
- **Open-source RAW philosophy (Pure Bayer RAW only):** `RAW MANUAL` mode outputs **pure, unprocessed Bayer RAW (DNG)** only — **no Apple ProRAW** (which bakes in proprietary computational processing). Never add ProRAW toggles or ProRAW-only features.
- **Post-capture film emulation only (No live viewfinder filter preview):** Keep `AVCaptureVideoPreviewLayer` completely clean with zero live LUT/shader rendering pass on the camera viewfinder (like Dazz Cam and Halide). Future film stocks (`ImageProcessor` + `filmProfiles.ts`) must run strictly post-capture after the shutter fires.
- **iOS Build & Test Workflow (Windows, no Mac, free Apple ID):** Never run `npx expo run:ios` locally or EAS Build. Native iOS binaries are built manually via `.github/workflows/ios-build.yml` (`workflow_dispatch`, unsigned Debug `.ipa`) and sideloaded via **Sideloadly**. TypeScript/asset changes iterate live via Metro (`npm start`).
- **End-of-Round Progress Sync Checklist:** Whenever the user wraps up a work round and asks to update progress on GitHub:
  1. Run `npm run check` (`tsc --noEmit` + `expo lint` + `jest`).
  2. Update `README.md`, `PLAN.md`, `DECISIONS.md`, and `HANDOFF.md` in English.
  3. Update GitHub **Milestones** and **Issues** (create/update/close issues in English reflecting everything completed and discovered; keep `v0.2.0` open until the user explicitly declares UX polish done).
  4. Commit with Conventional Commits and push to `origin/main` (only trigger `ios-build.yml` when native Swift/config changes actually need a new `.ipa` and the user asks for a build).
