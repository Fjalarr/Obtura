import { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  type ImageSourcePropType,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors } from '@/constants/colors';
import {
  FILM_CATEGORY_LABELS,
  type FilmProfile,
} from '@/constants/filmProfiles';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const CARD_BG = '#121215';
/** Smooth 256px RGBA smoothstep gradient fading seamlessly into `CARD_BG` with zero banding. */
const PHOTO_FADE_TEXTURE =
  require('../../assets/textures/card-fade-bottom.png') as ImageSourcePropType;

export interface OriginRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FilmInfoModalProps {
  profile: FilmProfile | null;
  originRect: OriginRect | null;
  onClose: () => void;
}

/**
 * Long-press detail sheet for a film stock.
 * Expands organically from the exact long-pressed film card in the drawer
 * and collapses smoothly back into it on dismiss.
 * Displays the 3:2 sample photograph, canister icon, box ISO, release year,
 * editorial description, ideal use cases, and photographer attribution.
 */
export function FilmInfoModal({
  profile,
  originRect,
  onClose,
}: FilmInfoModalProps) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!profile) {
      progress.setValue(0);
      return;
    }
    progress.setValue(0);
    Animated.spring(progress, {
      toValue: 1,
      useNativeDriver: true,
      tension: 76,
      friction: 11,
    }).start();
  }, [profile, progress]);

  const handleClose = useCallback(() => {
    Animated.timing(progress, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      onClose();
    });
  }, [onClose, progress]);

  if (!profile) {
    return null;
  }

  const startOffsetX = originRect
    ? originRect.x + originRect.width / 2 - SCREEN_WIDTH / 2
    : 0;
  const startOffsetY = originRect
    ? originRect.y + originRect.height / 2 - SCREEN_HEIGHT / 2
    : SCREEN_HEIGHT * 0.28;

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [startOffsetX, 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [startOffsetY, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, 1],
  });
  const cardOpacity = progress.interpolate({
    inputRange: [0, 0.22, 1],
    outputRange: [0, 0.9, 1],
  });
  const backdropOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.container}>
        <Animated.View
          style={[styles.backdrop, { opacity: backdropOpacity }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Close film details"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.card,
            {
              opacity: cardOpacity,
              transform: [{ translateX }, { translateY }, { scale }],
            },
          ]}
        >
          {/* 3:2 Sample photo frame with seamless bottom fade into the film description */}
          <View
            style={[
              styles.sampleFrame,
              profile.sampleImage ? styles.sampleFrameWithPhoto : undefined,
            ]}
          >
            {profile.sampleImage ? (
              <>
                <Image
                  source={profile.sampleImage}
                  resizeMode="cover"
                  style={styles.sampleImage}
                />
                <Image
                  source={PHOTO_FADE_TEXTURE}
                  resizeMode="stretch"
                  style={styles.photoFadeOverlay}
                  pointerEvents="none"
                />
              </>
            ) : (
              <View style={styles.samplePlaceholder}>
                <View style={styles.sprocketRow}>
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                </View>

                <View style={styles.placeholderCenter}>
                  <Text style={styles.placeholderTag}>35MM SAMPLE FRAME</Text>
                  <Text style={styles.placeholderSub}>
                    Sample photograph coming soon
                  </Text>
                </View>

                <View style={styles.sprocketRow}>
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                  <View style={styles.sprocket} />
                </View>
              </View>
            )}

            <View style={styles.sampleCornerBadge}>
              <Text style={styles.sampleCornerText}>
                {FILM_CATEGORY_LABELS[profile.category]}
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={[
              styles.bodyContent,
              profile.sampleImage ? styles.bodyContentWithPhoto : undefined,
            ]}
            showsVerticalScrollIndicator={false}
          >
            {/* Header: canister icon + name + stock exposure specs */}
            <View style={styles.headerRow}>
              {profile.iconAsset ? (
                <Image
                  source={profile.iconAsset}
                  resizeMode="contain"
                  style={styles.canisterIcon}
                />
              ) : null}

              <View style={styles.headerTextCol}>
                <Text style={styles.filmName}>{profile.name}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.metaPillFixed}>
                    <Text style={styles.metaPillOrange}>
                      ISO {profile.boxSpeed}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <Text style={styles.metaPillChrome}>
                      EST. {profile.yearIntroduced}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Full editorial description */}
            <Text style={styles.descriptionText}>
              {profile.detailDescription}
            </Text>

            {/* Best use cases */}
            <View style={styles.bestForSection}>
              <Text style={styles.sectionLabel}>BEST FOR</Text>
              <View style={styles.chipsWrap}>
                {profile.bestFor.map((useCase) => (
                  <View key={useCase} style={styles.useCaseChip}>
                    <Text style={styles.useCaseText}>{useCase}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Sample photograph artist & camera attribution (flat warm orange, no glow) */}
            {profile.sampleCredit ? (
              <View style={styles.creditSection}>
                <Text style={styles.creditText}>
                  {profile.sampleCredit.camera
                    ? `Sample photo by ${profile.sampleCredit.artist} · Shot on ${profile.sampleCredit.camera}`
                    : `Sample photo by ${profile.sampleCredit.artist}`}
                </Text>
              </View>
            ) : null}
          </ScrollView>

          {/* Close action only — tapping the card in the drawer loads the film directly */}
          <View style={styles.footerRow}>
            <Pressable
              onPress={handleClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={styles.closeBtnText}>CLOSE</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '86%',
    backgroundColor: CARD_BG,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.chromeDark,
    overflow: 'hidden',
  },
  sampleFrame: {
    width: '100%',
    aspectRatio: 3 / 2,
    backgroundColor: '#0A0A0C',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    overflow: 'hidden',
  },
  sampleFrameWithPhoto: {
    borderBottomWidth: 0,
  },
  sampleImage: {
    width: '100%',
    height: '100%',
  },
  photoFadeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1,
    width: '100%',
    height: '52%',
  },
  samplePlaceholder: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#0D0D10',
  },
  sprocketRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sprocket: {
    width: 18,
    height: 10,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  placeholderCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.chromeDark,
    borderRadius: 10,
    paddingVertical: 26,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  placeholderTag: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  placeholderSub: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  sampleCornerBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(11, 11, 13, 0.84)',
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  sampleCornerText: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    gap: 12,
  },
  bodyContentWithPhoto: {
    paddingTop: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  canisterIcon: {
    width: 52,
    height: 52,
  },
  headerTextCol: {
    flex: 1,
    gap: 6,
  },
  filmName: {
    color: colors.textPrimary,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metaPill: {
    backgroundColor: colors.lcdBackground,
    borderWidth: 1,
    borderColor: colors.lcdBorder,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  metaPillFixed: {
    backgroundColor: colors.lcdBackground,
    borderWidth: 1,
    borderColor: 'rgba(255, 154, 46, 0.48)',
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  metaPillOrange: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(255, 154, 46, 0.68)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  metaPillChrome: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  descriptionText: {
    color: '#D5D7DC',
    fontSize: 13,
    lineHeight: 19,
  },
  bestForSection: {
    gap: 8,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  useCaseChip: {
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  useCaseText: {
    color: colors.chromeLight,
    fontSize: 11,
    fontWeight: '600',
  },
  creditSection: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  creditText: {
    color: '#FFAF52',
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
  },
  footerRow: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: '#0E0E11',
  },
  closeBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
});
