import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

import CameraNative from '../../modules/camera-native';

import { DEFAULT_CAPABILITIES } from '@/constants/cameraOptions';
import type {
  CameraCapabilities,
  CameraLens,
  CameraPermissions,
  CameraTelemetry,
  CaptureMode,
  LensId,
} from '@/types/camera';

export interface CameraSetupState {
  permissions: CameraPermissions;
  isReady: boolean;
  isInitializing: boolean;
  lenses: CameraLens[];
  activeLensId: LensId;
  /** True when the installed native iOS binary includes hardware `setZoomFactorAsync`. */
  hasNativeDigitalZoom: boolean;
  capabilities: CameraCapabilities;
  telemetry: CameraTelemetry | null;
  error: string | null;
  requestPermissions: () => Promise<void>;
  openSettings: () => Promise<void>;
  selectLens: (lensId: LensId) => Promise<void>;
  setZoom: (lensId: LensId, deviceZoomFactor: number) => Promise<void>;
  syncCaptureMode: (mode: CaptureMode) => Promise<void>;
}

const INITIAL_PERMISSIONS: CameraPermissions = {
  camera: 'undetermined',
  photos: 'undetermined',
};

/**
 * Hardware hook responsible for camera/photo permissions, AVCaptureSession
 * startup/teardown, physical lens discovery/switching, and real-time KVO
 * telemetry from the Swift `CameraNative` module.
 */
export function useCameraSetup(): CameraSetupState {
  const [permissions, setPermissions] = useState<CameraPermissions>(INITIAL_PERMISSIONS);
  const [isReady, setIsReady] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [lenses, setLenses] = useState<CameraLens[]>([]);
  const [activeLensId, setActiveLensId] = useState<LensId>('wide');
  const [capabilities, setCapabilities] = useState<CameraCapabilities>(DEFAULT_CAPABILITIES);
  const [telemetry, setTelemetry] = useState<CameraTelemetry | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeLensRef = useRef<LensId>('wide');
  const zoomBusyRef = useRef(false);
  const pendingZoomRef = useRef<{ lensId: LensId; deviceZoomFactor: number } | null>(null);

  const startCamera = useCallback(async (lensId: LensId = 'wide') => {
    setError(null);
    const caps = await CameraNative.startSessionAsync(lensId);
    const discoveredLenses = await CameraNative.getLensesAsync();
    activeLensRef.current = lensId;
    setCapabilities(caps);
    setLenses(discoveredLenses);
    setActiveLensId(lensId);
    setIsReady(true);
  }, []);

  const requestPermissions = useCallback(async () => {
    setIsInitializing(true);
    setError(null);
    try {
      const next = await CameraNative.requestPermissionsAsync();
      setPermissions(next);
      if (next.camera === 'granted') {
        await startCamera('wide');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request permissions.');
    } finally {
      setIsInitializing(false);
    }
  }, [startCamera]);

  const openSettings = useCallback(async () => {
    await Linking.openSettings();
  }, []);

  const selectLens = useCallback(async (lensId: LensId) => {
    setError(null);
    try {
      const caps = await CameraNative.selectLensAsync(lensId);
      activeLensRef.current = lensId;
      setActiveLensId(lensId);
      setCapabilities(caps);
      const refreshedLenses = await CameraNative.getLensesAsync();
      setLenses(refreshedLenses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch lens.');
    }
  }, []);

  const setZoom = useCallback(async (lensId: LensId, deviceZoomFactor: number) => {
    pendingZoomRef.current = { lensId, deviceZoomFactor };
    if (zoomBusyRef.current) return;

    zoomBusyRef.current = true;
    try {
      while (pendingZoomRef.current !== null) {
        const target = pendingZoomRef.current;
        pendingZoomRef.current = null;

        if (target.lensId !== activeLensRef.current) {
          const caps = await CameraNative.selectLensAsync(target.lensId);
          activeLensRef.current = target.lensId;
          setActiveLensId(target.lensId);
          setCapabilities(caps);
        }

        if (typeof CameraNative.setZoomFactorAsync === 'function') {
          await CameraNative.setZoomFactorAsync(target.deviceZoomFactor);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update zoom.');
    } finally {
      zoomBusyRef.current = false;
    }
  }, []);

  const syncCaptureMode = useCallback(async (mode: CaptureMode) => {
    try {
      await CameraNative.setCaptureModeAsync(mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch capture mode.');
    }
  }, []);

  // Subscribe to native telemetry and error events.
  useEffect(() => {
    const stateSub = CameraNative.addListener('onCameraState', (nextState) => {
      setTelemetry(nextState);
    });
    const errorSub = CameraNative.addListener('onCameraError', (nativeErr) => {
      setError(nativeErr.message);
    });

    return () => {
      stateSub.remove();
      errorSub.remove();
    };
  }, []);

  // Initial permission check and session startup.
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      setIsInitializing(true);
      try {
        let current = await CameraNative.getPermissionsAsync();
        if (current.camera === 'undetermined' || current.photos === 'undetermined') {
          current = await CameraNative.requestPermissionsAsync();
        }
        if (!active) return;

        setPermissions(current);
        if (current.camera === 'granted') {
          await startCamera('wide');
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to initialize camera.');
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    }

    void bootstrap();

    return () => {
      active = false;
      void CameraNative.stopSessionAsync().catch(() => undefined);
    };
  }, [startCamera]);

  const hasNativeDigitalZoom =
    typeof CameraNative.setZoomFactorAsync === 'function';

  return {
    permissions,
    isReady,
    isInitializing,
    lenses,
    activeLensId,
    hasNativeDigitalZoom,
    capabilities,
    telemetry,
    error,
    requestPermissions,
    openSettings,
    selectLens,
    setZoom,
    syncCaptureMode,
  };
}
