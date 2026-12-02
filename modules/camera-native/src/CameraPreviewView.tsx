import { requireNativeView } from 'expo';
import * as React from 'react';

import type { CameraPreviewViewProps } from './CameraNative.types';

const NativeCameraPreviewView: React.ComponentType<CameraPreviewViewProps> =
  requireNativeView('CameraNative');

export default function CameraPreviewView(props: CameraPreviewViewProps) {
  return <NativeCameraPreviewView {...props} />;
}
