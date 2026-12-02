import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import type { CameraPermissions } from '@/types/camera';

export interface PermissionPromptProps {
  permissions: CameraPermissions;
  isInitializing: boolean;
  onRequestPermissions: () => void;
  onOpenSettings: () => void;
}

/**
 * Isolated UI displayed inside the viewfinder when camera permission is missing.
 */
export function PermissionPrompt({
  permissions,
  isInitializing,
  onRequestPermissions,
  onOpenSettings,
}: PermissionPromptProps) {
  if (isInitializing) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>OBTURA</Text>
        <Text style={styles.body}>Preparing camera…</Text>
      </View>
    );
  }

  const isDenied = permissions.camera === 'denied';

  return (
    <View style={styles.container}>
      <Text style={styles.title}>PERMISSION REQUIRED</Text>
      <Text style={styles.body}>
        {isDenied
          ? 'Camera access was denied. Enable Camera and Photos in iOS Settings to shoot and save to the Obtura album.'
          : 'Obtura needs access to the camera for the viewfinder and Photos to save your HEIC and RAW DNG captures.'}
      </Text>
      <Pressable
        onPress={isDenied ? onOpenSettings : onRequestPermissions}
        style={({ pressed }) => [styles.button, pressed ? styles.pressed : undefined]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>
          {isDenied ? 'Open Settings' : 'Allow Camera & Photos'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
    backgroundColor: colors.body,
  },
  title: {
    color: colors.chromeLight,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
  },
  body: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  button: {
    marginTop: 6,
    backgroundColor: colors.chrome,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.chromeLight,
  },
  pressed: {
    opacity: 0.78,
  },
  buttonText: {
    color: colors.textOnChrome,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});
