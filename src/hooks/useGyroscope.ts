import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';

import {
  computeRollAngleDegrees,
  isAngleLevel,
  smoothAngleDegrees,
} from '@/utils/levelAngle';

export interface GyroscopeLevelState {
  /** Smoothed tilt angle in degrees (-45..45, 0 = level). */
  angleDegrees: number;
  /** True when within ±0.6° of horizontal level. */
  isLevel: boolean;
  /** True when the accelerometer is available and reporting non-flat readings. */
  isAvailable: boolean;
  /** True when the phone is held nearly flat (pointing straight up/down). */
  isFlat: boolean;
}

const UPDATE_INTERVAL_MS = 50; // ~20 Hz: smooth yet light on battery

/**
 * Hardware hook that reads device tilt from `expo-sensors` (Accelerometer)
 * to drive the viewfinder horizon level without requiring motion permissions.
 */
export function useGyroscope(enabled = true): GyroscopeLevelState {
  const [state, setState] = useState<GyroscopeLevelState>({
    angleDegrees: 0,
    isLevel: true,
    isAvailable: false,
    isFlat: false,
  });

  const smoothedAngleRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    let isMounted = true;
    let subscription: { remove: () => void } | null = null;

    async function start() {
      try {
        const available = await Accelerometer.isAvailableAsync();
        if (!isMounted || !available) {
          return;
        }

        Accelerometer.setUpdateInterval(UPDATE_INTERVAL_MS);
        subscription = Accelerometer.addListener(({ x, y, z }) => {
          const rawAngle = computeRollAngleDegrees(x, y, z);
          if (rawAngle === null) {
            setState((prev) =>
              prev.isFlat && prev.isAvailable
                ? prev
                : { ...prev, isAvailable: true, isFlat: true },
            );
            return;
          }

          const nextAngle = smoothAngleDegrees(smoothedAngleRef.current, rawAngle);
          smoothedAngleRef.current = nextAngle;
          const level = isAngleLevel(nextAngle);

          setState({
            angleDegrees: nextAngle,
            isLevel: level,
            isAvailable: true,
            isFlat: false,
          });
        });
      } catch {
        // Sensor unavailable on this platform/environment; fail silently.
      }
    }

    void start();

    return () => {
      isMounted = false;
      subscription?.remove();
    };
  }, [enabled]);

  return state;
}
