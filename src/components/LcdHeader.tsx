import { Image, Platform, Pressable, StyleSheet, Text, type TextStyle, View } from 'react-native';

import { colors } from '@/constants/colors';
import type { CaptureMode, ExposureMode, FlashMode } from '@/types/camera';
import { formatShutterSpeed } from '@/utils/formatShutterSpeed';

const BRUSHED_METAL_TEXTURE = require('../../assets/textures/brushed-metal.png');

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

export interface LcdHeaderProps {
  /** Real-time ISO reported by the camera sensor. */
  iso: number | null;
  /** Real-time exposure duration in seconds reported by the camera sensor. */
  exposureDurationSeconds: number | null;
  /** Active exposure mode ('auto' | 'manual') for semantic LED color coding. */
  exposureMode?: ExposureMode;
  flashMode: FlashMode;
  mode: CaptureMode;
  /** Active film stock label shown under OBTURA in FILM mode. */
  activeFilmLabel?: string | null;
  onPressFlash?: () => void;
  /** Debug-only 1.5s long-press entry point on the OBTURA nameplate. */
  onLongPressBrand?: () => void;
}

type LcdSemanticTone = 'auto' | 'fixed' | 'manual' | 'red';

interface GlowingGlyphsProps {
  text: string;
  textStyle: TextStyle;
  outerGlowColor?: string;
  innerGlowColor?: string;
  outerRadius?: number;
  innerRadius?: number;
  intense?: boolean;
  glow?: boolean;
}

/**
 * Renders an optical-viewfinder LED glow strictly around the glyph outlines
 * (using layered CoreText `textShadow` — never rectangular `shadowColor` boxes).
 * When `glow` is false (e.g. MANUAL crisp white), renders cleanly without halo.
 */
function GlowingGlyphs({
  text,
  textStyle,
  outerGlowColor = 'transparent',
  innerGlowColor = 'transparent',
  outerRadius = 11,
  innerRadius = 4,
  intense = false,
  glow = true,
}: GlowingGlyphsProps) {
  if (!glow) {
    return (
      <View style={styles.glyphWrap}>
        <Text style={[styles.glyphPad, textStyle]}>{text}</Text>
      </View>
    );
  }

  return (
    <View style={styles.glyphWrap}>
      {intense ? (
        <Text
          aria-hidden
          style={[
            styles.glyphPad,
            styles.glyphLayer,
            textStyle,
            {
              color: outerGlowColor,
              textShadowColor: outerGlowColor,
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: outerRadius + 6,
            },
          ]}
        >
          {text}
        </Text>
      ) : null}
      <Text
        aria-hidden
        style={[
          styles.glyphPad,
          styles.glyphLayer,
          textStyle,
          {
            textShadowColor: outerGlowColor,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: outerRadius,
          },
        ]}
      >
        {text}
      </Text>
      <Text
        style={[
          styles.glyphPad,
          textStyle,
          {
            textShadowColor: innerGlowColor,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: innerRadius,
          },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

function formatFlashState(mode: FlashMode): string {
  switch (mode) {
    case 'on':
      return 'ON';
    case 'auto':
      return 'AUTO';
    case 'off':
    default:
      return 'OFF';
  }
}

function formatIso(iso: number | null): string {
  if (iso === null || !Number.isFinite(iso) || iso <= 0) {
    return '---';
  }
  return String(Math.round(iso));
}

/**
 * Canon AE-1 brushed-chrome top plate with optical-viewfinder LED display.
 * Mirrors the bottom controls' unified semantic color/glow system:
 * - AUTO: green (`#73FF8E`) + subtle glow
 * - Fixed non-manual (loaded film box ISO, FLASH OFF): orange (`#FFAF52`) + subtle glow
 * - MANUAL: crisp white (`#F5F5F7`) without colored halo
 * - FLASH ON: glowing red (`#FF453A`)
 */
export function LcdHeader({
  iso,
  exposureDurationSeconds,
  exposureMode = 'auto',
  flashMode,
  mode,
  activeFilmLabel,
  onPressFlash,
  onLongPressBrand,
}: LcdHeaderProps) {
  const shutterText =
    exposureDurationSeconds !== null
      ? formatShutterSpeed(exposureDurationSeconds)
      : '--';

  const isFlashOn = flashMode === 'on';
  const isFlashAuto = flashMode === 'auto';
  const hasLoadedFilm = mode === 'film' && Boolean(activeFilmLabel);
  const subLabel =
    mode === 'raw' ? 'DNG' : (activeFilmLabel?.toUpperCase() ?? 'FILM');

  // Semantic tones matching ManualControlsSheet:
  // - Loaded film ISO is fixed to canister box speed (orange + glow)
  // - Standard iOS / RAW ISO follows exposureMode (auto = green, manual = white)
  // - Shutter follows exposureMode (auto = green, manual = white)
  const isoTone: LcdSemanticTone = hasLoadedFilm
    ? 'fixed'
    : exposureMode === 'auto'
      ? 'auto'
      : 'manual';
  const shutterTone: LcdSemanticTone =
    exposureMode === 'auto' ? 'auto' : 'manual';

  const readoutStyleForTone = (tone: LcdSemanticTone) => {
    switch (tone) {
      case 'auto':
        return {
          textStyle: styles.readoutAuto,
          outerGlowColor: 'rgba(92, 255, 122, 0.58)',
          innerGlowColor: 'rgba(130, 255, 155, 0.72)',
          glow: true,
        };
      case 'fixed':
        return {
          textStyle: styles.readoutFixed,
          outerGlowColor: 'rgba(255, 154, 46, 0.58)',
          innerGlowColor: 'rgba(255, 190, 95, 0.72)',
          glow: true,
        };
      case 'manual':
      default:
        return {
          textStyle: styles.readoutManual,
          outerGlowColor: 'transparent',
          innerGlowColor: 'transparent',
          glow: false,
        };
    }
  };

  const isoPresentation = readoutStyleForTone(isoTone);
  const shutterPresentation = readoutStyleForTone(shutterTone);

  return (
    <View style={styles.chromePlate}>
      <Image
        source={BRUSHED_METAL_TEXTURE}
        resizeMode="cover"
        style={styles.metalTexture}
        pointerEvents="none"
      />
      <View style={styles.topTrim} />
      <View style={styles.plateRow}>
        <Pressable
          style={styles.brandBlock}
          delayLongPress={1500}
          onLongPress={onLongPressBrand}
          disabled={!onLongPressBrand}
        >
          <Text style={styles.brandText}>OBTURA</Text>
          <Text style={styles.modeTag} numberOfLines={1}>
            {subLabel}
          </Text>
        </Pressable>

        <View style={styles.lcdBezel}>
          <View style={styles.lcdScreen}>
            <View style={styles.readoutGroup}>
              <Text style={styles.lcdLabel}>ISO</Text>
              <GlowingGlyphs
                text={formatIso(iso)}
                textStyle={isoPresentation.textStyle}
                outerGlowColor={isoPresentation.outerGlowColor}
                innerGlowColor={isoPresentation.innerGlowColor}
                outerRadius={7.5}
                innerRadius={2.5}
                glow={isoPresentation.glow}
              />
            </View>

            <View style={styles.lcdSeparator} />

            <View style={styles.readoutGroup}>
              <Text style={styles.lcdLabel}>SHUTTER</Text>
              <GlowingGlyphs
                text={shutterText}
                textStyle={shutterPresentation.textStyle}
                outerGlowColor={shutterPresentation.outerGlowColor}
                innerGlowColor={shutterPresentation.innerGlowColor}
                outerRadius={7.5}
                innerRadius={2.5}
                glow={shutterPresentation.glow}
              />
            </View>

            <View style={styles.lcdSeparator} />

            <Pressable
              onPress={onPressFlash}
              disabled={!onPressFlash}
              style={({ pressed }) => [
                styles.flashGroup,
                pressed && onPressFlash ? styles.pressed : undefined,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Flash ${flashMode}`}
            >
              <Text style={styles.lcdLabel}>FLASH</Text>
              <View style={styles.flashValueRow}>
                <GlowingGlyphs
                  text="⚡"
                  textStyle={
                    isFlashOn
                      ? styles.flashBoltOn
                      : isFlashAuto
                        ? styles.flashBoltAuto
                        : styles.flashBolt
                  }
                  outerGlowColor={
                    isFlashOn
                      ? 'rgba(255, 45, 35, 0.92)'
                      : isFlashAuto
                        ? 'rgba(92, 255, 122, 0.62)'
                        : 'rgba(255, 154, 46, 0.55)'
                  }
                  innerGlowColor={
                    isFlashOn
                      ? 'rgba(255, 110, 90, 0.95)'
                      : isFlashAuto
                        ? 'rgba(130, 255, 155, 0.78)'
                        : 'rgba(255, 185, 90, 0.7)'
                  }
                  outerRadius={isFlashOn ? 10 : 7}
                  innerRadius={isFlashOn ? 3.5 : 2.5}
                  intense={isFlashOn}
                />
                <GlowingGlyphs
                  text={formatFlashState(flashMode)}
                  textStyle={
                    isFlashOn
                      ? styles.flashValueOn
                      : isFlashAuto
                        ? styles.flashValueAuto
                        : styles.flashValue
                  }
                  outerGlowColor={
                    isFlashOn
                      ? 'rgba(255, 45, 35, 0.88)'
                      : isFlashAuto
                        ? 'rgba(92, 255, 122, 0.62)'
                        : 'rgba(255, 154, 46, 0.55)'
                  }
                  innerGlowColor={
                    isFlashOn
                      ? 'rgba(255, 110, 90, 0.92)'
                      : isFlashAuto
                        ? 'rgba(130, 255, 155, 0.78)'
                        : 'rgba(255, 185, 90, 0.7)'
                  }
                  outerRadius={isFlashOn ? 9.5 : 7}
                  innerRadius={isFlashOn ? 3.5 : 2.5}
                  intense={isFlashOn}
                />
              </View>
            </Pressable>
          </View>
        </View>
      </View>
      <View style={styles.bottomTrim} />
    </View>
  );
}

const styles = StyleSheet.create({
  chromePlate: {
    backgroundColor: colors.chrome,
    borderBottomWidth: 1,
    borderBottomColor: colors.chromeEdge,
    overflow: 'hidden',
  },
  metalTexture: {
    ...StyleSheet.absoluteFill,
    opacity: 0.72,
  },
  topTrim: {
    height: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  bottomTrim: {
    height: 2,
    backgroundColor: 'rgba(40, 42, 46, 0.45)',
  },
  plateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  brandBlock: {
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  brandText: {
    color: '#4E5258',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2.3,
    textShadowColor: 'rgba(255, 255, 255, 0.48)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0.5,
  },
  modeTag: {
    color: '#63676E',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginTop: 1,
    textShadowColor: 'rgba(255, 255, 255, 0.32)',
    textShadowOffset: { width: 0, height: 0.5 },
    textShadowRadius: 0.5,
  },
  lcdBezel: {
    flex: 1,
    backgroundColor: colors.lcdBorder,
    borderRadius: 6,
    padding: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.55)',
  },
  lcdScreen: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.lcdBackground,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  readoutGroup: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flashGroup: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  lcdLabel: {
    color: colors.lcdDim,
    fontFamily: MONO_FONT,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 1,
  },
  glyphWrap: {
    position: 'relative',
  },
  glyphPad: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    marginHorizontal: -6,
    marginVertical: -4,
  },
  glyphLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  readoutAuto: {
    color: '#73FF8E',
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  readoutFixed: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  readoutManual: {
    color: '#F5F5F7',
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  flashValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  flashBolt: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 15,
    lineHeight: 17,
    fontWeight: '700',
  },
  flashBoltAuto: {
    color: '#73FF8E',
    fontFamily: MONO_FONT,
    fontSize: 15,
    lineHeight: 17,
    fontWeight: '700',
  },
  flashBoltOn: {
    color: '#FF453A',
    fontFamily: MONO_FONT,
    fontSize: 16,
    lineHeight: 18,
    fontWeight: '700',
  },
  flashValue: {
    color: '#FFAF52',
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  flashValueAuto: {
    color: '#73FF8E',
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  flashValueOn: {
    color: '#FF453A',
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  lcdSeparator: {
    width: 1,
    height: 22,
    backgroundColor: colors.lcdBorder,
  },
});
