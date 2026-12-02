import * as React from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import type { CapturedFormat } from '@/types/camera';

export interface LastPhotoThumbnailProps {
  uri: string | null;
  format?: CapturedFormat | null;
  /** Number of shots currently developing in the background queue. */
  developingCount?: number;
  onPress?: () => void;
}

/**
 * Bottom-left thumbnail of the latest photo captured in the active mode.
 * Tapping opens Obtura's mode-isolated in-app gallery.
 */
export function LastPhotoThumbnail({
  uri,
  format,
  developingCount = 0,
  onPress,
}: LastPhotoThumbnailProps) {
  const [pulse] = React.useState(() => new Animated.Value(1));
  const isDeveloping = developingCount > 0;

  React.useEffect(() => {
    if (!isDeveloping) {
      pulse.setValue(1);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.35,
          duration: 550,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 550,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [isDeveloping, pulse]);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.frame,
        pressed && onPress ? styles.pressed : undefined,
      ]}
      accessibilityRole="button"
      accessibilityLabel={
        isDeveloping
          ? `Open gallery (${developingCount} developing)`
          : uri
            ? 'Open gallery (latest photo)'
            : 'Open gallery (no photos yet)'
      }
    >
      {uri ? (
        <>
          <Image source={{ uri }} style={styles.image} resizeMode="cover" />
          {format === 'dng' ? (
            <View style={styles.rawBadge}>
              <Text style={styles.rawBadgeText}>DNG</Text>
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.emptyInner}>
          <View style={styles.emptyDot} />
        </View>
      )}

      {isDeveloping ? (
        <View style={styles.developingBadge} pointerEvents="none">
          <Animated.View style={[styles.developingDot, { opacity: pulse }]} />
          <Text style={styles.developingCountText}>{developingCount}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1.5,
    borderColor: colors.chromeEdge,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.95 }],
  },
  image: {
    width: '100%',
    height: '100%',
  },
  rawBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: colors.overlay,
    borderRadius: 3,
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  rawBadgeText: {
    color: colors.lcdOrange,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  developingBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(10, 10, 11, 0.82)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lcdOrange,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
  },
  developingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.lcdOrange,
  },
  developingCountText: {
    color: colors.lcdOrange,
    fontSize: 8,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  emptyInner: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.divider,
  },
});
