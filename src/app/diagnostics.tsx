import { Redirect, router } from 'expo-router';
import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CameraNative, {
  type CaptureToneStats,
  type FilmSelfTestResult,
} from '../../modules/camera-native';

import { colors } from '@/constants/colors';
import { FILM_PROFILES, findFilmProfile } from '@/constants/filmProfiles';
import { buildNativeFilmRecipe } from '@/utils/buildNativeFilmRecipe';
import { formatShutterSpeed } from '@/utils/formatShutterSpeed';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

const FULL_RES_BENCHMARK_IDS = ['halogen-800t', 'atelier-400', 'noir-5222'] as const;

function formatThermalState(state: number): string {
  switch (state) {
    case 0:
      return 'Nominal';
    case 1:
      return 'Fair';
    case 2:
      return 'Serious';
    case 3:
      return 'Critical';
    default:
      return `Unknown (${state})`;
  }
}

function DiagnosticsScreenContent() {
  const [results, setResults] = React.useState<FilmSelfTestResult[]>([]);
  const [fullResResults, setFullResResults] = React.useState<FilmSelfTestResult[]>([]);
  const [captureToneStats, setCaptureToneStats] = React.useState<CaptureToneStats[]>([]);
  const [isRunningAll, setIsRunningAll] = React.useState(true);
  const [isRunningFullRes, setIsRunningFullRes] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const loadCaptureToneStats = React.useCallback(async () => {
    if (typeof CameraNative.getCaptureToneStatsAsync !== 'function') return;
    try {
      const stats = await CameraNative.getCaptureToneStatsAsync();
      setCaptureToneStats(stats);
    } catch {
      // Non-fatal: older native binary without getCaptureToneStatsAsync.
    }
  }, []);

  const runAllFilms = React.useCallback(async () => {
    if (!CameraNative.runFilmSelfTestAsync) {
      setError('Native runFilmSelfTestAsync is unavailable in this .ipa build.');
      setIsRunningAll(false);
      return;
    }
    setIsRunningAll(true);
    setError(null);
    try {
      const recipes = FILM_PROFILES.map((profile) => buildNativeFilmRecipe(profile));
      const output = await CameraNative.runFilmSelfTestAsync(recipes, false);
      setResults(output);
      await loadCaptureToneStats();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Self-test execution failed.');
    } finally {
      setIsRunningAll(false);
    }
  }, [loadCaptureToneStats]);

  const runFullResBenchmark = React.useCallback(async () => {
    if (!CameraNative.runFilmSelfTestAsync) {
      setError('Native runFilmSelfTestAsync is unavailable in this .ipa build.');
      return;
    }
    setIsRunningFullRes(true);
    setError(null);
    try {
      const profiles = FULL_RES_BENCHMARK_IDS.map((id) => findFilmProfile(id)).filter(
        (profile): profile is NonNullable<typeof profile> => profile !== undefined,
      );
      const recipes = profiles.map((profile) => buildNativeFilmRecipe(profile));
      const output = await CameraNative.runFilmSelfTestAsync(recipes, true);
      setFullResResults(output);
    } catch (err) {
      setError(err instanceof Error ? err.message : '12 MP benchmark failed.');
    } finally {
      setIsRunningFullRes(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function runInitialSelfTest() {
      const nativeRun = CameraNative.runFilmSelfTestAsync;
      if (!nativeRun) {
        if (!cancelled) {
          setError('Native runFilmSelfTestAsync is unavailable in this .ipa build.');
          setIsRunningAll(false);
        }
        return;
      }
      try {
        const recipes = FILM_PROFILES.map((profile) => buildNativeFilmRecipe(profile));
        const output = await nativeRun(recipes, false);
        const stats =
          typeof CameraNative.getCaptureToneStatsAsync === 'function'
            ? await CameraNative.getCaptureToneStatsAsync().catch(() => [])
            : [];
        if (!cancelled) {
          setResults(output);
          setCaptureToneStats(stats);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Self-test execution failed.');
        }
      } finally {
        if (!cancelled) {
          setIsRunningAll(false);
        }
      }
    }

    void runInitialSelfTest();
    return () => {
      cancelled = true;
    };
  }, []);

  const okCount = React.useMemo(
    () => results.filter((r) => r.ok).length,
    [results],
  );
  const totalElapsedMs = React.useMemo(
    () => results.reduce((sum, r) => sum + r.elapsedMs, 0),
    [results],
  );
  const latestThermal =
    fullResResults[fullResResults.length - 1]?.thermalState ??
    results[results.length - 1]?.thermalState ??
    null;

  const grainCheck = React.useMemo(() => {
    const noir = results.find((r) => r.filmId === 'noir-5222');
    const obsidian = results.find((r) => r.filmId === 'obsidian-100');
    const ortho = results.find((r) => r.filmId === 'ortho-25');
    if (!noir || !obsidian || !ortho || obsidian.grainStdDev <= 0 || ortho.grainStdDev <= 0) {
      return null;
    }
    const noirVsObsidian = noir.grainStdDev / obsidian.grainStdDev;
    const obsidianVsOrtho = obsidian.grainStdDev / ortho.grainStdDev;
    const passed = noirVsObsidian >= 1.5 && obsidianVsOrtho >= 1.2;
    return { noirVsObsidian, obsidianVsOrtho, passed };
  }, [results]);

  const handleExportJson = React.useCallback(async () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      summary: {
        totalFilms: results.length,
        okCount,
        totalElapsedMs: Number(totalElapsedMs.toFixed(1)),
        thermalState: latestThermal,
        grainDifferentiation: grainCheck,
      },
      films: results,
      fullResBenchmark: fullResResults,
      captureToneStats,
    };
    try {
      await Share.share({
        title: 'Obtura GPU Film Self-Test Report',
        message: JSON.stringify(payload, null, 2),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export JSON.');
    }
  }, [
    captureToneStats,
    fullResResults,
    grainCheck,
    latestThermal,
    okCount,
    results,
    totalElapsedMs,
  ]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>GPU FILM SELF-TEST</Text>
          <Text style={styles.subtitle}>DEBUG ONLY · METAL CORE IMAGE PIPELINE</Text>
        </View>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Close diagnostics"
        >
          <Text style={styles.backButtonText}>CLOSE</Text>
        </Pressable>
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>PASSING</Text>
            <Text
              style={[
                styles.summaryValue,
                okCount === FILM_PROFILES.length && results.length === FILM_PROFILES.length
                  ? styles.okText
                  : styles.warnText,
              ]}
            >
              {okCount}/{FILM_PROFILES.length} OK
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>TOTAL TIME</Text>
            <Text style={styles.summaryValue}>{totalElapsedMs.toFixed(0)} ms</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>THERMAL</Text>
            <Text style={styles.summaryValue}>
              {latestThermal !== null ? formatThermalState(latestThermal) : '--'}
            </Text>
          </View>
        </View>

        {grainCheck ? (
          <View style={styles.grainCheckRow}>
            <Text style={styles.grainCheckText}>
              {grainCheck.passed ? '✅' : '⚠️'} B&W Grain Separation · Noir/Obsidian{' '}
              {grainCheck.noirVsObsidian.toFixed(2)}x (≥1.5x) · Obsidian/Ortho{' '}
              {grainCheck.obsidianVsOrtho.toFixed(2)}x (≥1.2x)
            </Text>
          </View>
        ) : null}

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => void runAllFilms()}
            disabled={isRunningAll || isRunningFullRes}
            style={({ pressed }) => [
              styles.actionButton,
              (isRunningAll || isRunningFullRes) && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.actionButtonText}>
              {isRunningAll ? 'Running 21...' : 'Re-run All 21'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void runFullResBenchmark()}
            disabled={isRunningAll || isRunningFullRes}
            style={({ pressed }) => [
              styles.actionButton,
              styles.accentButton,
              (isRunningAll || isRunningFullRes) && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.actionButtonText, styles.accentButtonText]}>
              {isRunningFullRes ? 'Benchmarking...' : 'Measure 12 MP (3 films)'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleExportJson()}
            disabled={results.length === 0}
            style={({ pressed }) => [
              styles.actionButton,
              results.length === 0 && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.actionButtonText}>Export JSON</Text>
          </Pressable>
        </View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {fullResResults.length > 0 ? (
        <View style={styles.benchmarkCard}>
          <Text style={styles.sectionTitle}>12 MP FULL-RES BENCHMARK (4032×3024)</Text>
          {fullResResults.map((item) => {
            const profile = findFilmProfile(item.filmId);
            return (
              <View key={item.filmId} style={styles.benchmarkRow}>
                <Text style={styles.benchmarkName}>{profile?.name ?? item.filmId}</Text>
                <Text style={styles.benchmarkValue}>
                  {item.fullResMs !== undefined && item.fullResMs !== null
                    ? `${item.fullResMs.toFixed(0)} ms`
                    : '--'}{' '}
                  · {formatThermalState(item.thermalState)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {captureToneStats.length > 0 ? (
        <View style={styles.benchmarkCard}>
          <Text style={styles.sectionTitle}>
            RECENT RAW CAPTURES · PRE → POST LUT (p5/p50/p99 · ≥1%)
          </Text>
          {captureToneStats.slice(0, 6).map((shot) => (
            <View key={`${shot.timestamp}-${shot.filmId}`} style={styles.captureStatRow}>
              <Text style={styles.benchmarkName} numberOfLines={1}>
                {shot.filmName} · ISO {Math.round(shot.iso)} ·{' '}
                {formatShutterSpeed(shot.exposureDurationSeconds)} · b=
                {shot.boostAmount.toFixed(2)}
              </Text>
              <Text style={styles.captureStatValue}>
                pre {shot.preLut.p5.toFixed(2)}/{shot.preLut.p50.toFixed(2)}/
                {shot.preLut.p99.toFixed(2)} ({shot.preLut.pctGte1.toFixed(1)}%) → post{' '}
                {shot.postLut.p5.toFixed(2)}/{shot.postLut.p50.toFixed(2)}/
                {shot.postLut.p99.toFixed(2)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.tableHeader}>
        <Text style={[styles.colFilm, styles.headerText]}>FILM</Text>
        <Text style={[styles.colStatus, styles.headerText]}>OK</Text>
        <Text style={[styles.colTones, styles.headerText]}>BLK / MID / WHT</Text>
        <Text style={[styles.colGrain, styles.headerText]}>GRAIN σ</Text>
        <Text style={[styles.colTime, styles.headerText]}>MS</Text>
      </View>

      {isRunningAll && results.length === 0 ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator color={colors.lcdOrange} />
          <Text style={styles.loaderText}>Rendering 21 film stocks on Metal GPU...</Text>
        </View>
      ) : (
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {results.map((item) => {
            const profile = findFilmProfile(item.filmId);
            return (
              <View key={item.filmId} style={styles.row}>
                <Text style={styles.colFilm} numberOfLines={1}>
                  {profile?.name ?? item.filmId}
                </Text>
                <Text style={styles.colStatus}>{item.ok ? '✅' : '❌'}</Text>
                <Text style={styles.colTones}>
                  {item.blackLuma.toFixed(2)}/{item.midLuma.toFixed(2)}/{item.whiteLuma.toFixed(2)}
                </Text>
                <Text style={styles.colGrain}>{item.grainStdDev.toFixed(4)}</Text>
                <Text style={styles.colTime}>{item.elapsedMs.toFixed(0)}</Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

export default function DiagnosticsScreen() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }
  return <DiagnosticsScreenContent />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.black,
    paddingHorizontal: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  title: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  subtitle: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 9,
    letterSpacing: 1,
    marginTop: 2,
  },
  backButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    backgroundColor: colors.bodyRaised,
  },
  backButtonText: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  summaryCard: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryItem: {
    flex: 1,
  },
  summaryLabel: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 9,
    letterSpacing: 0.8,
  },
  summaryValue: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  okText: {
    color: colors.levelOk,
  },
  warnText: {
    color: colors.lcdOrange,
  },
  grainCheckRow: {
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  grainCheckText: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
  },
  actionButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    backgroundColor: colors.leatherette,
  },
  accentButton: {
    borderColor: colors.lcdOrange,
  },
  actionButtonText: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  accentButtonText: {
    color: colors.lcdOrange,
  },
  errorBox: {
    marginTop: 8,
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.shutterRed,
    backgroundColor: 'rgba(255, 59, 48, 0.14)',
  },
  errorText: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  benchmarkCard: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.lcdOrange,
    gap: 4,
  },
  sectionTitle: {
    color: colors.lcdOrange,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 2,
  },
  benchmarkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  benchmarkName: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  benchmarkValue: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  captureStatRow: {
    gap: 2,
    paddingVertical: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  captureStatValue: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    marginTop: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerText: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  colFilm: {
    flex: 1.4,
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    paddingRight: 4,
  },
  colStatus: {
    width: 24,
    textAlign: 'center',
    fontSize: 11,
  },
  colTones: {
    flex: 1.3,
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  colGrain: {
    width: 56,
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  colTime: {
    width: 38,
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  loaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loaderText: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.72,
  },
});
