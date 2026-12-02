import { router } from 'expo-router';
import * as React from 'react';
import {
  Animated,
  type GestureResponderEvent,
  Image,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CameraPreviewView } from '../../modules/camera-native';

import {
  FILM_DRAWER_HEIGHT,
  FilmSelectorDrawer,
} from '@/components/FilmSelectorDrawer';
import { FocusReticle, type FocusPoint } from '@/components/FocusReticle';
import { LastPhotoThumbnail } from '@/components/LastPhotoThumbnail';
import { LcdHeader } from '@/components/LcdHeader';
import { LevelIndicator } from '@/components/LevelIndicator';
import {
  CONTROLS_SHEET_HEIGHT,
  ManualControlsSheet,
} from '@/components/ManualControlsSheet';
import { ModeActionBadge } from '@/components/ModeActionBadge';
import { ModeSwitcher } from '@/components/ModeSwitcher';
import { ObturaGalleryModal } from '@/components/ObturaGalleryModal';
import { PermissionPrompt } from '@/components/PermissionPrompt';
import { RuleOfThirdsGrid } from '@/components/RuleOfThirdsGrid';
import { ShutterButton } from '@/components/ShutterButton';
import { ZoomRuler } from '@/components/ZoomRuler';
import {
  DEFAULT_ASPECT_RATIO,
  getAspectRatioOption,
} from '@/constants/cameraOptions';
import { colors } from '@/constants/colors';
import {
  DEFAULT_FILM_PROFILE_ID,
  findFilmProfile,
} from '@/constants/filmProfiles';
import { useCameraSetup } from '@/hooks/useCameraSetup';
import { useCapture } from '@/hooks/useCapture';
import { useGallery } from '@/hooks/useGallery';
import { useGyroscope } from '@/hooks/useGyroscope';
import { useManualControls } from '@/hooks/useManualControls';
import type { AspectRatioId, CaptureMode } from '@/types/camera';
import {
  getOpticalStops,
  resolveZoomForValue,
  type ZoomState,
} from '@/utils/zoomScale';

const LEATHERETTE_TEXTURE = require('../../assets/textures/leatherette.png');

type ActiveDrawer = 'none' | 'controls' | 'films';

/**
 * Isolates the 20 Hz accelerometer subscription so tilt updates only re-render
 * the level overlay instead of the entire camera screen and drawers.
 */
function LiveLevelOverlay({ enabled }: { enabled: boolean }) {
  const level = useGyroscope(enabled);
  return (
    <LevelIndicator
      angleDegrees={level.angleDegrees}
      isLevel={level.isLevel}
      visible={enabled && !level.isFlat}
    />
  );
}

/**
 * Main camera screen: strictly composes hardware hooks and isolated UI
 * components without embedding camera or sensor logic.
 */
export default function CameraScreen() {
  const [mode, setMode] = React.useState<CaptureMode>('film');
  const [selectedFilmProfileId, setSelectedFilmProfileId] = React.useState<
    string | null
  >(DEFAULT_FILM_PROFILE_ID);
  const activeFilmProfile = React.useMemo(
    () => findFilmProfile(selectedFilmProfileId) ?? null,
    [selectedFilmProfileId],
  );
  const [activeDrawer, setActiveDrawer] = React.useState<ActiveDrawer>('none');
  const [galleryVisible, setGalleryVisible] = React.useState(false);
  const [focusPoint, setFocusPoint] = React.useState<FocusPoint | null>(null);
  const [effectiveZoom, setEffectiveZoom] = React.useState<number>(1);
  const [filmAspectRatio, setFilmAspectRatio] =
    React.useState<AspectRatioId>(DEFAULT_ASPECT_RATIO);
  const [rawAspectRatio, setRawAspectRatio] =
    React.useState<AspectRatioId>(DEFAULT_ASPECT_RATIO);
  const [wrapperSize, setWrapperSize] = React.useState({ width: 0, height: 0 });
  const viewfinderSizeRef = React.useRef({ width: 1, height: 1 });

  // Animated values (0 = closed, 1 = open) for smooth finger-tracking drawers
  const [controlsProgress] = React.useState(() => new Animated.Value(0));
  const [filmDrawerProgress] = React.useState(() => new Animated.Value(0));
  // Smooth live preview fallback zoom ONLY when running on an older .ipa binary
  // without native `setZoomFactorAsync` (stays locked at 1 when native zoom exists).
  const [previewFallbackScale] = React.useState(() => new Animated.Value(1));

  const camera = useCameraSetup();
  const gallery = useGallery();
  const handleDevelopedCapture = React.useCallback(
    (result: {
      assetId: string;
      format: 'heic' | 'jpeg' | 'dng';
      isProRaw: boolean;
      width: number;
      height: number;
      thumbnailUri: string | null;
      iso: number;
      exposureDurationSeconds: number;
      developMs?: number;
      developPath?: 'raw' | 'heic';
      developFailed?: boolean;
      shotId: string;
      mode: CaptureMode;
      filmProfileId: string | null;
    }) => {
      // Record using the event's mode & filmProfileId so switching stocks right after
      // shooting never mislabels a photo that was still developing in the background.
      void gallery.recordCapture(result, {
        mode: result.mode,
        filmProfileId: result.mode === 'film' ? result.filmProfileId : null,
      });
    },
    [gallery],
  );
  const captureState = useCapture({
    photosPermission: camera.permissions.photos,
    filmProfileId: selectedFilmProfileId,
    onDeveloped: handleDevelopedCapture,
  });
  const manual = useManualControls({
    capabilities: camera.capabilities,
    telemetry: camera.telemetry,
  });

  // Subtle mechanical shutter blackout flash on each shot.
  const [shutterOpacity] = React.useState(() => new Animated.Value(0));
  React.useEffect(() => {
    if (captureState.captureCount === 0) return;
    shutterOpacity.setValue(0.85);
    Animated.timing(shutterOpacity, {
      toValue: 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [captureState.captureCount, shutterOpacity]);

  const animateControls = React.useCallback(
    (open: boolean) => {
      Animated.spring(controlsProgress, {
        toValue: open ? 1 : 0,
        useNativeDriver: true,
        tension: 82,
        friction: 12,
      }).start();
    },
    [controlsProgress],
  );

  const animateFilmDrawer = React.useCallback(
    (open: boolean) => {
      Animated.spring(filmDrawerProgress, {
        toValue: open ? 1 : 0,
        useNativeDriver: true,
        tension: 82,
        friction: 12,
      }).start();
    },
    [filmDrawerProgress],
  );

  const openControls = React.useCallback(() => {
    animateFilmDrawer(false);
    setActiveDrawer('controls');
    animateControls(true);
  }, [animateControls, animateFilmDrawer]);

  const openFilmDrawer = React.useCallback(() => {
    animateControls(false);
    setActiveDrawer('films');
    animateFilmDrawer(true);
  }, [animateControls, animateFilmDrawer]);

  const closeAllDrawers = React.useCallback(() => {
    setActiveDrawer('none');
    animateControls(false);
    animateFilmDrawer(false);
  }, [animateControls, animateFilmDrawer]);

  // Interactive full-screen vertical swipe gesture (capture phase so swiping
  // up/down works even when starting on the viewfinder, buttons, or drawer):
  // - Swipe up anywhere on screen -> smoothly drags controls drawer open with finger
  // - Swipe down anywhere on screen -> smoothly drags open drawer closed with finger
  const screenSwipeResponder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_event, gesture) => {
          if (galleryVisible) return false;
          const isVertical =
            Math.abs(gesture.dy) > 10 &&
            Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.3;
          if (!isVertical) return false;
          if (activeDrawer === 'none') {
            return gesture.dy < -10;
          }
          return gesture.dy > 10;
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_event, gesture) => {
          if (activeDrawer === 'none') {
            const nextProgress = Math.max(
              0,
              Math.min(1, -gesture.dy / CONTROLS_SHEET_HEIGHT),
            );
            controlsProgress.setValue(nextProgress);
          } else if (activeDrawer === 'controls') {
            const nextProgress = Math.max(
              0,
              Math.min(1, 1 - gesture.dy / CONTROLS_SHEET_HEIGHT),
            );
            controlsProgress.setValue(nextProgress);
          } else if (activeDrawer === 'films') {
            const nextProgress = Math.max(
              0,
              Math.min(1, 1 - gesture.dy / FILM_DRAWER_HEIGHT),
            );
            filmDrawerProgress.setValue(nextProgress);
          }
        },
        onPanResponderRelease: (_event, gesture) => {
          if (activeDrawer === 'none') {
            if (gesture.dy < -CONTROLS_SHEET_HEIGHT * 0.22 || gesture.vy < -0.3) {
              openControls();
            } else {
              animateControls(false);
            }
          } else if (activeDrawer === 'controls') {
            if (gesture.dy > CONTROLS_SHEET_HEIGHT * 0.22 || gesture.vy > 0.3) {
              closeAllDrawers();
            } else {
              animateControls(true);
            }
          } else if (activeDrawer === 'films') {
            if (gesture.dy > FILM_DRAWER_HEIGHT * 0.22 || gesture.vy > 0.3) {
              closeAllDrawers();
            } else {
              animateFilmDrawer(true);
            }
          }
        },
        onPanResponderTerminate: () => {
          if (activeDrawer === 'controls') {
            animateControls(true);
          } else if (activeDrawer === 'films') {
            animateFilmDrawer(true);
          } else {
            animateControls(false);
          }
        },
      }),
    [
      activeDrawer,
      animateControls,
      animateFilmDrawer,
      closeAllDrawers,
      controlsProgress,
      filmDrawerProgress,
      galleryVisible,
      openControls,
    ],
  );

  const activeFilmAutoIso =
    mode === 'film' && activeFilmProfile ? activeFilmProfile.boxSpeed : null;

  const handleModeChange = React.useCallback(
    (nextMode: CaptureMode) => {
      setMode(nextMode);
      closeAllDrawers();
      void camera.syncCaptureMode(nextMode);
      if (nextMode === 'film') {
        void manual.resetAllToAuto(activeFilmProfile?.boxSpeed ?? null);
        // FILM mode frames 35mm (3:2) starting at 1x — 0.5x ultra-wide is RAW-only.
        if (camera.activeLensId === 'ultraWide' || effectiveZoom < 1) {
          setEffectiveZoom(1);
          previewFallbackScale.setValue(1);
          void camera.setZoom('wide', 1.0);
        }
      } else if (manual.controls.exposureMode === 'auto') {
        // Release any loaded film's ISO lock when entering RAW MANUAL AUTO.
        void manual.setExposureAuto(null);
      }
    },
    [
      activeFilmProfile,
      camera,
      closeAllDrawers,
      effectiveZoom,
      manual,
      previewFallbackScale,
    ],
  );

  const handleSelectFilmProfile = React.useCallback(
    (id: string | null) => {
      setSelectedFilmProfileId(id);
      closeAllDrawers();

      const nextProfile = findFilmProfile(id) ?? null;
      if (!nextProfile) {
        if (manual.controls.exposureMode === 'auto') {
          void manual.setExposureAuto(null);
        }
        return;
      }

      if (manual.controls.exposureMode === 'auto') {
        void manual.setExposureAuto(nextProfile.boxSpeed);
      } else {
        void manual.setShutterSpeed(
          manual.controls.shutterSpeedSeconds,
          nextProfile.boxSpeed,
        );
      }
    },
    [closeAllDrawers, manual],
  );

  const visibleLenses = React.useMemo(
    () =>
      mode === 'film'
        ? camera.lenses.filter((lens) => lens.id !== 'ultraWide')
        : camera.lenses,
    [camera.lenses, mode],
  );

  const opticalStops = React.useMemo(
    () => getOpticalStops(visibleLenses),
    [visibleLenses],
  );
  const zoomState = React.useMemo(
    () => resolveZoomForValue(effectiveZoom, opticalStops),
    [effectiveZoom, opticalStops],
  );

  const handleWrapperLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    // Account for wrapper horizontal/vertical padding (10+10 horiz, 10+8 vert)
    const innerW = Math.max(0, width - 20);
    const innerH = Math.max(0, height - 18);
    setWrapperSize((prev) =>
      prev.width === innerW && prev.height === innerH
        ? prev
        : { width: innerW, height: innerH },
    );
  }, []);

  const handleZoomChange = React.useCallback(
    (nextZoom: ZoomState) => {
      const switchedLens = nextZoom.lensId !== camera.activeLensId;
      setEffectiveZoom(nextZoom.effectiveZoom);
      if (!camera.hasNativeDigitalZoom) {
        previewFallbackScale.setValue(nextZoom.deviceZoomFactor);
      }
      void camera
        .setZoom(nextZoom.lensId, nextZoom.deviceZoomFactor)
        .then(() => {
          if (switchedLens) {
            void manual.resetAllToAuto(activeFilmAutoIso);
          }
        });
    },
    [activeFilmAutoIso, camera, manual, previewFallbackScale],
  );

  const handleViewfinderLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    viewfinderSizeRef.current = {
      width: Math.max(1, width),
      height: Math.max(1, height),
    };
  }, []);

  const handleTapToFocus = React.useCallback(
    (event: GestureResponderEvent) => {
      if (!camera.isReady) return;
      const { locationX, locationY } = event.nativeEvent;
      const { width, height } = viewfinderSizeRef.current;
      const normalizedX = locationX / width;
      const normalizedY = locationY / height;

      setFocusPoint({ x: locationX, y: locationY, id: Date.now() });
      void manual.focusAtPoint(normalizedX, normalizedY);
    },
    [camera.isReady, manual],
  );

  const activeAspectRatio: AspectRatioId =
    mode === 'film' ? filmAspectRatio : rawAspectRatio;

  const handleAspectRatioChange = React.useCallback(
    (nextRatio: AspectRatioId) => {
      if (mode === 'film') {
        setFilmAspectRatio(nextRatio);
      } else {
        setRawAspectRatio(nextRatio);
      }
    },
    [mode],
  );

  const handleShutterPress = React.useCallback(() => {
    void captureState.capture({
      mode,
      flashMode: manual.controls.flashMode,
      aspectRatio: activeAspectRatio,
    });
  }, [activeAspectRatio, captureState, manual.controls.flashMode, mode]);

  const clearErrors = React.useCallback(() => {
    captureState.clearError();
    manual.clearManualError();
  }, [captureState, manual]);

  const liveFocusPosition =
    manual.controls.focusMode === 'auto' && camera.telemetry
      ? camera.telemetry.lensPosition
      : manual.controls.focusPosition;

  const latestModePhoto = gallery.getLatestForMode(mode);

  const rawBlockedOnLens =
    mode === 'raw' && camera.isReady && !camera.capabilities.supportsRaw;
  const activeError =
    captureState.captureError ??
    manual.manualError ??
    camera.error ??
    (rawBlockedOnLens
      ? 'RAW (DNG) unavailable on this lens. Swipe up and select the 1x lens.'
      : null);

  // Exact aspect-locked viewfinder frame:
  // - FILM mode: classic 35mm film 3:2 proportion (2:3 in portrait)
  // - RAW MANUAL mode: defaults to 3:2, user-selectable via RATIO tab (3:2, 4:3, 1:1, 16:9)
  const targetAspect = getAspectRatioOption(activeAspectRatio).portraitRatio;
  let viewfinderFrameStyle: { width: number; height: number } | undefined;
  if (wrapperSize.width > 0 && wrapperSize.height > 0) {
    if (wrapperSize.width / wrapperSize.height > targetAspect) {
      viewfinderFrameStyle = {
        height: wrapperSize.height,
        width: Math.round(wrapperSize.height * targetAspect),
      };
    } else {
      viewfinderFrameStyle = {
        width: wrapperSize.width,
        height: Math.round(wrapperSize.width / targetAspect),
      };
    }
  }

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'bottom']}
      {...screenSwipeResponder.panHandlers}
    >
      <LcdHeader
        iso={camera.telemetry?.iso ?? null}
        exposureDurationSeconds={camera.telemetry?.exposureDurationSeconds ?? null}
        exposureMode={manual.controls.exposureMode}
        flashMode={manual.controls.flashMode}
        mode={mode}
        activeFilmLabel={activeFilmProfile?.name ?? null}
        onPressFlash={manual.cycleFlashMode}
        onLongPressBrand={__DEV__ ? () => router.push('./diagnostics') : undefined}
      />

      <View style={styles.viewfinderWrapper} onLayout={handleWrapperLayout}>
        <View
          style={[
            styles.viewfinder,
            viewfinderFrameStyle ?? styles.viewfinderFallback,
          ]}
          onLayout={handleViewfinderLayout}
        >
          {camera.permissions.camera === 'granted' ? (
            <>
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  camera.hasNativeDigitalZoom
                    ? undefined
                    : { transform: [{ scale: previewFallbackScale }] },
                ]}
              >
                <CameraPreviewView style={StyleSheet.absoluteFill} />
              </Animated.View>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={handleTapToFocus}
                accessibilityLabel="Tap viewfinder to focus"
              />
              <RuleOfThirdsGrid visible />
              <LiveLevelOverlay enabled={camera.isReady && !galleryVisible} />
              <FocusReticle point={focusPoint} />
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  styles.shutterBlackout,
                  { opacity: shutterOpacity },
                ]}
              />
            </>
          ) : (
            <PermissionPrompt
              permissions={camera.permissions}
              isInitializing={camera.isInitializing}
              onRequestPermissions={() => void camera.requestPermissions()}
              onOpenSettings={() => void camera.openSettings()}
            />
          )}

          {activeError ? (
            <Pressable
              onPress={clearErrors}
              style={styles.errorBanner}
              accessibilityRole="alert"
            >
              <Text style={styles.errorText} numberOfLines={2}>
                {activeError}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Anchored at the bottom of the viewfinder wrapper so extreme formats
            (1:1, 4:5, XPAN 65:24) never crowd or shift the zoom ruler. */}
        {camera.permissions.camera === 'granted' ? (
          <ZoomRuler
            lenses={visibleLenses}
            zoomState={zoomState}
            disabled={!camera.isReady}
            onChangeZoom={handleZoomChange}
          />
        ) : null}
      </View>

      <View style={styles.controlDeck}>
        <Image
          source={LEATHERETTE_TEXTURE}
          resizeMode="cover"
          style={styles.leatheretteTexture}
          pointerEvents="none"
        />

        <Pressable
          onPress={openControls}
          style={styles.swipeHintRow}
          accessibilityRole="button"
          accessibilityLabel={
            mode === 'raw' ? 'Open manual controls' : 'Open focus and flash controls'
          }
        >
          <View style={styles.swipePill} />
          <Text style={styles.swipeHintText}>
            {mode === 'raw'
              ? 'SWIPE UP FOR MANUAL CONTROLS'
              : 'SWIPE UP FOR FILM CONTROLS'}
          </Text>
        </Pressable>

        <ModeSwitcher
          mode={mode}
          onChangeMode={handleModeChange}
          disabled={!camera.isReady || captureState.isCapturing}
        />

        <View style={styles.shutterRow}>
          <LastPhotoThumbnail
            uri={latestModePhoto?.localUri ?? null}
            format={latestModePhoto?.format ?? null}
            developingCount={captureState.developingCount}
            onPress={() => {
              closeAllDrawers();
              setGalleryVisible(true);
            }}
          />
          <ShutterButton
            onPress={handleShutterPress}
            disabled={!camera.isReady || rawBlockedOnLens || captureState.queueFull}
            isCapturing={captureState.isCapturing}
          />
          <ModeActionBadge
            mode={mode}
            activeFilmProfile={activeFilmProfile}
            onPressFilmSelector={openFilmDrawer}
            onPressManualControls={openControls}
          />
        </View>
      </View>

      {/* Transparent full-screen backdrop so tapping anywhere outside an open drawer closes it smoothly */}
      {activeDrawer !== 'none' ? (
        <Pressable
          onPress={closeAllDrawers}
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Close open menu"
        />
      ) : null}

      {/* Interactive animated drawers confined to the bottom control area */}
      <ManualControlsSheet
        key={mode}
        progress={controlsProgress}
        isOpen={activeDrawer === 'controls'}
        mode={mode}
        aspectRatio={activeAspectRatio}
        activeFilmProfile={activeFilmProfile}
        controls={{ ...manual.controls, focusPosition: liveFocusPosition }}
        capabilities={camera.capabilities}
        onClose={closeAllDrawers}
        onChangeAspectRatio={handleAspectRatioChange}
        onChangeFlash={manual.setFlashMode}
        onChangeShutter={(sec) =>
          void manual.setShutterSpeed(
            sec,
            mode === 'film' && activeFilmProfile
              ? activeFilmProfile.boxSpeed
              : undefined,
          )
        }
        onChangeIso={(iso) => void manual.setIso(iso)}
        onExposureAuto={() => void manual.setExposureAuto(activeFilmAutoIso)}
        onChangeFocus={(pos) => void manual.setFocusManual(pos)}
        onFocusAuto={() => void manual.setFocusAuto()}
        onChangeKelvin={(k) => void manual.setWhiteBalanceKelvin(k)}
        onWhiteBalanceAuto={() => void manual.setWhiteBalanceAuto()}
        onResetAll={() => void manual.resetAllToAuto(activeFilmAutoIso)}
      />

      <FilmSelectorDrawer
        progress={filmDrawerProgress}
        isOpen={activeDrawer === 'films'}
        selectedFilmProfileId={selectedFilmProfileId}
        onSelectFilmProfile={handleSelectFilmProfile}
        onClose={closeAllDrawers}
      />

      <ObturaGalleryModal
        visible={galleryVisible}
        mode={mode}
        photos={gallery.photos}
        highResPreviews={gallery.highResPreviews}
        onClose={() => setGalleryVisible(false)}
        onRequestHighResPreview={(photo) => void gallery.loadHighResPreview(photo)}
        onSharePhotos={(selected) => void gallery.sharePhotos(selected)}
        onDeletePhotos={(ids) => void gallery.deletePhotos(ids)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.black,
  },
  viewfinderWrapper: {
    flex: 1,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewfinder: {
    backgroundColor: colors.body,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.divider,
  },
  viewfinderFallback: {
    flex: 1,
    alignSelf: 'stretch',
  },
  shutterBlackout: {
    backgroundColor: colors.black,
  },
  errorBanner: {
    position: 'absolute',
    left: 12,
    right: 12,
    top: 12,
    backgroundColor: 'rgba(20, 12, 12, 0.88)',
    borderWidth: 1,
    borderColor: colors.shutterRed,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    color: colors.textPrimary,
    fontSize: 12,
    textAlign: 'center',
  },
  controlDeck: {
    backgroundColor: colors.body,
    borderTopWidth: 1,
    borderTopColor: colors.chromeEdge,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 14,
    gap: 11,
    overflow: 'hidden',
  },
  leatheretteTexture: {
    ...StyleSheet.absoluteFill,
    opacity: 0.62,
  },
  swipeHintRow: {
    alignItems: 'center',
    gap: 3,
    paddingVertical: 1,
  },
  swipePill: {
    width: 30,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: colors.chromeDark,
  },
  swipeHintText: {
    color: colors.textSecondary,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
