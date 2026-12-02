import { useCallback, useRef } from 'react';
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors } from '@/constants/colors';

export interface ManualSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  leftLabel?: string;
  rightLabel?: string;
  accentColor?: string;
  disabled?: boolean;
  onChange: (nextValue: number) => void;
}

const TOUCH_SLOP = { top: 18, bottom: 18, left: 16, right: 16 } as const;

/**
 * Pure React Native horizontal slider supporting free-finger dragging:
 * once touched, the finger can move anywhere on the screen (up, down, outside
 * the track) without losing control until lifted, using absolute `pageX` deltas
 * and refusing responder termination from parent views.
 */
export function ManualSlider({
  value,
  min,
  max,
  step,
  leftLabel,
  rightLabel,
  accentColor = colors.lcdOrange,
  disabled = false,
  onChange,
}: ManualSliderProps) {
  const trackWidthRef = useRef(1);
  const anchorPageXRef = useRef(0);
  const anchorRatioRef = useRef(0);

  const ratio =
    max > min ? Math.min(Math.max((value - min) / (max - min), 0), 1) : 0;

  const emitRatio = useCallback(
    (rawRatio: number) => {
      if (disabled || max <= min) return;
      const clampedRatio = Math.min(Math.max(rawRatio, 0), 1);
      let nextVal = min + clampedRatio * (max - min);
      if (step && step > 0) {
        nextVal = Math.round(nextVal / step) * step;
      }
      onChange(Math.min(Math.max(nextVal, min), max));
    },
    [disabled, max, min, onChange, step],
  );

  const handleGrant = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled || max <= min) return;
      const width = Math.max(1, trackWidthRef.current);
      const { locationX, pageX } = event.nativeEvent;
      // Jump to tapped position if inside track bounds, otherwise anchor at current ratio
      const initialRatio =
        locationX >= -16 && locationX <= width + 16
          ? Math.min(Math.max(locationX / width, 0), 1)
          : ratio;

      anchorPageXRef.current = pageX;
      anchorRatioRef.current = initialRatio;
      emitRatio(initialRatio);
    },
    [disabled, emitRatio, max, min, ratio],
  );

  const handleMove = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled || max <= min) return;
      const width = Math.max(1, trackWidthRef.current);
      const deltaX = event.nativeEvent.pageX - anchorPageXRef.current;
      emitRatio(anchorRatioRef.current + deltaX / width);
    },
    [disabled, emitRatio, max, min],
  );

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    trackWidthRef.current = Math.max(1, event.nativeEvent.layout.width);
  }, []);

  const fillPercent = `${Math.round(ratio * 1000) / 10}%` as const;

  return (
    <View style={[styles.wrapper, disabled ? styles.disabled : undefined]}>
      <View
        style={styles.touchArea}
        hitSlop={TOUCH_SLOP}
        onLayout={handleLayout}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onStartShouldSetResponderCapture={() => !disabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleGrant}
        onResponderMove={handleMove}
      >
        <View style={styles.track} pointerEvents="none">
          <View
            style={[
              styles.fill,
              { width: fillPercent, backgroundColor: accentColor },
            ]}
          />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              left: fillPercent,
              borderColor: accentColor,
            },
          ]}
        />
      </View>

      {leftLabel || rightLabel ? (
        <View style={styles.endLabels} pointerEvents="none">
          <Text style={styles.endLabelText}>{leftLabel ?? ''}</Text>
          <Text style={styles.endLabelText}>{rightLabel ?? ''}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  disabled: {
    opacity: 0.4,
  },
  touchArea: {
    height: 36,
    justifyContent: 'center',
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.divider,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  thumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    marginLeft: -10,
    backgroundColor: colors.chromeLight,
    borderWidth: 2,
  },
  endLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  endLabelText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
});
