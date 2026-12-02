import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  Text,
  type TextStyle,
  View,
} from 'react-native';

import { colors } from '@/constants/colors';
import type { CameraLens } from '@/types/camera';
import {
  getOpticalStops,
  getRulerScaleMarks,
  getZoomBounds,
  resolveZoomFromProgress,
  type ZoomState,
  zoomToProgress,
} from '@/utils/zoomScale';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

const TICK_COUNT = 41;
const RULER_HORIZONTAL_PADDING = 12;
const RULER_HIT_SLOP = { top: 20, bottom: 16, left: 24, right: 24 } as const;
const LEGEND_HIDE_DELAY_MS = 1000;
const DRAG_SENSITIVITY = 0.85;

export interface ZoomRulerProps {
  lenses: readonly CameraLens[];
  zoomState: ZoomState;
  disabled?: boolean;
  onChangeZoom: (nextZoom: ZoomState) => void;
}

interface GlowingZoomTextProps {
  text: string;
  style: TextStyle;
  glow: boolean;
}

/**
 * Renders glyph-contoured LED orange glow (matching LcdHeader's viewfinder LEDs)
 * when on a native optical camera, or crisp neutral text when using digital zoom.
 */
function GlowingZoomText({ text, style, glow }: GlowingZoomTextProps) {
  if (!glow) {
    return <Text style={style}>{text}</Text>;
  }

  return (
    <View style={styles.glowWrap}>
      <Text
        aria-hidden
        style={[
          styles.glowPad,
          styles.glowLayer,
          style,
          {
            textShadowColor: 'rgba(255, 154, 46, 0.68)',
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 8.5,
          },
        ]}
      >
        {text}
      </Text>
      <Text
        style={[
          styles.glowPad,
          style,
          {
            textShadowColor: 'rgba(255, 195, 105, 0.85)',
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 3,
          },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

/**
 * Fluid 60fps horizontal zoom ruler overlaid at the bottom of the viewfinder
 * in both FILM and RAW MANUAL modes.
 *
 * - Uses a native-driven `Animated.Value` for needle translation so finger
 *   scrubbing stays silky smooth with zero React re-render lag.
 * - Magnetic snapping onto native optical cameras (0.5x, 1x, telephoto 2x/3x/5x).
 * - Optical stops glow in LED orange (matching the top viewfinder LCD);
 *   digital zoom always marks `DIGITAL` beside the scale.
 * - The `OPTICAL` / `DIGITAL` legend floats well above thumb height and appears
 *   ONLY while intentionally adjusting zoom.
 * - Free-finger dragging: once touched, the finger can roam anywhere across the
 *   camera screen without losing control until lifted.
 */
export const ZoomRuler = memo(function ZoomRuler({
  lenses,
  zoomState,
  disabled = false,
  onChangeZoom,
}: ZoomRulerProps) {
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [trackWidth, setTrackWidth] = useState(260);
  const [legendAnim] = useState(() => new Animated.Value(0));
  const [needleX] = useState(() => new Animated.Value(0));

  const trackWidthRef = useRef(260);
  const anchorPageXRef = useRef(0);
  const anchorProgressRef = useRef(0);
  const isDraggingRef = useRef(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastEmittedRef = useRef<{ zoom: number; lensId: string }>({
    zoom: zoomState.effectiveZoom,
    lensId: zoomState.lensId,
  });

  const stops = useMemo(() => getOpticalStops(lenses), [lenses]);
  const { minZoom, maxZoom } = useMemo(() => getZoomBounds(stops), [stops]);
  const scaleMarks = useMemo(() => getRulerScaleMarks(stops), [stops]);

  const currentProgress = zoomToProgress(zoomState.effectiveZoom, minZoom, maxZoom);

  // Sync needle position smoothly whenever zoom or track width changes externally
  // (e.g. switching modes, lenses from drawer, or initial mount).
  useEffect(() => {
    const targetX = currentProgress * trackWidth;
    if (isDraggingRef.current) {
      needleX.setValue(targetX);
    } else {
      Animated.spring(needleX, {
        toValue: targetX,
        useNativeDriver: true,
        tension: 140,
        friction: 18,
      }).start();
    }
  }, [currentProgress, needleX, trackWidth]);

  const showLegend = useCallback(() => {
    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setIsAdjusting(true);
    Animated.spring(legendAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 140,
      friction: 16,
    }).start();
  }, [legendAnim]);

  const scheduleHideLegend = useCallback(() => {
    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = setTimeout(() => {
      Animated.timing(legendAnim, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }).start(() => {
        setIsAdjusting(false);
      });
    }, LEGEND_HIDE_DELAY_MS);
  }, [legendAnim]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const inner = Math.max(1, event.nativeEvent.layout.width - RULER_HORIZONTAL_PADDING * 2);
    trackWidthRef.current = inner;
    setTrackWidth((prev) => (Math.abs(prev - inner) < 0.5 ? prev : inner));
  }, []);

  const applyProgress = useCallback(
    (rawProgress: number, forceEmit = false) => {
      const clamped = Math.min(Math.max(rawProgress, 0), 1);
      const nextZoom = resolveZoomFromProgress(clamped, stops);
      const resolvedProgress = zoomToProgress(nextZoom.effectiveZoom, minZoom, maxZoom);

      // Update needle immediately on native driver without waiting for React render.
      needleX.setValue(resolvedProgress * trackWidthRef.current);

      const prev = lastEmittedRef.current;
      if (
        forceEmit ||
        prev.lensId !== nextZoom.lensId ||
        Math.abs(prev.zoom - nextZoom.effectiveZoom) >= 0.015
      ) {
        lastEmittedRef.current = {
          zoom: nextZoom.effectiveZoom,
          lensId: nextZoom.lensId,
        };
        onChangeZoom(nextZoom);
      }
    },
    [maxZoom, minZoom, needleX, onChangeZoom, stops],
  );

  const handleGrant = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled) return;
      isDraggingRef.current = true;
      showLegend();

      const innerWidth = Math.max(1, trackWidthRef.current);
      const { locationX, pageX } = event.nativeEvent;
      const innerX = locationX - RULER_HORIZONTAL_PADDING;

      // Tap directly on a scale point jumps smoothly to that stop;
      // dragging anywhere afterwards scrubs continuously via pageX delta.
      const tappedProgress =
        innerX >= -12 && innerX <= innerWidth + 12
          ? Math.min(Math.max(innerX / innerWidth, 0), 1)
          : currentProgress;

      anchorPageXRef.current = pageX;
      anchorProgressRef.current = tappedProgress;
      applyProgress(tappedProgress, true);
    },
    [applyProgress, currentProgress, disabled, showLegend],
  );

  const handleMove = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled) return;
      const innerWidth = Math.max(1, trackWidthRef.current);
      const deltaX = (event.nativeEvent.pageX - anchorPageXRef.current) * DRAG_SENSITIVITY;
      const nextProgress = Math.min(
        Math.max(anchorProgressRef.current + deltaX / innerWidth, 0),
        1,
      );
      applyProgress(nextProgress, false);
    },
    [applyProgress, disabled],
  );

  const handleRelease = useCallback(() => {
    isDraggingRef.current = false;
    scheduleHideLegend();
  }, [scheduleHideLegend]);

  const ticks = useMemo(() => {
    const items: {
      index: number;
      isOptical: boolean;
      isMajor: boolean;
    }[] = [];
    for (let i = 0; i < TICK_COUNT; i += 1) {
      const p = i / (TICK_COUNT - 1);
      const isOptical = stops.some(
        (s) => Math.abs(zoomToProgress(s.zoomFactor, minZoom, maxZoom) - p) < 0.018,
      );
      const isMajor =
        isOptical ||
        scaleMarks.some((m) => Math.abs(m.progress - p) < 0.018);
      items.push({ index: i, isOptical, isMajor });
    }
    return items;
  }, [maxZoom, minZoom, scaleMarks, stops]);

  const legendScale = legendAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1],
  });
  const legendTranslateY = legendAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
  });

  return (
    <View style={styles.container} pointerEvents="box-none">
      {/* Floating active zoom readout — positioned clearly ABOVE thumb height
          and visible ONLY while intentionally adjusting zoom */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.legendPill,
          zoomState.isOptical ? styles.legendPillOptical : styles.legendPillDigital,
          {
            opacity: legendAnim,
            transform: [{ translateY: legendTranslateY }, { scale: legendScale }],
          },
        ]}
      >
        <GlowingZoomText
          text={zoomState.formattedZoom}
          style={
            zoomState.isOptical
              ? styles.legendValueOptical
              : styles.legendValueDigital
          }
          glow={zoomState.isOptical}
        />
        <GlowingZoomText
          text={zoomState.modeTag}
          style={
            zoomState.isOptical
              ? styles.legendModeOptical
              : styles.legendModeDigital
          }
          glow={zoomState.isOptical}
        />
      </Animated.View>

      {/* Interactive discreet horizontal zoom ruler */}
      <View
        style={[styles.rulerTouchBox, disabled ? styles.disabled : undefined]}
        hitSlop={RULER_HIT_SLOP}
        onLayout={handleLayout}
        onStartShouldSetResponder={() => !disabled}
        onStartShouldSetResponderCapture={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleGrant}
        onResponderMove={handleMove}
        onResponderRelease={handleRelease}
        onResponderTerminate={handleRelease}
        accessibilityRole="adjustable"
        accessibilityLabel={`Zoom ${zoomState.formattedZoom} ${zoomState.modeTag}`}
      >
        {/* Fine vertical tick marks */}
        <View style={styles.tickTrack} pointerEvents="none">
          {ticks.map((tick) => (
            <View
              key={tick.index}
              style={[
                styles.tick,
                tick.isMajor ? styles.tickMajor : undefined,
                tick.isOptical ? styles.tickOptical : undefined,
              ]}
            />
          ))}

          {/* Native-driven smooth sliding indicator needle */}
          <Animated.View
            style={[
              styles.needle,
              zoomState.isOptical ? styles.needleOptical : styles.needleDigital,
              { transform: [{ translateX: needleX }] },
            ]}
          />
        </View>

        {/* Discreet scale markers (0.5x, 1x, 2x, 3x, 5x, 10x) */}
        <View style={styles.marksRow} pointerEvents="none">
          {scaleMarks.map((mark) => {
            const isCurrent =
              Math.abs(zoomState.effectiveZoom - mark.zoom) <= 0.05;
            const highlightOptical = isCurrent && mark.isOptical;
            const leftPct = `${Math.round(mark.progress * 1000) / 10}%` as const;
            return (
              <View
                key={mark.label}
                style={[styles.markSlot, { left: leftPct }]}
              >
                <GlowingZoomText
                  text={mark.label}
                  style={
                    highlightOptical
                      ? styles.markLabelOpticalActive
                      : isCurrent
                        ? styles.markLabelDigitalActive
                        : mark.isOptical && isAdjusting
                          ? styles.markLabelOpticalHint
                          : styles.markLabel
                  }
                  glow={highlightOptical}
                />
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
    alignItems: 'center',
  },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 22,
    backgroundColor: 'rgba(10, 10, 12, 0.82)',
    borderWidth: 1,
  },
  legendPillOptical: {
    borderColor: 'rgba(255, 175, 82, 0.62)',
  },
  legendPillDigital: {
    borderColor: 'rgba(214, 218, 224, 0.38)',
  },
  legendValueOptical: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  legendModeOptical: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  legendValueDigital: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  legendModeDigital: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  glowWrap: {
    position: 'relative',
  },
  glowPad: {
    paddingHorizontal: 5,
    paddingVertical: 3,
    marginHorizontal: -5,
    marginVertical: -3,
  },
  glowLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  rulerTouchBox: {
    width: '100%',
    maxWidth: 310,
    paddingVertical: 7,
    paddingHorizontal: RULER_HORIZONTAL_PADDING,
    borderRadius: 12,
    backgroundColor: 'rgba(10, 10, 12, 0.48)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  disabled: {
    opacity: 0.45,
  },
  tickTrack: {
    position: 'relative',
    height: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tick: {
    width: 1,
    height: 6,
    borderRadius: 0.5,
    backgroundColor: 'rgba(220, 224, 232, 0.3)',
  },
  tickMajor: {
    height: 11,
    backgroundColor: 'rgba(220, 224, 232, 0.6)',
  },
  tickOptical: {
    width: 1.5,
    height: 13,
    backgroundColor: 'rgba(255, 175, 82, 0.85)',
  },
  needle: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 2.5,
    marginLeft: -1.25,
    borderRadius: 1.25,
  },
  needleOptical: {
    backgroundColor: '#FFAF52',
  },
  needleDigital: {
    backgroundColor: colors.chromeLight,
  },
  marksRow: {
    position: 'relative',
    height: 14,
    marginTop: 3,
  },
  markSlot: {
    position: 'absolute',
    top: 0,
    width: 36,
    marginLeft: -18,
    alignItems: 'center',
  },
  markLabel: {
    color: 'rgba(220, 224, 232, 0.52)',
    fontFamily: MONO_FONT,
    fontSize: 8.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  markLabelOpticalHint: {
    color: 'rgba(255, 175, 82, 0.8)',
    fontFamily: MONO_FONT,
    fontSize: 8.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  markLabelOpticalActive: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  markLabelDigitalActive: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
