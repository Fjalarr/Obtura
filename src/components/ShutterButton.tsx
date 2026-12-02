import { Image, Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';

const BRUSHED_METAL_TEXTURE = require('../../assets/textures/brushed-metal.png');

export interface ShutterButtonProps {
  onPress: () => void;
  disabled?: boolean;
  isCapturing?: boolean;
}

/**
 * Canon AE-1 inspired brushed-metal shutter knob: machined silver outer ring,
 * recessed dark collar, brushed-chrome inner cap and red alignment marker.
 */
export function ShutterButton({
  onPress,
  disabled = false,
  isCapturing = false,
}: ShutterButtonProps) {
  const isBlocked = disabled || isCapturing;

  return (
    <Pressable
      onPress={onPress}
      disabled={isBlocked}
      accessibilityRole="button"
      accessibilityLabel="Take photo"
      style={({ pressed }) => [
        styles.outerRing,
        pressed && !isBlocked ? styles.outerPressed : undefined,
        isBlocked ? styles.disabled : undefined,
      ]}
    >
      <Image
        source={BRUSHED_METAL_TEXTURE}
        resizeMode="cover"
        style={styles.outerMetalTexture}
        pointerEvents="none"
      />
      <View style={styles.recessedCollar}>
        <View style={[styles.innerKnob, isCapturing ? styles.capturingKnob : undefined]}>
          <Image
            source={BRUSHED_METAL_TEXTURE}
            resizeMode="cover"
            style={[
              styles.innerMetalTexture,
              isCapturing ? styles.capturingTexture : undefined,
            ]}
            pointerEvents="none"
          />
          <View style={styles.marker} />
          <View style={styles.centerDimple} />
        </View>
      </View>
    </Pressable>
  );
}

const OUTER_SIZE = 78;
const COLLAR_SIZE = 66;
const INNER_SIZE = 56;

const styles = StyleSheet.create({
  outerRing: {
    width: OUTER_SIZE,
    height: OUTER_SIZE,
    borderRadius: OUTER_SIZE / 2,
    backgroundColor: colors.chrome,
    borderWidth: 2,
    borderColor: colors.chromeLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: colors.black,
    shadowOpacity: 0.65,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  outerMetalTexture: {
    ...StyleSheet.absoluteFill,
    opacity: 0.85,
  },
  outerPressed: {
    transform: [{ scale: 0.94 }],
  },
  disabled: {
    opacity: 0.45,
  },
  recessedCollar: {
    width: COLLAR_SIZE,
    height: COLLAR_SIZE,
    borderRadius: COLLAR_SIZE / 2,
    backgroundColor: colors.body,
    borderWidth: 1.5,
    borderColor: colors.chromeEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerKnob: {
    width: INNER_SIZE,
    height: INNER_SIZE,
    borderRadius: INNER_SIZE / 2,
    backgroundColor: colors.chromeLight,
    borderWidth: 1.5,
    borderColor: colors.chromeDark,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  innerMetalTexture: {
    ...StyleSheet.absoluteFill,
    opacity: 0.75,
  },
  capturingKnob: {
    backgroundColor: colors.chromeMid,
  },
  capturingTexture: {
    opacity: 0.5,
  },
  marker: {
    position: 'absolute',
    top: 6,
    width: 3,
    height: 10,
    borderRadius: 1.5,
    backgroundColor: colors.shutterRed,
  },
  centerDimple: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(175, 179, 185, 0.72)',
    borderWidth: 1,
    borderColor: colors.chromeDark,
  },
});
