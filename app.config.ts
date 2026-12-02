import type { ConfigContext, ExpoConfig } from 'expo/config';

import baseConfig from './app.json';

const BASE_BUNDLE_ID = baseConfig.expo.ios.bundleIdentifier;
const BASE_SCHEME = baseConfig.expo.scheme;

/**
 * Dynamic Expo config extending `app.json` for Release vs. Debug builds.
 *
 * Controlled via `APP_VARIANT`:
 * - `release` (default): `Obtura` (`com.miguelbarreto.obtura`, scheme `obtura`)
 * - `debug`: `Obtura Debug` (`com.miguelbarreto.obtura.debug`, scheme `obtura-debug`)
 *
 * `APP_BUILD_NUMBER` (e.g. `github.run_number`) sets `ios.buildNumber` so SideStore
 * always detects strictly increasing `CFBundleVersion` updates.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const isDebug = process.env.APP_VARIANT === 'debug';
  const buildNumber = process.env.APP_BUILD_NUMBER?.trim();
  const baseExpo = baseConfig.expo as ExpoConfig;

  return {
    ...config,
    ...baseExpo,
    name: isDebug ? 'Obtura Debug' : baseExpo.name,
    scheme: isDebug ? `${BASE_SCHEME}-debug` : BASE_SCHEME,
    icon: isDebug ? './assets/icon-debug.png' : baseExpo.icon,
    ios: {
      ...baseExpo.ios,
      bundleIdentifier: isDebug ? `${BASE_BUNDLE_ID}.debug` : BASE_BUNDLE_ID,
      ...(buildNumber ? { buildNumber } : {}),
    },
  };
};
