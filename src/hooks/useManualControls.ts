import { useCallback, useState } from 'react';

import CameraNative from '../../modules/camera-native';

import {
  DEFAULT_MANUAL_CONTROLS,
  ISO_MAX,
  ISO_MIN,
  KELVIN_MAX,
  KELVIN_MIN,
} from '@/constants/cameraOptions';
import type {
  CameraCapabilities,
  CameraTelemetry,
  FlashMode,
  ManualControlState,
} from '@/types/camera';
import { clampShutterSpeed } from '@/utils/formatShutterSpeed';

export interface UseManualControlsOptions {
  capabilities: CameraCapabilities;
  telemetry: CameraTelemetry | null;
}

export interface ManualControlsController {
  controls: ManualControlState;
  manualError: string | null;
  setFocusManual: (position: number) => Promise<void>;
  setFocusAuto: () => Promise<void>;
  focusAtPoint: (x: number, y: number) => Promise<void>;
  setShutterSpeed: (seconds: number, lockedIso?: number) => Promise<void>;
  setIso: (iso: number) => Promise<void>;
  /** When `lockedIso` is supplied (FILM mode with a loaded stock), locks ISO and meters shutter automatically. */
  setExposureAuto: (lockedIso?: number | null) => Promise<void>;
  setWhiteBalanceKelvin: (kelvin: number) => Promise<void>;
  setWhiteBalanceAuto: () => Promise<void>;
  setFlashMode: (flashMode: FlashMode) => void;
  cycleFlashMode: () => void;
  resetAllToAuto: (lockedIso?: number | null) => Promise<void>;
  clearManualError: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Hardware hook managing manual focus, shutter speed, ISO (100–1600),
 * white balance in Kelvin, tap-to-focus, and flash state for RAW MANUAL mode.
 */
export function useManualControls({
  capabilities,
  telemetry,
}: UseManualControlsOptions): ManualControlsController {
  const [controls, setControls] = useState<ManualControlState>(DEFAULT_MANUAL_CONTROLS);
  const [manualError, setManualError] = useState<string | null>(null);

  const clampIsoToHardware = useCallback(
    (iso: number) => {
      const lower = Math.max(ISO_MIN, capabilities.minIso);
      const upper = Math.min(ISO_MAX, capabilities.maxIso);
      if (lower > upper) {
        return clamp(iso, capabilities.minIso, capabilities.maxIso);
      }
      return Math.round(clamp(iso, lower, upper));
    },
    [capabilities.maxIso, capabilities.minIso],
  );

  const setFocusManual = useCallback(async (position: number) => {
    const clamped = clamp(position, 0, 1);
    setControls((prev) => ({
      ...prev,
      focusMode: 'manual',
      focusPosition: clamped,
    }));
    setManualError(null);
    try {
      await CameraNative.setFocusManualAsync(clamped);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Failed to set manual focus.');
    }
  }, []);

  const setFocusAuto = useCallback(async () => {
    setControls((prev) => ({
      ...prev,
      focusMode: 'auto',
    }));
    setManualError(null);
    try {
      await CameraNative.setFocusAutoAsync();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Failed to enable autofocus.');
    }
  }, []);

  const focusAtPoint = useCallback(async (x: number, y: number) => {
    const clampedX = clamp(x, 0, 1);
    const clampedY = clamp(y, 0, 1);
    setControls((prev) => ({
      ...prev,
      focusMode: 'auto',
    }));
    setManualError(null);
    try {
      await CameraNative.focusAtPointAsync(clampedX, clampedY);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Failed to focus at tapped point.');
    }
  }, []);

  const setShutterSpeed = useCallback(
    async (seconds: number, lockedIso?: number) => {
      const clampedDuration = clampShutterSpeed(
        seconds,
        capabilities.minExposureDurationSeconds,
        capabilities.maxExposureDurationSeconds,
      );
      const targetIso = clampIsoToHardware(
        lockedIso !== undefined
          ? lockedIso
          : controls.exposureMode !== 'auto'
            ? controls.iso
            : telemetry?.iso ?? controls.iso,
      );

      setControls((prev) => ({
        ...prev,
        exposureMode: 'manual',
        shutterSpeedSeconds: clampedDuration,
        iso: targetIso,
      }));
      setManualError(null);

      try {
        await CameraNative.setExposureManualAsync(targetIso, clampedDuration);
      } catch (err) {
        setManualError(err instanceof Error ? err.message : 'Failed to set shutter speed.');
      }
    },
    [
      capabilities.maxExposureDurationSeconds,
      capabilities.minExposureDurationSeconds,
      clampIsoToHardware,
      controls.exposureMode,
      controls.iso,
      telemetry?.iso,
    ],
  );

  const setIso = useCallback(
    async (iso: number) => {
      const clampedIso = clampIsoToHardware(iso);
      const targetDuration = clampShutterSpeed(
        controls.exposureMode === 'manual'
          ? controls.shutterSpeedSeconds
          : telemetry?.exposureDurationSeconds ?? controls.shutterSpeedSeconds,
        capabilities.minExposureDurationSeconds,
        capabilities.maxExposureDurationSeconds,
      );

      setControls((prev) => ({
        ...prev,
        exposureMode: 'manual',
        iso: clampedIso,
        shutterSpeedSeconds: targetDuration,
      }));
      setManualError(null);

      try {
        await CameraNative.setExposureManualAsync(clampedIso, targetDuration);
      } catch (err) {
        setManualError(err instanceof Error ? err.message : 'Failed to set ISO.');
      }
    },
    [
      capabilities.maxExposureDurationSeconds,
      capabilities.minExposureDurationSeconds,
      clampIsoToHardware,
      controls.exposureMode,
      controls.shutterSpeedSeconds,
      telemetry?.exposureDurationSeconds,
    ],
  );

  const setExposureAuto = useCallback(
    async (lockedIso?: number | null) => {
      setManualError(null);
      if (lockedIso !== undefined && lockedIso !== null) {
        const clampedIso = clampIsoToHardware(lockedIso);
        setControls((prev) => ({
          ...prev,
          exposureMode: 'auto',
          iso: clampedIso,
        }));
        try {
          if (typeof CameraNative.setExposureAutoWithLockedIsoAsync === 'function') {
            await CameraNative.setExposureAutoWithLockedIsoAsync(clampedIso);
          } else {
            await CameraNative.setExposureAutoAsync();
          }
        } catch (err) {
          setManualError(
            err instanceof Error
              ? err.message
              : 'Failed to enable auto shutter for film ISO.',
          );
        }
        return;
      }

      setControls((prev) => ({
        ...prev,
        exposureMode: 'auto',
      }));
      try {
        await CameraNative.setExposureAutoAsync();
      } catch (err) {
        setManualError(
          err instanceof Error ? err.message : 'Failed to restore auto exposure.',
        );
      }
    },
    [clampIsoToHardware],
  );

  const setWhiteBalanceKelvin = useCallback(
    async (kelvin: number) => {
      const minK = Math.max(KELVIN_MIN, capabilities.minWhiteBalanceKelvin);
      const maxK = Math.min(KELVIN_MAX, capabilities.maxWhiteBalanceKelvin);
      const clampedKelvin = Math.round(clamp(kelvin, minK, maxK) / 50) * 50;

      setControls((prev) => ({
        ...prev,
        whiteBalanceMode: 'manual',
        whiteBalanceKelvin: clampedKelvin,
      }));
      setManualError(null);

      try {
        await CameraNative.setWhiteBalanceKelvinAsync(clampedKelvin);
      } catch (err) {
        setManualError(err instanceof Error ? err.message : 'Failed to set white balance.');
      }
    },
    [capabilities.maxWhiteBalanceKelvin, capabilities.minWhiteBalanceKelvin],
  );

  const setWhiteBalanceAuto = useCallback(async () => {
    setControls((prev) => ({
      ...prev,
      whiteBalanceMode: 'auto',
    }));
    setManualError(null);
    try {
      await CameraNative.setWhiteBalanceAutoAsync();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Failed to restore auto white balance.');
    }
  }, []);

  const setFlashMode = useCallback((flashMode: FlashMode) => {
    setControls((prev) => ({ ...prev, flashMode }));
  }, []);

  const cycleFlashMode = useCallback(() => {
    setControls((prev) => {
      const next: FlashMode =
        prev.flashMode === 'off'
          ? 'auto'
          : prev.flashMode === 'auto'
            ? 'on'
            : 'off';
      return { ...prev, flashMode: next };
    });
  }, []);

  const resetAllToAuto = useCallback(
    async (lockedIso?: number | null) => {
      if (lockedIso !== undefined && lockedIso !== null) {
        const clampedIso = clampIsoToHardware(lockedIso);
        setControls((prev) => ({
          ...DEFAULT_MANUAL_CONTROLS,
          flashMode: prev.flashMode,
          iso: clampedIso,
        }));
        setManualError(null);
        try {
          await Promise.all([
            CameraNative.setFocusAutoAsync(),
            typeof CameraNative.setExposureAutoWithLockedIsoAsync === 'function'
              ? CameraNative.setExposureAutoWithLockedIsoAsync(clampedIso)
              : CameraNative.setExposureAutoAsync(),
            CameraNative.setWhiteBalanceAutoAsync(),
          ]);
        } catch {
          // Non-fatal during mode/lens transitions.
        }
        return;
      }

      setControls((prev) => ({
        ...DEFAULT_MANUAL_CONTROLS,
        flashMode: prev.flashMode,
      }));
      setManualError(null);
      try {
        await Promise.all([
          CameraNative.setFocusAutoAsync(),
          CameraNative.setExposureAutoAsync(),
          CameraNative.setWhiteBalanceAutoAsync(),
        ]);
      } catch {
        // Non-fatal during mode/lens transitions.
      }
    },
    [clampIsoToHardware],
  );

  const clearManualError = useCallback(() => {
    setManualError(null);
  }, []);

  return {
    controls,
    manualError,
    setFocusManual,
    setFocusAuto,
    focusAtPoint,
    setShutterSpeed,
    setIso,
    setExposureAuto,
    setWhiteBalanceKelvin,
    setWhiteBalanceAuto,
    setFlashMode,
    cycleFlashMode,
    resetAllToAuto,
    clearManualError,
  };
}
