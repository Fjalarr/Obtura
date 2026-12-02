import { type ComponentRef, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { FilmInfoModal, type OriginRect } from '@/components/FilmInfoModal';
import { colors } from '@/constants/colors';
import {
  FILM_CATEGORY_LABELS,
  FILM_PROFILES,
  type FilmProfile,
} from '@/constants/filmProfiles';
import {
  FILM_DRAWER_FILTERS,
  type FilmDrawerFilterId,
  filterFilmProfiles,
} from '@/utils/filmFilter';
import { STANDARD_FILM_NAME } from '@/utils/galleryGrouping';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

const SCREEN_WIDTH = Dimensions.get('window').width;

export const FILM_DRAWER_HEIGHT = 278;

export interface FilmSelectorDrawerProps {
  /** Animated progress: 0 = collapsed inside the bottom-right button, 1 = open. */
  progress: Animated.Value;
  isOpen: boolean;
  selectedFilmProfileId: string | null;
  onSelectFilmProfile: (id: string | null) => void;
  onClose: () => void;
}

interface ActiveFilmInfoState {
  profile: FilmProfile;
  originRect: OriginRect | null;
}

/**
 * Animated bottom drawer confined to the lower control area for choosing the
 * active film stock in FILM mode. Expands organically from the bottom-right
 * camera badge button and collapses back into it.
 * - Tap any card to immediately load that film stock.
 * - Long-press any film card to open its full info sheet animated directly
 *   from that card's on-screen bounds.
 */
export function FilmSelectorDrawer({
  progress,
  isOpen,
  selectedFilmProfileId,
  onSelectFilmProfile,
  onClose,
}: FilmSelectorDrawerProps) {
  const [activeFilter, setActiveFilter] = useState<FilmDrawerFilterId>('all');
  const [infoState, setInfoState] = useState<ActiveFilmInfoState | null>(null);
  const cardRefs = useRef<Record<string, ComponentRef<typeof View> | null>>({});
  const cardsScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const isStandardSelected = selectedFilmProfileId === null;
  const visibleProfiles = filterFilmProfiles(FILM_PROFILES, activeFilter);
  const showStandardCard = activeFilter === 'all';
  const visibleCount = visibleProfiles.length + (showStandardCard ? 1 : 0);

  const handleSelectFilter = (nextFilter: FilmDrawerFilterId) => {
    setActiveFilter(nextFilter);
    cardsScrollRef.current?.scrollTo({ x: 0, animated: false });
  };

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [SCREEN_WIDTH * 0.36, 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [56, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 1],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.85, 1],
  });

  const handleOpenFilmInfo = (profile: FilmProfile) => {
    const node = cardRefs.current[profile.id];
    if (node) {
      node.measureInWindow((x: number, y: number, width: number, height: number) => {
        setInfoState({
          profile,
          originRect: width > 0 && height > 0 ? { x, y, width, height } : null,
        });
      });
    } else {
      setInfoState({ profile, originRect: null });
    }
  };

  return (
    <>
      <Animated.View
        pointerEvents={isOpen ? 'auto' : 'none'}
        style={[
          styles.drawer,
          {
            opacity,
            transform: [{ translateX }, { translateY }, { scale }],
          },
        ]}
      >
        <View style={styles.handleBar} />

        <View style={styles.headerRow}>
          <View style={styles.titleGroup}>
            <Text style={styles.title}>FILM STOCK</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {`${visibleCount} ${visibleCount === 1 ? 'STOCK' : 'STOCKS'}`}
              </Text>
            </View>
            <Text style={styles.holdHint}>HOLD FOR INFO</Text>
          </View>

          <Pressable onPress={onClose} style={styles.doneBtn}>
            <Text style={styles.doneText}>DONE</Text>
          </Pressable>
        </View>

        {/* Category filter bar: ALL · NEGATIVE · CINEMA · SLIDE · INSTANT · B&W · EXP */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterBar}
          contentContainerStyle={styles.filterBarContent}
        >
          {FILM_DRAWER_FILTERS.map((option) => {
            const active = activeFilter === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => handleSelectFilter(option.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterChip,
                  active ? styles.filterChipActive : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active ? styles.filterChipTextActive : undefined,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          ref={cardsScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cardsRow}
        >
          {/* Standard iOS native capture (AUTO green when selected, shown in ALL) */}
          {showStandardCard ? (
            <Pressable
              onPress={() => onSelectFilmProfile(null)}
              style={[
                styles.filmCard,
                isStandardSelected ? styles.filmCardAutoSelected : undefined,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: isStandardSelected }}
            >
              <View style={styles.cardVisualRow}>
                <View style={styles.standardBadge}>
                  <Text style={styles.standardBadgeText}>iOS</Text>
                </View>
                <View style={styles.cardMetaCol}>
                  <Text style={styles.cardCategory}>NATIVE</Text>
                  <Text style={styles.cardAutoLabel}>AUTO</Text>
                </View>
              </View>
              <View style={styles.cardTextBlock}>
                <Text style={styles.cardName} numberOfLines={1}>
                  {STANDARD_FILM_NAME}
                </Text>
                <Text style={styles.cardDesc} numberOfLines={2}>
                  Native Apple camera processing
                </Text>
              </View>
            </Pressable>
          ) : null}

          {/* Curated film stocks with brand canister/reel icons */}
          {visibleProfiles.map((profile: FilmProfile) => {
            const selected = selectedFilmProfileId === profile.id;
            return (
              <View
                key={profile.id}
                collapsable={false}
                ref={(node) => {
                  cardRefs.current[profile.id] = node;
                }}
              >
                <Pressable
                  onPress={() => onSelectFilmProfile(profile.id)}
                  onLongPress={() => handleOpenFilmInfo(profile)}
                  delayLongPress={260}
                  style={[
                    styles.filmCard,
                    selected ? styles.filmCardFixedSelected : undefined,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityHint="Hold to view film details and sample frame"
                >
                  <View style={styles.cardVisualRow}>
                    {profile.iconAsset ? (
                      <Image
                        source={profile.iconAsset}
                        resizeMode="contain"
                        style={styles.filmIcon}
                      />
                    ) : (
                      <View
                        style={[
                          styles.fallbackBadge,
                          { borderColor: profile.accentColor },
                        ]}
                      >
                        <View
                          style={[
                            styles.fallbackDot,
                            { backgroundColor: profile.accentColor },
                          ]}
                        />
                      </View>
                    )}

                    <View style={styles.cardMetaCol}>
                      <Text style={styles.cardCategory} numberOfLines={1}>
                        {FILM_CATEGORY_LABELS[profile.category]}
                      </Text>
                      <Text style={styles.cardIso}>
                        {`ISO ${profile.boxSpeed}`}
                      </Text>
                      {selected ? (
                        <Text style={styles.loadedTag}>LOADED</Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.cardTextBlock}>
                    <Text style={styles.cardName} numberOfLines={1}>
                      {profile.name}
                    </Text>
                    <Text style={styles.cardDesc} numberOfLines={2}>
                      {profile.description}
                    </Text>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      </Animated.View>

      <FilmInfoModal
        profile={infoState?.profile ?? null}
        originRect={infoState?.originRect ?? null}
        onClose={() => setInfoState(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  drawer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: FILM_DRAWER_HEIGHT,
    backgroundColor: 'rgba(11, 11, 13, 0.94)',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1.5,
    borderColor: colors.chromeDark,
    paddingTop: 8,
    paddingBottom: 20,
  },
  handleBar: {
    alignSelf: 'center',
    width: 38,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: colors.chromeDark,
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: colors.chromeLight,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  badge: {
    backgroundColor: colors.lcdBackground,
    borderWidth: 1,
    borderColor: colors.lcdBorder,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    textShadowColor: 'rgba(255, 154, 46, 0.65)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  holdHint: {
    color: colors.chromeEdge,
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  doneBtn: {
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  doneText: {
    color: colors.chromeLight,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  filterBar: {
    flexGrow: 0,
    marginBottom: 10,
  },
  filterBarContent: {
    paddingHorizontal: 16,
    gap: 6,
    alignItems: 'center',
  },
  filterChip: {
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  filterChipActive: {
    backgroundColor: colors.leatherette,
    borderColor: colors.lcdOrange,
  },
  filterChipText: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  filterChipTextActive: {
    color: '#FFAF52',
    textShadowColor: 'rgba(255, 154, 46, 0.72)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  cardsRow: {
    paddingHorizontal: 16,
    gap: 10,
    alignItems: 'stretch',
  },
  filmCard: {
    width: 152,
    flex: 1,
    backgroundColor: colors.bodyRaised,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.divider,
    padding: 10,
    justifyContent: 'space-between',
  },
  filmCardAutoSelected: {
    backgroundColor: colors.lcdBackground,
    borderColor: colors.lcdGreen,
  },
  filmCardFixedSelected: {
    backgroundColor: colors.leatherette,
    borderColor: colors.lcdOrange,
  },
  cardVisualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  filmIcon: {
    width: 48,
    height: 48,
  },
  standardBadge: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.lcdBackground,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  standardBadgeText: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  fallbackBadge: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.lcdBackground,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  cardMetaCol: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2,
  },
  cardCategory: {
    color: colors.chromeEdge,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  cardAutoLabel: {
    color: '#73FF8E',
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    textShadowColor: 'rgba(92, 255, 122, 0.7)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  cardIso: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(255, 154, 46, 0.68)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  loadedTag: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 7.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 1,
    textShadowColor: 'rgba(255, 154, 46, 0.7)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  cardTextBlock: {
    gap: 3,
  },
  cardName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  cardDesc: {
    color: colors.textSecondary,
    fontSize: 9.5,
    lineHeight: 13,
  },
});
