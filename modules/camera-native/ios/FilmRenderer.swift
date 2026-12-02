import CoreGraphics
import CoreImage
import Foundation
import Metal

/// Parametric recipe passed from TypeScript so film rendering parameters
/// (LUT, halation, bloom, grain, and fine tone) can be tuned live via Metro
/// without recompiling the native iOS binary.
struct FilmRecipe: Codable {
  let lutId: String
  let lutIntensity: Double
  let grainAmount: Double
  let grainSize: Double
  let grainMonochrome: Bool
  let grainLuminanceWeighted: Bool
  let grainChroma: Double
  let halationAmount: Double
  let halationThreshold: Double
  let halationRadius: Double
  let halationWarmth: Double
  let bloomAmount: Double
  let bloomThreshold: Double
  let bloomRadius: Double
  let preLutExposure: Double
  let exposure: Double
  let contrast: Double
  let saturation: Double
  let temperatureShift: Double
  let fade: Double
  let vignette: Double

  enum CodingKeys: String, CodingKey {
    case lutId, lutIntensity
    case grainAmount, grainSize, grainMonochrome, grainLuminanceWeighted, grainChroma
    case halationAmount, halationThreshold, halationRadius, halationWarmth
    case bloomAmount, bloomThreshold, bloomRadius
    case preLutExposure, exposure, contrast, saturation, temperatureShift, fade, vignette
  }
}

extension FilmRecipe {
  /// Backward-compatible decoder defaulting `preLutExposure` to `0.0` when recovering
  /// pre-v1.0.0 spooled job metadata from disk.
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    lutId = try c.decode(String.self, forKey: .lutId)
    lutIntensity = try c.decode(Double.self, forKey: .lutIntensity)
    grainAmount = try c.decode(Double.self, forKey: .grainAmount)
    grainSize = try c.decode(Double.self, forKey: .grainSize)
    grainMonochrome = try c.decode(Bool.self, forKey: .grainMonochrome)
    grainLuminanceWeighted = try c.decode(Bool.self, forKey: .grainLuminanceWeighted)
    grainChroma = try c.decode(Double.self, forKey: .grainChroma)
    halationAmount = try c.decode(Double.self, forKey: .halationAmount)
    halationThreshold = try c.decode(Double.self, forKey: .halationThreshold)
    halationRadius = try c.decode(Double.self, forKey: .halationRadius)
    halationWarmth = try c.decode(Double.self, forKey: .halationWarmth)
    bloomAmount = try c.decode(Double.self, forKey: .bloomAmount)
    bloomThreshold = try c.decode(Double.self, forKey: .bloomThreshold)
    bloomRadius = try c.decode(Double.self, forKey: .bloomRadius)
    preLutExposure = try c.decodeIfPresent(Double.self, forKey: .preLutExposure) ?? 0.0
    exposure = try c.decode(Double.self, forKey: .exposure)
    contrast = try c.decode(Double.self, forKey: .contrast)
    saturation = try c.decode(Double.self, forKey: .saturation)
    temperatureShift = try c.decode(Double.self, forKey: .temperatureShift)
    fade = try c.decode(Double.self, forKey: .fade)
    vignette = try c.decode(Double.self, forKey: .vignette)
  }
}

/// Metal-backed Core Image post-capture film emulator for Obtura FILM mode.
///
/// Pipeline order mirrors physical film chemistry & optics:
///   0. Optical Softening (subtle micro-acutance break before halation/bloom/LUT/grain)
///   1. Halation   (red/amber light scatter around bright highlights)
///   2. Bloom      (soft highlight diffusion preserving light color)
///   3. 3D LUT     (33-point .cube via CIColorCubeWithColorSpace)
///   4. Tone/Fade  (temperature shift, exposure, contrast, saturation, fade, vignette)
///   5. Film Grain (clumped soft-light organic grain, always applied last)
final class FilmRenderer {
  static let shared = FilmRenderer()

  private let ciContext: CIContext
  private let lutCacheLock = NSLock()
  private var lutCache: [String: (dimension: Int, data: Data)] = [:]
  private let srgbColorSpace = CGColorSpace(name: CGColorSpace.sRGB)!

  private init() {
    if let metalDevice = MTLCreateSystemDefaultDevice() {
      self.ciContext = CIContext(
        mtlDevice: metalDevice,
        options: [.cacheIntermediates: false]
      )
    } else {
      self.ciContext = CIContext(options: [.cacheIntermediates: false])
    }
  }

  /// Applies `recipe` to `cgImage` on the Metal GPU and returns a newly rendered `CGImage`.
  /// Delegates to the primary `CIImage` overload.
  func apply(
    _ recipe: FilmRecipe,
    to cgImage: CGImage,
    isRawBacked: Bool = false
  ) -> CGImage? {
    return apply(
      recipe,
      to: CIImage(cgImage: cgImage),
      isRawBacked: isRawBacked,
      outputColorSpace: cgImage.colorSpace
    )
  }

  /// Primary Metal GPU entry point accepting a `CIImage` directly (e.g. from `CIRAWFilter`
  /// without an intermediate 8-bit conversion before halation, bloom, and 3D LUT grading).
  func apply(
    _ recipe: FilmRecipe,
    to source: CIImage,
    isRawBacked: Bool = true,
    outputColorSpace: CGColorSpace? = nil
  ) -> CGImage? {
    let normalizedSource = normalizeOrigin(source)
    let extent = normalizedSource.extent
    guard extent.width > 0, extent.height > 0 else { return nil }

    let maxSide = max(extent.width, extent.height)
    var current = normalizedSource

    // 0. Optical softening (breaks digital/ISP oversharpening prior to halation, bloom, LUT, and grain)
    current = applyOpticalSoftening(
      to: current,
      extent: extent,
      maxSide: maxSide,
      isRawBacked: isRawBacked
    )

    // 1. Halation (before color reaction, just like physical film emulsion)
    if recipe.halationAmount > 0.005 {
      current = applyHalation(
        to: current,
        extent: extent,
        maxSide: maxSide,
        amount: recipe.halationAmount,
        threshold: recipe.halationThreshold,
        radius: recipe.halationRadius,
        warmth: recipe.halationWarmth
      )
    }

    // 2. Bloom (soft highlight diffusion)
    if recipe.bloomAmount > 0.005 {
      current = applyBloom(
        to: current,
        extent: extent,
        maxSide: maxSide,
        amount: recipe.bloomAmount,
        threshold: recipe.bloomThreshold,
        radius: recipe.bloomRadius
      )
    }

    // 3. 3D LUT (33-point .cube color science)
    if !recipe.lutId.isEmpty, recipe.lutIntensity > 0.001,
       let lut = loadCubeLUT(named: recipe.lutId) {
      current = applyColorCube(
        to: current,
        dimension: lut.dimension,
        cubeData: lut.data,
        intensity: recipe.lutIntensity
      )
    }

    // 4. Fine tone adjustments & optical vignette
    current = applyToneAdjustments(to: current, recipe: recipe)

    // 5. Organic film grain (always applied last so blur/bloom never soften it)
    if recipe.grainAmount > 0.005 {
      current = applyFilmGrain(
        to: current,
        extent: extent,
        maxSide: maxSide,
        amount: recipe.grainAmount,
        size: recipe.grainSize,
        luminanceWeighted: recipe.grainLuminanceWeighted,
        chroma: recipe.grainChroma
      )
    }

    return renderToCGImage(current.cropped(to: extent), colorSpace: outputColorSpace)
  }

  /// Renders any `CIImage` directly to a `CGImage` on the shared Metal `CIContext`
  /// (used for ungraded Standard FILM shots developed from Bayer RAW in RAM).
  func renderToCGImage(_ image: CIImage, colorSpace: CGColorSpace? = nil) -> CGImage? {
    let normalized = normalizeOrigin(image)
    let extent = normalized.extent
    guard extent.width > 0, extent.height > 0 else { return nil }
    let resolvedColorSpace = colorSpace ?? srgbColorSpace
    return ciContext.createCGImage(
      normalized,
      from: extent,
      format: .RGBA8,
      colorSpace: resolvedColorSpace
    )
  }

  private func normalizeOrigin(_ image: CIImage) -> CIImage {
    let origin = image.extent.origin
    guard origin != .zero else { return image }
    return image.transformed(by: CGAffineTransform(translationX: -origin.x, y: -origin.y))
  }

  // MARK: - Stage 0: Optical Softening

  /// Two-scale vintage lens optical softening:
  /// 1. Tight micro-acutance break (~1.1px at 12 MP) removing harsh smartphone edge sharpness.
  /// 2. Whisper-subtle Black Mist 1/8 mid-radius diffusion (~12px at 12 MP, 10% dissolve)
  ///    softening digital micro-contrast while keeping true focus edges crisp.
  private func applyOpticalSoftening(
    to image: CIImage,
    extent: CGRect,
    maxSide: CGFloat,
    isRawBacked: Bool
  ) -> CIImage {
    let microRadius = isRawBacked ? (maxSide * 0.00028) : (maxSide * 0.00038)
    let microBlend: CGFloat = isRawBacked ? 0.34 : 0.55

    var softened = image.cropped(to: extent)
    let microBlurred = gaussianBlur(softened, radius: microRadius, extent: extent)
    if let microDissolve = CIFilter(name: "CIDissolveTransition") {
      microDissolve.setValue(softened, forKey: kCIInputImageKey)
      microDissolve.setValue(microBlurred, forKey: kCIInputTargetImageKey)
      microDissolve.setValue(microBlend, forKey: kCIInputTimeKey)
      if let out = microDissolve.outputImage {
        softened = out.cropped(to: extent)
      }
    }

    let mistRadius = maxSide * 0.0030
    let mistBlurred = gaussianBlur(softened, radius: mistRadius, extent: extent)
    if let mistDissolve = CIFilter(name: "CIDissolveTransition") {
      mistDissolve.setValue(softened, forKey: kCIInputImageKey)
      mistDissolve.setValue(mistBlurred, forKey: kCIInputTargetImageKey)
      mistDissolve.setValue(CGFloat(0.10), forKey: kCIInputTimeKey)
      if let out = mistDissolve.outputImage {
        softened = out.cropped(to: extent)
      }
    }

    return softened
  }

  // MARK: - Stage 1: Halation

  private func applyHalation(
    to image: CIImage,
    extent: CGRect,
    maxSide: CGFloat,
    amount: Double,
    threshold: Double,
    radius: Double,
    warmth: Double
  ) -> CIImage {
    let clampedThreshold = min(max(threshold, 0.4), 0.96)
    let isolated = isolateHighlights(image, threshold: clampedThreshold)

    // Tint highlights from crimson (warmth = 0) to warm orange-amber (warmth = 1)
    let w = min(max(warmth, 0.0), 1.0)
    let greenGain = CGFloat(0.16 + 0.34 * w)
    let blueGain = CGFloat(0.03 + 0.06 * w)

    guard let tintFilter = CIFilter(name: "CIColorMatrix") else { return image }
    tintFilter.setValue(isolated, forKey: kCIInputImageKey)
    tintFilter.setValue(CIVector(x: 1.0, y: 0, z: 0, w: 0), forKey: "inputRVector")
    tintFilter.setValue(CIVector(x: greenGain, y: 0, z: 0, w: 0), forKey: "inputGVector")
    tintFilter.setValue(CIVector(x: blueGain, y: 0, z: 0, w: 0), forKey: "inputBVector")
    tintFilter.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputAVector")
    guard let tinted = tintFilter.outputImage else { return image }

    let clampedRadius = CGFloat(min(max(radius, 0.05), 1.0))
    let tightBlur = gaussianBlur(tinted, radius: maxSide * 0.0055 * clampedRadius, extent: extent)
    let wideBlur = gaussianBlur(tinted, radius: maxSide * 0.020 * clampedRadius, extent: extent)

    let combinedHalo: CIImage
    if let addFilter = CIFilter(name: "CIAdditionCompositing") {
      addFilter.setValue(tightBlur, forKey: kCIInputImageKey)
      addFilter.setValue(wideBlur, forKey: kCIInputBackgroundImageKey)
      combinedHalo = addFilter.outputImage?.cropped(to: extent) ?? tightBlur
    } else {
      combinedHalo = tightBlur
    }

    let scaledHalo = scaleOpacity(combinedHalo, alpha: CGFloat(min(max(amount, 0.0), 1.0) * 0.72))
    return screenBlend(foreground: scaledHalo, background: image, extent: extent)
  }

  // MARK: - Stage 2: Bloom

  private func applyBloom(
    to image: CIImage,
    extent: CGRect,
    maxSide: CGFloat,
    amount: Double,
    threshold: Double,
    radius: Double
  ) -> CIImage {
    let clampedThreshold = min(max(threshold, 0.45), 0.96)
    let isolated = isolateHighlights(image, threshold: clampedThreshold)
    let clampedRadius = CGFloat(min(max(radius, 0.05), 1.0))
    let blurred = gaussianBlur(isolated, radius: maxSide * 0.026 * clampedRadius, extent: extent)
    let scaled = scaleOpacity(blurred, alpha: CGFloat(min(max(amount, 0.0), 1.0) * 0.82))
    return screenBlend(foreground: scaled, background: image, extent: extent)
  }

  // MARK: - Stage 3: 3D LUT (33pt)

  private func applyColorCube(
    to image: CIImage,
    dimension: Int,
    cubeData: Data,
    intensity: Double
  ) -> CIImage {
    guard let cubeFilter = CIFilter(name: "CIColorCubeWithColorSpace") else {
      return image
    }
    cubeFilter.setValue(image, forKey: kCIInputImageKey)
    cubeFilter.setValue(dimension, forKey: "inputCubeDimension")
    cubeFilter.setValue(cubeData, forKey: "inputCubeData")
    cubeFilter.setValue(srgbColorSpace, forKey: "inputColorSpace")

    guard let graded = cubeFilter.outputImage else { return image }

    let clampedIntensity = min(max(intensity, 0.0), 1.0)
    if clampedIntensity >= 0.999 {
      return graded
    }

    guard let dissolve = CIFilter(name: "CIDissolveTransition") else {
      return graded
    }
    dissolve.setValue(image, forKey: kCIInputImageKey)
    dissolve.setValue(graded, forKey: kCIInputTargetImageKey)
    dissolve.setValue(clampedIntensity, forKey: kCIInputTimeKey)
    return dissolve.outputImage ?? graded
  }

  // MARK: - Stage 4: Fine Tone & Vignette

  private func applyToneAdjustments(to image: CIImage, recipe: FilmRecipe) -> CIImage {
    var current = image

    if abs(recipe.temperatureShift) > 1.0,
       let tempFilter = CIFilter(name: "CITemperatureAndTint") {
      // Treating neutral 6500K as if shot under (6500 + shift)K warms when shift > 0.
      let neutralK = CGFloat(max(2000.0, min(12000.0, 6500.0 + recipe.temperatureShift)))
      tempFilter.setValue(current, forKey: kCIInputImageKey)
      tempFilter.setValue(CIVector(x: neutralK, y: 0), forKey: "inputNeutral")
      tempFilter.setValue(CIVector(x: 6500, y: 0), forKey: "inputTargetNeutral")
      if let out = tempFilter.outputImage {
        current = out
      }
    }

    if abs(recipe.exposure) > 0.005,
       let expFilter = CIFilter(name: "CIExposureAdjust") {
      expFilter.setValue(current, forKey: kCIInputImageKey)
      expFilter.setValue(recipe.exposure, forKey: kCIInputEVKey)
      if let out = expFilter.outputImage {
        current = out
      }
    }

    if abs(recipe.contrast - 1.0) > 0.005 || abs(recipe.saturation - 1.0) > 0.005,
       let ctrlFilter = CIFilter(name: "CIColorControls") {
      ctrlFilter.setValue(current, forKey: kCIInputImageKey)
      ctrlFilter.setValue(recipe.contrast, forKey: kCIInputContrastKey)
      ctrlFilter.setValue(recipe.saturation, forKey: kCIInputSaturationKey)
      if let out = ctrlFilter.outputImage {
        current = out
      }
    }

    if recipe.fade > 0.001,
       let fadeFilter = CIFilter(name: "CIColorMatrix") {
      // Profile fade values are calibrated in perceptual sRGB while CIContext operates in
      // linear working space (Extended Linear sRGB); convert via IEC 61966-2-1 so a 2%
      // fade lifts blacks by ~5/255 instead of washing shadows out to ~39/255.
      let srgbLift = min(max(recipe.fade, 0.0), 0.14)
      let linearLift = CGFloat(srgbToLinear(srgbLift))
      let scale = 1.0 - linearLift
      fadeFilter.setValue(current, forKey: kCIInputImageKey)
      fadeFilter.setValue(CIVector(x: scale, y: 0, z: 0, w: 0), forKey: "inputRVector")
      fadeFilter.setValue(CIVector(x: 0, y: scale, z: 0, w: 0), forKey: "inputGVector")
      fadeFilter.setValue(CIVector(x: 0, y: 0, z: scale, w: 0), forKey: "inputBVector")
      fadeFilter.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputAVector")
      fadeFilter.setValue(CIVector(x: linearLift, y: linearLift, z: linearLift, w: 0), forKey: "inputBiasVector")
      if let out = fadeFilter.outputImage {
        current = out
      }
    }

    if recipe.vignette > 0.005,
       let vigFilter = CIFilter(name: "CIVignette") {
      vigFilter.setValue(current, forKey: kCIInputImageKey)
      vigFilter.setValue(min(min(max(recipe.vignette, 0.0), 1.0) * 3.1, 1.0), forKey: kCIInputIntensityKey)
      vigFilter.setValue(1.55, forKey: kCIInputRadiusKey)
      if let out = vigFilter.outputImage {
        current = out
      }
    }

    return current
  }

  // MARK: - Stage 5: Organic Film Grain

  private func applyFilmGrain(
    to image: CIImage,
    extent: CGRect,
    maxSide: CGFloat,
    amount: Double,
    size: Double,
    luminanceWeighted: Bool,
    chroma: Double
  ) -> CIImage {
    guard let noiseGenerator = CIFilter(name: "CIRandomGenerator"),
          let rawNoise = noiseGenerator.outputImage else {
      return image
    }

    // Offset grain randomly per shot so consecutive frames never share static noise.
    // Extract `CIRandomGenerator`'s unpremultiplied alpha channel (`w ~ U[0, 1]`,
    // exact mean 0.5, std 0.2887) into opaque grayscale `(w, w, w, 1.0)`.
    // Using raw RGB directly would bias the mean to 0.25 (premultiplied by random alpha),
    // causing contrast compensation around 0.5 to clip high-ISO grain to solid black.
    let offsetX = CGFloat.random(in: -2000...2000)
    let offsetY = CGFloat.random(in: -2000...2000)
    let baseMonoNoise = extractAlphaGrayscale(
      rawNoise
        .transformed(by: CGAffineTransform(translationX: offsetX, y: offsetY))
        .cropped(to: extent)
    )

    // Micro-clump blur proportional to resolution so grain feels organic, not digital.
    // Compensate 2D Gaussian blur variance loss analytically around exact 0.5 so larger
    // `size` (and 12 MP vs. small chart resolutions) never flatten or darken grain.
    let scaleFactor = max(0.5, maxSide / 3000.0)
    let clumpRadius = CGFloat(0.65 + min(max(size, 0.0), 1.0) * 1.65) * scaleFactor
    let monoComp = gaussianNoiseCompensation(radius: clumpRadius)

    // Base monochrome silver-halide layer (always built; zero color contamination for B&W).
    let blurredMono = gaussianBlur(baseMonoNoise, radius: clumpRadius, extent: extent)
    let monoGrain = scaleContrastAroundMid(
      blurredMono,
      gain: min(14.0, monoComp)
    ).cropped(to: extent)

    let clampedChroma = min(max(chroma, 0.0), 1.0)
    var grain = monoGrain

    // Complementary softer dye-cloud layer for color emulsions (chroma > 0.001),
    // built from 3 spatially shifted alpha-channel slices so R/G/B are independent U[0, 1]
    // with exact mean 0.5000.
    if clampedChroma > 0.001 {
      let dyeRadius = clumpRadius * 1.45
      let dyeComp = gaussianNoiseCompensation(radius: dyeRadius)
      let rgbNoise = buildZeroBiasRGBNoise(
        from: rawNoise,
        offsetX: offsetX,
        offsetY: offsetY,
        extent: extent
      )
      let blurredDye = gaussianBlur(rgbNoise, radius: dyeRadius, extent: extent)
      var dyeClouds = scaleContrastAroundMid(
        blurredDye,
        gain: min(16.0, dyeComp)
      ).cropped(to: extent)
      if let dyeSat = CIFilter(name: "CIColorControls") {
        dyeSat.setValue(dyeClouds, forKey: kCIInputImageKey)
        dyeSat.setValue(CGFloat(clampedChroma * 0.7), forKey: kCIInputSaturationKey)
        dyeSat.setValue(1.0, forKey: kCIInputContrastKey)
        if let out = dyeSat.outputImage {
          dyeClouds = clampUnit(out).cropped(to: extent)
        }
      }
      if let dissolve = CIFilter(name: "CIDissolveTransition") {
        dissolve.setValue(monoGrain, forKey: kCIInputImageKey)
        dissolve.setValue(dyeClouds, forKey: kCIInputTargetImageKey)
        dissolve.setValue(CGFloat(clampedChroma * 0.45), forKey: kCIInputTimeKey)
        if let out = dissolve.outputImage {
          grain = out.cropped(to: extent)
        }
      }
    }

    // Convert linear working-space image to perceptual sRGB before Soft Light grain blending
    // (still 16-bit float on Metal, no 8-bit intermediate) so grain amplitude is perceptually
    // uniform across shadows, midtones, and light walls instead of being crushed ~5x in
    // midtones/highlights by the linear-to-sRGB transfer curve.
    let clampedLinear = clampUnit(image).cropped(to: extent)
    let perceptualBase: CIImage
    if let toSRGB = CIFilter(name: "CILinearToSRGBToneCurve") {
      toSRGB.setValue(clampedLinear, forKey: kCIInputImageKey)
      perceptualBase = toSRGB.outputImage?.cropped(to: extent) ?? clampedLinear
    } else {
      perceptualBase = clampedLinear
    }

    // Blend zero-bias opaque grain via Soft Light in perceptual sRGB, then dissolve toward
    // the base image by calibrated `strength` so Core Image never sees unpremultiplied alpha.
    guard let blend = CIFilter(name: "CISoftLightBlendMode"),
          let fullGrainPerceptual = { () -> CIImage? in
            blend.setValue(grain, forKey: kCIInputImageKey)
            blend.setValue(perceptualBase, forKey: kCIInputBackgroundImageKey)
            return blend.outputImage?.cropped(to: extent)
          }() else {
      return image
    }

    let strength = CGFloat(min(1.0, max(amount, 0.0) * 0.90))
    let grainyPerceptual: CIImage
    if let strengthDissolve = CIFilter(name: "CIDissolveTransition") {
      strengthDissolve.setValue(perceptualBase, forKey: kCIInputImageKey)
      strengthDissolve.setValue(fullGrainPerceptual, forKey: kCIInputTargetImageKey)
      strengthDissolve.setValue(strength, forKey: kCIInputTimeKey)
      grainyPerceptual = strengthDissolve.outputImage?.cropped(to: extent) ?? fullGrainPerceptual
    } else {
      grainyPerceptual = fullGrainPerceptual
    }

    let finalPerceptual: CIImage
    if luminanceWeighted {
      // Perceptual luminance-weighted bell mask computed directly on `perceptualBase`
      // so the 0.5 peak lands on true perceptual midtones and light walls retain natural grain
      // while pure white highlights and deep blacks stay clean.
      var maskSource = perceptualBase
      if let desat = CIFilter(name: "CIColorControls") {
        desat.setValue(perceptualBase, forKey: kCIInputImageKey)
        desat.setValue(0.0, forKey: kCIInputSaturationKey)
        if let out = desat.outputImage {
          maskSource = out
        }
      }

      var luminanceMask = maskSource.cropped(to: extent)
      if let toneCurve = CIFilter(name: "CIToneCurve") {
        toneCurve.setValue(maskSource, forKey: kCIInputImageKey)
        toneCurve.setValue(CIVector(x: 0.0, y: 0.25), forKey: "inputPoint0")
        toneCurve.setValue(CIVector(x: 0.25, y: 0.85), forKey: "inputPoint1")
        toneCurve.setValue(CIVector(x: 0.5, y: 1.0), forKey: "inputPoint2")
        toneCurve.setValue(CIVector(x: 0.8, y: 0.65), forKey: "inputPoint3")
        toneCurve.setValue(CIVector(x: 1.0, y: 0.15), forKey: "inputPoint4")
        if let out = toneCurve.outputImage {
          luminanceMask = out.cropped(to: extent)
        }
      }

      if let maskBlend = CIFilter(name: "CIBlendWithMask") {
        maskBlend.setValue(grainyPerceptual, forKey: kCIInputImageKey)
        maskBlend.setValue(perceptualBase, forKey: kCIInputBackgroundImageKey)
        maskBlend.setValue(luminanceMask, forKey: kCIInputMaskImageKey)
        finalPerceptual = maskBlend.outputImage?.cropped(to: extent) ?? grainyPerceptual
      } else {
        finalPerceptual = grainyPerceptual
      }
    } else {
      finalPerceptual = grainyPerceptual
    }

    // Convert back to Core Image's linear working space so `renderToCGImage` outputs exact
    // perceptual sRGB values with zero gamma distortion.
    let clampedPerceptual = clampUnit(finalPerceptual).cropped(to: extent)
    if let toLinear = CIFilter(name: "CISRGBToneCurveToLinear") {
      toLinear.setValue(clampedPerceptual, forKey: kCIInputImageKey)
      return toLinear.outputImage?.cropped(to: extent) ?? clampedPerceptual
    }
    return clampedPerceptual
  }

  // MARK: - Core Image Utilities

  /// Exact 2D white-noise standard-deviation compensation factor for a separable
  /// Gaussian blur of `radius` pixels (`(sum(w_k))^2 / sum(w_k^2)`).
  private func gaussianNoiseCompensation(radius: CGFloat) -> CGFloat {
    guard radius > 0.05 else { return 1.0 }
    let halfWidth = Int(ceil(radius * 3.0))
    let invTwoSigmaSq = 1.0 / (2.0 * Double(radius) * Double(radius))
    var sumW = 0.0
    var sumW2 = 0.0
    for k in -halfWidth...halfWidth {
      let w = exp(-Double(k * k) * invTwoSigmaSq)
      sumW += w
      sumW2 += w * w
    }
    guard sumW > 0, sumW2 > 0 else { return 1.0 }
    let stdAttenuation = sumW2 / (sumW * sumW)
    return CGFloat(min(12.0, 1.0 / max(0.08, stdAttenuation)))
  }

  /// Extracts `CIRandomGenerator`'s unpremultiplied alpha channel (`w ~ U[0, 1]`,
  /// exact mean `0.5`, std `0.2887`) into an opaque grayscale image `(w, w, w, 1.0)`.
  private func extractAlphaGrayscale(_ noise: CIImage) -> CIImage {
    guard let matrix = CIFilter(name: "CIColorMatrix") else { return noise }
    matrix.setValue(noise, forKey: kCIInputImageKey)
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputRVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputGVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputBVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 0), forKey: "inputAVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputBiasVector")
    return matrix.outputImage ?? noise
  }

  /// Builds an opaque 3-channel independent `U[0, 1]` RGB noise image (`mean = 0.5`
  /// per channel, `alpha = 1.0`) by placing three spatially shifted `CIRandomGenerator`
  /// alpha channels into R, G, and B.
  private func buildZeroBiasRGBNoise(
    from rawNoise: CIImage,
    offsetX: CGFloat,
    offsetY: CGFloat,
    extent: CGRect
  ) -> CIImage {
    func channelSlice(dx: CGFloat, dy: CGFloat, r: CGFloat, g: CGFloat, b: CGFloat) -> CIImage {
      let shifted = rawNoise
        .transformed(by: CGAffineTransform(translationX: offsetX + dx, y: offsetY + dy))
        .cropped(to: extent)
      guard let matrix = CIFilter(name: "CIColorMatrix") else { return shifted }
      matrix.setValue(shifted, forKey: kCIInputImageKey)
      matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: r), forKey: "inputRVector")
      matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: g), forKey: "inputGVector")
      matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: b), forKey: "inputBVector")
      matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 0), forKey: "inputAVector")
      matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputBiasVector")
      return matrix.outputImage ?? shifted
    }

    let rImg = channelSlice(dx: 317, dy: -541, r: 1, g: 0, b: 0)
    let gImg = channelSlice(dx: -733, dy: 419, r: 0, g: 1, b: 0)
    let bImg = channelSlice(dx: 613, dy: 827, r: 0, g: 0, b: 1)

    guard let add1 = CIFilter(name: "CIAdditionCompositing"),
          let add2 = CIFilter(name: "CIAdditionCompositing") else {
      return extractAlphaGrayscale(rawNoise.cropped(to: extent))
    }
    add1.setValue(rImg, forKey: kCIInputImageKey)
    add1.setValue(gImg, forKey: kCIInputBackgroundImageKey)
    guard let rgImg = add1.outputImage?.cropped(to: extent) else {
      return extractAlphaGrayscale(rawNoise.cropped(to: extent))
    }
    add2.setValue(bImg, forKey: kCIInputImageKey)
    add2.setValue(rgImg, forKey: kCIInputBackgroundImageKey)
    guard let rgbImg = add2.outputImage?.cropped(to: extent) else {
      return extractAlphaGrayscale(rawNoise.cropped(to: extent))
    }
    return forceOpaque(rgbImg).cropped(to: extent)
  }

  /// Expands noise variance symmetrically around `0.5` (`out = gain * (in - 0.5) + 0.5`)
  /// and clamps cleanly into `[0, 1]` with `alpha = 1.0`.
  private func scaleContrastAroundMid(_ image: CIImage, gain: CGFloat) -> CIImage {
    guard let matrix = CIFilter(name: "CIColorMatrix") else { return clampUnit(image) }
    let bias = 0.5 * (1.0 - gain)
    matrix.setValue(image, forKey: kCIInputImageKey)
    matrix.setValue(CIVector(x: gain, y: 0, z: 0, w: 0), forKey: "inputRVector")
    matrix.setValue(CIVector(x: 0, y: gain, z: 0, w: 0), forKey: "inputGVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: gain, w: 0), forKey: "inputBVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 0), forKey: "inputAVector")
    matrix.setValue(CIVector(x: bias, y: bias, z: bias, w: 1), forKey: "inputBiasVector")
    return clampUnit(matrix.outputImage ?? image)
  }

  /// Sets alpha = 1.0 across all pixels without altering RGB channels.
  private func forceOpaque(_ image: CIImage) -> CIImage {
    guard let matrix = CIFilter(name: "CIColorMatrix") else { return image }
    matrix.setValue(image, forKey: kCIInputImageKey)
    matrix.setValue(CIVector(x: 1, y: 0, z: 0, w: 0), forKey: "inputRVector")
    matrix.setValue(CIVector(x: 0, y: 1, z: 0, w: 0), forKey: "inputGVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 1, w: 0), forKey: "inputBVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 0), forKey: "inputAVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputBiasVector")
    return matrix.outputImage ?? image
  }

  /// Clamps RGBA components cleanly into `[0, 1]` before blend passes.
  private func clampUnit(_ image: CIImage) -> CIImage {
    guard let clamp = CIFilter(name: "CIColorClamp") else { return image }
    clamp.setValue(image, forKey: kCIInputImageKey)
    clamp.setValue(CIVector(x: 0, y: 0, z: 0, w: 0), forKey: "inputMinComponents")
    clamp.setValue(CIVector(x: 1, y: 1, z: 1, w: 1), forKey: "inputMaxComponents")
    return clamp.outputImage ?? image
  }

  /// Encoded sRGB [0, 1] -> linear [0, 1] (IEC 61966-2-1, including linear toe near zero).
  private func srgbToLinear(_ v: Double) -> Double {
    let c = min(max(v, 0.0), 1.0)
    return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
  }

  private func isolateHighlights(_ image: CIImage, threshold: Double) -> CIImage {
    let clamped = min(max(threshold, 0.35), 0.96)
    let linearThreshold = srgbToLinear(clamped)
    let slope = CGFloat(1.0 / max(0.05, 1.0 - linearThreshold))
    let bias = CGFloat(-linearThreshold) * slope

    guard let matrix = CIFilter(name: "CIColorMatrix") else { return image }
    matrix.setValue(image, forKey: kCIInputImageKey)
    matrix.setValue(CIVector(x: slope, y: 0, z: 0, w: 0), forKey: "inputRVector")
    matrix.setValue(CIVector(x: 0, y: slope, z: 0, w: 0), forKey: "inputGVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: slope, w: 0), forKey: "inputBVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputAVector")
    matrix.setValue(CIVector(x: bias, y: bias, z: bias, w: 0), forKey: "inputBiasVector")

    guard let shifted = matrix.outputImage,
          let clamp = CIFilter(name: "CIColorClamp") else {
      return image
    }
    clamp.setValue(shifted, forKey: kCIInputImageKey)
    clamp.setValue(CIVector(x: 0, y: 0, z: 0, w: 0), forKey: "inputMinComponents")
    clamp.setValue(CIVector(x: 1, y: 1, z: 1, w: 1), forKey: "inputMaxComponents")
    return clamp.outputImage ?? shifted
  }

  private func gaussianBlur(_ image: CIImage, radius: CGFloat, extent: CGRect) -> CIImage {
    guard radius > 0.05, let blur = CIFilter(name: "CIGaussianBlur") else {
      return image
    }
    blur.setValue(image.clampedToExtent(), forKey: kCIInputImageKey)
    blur.setValue(radius, forKey: kCIInputRadiusKey)
    return blur.outputImage?.cropped(to: extent) ?? image
  }

  private func scaleOpacity(_ image: CIImage, alpha: CGFloat) -> CIImage {
    guard let matrix = CIFilter(name: "CIColorMatrix") else { return image }
    matrix.setValue(image, forKey: kCIInputImageKey)
    matrix.setValue(CIVector(x: 1, y: 0, z: 0, w: 0), forKey: "inputRVector")
    matrix.setValue(CIVector(x: 0, y: 1, z: 0, w: 0), forKey: "inputGVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 1, w: 0), forKey: "inputBVector")
    matrix.setValue(CIVector(x: 0, y: 0, z: 0, w: alpha), forKey: "inputAVector")
    return matrix.outputImage ?? image
  }

  private func screenBlend(foreground: CIImage, background: CIImage, extent: CGRect) -> CIImage {
    guard let blend = CIFilter(name: "CIScreenBlendMode") else { return background }
    blend.setValue(foreground, forKey: kCIInputImageKey)
    blend.setValue(background, forKey: kCIInputBackgroundImageKey)
    return blend.outputImage?.cropped(to: extent) ?? background
  }

  // MARK: - .cube LUT Loading & Caching

  private func loadCubeLUT(named lutId: String) -> (dimension: Int, data: Data)? {
    let cleanId = (lutId as NSString).lastPathComponent
      .replacingOccurrences(of: ".cube", with: "")

    lutCacheLock.lock()
    if let cached = lutCache[cleanId] {
      lutCacheLock.unlock()
      return cached
    }
    lutCacheLock.unlock()

    guard let url = findLutURL(for: cleanId),
          let parsed = parseCubeFile(at: url) else {
      return nil
    }

    lutCacheLock.lock()
    lutCache[cleanId] = parsed
    lutCacheLock.unlock()
    return parsed
  }

  private func findLutURL(for cleanId: String) -> URL? {
    let moduleBundle = Bundle(for: FilmRenderer.self)
    let candidateBundles: [Bundle] = [
      moduleBundle.url(forResource: "CameraNativeLUTs", withExtension: "bundle")
        .flatMap { Bundle(url: $0) },
      Bundle.main.url(forResource: "CameraNativeLUTs", withExtension: "bundle")
        .flatMap { Bundle(url: $0) },
      moduleBundle,
      Bundle.main
    ].compactMap { $0 }

    for bundle in candidateBundles {
      if let url = bundle.url(forResource: cleanId, withExtension: "cube") {
        return url
      }
      if let url = bundle.url(forResource: cleanId, withExtension: "cube", subdirectory: "luts") {
        return url
      }
    }
    return nil
  }

  private func parseCubeFile(at url: URL) -> (dimension: Int, data: Data)? {
    guard let content = try? String(contentsOf: url, encoding: .utf8) else {
      return nil
    }

    var dimension = 0
    var floats: [Float] = []

    content.enumerateLines { rawLine, _ in
      let line = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
      if line.isEmpty || line.hasPrefix("#") || line.hasPrefix("TITLE") || line.hasPrefix("DOMAIN_") {
        return
      }
      if line.hasPrefix("LUT_3D_SIZE") {
        let parts = line.split(whereSeparator: { $0.isWhitespace })
        if parts.count >= 2, let parsedDim = Int(parts[1]), parsedDim >= 2, parsedDim <= 64 {
          dimension = parsedDim
          floats.reserveCapacity(parsedDim * parsedDim * parsedDim * 4)
        }
        return
      }
      let parts = line.split(whereSeparator: { $0.isWhitespace })
      if parts.count == 3,
         let r = Float(parts[0]),
         let g = Float(parts[1]),
         let b = Float(parts[2]) {
        floats.append(r)
        floats.append(g)
        floats.append(b)
        floats.append(1.0)
      }
    }

    let expectedFloats = dimension * dimension * dimension * 4
    guard dimension >= 2, floats.count == expectedFloats else {
      return nil
    }

    let data = floats.withUnsafeBufferPointer { ptr in
      Data(buffer: ptr)
    }
    return (dimension, data)
  }
}
