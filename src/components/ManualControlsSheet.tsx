import { useState } from 'react';
import {
  Animated,
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ManualSlider } from '@/components/ManualSlider';
import { ShutterSpeedDial } from '@/components/ShutterSpeedDial';
import {
  ASPECT_RATIO_OPTIONS,
  getAspectRatioOption,
  ISO_MAX,
  ISO_MIN,
  ISO_STOPS,
  KELVIN_MAX,
  KELVIN_MIN,
  KELVIN_STEP,
  WHITE_BALANCE_PRESETS,
} from '@/constants/cameraOptions';
import { colors } from '@/constants/colors';
import type { FilmProfile } from '@/constants/filmProfiles';
import type {
  AspectRatioId,
  CameraCapabilities,
  CaptureMode,
  FlashMode,
  ManualControlState,
} from '@/types/camera';
import { formatShutterSpeed } from '@/utils/formatShutterSpeed';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

const SCREEN_WIDTH = Dimensions.get('window').width;

export const CONTROLS_SHEET_HEIGHT = 272;

type ControlTab = 'shutter' | 'iso' | 'focus' | 'wb' | 'ratio' | 'flash';
type SemanticTone = 'auto' | 'fixed' | 'manual' | 'red';

export interface ManualControlsSheetProps {
  /** Animated progress: 0 = closed, 1 = open. */
  progress: Animated.Value;
  isOpen: boolean;
  mode: CaptureMode;
  aspectRatio: AspectRatioId;
  activeFilmProfile?: FilmProfile | null;
  controls: ManualControlState;
  capabilities: CameraCapabilities;
  onClose: () => void;
  onChangeAspectRatio: (ratio: AspectRatioId) => void;
  onChangeFlash: (flashMode: FlashMode) => void;
  onChangeShutter: (seconds: number) => void;
  onChangeIso: (iso: number) => void;
  onExposureAuto: () => void;
  onChangeFocus: (position: number) => void;
  onFocusAuto: () => void;
  onChangeKelvin: (kelvin: number) => void;
  onWhiteBalanceAuto: () => void;
  onResetAll: () => void;
}

const FLASH_OPTIONS: readonly { value: FlashMode; label: string }[] = [
  { value: 'off', label: 'OFF' },
  { value: 'auto', label: 'AUTO' },
  { value: 'on', label: 'ON' },
];

/**
 * Interactive bottom drawer controlled by an external `Animated.Value` so
 * vertical swipe gestures anywhere on screen move the panel smoothly in real time.
 *
 * Modes & tabs:
 * - FILM mode: SHUTTER (AUTO = film's recommended speed & box ISO / MANUAL with film ISO lock), FOCUS, FLASH, RATIO.
 * - RAW MANUAL mode: SHUTTER (AUTO / MANUAL), ISO, FOCUS, WB, RATIO, FLASH.
 *
 * Unified semantic color system:
 * - AUTO modes: green + subtle glyph glow
 * - Non-manual fixed modes / presets (WB presets, RATIO, FLASH OFF): orange + subtle glyph glow
 * - MANUAL modes: crisp white
 * - FLASH ON: red + glow
 */
export function ManualControlsSheet({
  progress,
  isOpen,
  mode,
  aspectRatio,
  activeFilmProfile = null,
  controls,
  capabilities,
  onClose,
  onChangeAspectRatio,
  onChangeFlash,
  onChangeShutter,
  onChangeIso,
  onExposureAuto,
  onChangeFocus,
  onFocusAuto,
  onChangeKelvin,
  onWhiteBalanceAuto,
  onResetAll,
}: ManualControlsSheetProps) {
  const [selectedTab, setSelectedTab] = useState<ControlTab>('shutter');

  const isFilmMode = mode === 'film';
  const hasLoadedFilm = isFilmMode && activeFilmProfile !== null;
  const filmAllowedTabs: readonly ControlTab[] = [
    'shutter',
    'focus',
    'flash',
    'ratio',
  ];
  const activeTab: ControlTab = isFilmMode
    ? filmAllowedTabs.includes(selectedTab)
      ? selectedTab
      : 'shutter'
    : selectedTab;

  const isoOptions = ISO_STOPS.filter(
    (iso) =>
      iso >= Math.max(ISO_MIN, capabilities.minIso) &&
      iso <= Math.min(ISO_MAX, capabilities.maxIso),
  );
  const availableIsos = isoOptions.length > 0 ? isoOptions : ISO_STOPS;

  const flashShort =
    controls.flashMode === 'on'
      ? 'ON'
      : controls.flashMode === 'auto'
        ? 'AUTO'
        : 'OFF';

  const flashTone: SemanticTone =
    controls.flashMode === 'auto'
      ? 'auto'
      : controls.flashMode === 'on'
        ? 'red'
        : 'fixed';

  const exposureTone: SemanticTone =
    controls.exposureMode === 'auto' ? 'auto' : 'manual';

  const focusTone: SemanticTone =
    controls.focusMode === 'auto' ? 'auto' : 'manual';

  const matchedWbPreset =
    controls.whiteBalanceMode === 'manual'
      ? WHITE_BALANCE_PRESETS.find(
          (preset) => Math.abs(controls.whiteBalanceKelvin - preset.kelvin) <= 50,
        )
      : undefined;

  const wbTone: SemanticTone =
    controls.whiteBalanceMode === 'auto'
      ? 'auto'
      : matchedWbPreset
        ? 'fixed'
        : 'manual';

  const shutterTabValue =
    controls.exposureMode === 'auto'
      ? 'AUTO'
      : formatShutterSpeed(controls.shutterSpeedSeconds);

  const tabs: {
    id: ControlTab;
    label: string;
    value: string;
    tone: SemanticTone;
  }[] = isFilmMode
    ? [
        {
          id: 'shutter',
          label: 'SHUTTER',
          value: shutterTabValue,
          tone: exposureTone,
        },
        {
          id: 'focus',
          label: 'FOCUS',
          value:
            controls.focusMode === 'auto'
              ? 'AUTO'
              : controls.focusPosition.toFixed(2),
          tone: focusTone,
        },
        {
          id: 'flash',
          label: 'FLASH',
          value: flashShort,
          tone: flashTone,
        },
        {
          id: 'ratio',
          label: 'RATIO',
          value: aspectRatio,
          tone: 'fixed',
        },
      ]
    : [
        {
          id: 'shutter',
          label: 'SHUTTER',
          value:
            controls.exposureMode === 'auto'
              ? 'AUTO'
              : formatShutterSpeed(controls.shutterSpeedSeconds),
          tone: exposureTone,
        },
        {
          id: 'iso',
          label: 'ISO',
          value: controls.exposureMode === 'auto' ? 'AUTO' : `${controls.iso}`,
          tone: exposureTone,
        },
        {
          id: 'focus',
          label: 'FOCUS',
          value:
            controls.focusMode === 'auto'
              ? 'AUTO'
              : controls.focusPosition.toFixed(2),
          tone: focusTone,
        },
        {
          id: 'wb',
          label: 'WB',
          value:
            controls.whiteBalanceMode === 'auto'
              ? 'AUTO'
              : `${controls.whiteBalanceKelvin}K`,
          tone: wbTone,
        },
        {
          id: 'ratio',
          label: 'RATIO',
          value: aspectRatio,
          tone: 'fixed',
        },
        {
          id: 'flash',
          label: 'FLASH',
          value: flashShort,
          tone: flashTone,
        },
      ];

  const activeRatioOption = getAspectRatioOption(aspectRatio);

  const getValueStyle = (tone: SemanticTone) => {
    switch (tone) {
      case 'auto':
        return styles.valueAuto;
      case 'fixed':
        return styles.valueFixed;
      case 'red':
        return styles.valueRed;
      case 'manual':
      default:
        return styles.valueManual;
    }
  };

  const getActiveTabBorder = (tone: SemanticTone) => {
    switch (tone) {
      case 'auto':
        return styles.tabPillActiveAuto;
      case 'fixed':
        return styles.tabPillActiveFixed;
      case 'red':
        return styles.tabPillActiveRed;
      case 'manual':
      default:
        return styles.tabPillActiveManual;
    }
  };

  // Keep identical animated property shapes across modes so iOS Fabric never
  // retains stale opacity/transform values across mode switches.
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [isFilmMode ? 0 : SCREEN_WIDTH * 0.36, 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [isFilmMode ? CONTROLS_SHEET_HEIGHT : 72, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [isFilmMode ? 1 : 0.22, 1],
  });
  const opacity = progress.interpolate({
    inputRange: [0, isFilmMode ? 0.04 : 0.25, 1],
    outputRange: [0, isFilmMode ? 1 : 0.85, 1],
  });

  return (
    <Animated.View
      pointerEvents={isOpen ? 'auto' : 'none'}
      style={[
        styles.sheet,
        {
          opacity,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    >
      {/* Drag handle + compact header */}
      <View style={styles.handleArea}>
        <View style={styles.handleBar} />
        <View style={styles.sheetHeaderRow}>
          <View style={styles.titleRow}>
            <Text style={styles.sheetTitle}>
              {isFilmMode ? 'FILM CONTROLS' : 'RAW MANUAL'}
            </Text>
            <View
              style={[
                styles.formatPill,
                isFilmMode && !activeFilmProfile
                  ? styles.formatPillAuto
                  : styles.formatPillFixed,
              ]}
            >
              <Text
                style={
                  isFilmMode && !activeFilmProfile
                    ? styles.formatPillTextAuto
                    : styles.formatPillTextFixed
                }
              >
                {isFilmMode
                  ? (activeFilmProfile?.name.toUpperCase() ?? 'iOS AUTO')
                  : capabilities.supportsRaw
                    ? 'Bayer DNG'
                    : 'NO RAW'}
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={onResetAll}
              style={[styles.smallActionBtn, styles.smallActionAutoBtn]}
            >
              <Text style={styles.smallActionAutoText}>AUTO</Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.smallActionBtn}>
              <Text style={styles.smallActionText}>DONE</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Compact parameter selector tabs */}
      <View style={styles.tabRow}>
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setSelectedTab(tab.id)}
              style={[
                styles.tabPill,
                selected ? getActiveTabBorder(tab.tone) : undefined,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Text style={styles.tabLabel}>{tab.label}</Text>
              <Text
                style={[styles.tabValue, getValueStyle(tab.tone)]}
                numberOfLines={1}
              >
                {tab.value}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Active control area */}
      <View style={styles.controlStage}>
        {activeTab === 'shutter' ? (
          <View style={styles.stageContent}>
            <View style={styles.stageHeader}>
              <Text style={styles.stageTitle}>
                {hasLoadedFilm
                  ? `SHUTTER · ISO ${activeFilmProfile.boxSpeed} FILM`
                  : 'SHUTTER SPEED'}
              </Text>
              <Text style={getValueStyle(exposureTone)}>
                {controls.exposureMode === 'auto'
                  ? 'AUTO'
                  : formatShutterSpeed(controls.shutterSpeedSeconds)}
              </Text>
            </View>

            {/* Exposure mode switcher: AUTO (green; meters shutter for film ISO when loaded) | MANUAL (white) */}
            <View style={styles.modeSwitchBar}>
              <Pressable
                onPress={onExposureAuto}
                accessibilityRole="button"
                accessibilityState={{ selected: controls.exposureMode === 'auto' }}
                style={[
                  styles.modeSwitchOption,
                  controls.exposureMode === 'auto'
                    ? styles.modeOptionAutoActive
                    : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.modeSwitchText,
                    controls.exposureMode === 'auto'
                      ? styles.valueAuto
                      : undefined,
                  ]}
                >
                  AUTO
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onChangeShutter(controls.shutterSpeedSeconds)}
                accessibilityRole="button"
                accessibilityState={{ selected: controls.exposureMode === 'manual' }}
                style={[
                  styles.modeSwitchOption,
                  controls.exposureMode === 'manual'
                    ? styles.modeOptionManualActive
                    : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.modeSwitchText,
                    controls.exposureMode === 'manual'
                      ? styles.valueManual
                      : undefined,
                  ]}
                >
                  MANUAL
                </Text>
              </Pressable>
            </View>

            {controls.exposureMode === 'manual' ? (
              <ShutterSpeedDial
                selectedSeconds={controls.shutterSpeedSeconds}
                isAuto={false}
                showAutoChip={false}
                recommendedSeconds={
                  hasLoadedFilm ? activeFilmProfile.recommendedShutterSeconds : null
                }
                minSeconds={capabilities.minExposureDurationSeconds}
                maxSeconds={capabilities.maxExposureDurationSeconds}
                onSelectAuto={onExposureAuto}
                onSelectSeconds={onChangeShutter}
              />
            ) : hasLoadedFilm ? (
              <Text style={styles.autoModeHint}>
                {`Auto shutter · metered live for ISO ${activeFilmProfile.boxSpeed} (${activeFilmProfile.name})`}
              </Text>
            ) : (
              <Text style={styles.autoModeHint}>
                Auto exposure active · sensor meters light automatically
              </Text>
            )}
          </View>
        ) : null}

        {activeTab === 'iso' && !isFilmMode ? (
          <View style={styles.stageContent}>
            <View style={styles.stageHeader}>
              <Text style={styles.stageTitle}>ISO SENSITIVITY</Text>
              <Text style={getValueStyle(exposureTone)}>
                {controls.exposureMode === 'auto'
                  ? 'AUTO'
                  : `ISO ${controls.iso}`}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              <Pressable
                onPress={onExposureAuto}
                style={[
                  styles.chip,
                  controls.exposureMode === 'auto'
                    ? styles.chipActiveAuto
                    : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    controls.exposureMode === 'auto'
                      ? styles.valueAuto
                      : undefined,
                  ]}
                >
                  AUTO
                </Text>
              </Pressable>

              {availableIsos.map((isoValue) => {
                const selected =
                  controls.exposureMode === 'manual' &&
                  Math.abs(controls.iso - isoValue) <= 5;
                return (
                  <Pressable
                    key={isoValue}
                    onPress={() => onChangeIso(isoValue)}
                    style={[
                      styles.chip,
                      selected ? styles.chipActiveManual : undefined,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected ? styles.valueManual : undefined,
                      ]}
                    >
                      {isoValue}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeTab === 'focus' ? (
          <View style={styles.stageContent}>
            <View style={styles.stageHeader}>
              <Text style={styles.stageTitle}>FOCUS</Text>
              <Text style={getValueStyle(focusTone)}>
                {controls.focusMode === 'auto'
                  ? 'AUTO'
                  : controls.focusPosition.toFixed(2)}
              </Text>
            </View>

            <View style={styles.modeSwitchBar}>
              <Pressable
                onPress={onFocusAuto}
                accessibilityRole="button"
                accessibilityState={{ selected: controls.focusMode === 'auto' }}
                style={[
                  styles.modeSwitchOption,
                  controls.focusMode === 'auto'
                    ? styles.modeOptionAutoActive
                    : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.modeSwitchText,
                    controls.focusMode === 'auto' ? styles.valueAuto : undefined,
                  ]}
                >
                  AUTO
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onChangeFocus(controls.focusPosition)}
                disabled={!capabilities.supportsManualFocus}
                accessibilityRole="button"
                accessibilityState={{ selected: controls.focusMode === 'manual' }}
                style={[
                  styles.modeSwitchOption,
                  controls.focusMode === 'manual'
                    ? styles.modeOptionManualActive
                    : undefined,
                  !capabilities.supportsManualFocus
                    ? styles.disabledOption
                    : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.modeSwitchText,
                    controls.focusMode === 'manual'
                      ? styles.valueManual
                      : undefined,
                  ]}
                >
                  MANUAL
                </Text>
              </Pressable>
            </View>

            {controls.focusMode === 'manual' ? (
              <ManualSlider
                value={controls.focusPosition}
                min={0}
                max={1}
                step={0.01}
                leftLabel="0 · MACRO"
                rightLabel="∞ · 1"
                accentColor={colors.textPrimary}
                disabled={!capabilities.supportsManualFocus}
                onChange={onChangeFocus}
              />
            ) : (
              <Text style={styles.autoModeHint}>
                Autofocus active · tap viewfinder to focus
              </Text>
            )}
          </View>
        ) : null}

        {activeTab === 'wb' && !isFilmMode ? (
          <View style={styles.stageContent}>
            <View style={styles.stageHeader}>
              <Text style={styles.stageTitle}>WHITE BALANCE</Text>
              <View style={styles.inlineHeaderRight}>
                <Text style={getValueStyle(wbTone)}>
                  {controls.whiteBalanceMode === 'auto'
                    ? 'AUTO'
                    : `${controls.whiteBalanceKelvin}K`}
                </Text>
                <Pressable
                  onPress={onWhiteBalanceAuto}
                  style={[
                    styles.autoPill,
                    controls.whiteBalanceMode === 'auto'
                      ? styles.autoPillActive
                      : undefined,
                  ]}
                >
                  <Text
                    style={[
                      styles.autoPillText,
                      controls.whiteBalanceMode === 'auto'
                        ? styles.valueAuto
                        : undefined,
                    ]}
                  >
                    AUTO
                  </Text>
                </Pressable>
              </View>
            </View>

            <ManualSlider
              value={controls.whiteBalanceKelvin}
              min={Math.max(KELVIN_MIN, capabilities.minWhiteBalanceKelvin)}
              max={Math.min(KELVIN_MAX, capabilities.maxWhiteBalanceKelvin)}
              step={KELVIN_STEP}
              leftLabel="2500K · Warm"
              rightLabel="9000K · Cool"
              accentColor={
                wbTone === 'fixed' ? colors.lcdOrange : colors.textPrimary
              }
              onChange={onChangeKelvin}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetsRow}
            >
              {WHITE_BALANCE_PRESETS.map((preset) => {
                const selected =
                  controls.whiteBalanceMode === 'manual' &&
                  Math.abs(controls.whiteBalanceKelvin - preset.kelvin) <= 50;
                return (
                  <Pressable
                    key={preset.kelvin}
                    onPress={() => onChangeKelvin(preset.kelvin)}
                    style={[
                      styles.presetChip,
                      selected ? styles.presetChipActiveFixed : undefined,
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        selected ? styles.valueFixed : undefined,
                      ]}
                    >
                      {preset.label} {preset.kelvin}K
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeTab === 'ratio' ? (
          <View style={styles.stageContent}>
            <View style={styles.stageHeader}>
              <Text style={styles.stageTitle}>FRAME FORMAT</Text>
              <Text style={styles.valueFixed}>
                {activeRatioOption.label} · {activeRatioOption.formatName}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.ratioScrollRow}
            >
              {ASPECT_RATIO_OPTIONS.map((opt) => {
                const selected = aspectRatio === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => onChangeAspectRatio(opt.id)}
                    style={[
                      styles.ratioBtn,
                      selected ? styles.ratioBtnActive : undefined,
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                  >
                    <Text
                      style={[
                        styles.ratioLabel,
                        selected ? styles.valueFixed : undefined,
                      ]}
                    >
                      {opt.label}
                    </Text>
                    <Text
                      style={[
                        styles.ratioMm,
                        selected ? styles.ratioMmActive : undefined,
                      ]}
                      numberOfLines={1}
                    >
                      {opt.mmEquivalent}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeTab === 'flash' ? (
          <View style={styles.stageContent}>
            <View style={styles.stageHeader}>
              <Text style={styles.stageTitle}>FLASH MODE</Text>
              <Text style={getValueStyle(flashTone)}>⚡ {flashShort}</Text>
            </View>
            <View style={styles.segmentedRow}>
              {FLASH_OPTIONS.map((opt) => {
                const selected = controls.flashMode === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => onChangeFlash(opt.value)}
                    style={[
                      styles.segBtn,
                      selected
                        ? opt.value === 'auto'
                          ? styles.segBtnActiveAuto
                          : opt.value === 'on'
                            ? styles.segBtnActiveRed
                            : styles.segBtnActiveFixed
                        : undefined,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segBtnText,
                        selected
                          ? opt.value === 'auto'
                            ? styles.valueAuto
                            : opt.value === 'on'
                              ? styles.valueRed
                              : styles.valueFixed
                          : undefined,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: CONTROLS_SHEET_HEIGHT,
    backgroundColor: 'rgba(11, 11, 13, 0.92)',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1.5,
    borderColor: colors.chromeDark,
    paddingBottom: 22,
  },
  handleArea: {
    paddingTop: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 6,
  },
  handleBar: {
    alignSelf: 'center',
    width: 38,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: colors.chromeDark,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetTitle: {
    color: colors.chromeLight,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  formatPill: {
    backgroundColor: colors.lcdBackground,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  formatPillAuto: {
    borderColor: 'rgba(92, 255, 122, 0.5)',
  },
  formatPillFixed: {
    borderColor: 'rgba(255, 154, 46, 0.5)',
  },
  formatPillTextAuto: {
    color: '#73FF8E',
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    textShadowColor: 'rgba(92, 255, 122, 0.65)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  formatPillTextFixed: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    textShadowColor: 'rgba(255, 154, 46, 0.65)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallActionBtn: {
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  smallActionAutoBtn: {
    backgroundColor: colors.lcdBackground,
    borderColor: 'rgba(92, 255, 122, 0.55)',
  },
  smallActionAutoText: {
    color: '#73FF8E',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    textShadowColor: 'rgba(92, 255, 122, 0.65)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  smallActionText: {
    color: colors.chromeLight,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  tabPill: {
    flex: 1,
    backgroundColor: 'rgba(24, 24, 28, 0.9)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.divider,
    paddingVertical: 5,
    paddingHorizontal: 2,
    alignItems: 'center',
    gap: 2,
  },
  tabPillActiveAuto: {
    backgroundColor: colors.lcdBackground,
    borderColor: colors.lcdGreen,
  },
  tabPillActiveFixed: {
    backgroundColor: colors.leatherette,
    borderColor: colors.lcdOrange,
  },
  tabPillActiveManual: {
    backgroundColor: colors.leatherette,
    borderColor: colors.textPrimary,
  },
  tabPillActiveRed: {
    backgroundColor: 'rgba(255, 59, 48, 0.14)',
    borderColor: '#FF3B30',
  },
  tabLabel: {
    color: colors.textSecondary,
    fontSize: 7.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  tabValue: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  controlStage: {
    paddingHorizontal: 16,
    paddingTop: 10,
    minHeight: 132,
    justifyContent: 'center',
  },
  stageContent: {
    gap: 9,
  },
  stageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stageTitle: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  inlineHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // ── Unified Semantic Value Styles ──────────────────────────────────────────
  valueAuto: {
    color: '#73FF8E',
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(92, 255, 122, 0.72)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  valueFixed: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(255, 154, 46, 0.72)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  valueManual: {
    color: colors.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  valueRed: {
    color: '#FF453A',
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(255, 45, 35, 0.78)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  // ── Mode Switchers (AUTO / MANUAL) ─────────────────────────────────────────
  modeSwitchBar: {
    flexDirection: 'row',
    backgroundColor: colors.bodyRaised,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: 3,
    gap: 4,
  },
  modeSwitchOption: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.transparent,
  },
  modeOptionAutoActive: {
    backgroundColor: colors.lcdBackground,
    borderColor: colors.lcdGreen,
  },
  modeOptionManualActive: {
    backgroundColor: colors.leatherette,
    borderColor: colors.textPrimary,
  },
  modeSwitchText: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  disabledOption: {
    opacity: 0.4,
  },
  autoModeHint: {
    color: colors.textSecondary,
    fontSize: 11,
    textAlign: 'center',
    paddingVertical: 6,
  },
  // ── ISO Chips ──────────────────────────────────────────────────────────────
  chipsRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 4,
  },
  chip: {
    minWidth: 50,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: 'center',
  },
  chipActiveAuto: {
    backgroundColor: colors.lcdBackground,
    borderColor: colors.lcdGreen,
  },
  chipActiveManual: {
    backgroundColor: colors.leatherette,
    borderColor: colors.textPrimary,
  },
  chipText: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  // ── WB Auto Pill & Fixed Presets ───────────────────────────────────────────
  autoPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.bodyRaised,
  },
  autoPillActive: {
    borderColor: colors.lcdGreen,
    backgroundColor: colors.lcdBackground,
  },
  autoPillText: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  presetChipActiveFixed: {
    borderColor: colors.lcdOrange,
    backgroundColor: colors.leatherette,
  },
  presetText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  // ── Flash Segmented Controls ───────────────────────────────────────────────
  segmentedRow: {
    flexDirection: 'row',
    gap: 6,
  },
  segBtn: {
    flex: 1,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  segBtnActiveAuto: {
    backgroundColor: colors.lcdBackground,
    borderColor: colors.lcdGreen,
  },
  segBtnActiveFixed: {
    backgroundColor: colors.leatherette,
    borderColor: colors.lcdOrange,
  },
  segBtnActiveRed: {
    backgroundColor: 'rgba(255, 59, 48, 0.14)',
    borderColor: '#FF3B30',
  },
  segBtnText: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  // ── Ratio Presets (Fixed Non-Manual = Orange) ──────────────────────────────
  ratioScrollRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  ratioBtn: {
    minWidth: 68,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  ratioBtnActive: {
    backgroundColor: colors.leatherette,
    borderColor: colors.lcdOrange,
  },
  ratioLabel: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  ratioMm: {
    color: colors.chromeEdge,
    fontFamily: MONO_FONT,
    fontSize: 8,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  ratioMmActive: {
    color: colors.chromeLight,
  },
});
