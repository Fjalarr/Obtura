import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import {
  STANDARD_SHUTTER_SPEEDS_SECONDS,
  formatShutterSpeed,
} from '@/utils/formatShutterSpeed';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

export interface ShutterSpeedDialProps {
  selectedSeconds: number;
  isAuto: boolean;
  /** Optional recommended film speed to highlight subtly with a tick marker. */
  recommendedSeconds?: number | null;
  /** Hide the inline AUTO chip when a dedicated mode switch sits above the dial. */
  showAutoChip?: boolean;
  minSeconds: number;
  maxSeconds: number;
  onSelectAuto: () => void;
  onSelectSeconds: (seconds: number) => void;
}

/**
 * Horizontal Canon AE-1 inspired shutter speed dial with standard fractional
 * and long stops filtered to the active lens hardware limits.
 * Color semantics:
 * - AUTO: green + subtle glyph glow
 * - MANUAL selection: crisp white
 * - Recommended film stop marker: subtle orange dot/tick
 */
export function ShutterSpeedDial({
  selectedSeconds,
  isAuto,
  recommendedSeconds = null,
  showAutoChip = true,
  minSeconds,
  maxSeconds,
  onSelectAuto,
  onSelectSeconds,
}: ShutterSpeedDialProps) {
  const supportedSpeeds = STANDARD_SHUTTER_SPEEDS_SECONDS.filter(
    (speed) => speed >= minSeconds * 0.95 && speed <= maxSeconds * 1.05,
  );
  const speeds =
    supportedSpeeds.length > 0 ? supportedSpeeds : STANDARD_SHUTTER_SPEEDS_SECONDS;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {showAutoChip ? (
        <Pressable
          onPress={onSelectAuto}
          style={[styles.chip, isAuto ? styles.activeAutoChip : undefined]}
          accessibilityRole="button"
          accessibilityState={{ selected: isAuto }}
        >
          <Text style={[styles.chipText, isAuto ? styles.activeAutoText : undefined]}>
            AUTO
          </Text>
        </Pressable>
      ) : null}

      {speeds.map((seconds) => {
        const isSelected =
          !isAuto && Math.abs(seconds - selectedSeconds) / seconds < 0.1;
        const isRecommendedStop =
          recommendedSeconds !== null &&
          Math.abs(seconds - recommendedSeconds) / seconds < 0.1;

        return (
          <Pressable
            key={seconds}
            onPress={() => onSelectSeconds(seconds)}
            style={[
              styles.chip,
              isSelected ? styles.activeManualChip : undefined,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
          >
            <View
              style={[
                styles.tick,
                isRecommendedStop ? styles.recommendedTick : undefined,
                isSelected ? styles.activeManualTick : undefined,
              ]}
            />
            <Text
              style={[
                styles.chipText,
                isSelected ? styles.activeManualText : undefined,
              ]}
            >
              {formatShutterSpeed(seconds)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  chip: {
    minWidth: 54,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  activeAutoChip: {
    backgroundColor: colors.lcdBackground,
    borderColor: colors.lcdGreen,
  },
  activeManualChip: {
    backgroundColor: colors.leatherette,
    borderColor: colors.textPrimary,
  },
  tick: {
    width: 2,
    height: 4,
    borderRadius: 1,
    backgroundColor: colors.chromeEdge,
  },
  recommendedTick: {
    backgroundColor: colors.lcdOrange,
  },
  activeManualTick: {
    backgroundColor: colors.textPrimary,
  },
  chipText: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  activeAutoText: {
    color: '#73FF8E',
    textShadowColor: 'rgba(92, 255, 122, 0.7)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  activeManualText: {
    color: colors.textPrimary,
  },
});
