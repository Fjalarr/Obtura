import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import type { FilmProfile } from '@/constants/filmProfiles';
import type { CaptureMode } from '@/types/camera';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

export interface ModeActionBadgeProps {
  mode: CaptureMode;
  activeFilmProfile?: FilmProfile | null;
  onPressFilmSelector?: () => void;
  onPressManualControls?: () => void;
}

/**
 * Right-side control next to the shutter button:
 * - In FILM mode: displays the loaded film stock's canister/reel icon and short
 *   label (or the native iOS camera icon when Standard is active); opens the
 *   film stock drawer.
 * - In RAW MANUAL mode: opens the manual controls drawer.
 */
export function ModeActionBadge({
  mode,
  activeFilmProfile,
  onPressFilmSelector,
  onPressManualControls,
}: ModeActionBadgeProps) {
  if (mode === 'film') {
    if (activeFilmProfile) {
      return (
        <Pressable
          onPress={onPressFilmSelector}
          disabled={!onPressFilmSelector}
          style={({ pressed }) => [
            styles.badgeContainer,
            styles.loadedFilmBadge,
            pressed && onPressFilmSelector ? styles.pressed : undefined,
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Active film ${activeFilmProfile.name}. Open film stock selector`}
        >
          {activeFilmProfile.iconAsset ? (
            <Image
              source={activeFilmProfile.iconAsset}
              resizeMode="contain"
              style={styles.filmThumbIcon}
            />
          ) : (
            <View
              style={[
                styles.filmColorDot,
                { backgroundColor: activeFilmProfile.accentColor },
              ]}
            />
          )}
          <Text style={styles.filmCaption} numberOfLines={1}>
            {activeFilmProfile.shortLabel}
          </Text>
        </Pressable>
      );
    }

    return (
      <Pressable
        onPress={onPressFilmSelector}
        disabled={!onPressFilmSelector}
        style={({ pressed }) => [
          styles.badgeContainer,
          pressed && onPressFilmSelector ? styles.pressed : undefined,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Open film stock selector"
      >
        <View style={styles.cameraIconWrapper}>
          <View style={styles.cameraPrism} />
          <View style={styles.cameraBody}>
            <View style={styles.cameraLensOuter}>
              <View style={styles.cameraLensInner} />
            </View>
            <View style={styles.cameraDot} />
          </View>
        </View>
        <Text style={styles.caption}>iOS</Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPressManualControls}
      disabled={!onPressManualControls}
      accessibilityRole="button"
      accessibilityLabel="Open manual controls"
      style={({ pressed }) => [
        styles.badgeContainer,
        styles.rawButton,
        pressed ? styles.pressed : undefined,
      ]}
    >
      <View style={styles.slidersIcon}>
        <View style={styles.sliderLine}>
          <View style={[styles.sliderKnob, { left: 4 }]} />
        </View>
        <View style={styles.sliderLine}>
          <View style={[styles.sliderKnob, { left: 13 }]} />
        </View>
        <View style={styles.sliderLine}>
          <View style={[styles.sliderKnob, { left: 8 }]} />
        </View>
      </View>
      <Text style={styles.rawCaption}>MANUAL</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badgeContainer: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  loadedFilmBadge: {
    backgroundColor: colors.leatherette,
    borderWidth: 1.5,
    borderColor: colors.lcdOrange,
  },
  rawButton: {
    borderColor: colors.chromeEdge,
  },
  pressed: {
    opacity: 0.72,
  },
  filmThumbIcon: {
    width: 30,
    height: 30,
  },
  filmColorDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  filmCaption: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 7.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  cameraIconWrapper: {
    alignItems: 'center',
  },
  cameraPrism: {
    width: 12,
    height: 4,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: colors.chrome,
  },
  cameraBody: {
    width: 28,
    height: 19,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.chrome,
    backgroundColor: colors.body,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraLensOuter: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.5,
    borderColor: colors.chromeLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraLensInner: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.chromeMid,
  },
  cameraDot: {
    position: 'absolute',
    top: 2,
    right: 3,
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
    backgroundColor: colors.lcdOrange,
  },
  caption: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  slidersIcon: {
    width: 24,
    gap: 5,
    paddingVertical: 2,
  },
  sliderLine: {
    height: 1.5,
    backgroundColor: colors.chromeDark,
    justifyContent: 'center',
  },
  sliderKnob: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.lcdOrange,
  },
  rawCaption: {
    color: colors.lcdOrange,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});
