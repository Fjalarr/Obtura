import { useEffect, useState } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors } from '@/constants/colors';
import type { CaptureMode } from '@/types/camera';

export interface ModeSwitcherProps {
  mode: CaptureMode;
  onChangeMode: (nextMode: CaptureMode) => void;
  disabled?: boolean;
}

interface SegmentLayout {
  x: number;
  width: number;
}

/**
 * Mode selector ("FILM | RAW MANUAL") positioned above the shutter button,
 * with a smooth sliding indicator pill that glides and morphs width between modes.
 */
export function ModeSwitcher({
  mode,
  onChangeMode,
  disabled = false,
}: ModeSwitcherProps) {
  const [filmLayout, setFilmLayout] = useState<SegmentLayout | null>(null);
  const [rawLayout, setRawLayout] = useState<SegmentLayout | null>(null);
  const [slideAnim] = useState(() => new Animated.Value(mode === 'raw' ? 1 : 0));

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: mode === 'raw' ? 1 : 0,
      useNativeDriver: false,
      tension: 110,
      friction: 14,
    }).start();
  }, [mode, slideAnim]);

  const handleFilmLayout = (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setFilmLayout((prev) =>
      prev && prev.x === x && prev.width === width ? prev : { x, width },
    );
  };

  const handleRawLayout = (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setRawLayout((prev) =>
      prev && prev.x === x && prev.width === width ? prev : { x, width },
    );
  };

  const hasMeasured = filmLayout !== null && rawLayout !== null;

  const pillTranslateX = hasMeasured
    ? slideAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [filmLayout.x, rawLayout.x],
      })
    : null;

  const pillWidth = hasMeasured
    ? slideAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [filmLayout.width, rawLayout.width],
      })
    : null;

  return (
    <View style={styles.track} accessibilityRole="tablist">
      {hasMeasured && pillTranslateX !== null && pillWidth !== null ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.activePill,
            {
              width: pillWidth,
              transform: [{ translateX: pillTranslateX }],
            },
          ]}
        />
      ) : null}

      <Pressable
        onPress={() => onChangeMode('film')}
        onLayout={handleFilmLayout}
        disabled={disabled}
        accessibilityRole="tab"
        accessibilityState={{ selected: mode === 'film' }}
        style={[
          styles.option,
          !hasMeasured && mode === 'film' ? styles.activeOptionFallback : undefined,
        ]}
      >
        <Text
          style={[
            styles.optionText,
            mode === 'film' ? styles.activeFilmText : styles.inactiveText,
          ]}
        >
          FILM
        </Text>
      </Pressable>

      <View style={styles.divider} />

      <Pressable
        onPress={() => onChangeMode('raw')}
        onLayout={handleRawLayout}
        disabled={disabled}
        accessibilityRole="tab"
        accessibilityState={{ selected: mode === 'raw' }}
        style={[
          styles.option,
          !hasMeasured && mode === 'raw' ? styles.activeOptionFallback : undefined,
        ]}
      >
        <Text
          style={[
            styles.optionText,
            mode === 'raw' ? styles.activeRawText : styles.inactiveText,
          ]}
        >
          RAW MANUAL
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: colors.bodyRaised,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: 3,
  },
  activePill: {
    position: 'absolute',
    left: 0,
    top: 3,
    bottom: 3,
    borderRadius: 999,
    backgroundColor: colors.leatherette,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
  },
  option: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  activeOptionFallback: {
    backgroundColor: colors.leatherette,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
  },
  optionText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  activeFilmText: {
    color: colors.chromeLight,
  },
  activeRawText: {
    color: colors.lcdOrange,
  },
  inactiveText: {
    color: colors.textSecondary,
  },
  divider: {
    width: 1,
    height: 12,
    backgroundColor: colors.divider,
    marginHorizontal: 2,
  },
});
