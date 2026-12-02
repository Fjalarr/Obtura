import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { formatLevelAngle, snapCardinalAngle } from '@/utils/levelAngle';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

export interface LevelIndicatorProps {
  angleDegrees: number;
  isLevel: boolean;
  visible?: boolean;
}

/**
 * Centered viewfinder horizon level: rotates freely across -180°..+180°
 * counter to device tilt, turns green at cardinal level angles (0,0°, ±90,0°,
 * 180,0°), and displays the tilt angle in text.
 */
export function LevelIndicator({
  angleDegrees,
  isLevel,
  visible = true,
}: LevelIndicatorProps) {
  if (!visible) return null;

  const lineColor = isLevel ? colors.levelOk : colors.levelOff;
  const displayAngle = snapCardinalAngle(angleDegrees);

  return (
    <View style={styles.overlay} pointerEvents="none">
      <View style={styles.centerCluster}>
        {/* Fixed horizontal reference ticks on left and right */}
        <View style={[styles.fixedTick, styles.leftTick]} />
        <View style={[styles.fixedTick, styles.rightTick]} />

        {/* Rotating horizon bar (full 360° freedom) */}
        <View
          style={[
            styles.horizonBar,
            {
              backgroundColor: lineColor,
              transform: [{ rotate: `${-displayAngle}deg` }],
            },
          ]}
        />

        {/* Angle readout pill */}
        <View style={[styles.badge, isLevel ? styles.badgeLevel : undefined]}>
          <Text style={[styles.angleText, { color: lineColor }]}>
            {formatLevelAngle(angleDegrees)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCluster: {
    width: 170,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fixedTick: {
    position: 'absolute',
    width: 14,
    height: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  leftTick: {
    left: 0,
  },
  rightTick: {
    right: 0,
  },
  horizonBar: {
    width: 120,
    height: 1.5,
    borderRadius: 1,
    shadowColor: colors.black,
    shadowOpacity: 0.75,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  badge: {
    position: 'absolute',
    bottom: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  badgeLevel: {
    borderColor: colors.levelOk,
  },
  angleText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
