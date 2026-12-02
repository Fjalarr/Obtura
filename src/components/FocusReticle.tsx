import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';

export interface FocusPoint {
  /** Pixel X inside the viewfinder. */
  x: number;
  /** Pixel Y inside the viewfinder. */
  y: number;
  /** Monotonic id to re-trigger the animation on repeated taps. */
  id: number;
}

export interface FocusReticleProps {
  point: FocusPoint | null;
}

const RETICLE_SIZE = 68;

/**
 * Classic viewfinder focus square shown briefly where the user tapped.
 */
export function FocusReticle({ point }: FocusReticleProps) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(1.25));

  useEffect(() => {
    if (!point) return;

    opacity.setValue(1);
    scale.setValue(1.25);

    const animation = Animated.sequence([
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 24,
        bounciness: 4,
      }),
      Animated.delay(650),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true,
      }),
    ]);

    animation.start();
    return () => animation.stop();
  }, [opacity, point, scale]);

  if (!point) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.reticle,
        {
          left: point.x - RETICLE_SIZE / 2,
          top: point.y - RETICLE_SIZE / 2,
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <View style={styles.centerCrossH} />
      <View style={styles.centerCrossV} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  reticle: {
    position: 'absolute',
    width: RETICLE_SIZE,
    height: RETICLE_SIZE,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.lcdOrange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCrossH: {
    position: 'absolute',
    width: 10,
    height: 1.5,
    backgroundColor: colors.lcdOrange,
  },
  centerCrossV: {
    position: 'absolute',
    width: 1.5,
    height: 10,
    backgroundColor: colors.lcdOrange,
  },
});
