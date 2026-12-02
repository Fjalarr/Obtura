import CoreGraphics
import CoreImage
import Foundation

private extension FilmRecipe {
  /// Tonal-only variant disabling vignette, halation, bloom, and grain so patch edge
  /// falloff and light scatter do not distort gray-ramp or color-patch measurements.
  func tonalOnlyRecipe() -> FilmRecipe {
    return FilmRecipe(
      lutId: lutId,
      lutIntensity: lutIntensity,
      grainAmount: 0.0,
      grainSize: grainSize,
      grainMonochrome: grainMonochrome,
      grainLuminanceWeighted: grainLuminanceWeighted,
      grainChroma: grainChroma,
      halationAmount: 0.0,
      halationThreshold: halationThreshold,
      halationRadius: halationRadius,
      halationWarmth: halationWarmth,
      bloomAmount: 0.0,
      bloomThreshold: bloomThreshold,
      bloomRadius: bloomRadius,
      preLutExposure: 0.0,
      exposure: exposure,
      contrast: contrast,
      saturation: saturation,
      temperatureShift: temperatureShift,
      fade: fade,
      vignette: 0.0
    )
  }

  /// Grain-isolation variant disabling halation, bloom, and vignette while overriding grainAmount.
  func grainMeasurementRecipe(amount: Double) -> FilmRecipe {
    return FilmRecipe(
      lutId: lutId,
      lutIntensity: lutIntensity,
      grainAmount: amount,
      grainSize: grainSize,
      grainMonochrome: grainMonochrome,
      grainLuminanceWeighted: grainLuminanceWeighted,
      grainChroma: grainChroma,
      halationAmount: 0.0,
      halationThreshold: halationThreshold,
      halationRadius: halationRadius,
      halationWarmth: halationWarmth,
      bloomAmount: 0.0,
      bloomThreshold: bloomThreshold,
      bloomRadius: bloomRadius,
      preLutExposure: 0.0,
      exposure: exposure,
      contrast: contrast,
      saturation: saturation,
      temperatureShift: temperatureShift,
      fade: fade,
      vignette: 0.0
    )
  }
}

/// On-device Debug GPU self-test rendering synthetic charts through the real Metal
/// `FilmRenderer` pipeline to validate LUTs, monotonicity, tonal floors, grain strength,
/// and 12 MP render latency without taking real photographs.
enum FilmSelfTest {
  private static let patchWidth = 42
  private static let patchCount = 24
  private static let chartWidth = patchWidth * patchCount // 1008
  private static let chartHeight = 256
  private static let srgbColorSpace = CGColorSpace(name: CGColorSpace.sRGB)!

  static func run(recipe: FilmRecipe) -> [String: Any] {
    return run(recipe: recipe, fullRes: false)
  }

  static func run(recipe: FilmRecipe, fullRes: Bool) -> [String: Any] {
    let startTime = CFAbsoluteTimeGetCurrent()

    guard let chartImage = makeSyntheticChart() else {
      return makeFailureResult(filmId: recipe.lutId, elapsedMs: 0, fullResMs: nil)
    }

    let tonalRecipe = recipe.tonalOnlyRecipe()
    let grainRecipe = recipe.grainMeasurementRecipe(amount: recipe.grainAmount)
    let grainRefRecipe = recipe.grainMeasurementRecipe(amount: 0.0)

    let tonalOut = FilmRenderer.shared.apply(tonalRecipe, to: chartImage, isRawBacked: true)
    let grainOut = FilmRenderer.shared.apply(grainRecipe, to: chartImage, isRawBacked: true)
    let grainRefOut = FilmRenderer.shared.apply(grainRefRecipe, to: chartImage, isRawBacked: true)

    let elapsedMs = (CFAbsoluteTimeGetCurrent() - startTime) * 1000.0

    guard let tonalCG = tonalOut,
          let grainCG = grainOut,
          let grainRefCG = grainRefOut,
          tonalCG.width == chartWidth,
          tonalCG.height == chartHeight,
          grainCG.width == chartWidth,
          grainCG.height == chartHeight,
          grainRefCG.width == chartWidth,
          grainRefCG.height == chartHeight,
          let tonalBytes = extractRGBA8(from: tonalCG),
          let grainBytes = extractRGBA8(from: grainCG),
          let grainRefBytes = extractRGBA8(from: grainRefCG) else {
      return makeFailureResult(filmId: recipe.lutId, elapsedMs: elapsedMs, fullResMs: nil)
    }

    var grayRamp: [Double] = []
    grayRamp.reserveCapacity(17)
    for patchIndex in 0..<17 {
      let rgb = samplePatchCenterRGB(bytes: tonalBytes, patchIndex: patchIndex)
      let luma = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b
      grayRamp.append(luma)
    }

    let blackLuma = grayRamp[0]
    let midLuma = grayRamp[8]
    let whiteLuma = grayRamp[16]

    let tolerance = 2.0 / 255.0
    var monotonic = true
    for i in 1..<grayRamp.count {
      if grayRamp[i] < grayRamp[i - 1] - tolerance {
        monotonic = false
        break
      }
    }

    let skinSample = samplePatchCenterRGB(bytes: tonalBytes, patchIndex: 23)
    let skinRGB: [Double] = [skinSample.r, skinSample.g, skinSample.b]

    let grainStdDev = computePatchLumaDiffStdDev(
      bytesA: grainBytes,
      bytesB: grainRefBytes,
      patchIndex: 8
    )

    var fullResMs: Double? = nil
    var fullResOk = true
    if fullRes {
      autoreleasepool {
        if let fullResCI = makeFullResGradientCI() {
          let fullStart = CFAbsoluteTimeGetCurrent()
          let rendered = FilmRenderer.shared.apply(recipe, to: fullResCI, isRawBacked: true)
          fullResMs = (CFAbsoluteTimeGetCurrent() - fullStart) * 1000.0
          fullResOk = (rendered != nil && rendered?.width == 4032 && rendered?.height == 3024)
        } else {
          fullResOk = false
        }
      }
    }

    let ok =
      fullResOk &&
      monotonic &&
      blackLuma <= 0.10 &&
      whiteLuma >= 0.78 &&
      midLuma >= 0.35 &&
      midLuma <= 0.80

    var payload: [String: Any] = [
      "filmId": recipe.lutId,
      "grayRamp": grayRamp,
      "blackLuma": blackLuma,
      "midLuma": midLuma,
      "whiteLuma": whiteLuma,
      "monotonic": monotonic,
      "skinRGB": skinRGB,
      "grainStdDev": grainStdDev,
      "elapsedMs": elapsedMs,
      "thermalState": ProcessInfo.processInfo.thermalState.rawValue,
      "ok": ok
    ]
    if let fullMs = fullResMs {
      payload["fullResMs"] = fullMs
    }
    return payload
  }

  // MARK: - Synthetic Test Targets

  private static func makeSyntheticChart() -> CGImage? {
    let bitmapInfo =
      CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
    guard let ctx = CGContext(
      data: nil,
      width: chartWidth,
      height: chartHeight,
      bitsPerComponent: 8,
      bytesPerRow: chartWidth * 4,
      space: srgbColorSpace,
      bitmapInfo: bitmapInfo
    ) else {
      return nil
    }

    // 17 sRGB-encoded gray ramp patches (0.0 ... 1.0)
    for i in 0..<17 {
      let v = CGFloat(i) / 16.0
      ctx.setFillColor(red: v, green: v, blue: v, alpha: 1.0)
      ctx.fill(CGRect(x: i * patchWidth, y: 0, width: patchWidth, height: chartHeight))
    }

    // 7 color patches: Red, Green, Blue, Cyan, Magenta, Yellow, Skin (224, 172, 105)
    let colorPatches: [(CGFloat, CGFloat, CGFloat)] = [
      (1.0, 0.0, 0.0),
      (0.0, 1.0, 0.0),
      (0.0, 0.0, 1.0),
      (0.0, 1.0, 1.0),
      (1.0, 0.0, 1.0),
      (1.0, 1.0, 0.0),
      (224.0 / 255.0, 172.0 / 255.0, 105.0 / 255.0)
    ]

    for (offset, rgb) in colorPatches.enumerated() {
      let patchIdx = 17 + offset
      ctx.setFillColor(red: rgb.0, green: rgb.1, blue: rgb.2, alpha: 1.0)
      ctx.fill(CGRect(x: patchIdx * patchWidth, y: 0, width: patchWidth, height: chartHeight))
    }

    return ctx.makeImage()
  }

  private static func makeFullResGradientCI() -> CIImage? {
    guard let gradient = CIFilter(name: "CILinearGradient") else { return nil }
    let extent = CGRect(x: 0, y: 0, width: 4032, height: 3024)
    gradient.setValue(CIVector(x: 0, y: 0), forKey: "inputPoint0")
    gradient.setValue(CIVector(x: 4032, y: 3024), forKey: "inputPoint1")
    gradient.setValue(CIColor(red: 0.08, green: 0.10, blue: 0.14, alpha: 1.0), forKey: "inputColor0")
    gradient.setValue(CIColor(red: 0.92, green: 0.86, blue: 0.78, alpha: 1.0), forKey: "inputColor1")
    return gradient.outputImage?.cropped(to: extent)
  }

  // MARK: - Pixel Sampling (Central 60% of Each Patch)

  private static func extractRGBA8(from image: CGImage) -> [UInt8]? {
    let width = image.width
    let height = image.height
    var bytes = [UInt8](repeating: 0, count: width * height * 4)
    let bitmapInfo =
      CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
    guard let ctx = CGContext(
      data: &bytes,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: width * 4,
      space: srgbColorSpace,
      bitmapInfo: bitmapInfo
    ) else {
      return nil
    }
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    return bytes
  }

  private static func centerBounds(for patchIndex: Int) -> (xRange: Range<Int>, yRange: Range<Int>) {
    let marginX = Int(round(Double(patchWidth) * 0.2))
    let marginY = Int(round(Double(chartHeight) * 0.2))
    let startX = patchIndex * patchWidth + marginX
    let endX = (patchIndex + 1) * patchWidth - marginX
    let startY = marginY
    let endY = chartHeight - marginY
    return (startX..<endX, startY..<endY)
  }

  private static func samplePatchCenterRGB(
    bytes: [UInt8],
    patchIndex: Int
  ) -> (r: Double, g: Double, b: Double) {
    let bounds = centerBounds(for: patchIndex)
    var sumR = 0.0
    var sumG = 0.0
    var sumB = 0.0
    var count = 0

    for y in bounds.yRange {
      let rowBase = y * chartWidth * 4
      for x in bounds.xRange {
        let idx = rowBase + x * 4
        sumR += Double(bytes[idx]) / 255.0
        sumG += Double(bytes[idx + 1]) / 255.0
        sumB += Double(bytes[idx + 2]) / 255.0
        count += 1
      }
    }

    guard count > 0 else { return (0, 0, 0) }
    let denom = Double(count)
    return (sumR / denom, sumG / denom, sumB / denom)
  }

  private static func computePatchLumaDiffStdDev(
    bytesA: [UInt8],
    bytesB: [UInt8],
    patchIndex: Int
  ) -> Double {
    let bounds = centerBounds(for: patchIndex)
    var count = 0
    var mean = 0.0
    var m2 = 0.0

    for y in bounds.yRange {
      let rowBase = y * chartWidth * 4
      for x in bounds.xRange {
        let idx = rowBase + x * 4
        let lumaA =
          0.2126 * (Double(bytesA[idx]) / 255.0) +
          0.7152 * (Double(bytesA[idx + 1]) / 255.0) +
          0.0722 * (Double(bytesA[idx + 2]) / 255.0)
        let lumaB =
          0.2126 * (Double(bytesB[idx]) / 255.0) +
          0.7152 * (Double(bytesB[idx + 1]) / 255.0) +
          0.0722 * (Double(bytesB[idx + 2]) / 255.0)
        let diff = lumaA - lumaB

        count += 1
        let delta = diff - mean
        mean += delta / Double(count)
        let delta2 = diff - mean
        m2 += delta * delta2
      }
    }

    guard count > 1 else { return 0.0 }
    return sqrt(m2 / Double(count))
  }

  private static func makeFailureResult(
    filmId: String,
    elapsedMs: Double,
    fullResMs: Double?
  ) -> [String: Any] {
    var payload: [String: Any] = [
      "filmId": filmId,
      "grayRamp": [Double](),
      "blackLuma": 0.0,
      "midLuma": 0.0,
      "whiteLuma": 0.0,
      "monotonic": false,
      "skinRGB": [0.0, 0.0, 0.0],
      "grainStdDev": 0.0,
      "elapsedMs": elapsedMs,
      "thermalState": ProcessInfo.processInfo.thermalState.rawValue,
      "ok": false
    ]
    if let fullMs = fullResMs {
      payload["fullResMs"] = fullMs
    }
    return payload
  }
}

#if DEBUG
/// Debug-only ring buffer capturing pre-LUT (extended linear sRGB) and post-LUT (sRGB)
/// luminance percentiles (`p1`, `p5`, `p50`, `p95`, `p99`, `p99_5`, `% >= 1.0`, `% < 0`)
/// on real FILM Bayer RAW captures so tone/exposure changes are measured on real scenes.
enum CaptureToneDiagnostics {
  private static let lock = NSLock()
  private static var entries: [[String: Any]] = []
  private static let maxEntries = 25
  private static let measureContext = CIContext(options: [.cacheIntermediates: false])
  private static let extendedLinearSRGB =
    CGColorSpace(name: CGColorSpace.extendedLinearSRGB) ?? CGColorSpaceCreateDeviceRGB()
  private static let srgbSpace =
    CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()

  static func record(
    filmId: String?,
    filmName: String?,
    boostAmount: Float,
    iso: Double,
    exposureDurationSeconds: Double,
    preLut: [String: Double],
    postLut: [String: Double]
  ) {
    let entry: [String: Any] = [
      "timestamp": Date().timeIntervalSince1970 * 1000.0,
      "filmId": filmId ?? "standard",
      "filmName": filmName ?? "Standard (iOS)",
      "boostAmount": Double(boostAmount),
      "iso": iso,
      "exposureDurationSeconds": exposureDurationSeconds,
      "preLut": preLut,
      "postLut": postLut
    ]
    lock.lock()
    entries.insert(entry, at: 0)
    if entries.count > maxEntries {
      entries.removeLast(entries.count - maxEntries)
    }
    lock.unlock()
  }

  static func recentEntries() -> [[String: Any]] {
    lock.lock()
    let snapshot = entries
    lock.unlock()
    return snapshot
  }

  /// Measures luminance percentiles and out-of-range ratios on a downscaled linear `CIImage`
  /// prior to `FilmRenderer` (using 32-bit float `RGBAf` so values `>= 1.0` and `< 0.0` are preserved).
  static func measurePreLutLuminance(ciImage: CIImage) -> [String: Double] {
    let ext = ciImage.extent
    guard ext.width > 0, ext.height > 0 else { return emptyStats() }

    let normalized = ext.origin == .zero
      ? ciImage
      : ciImage.transformed(by: CGAffineTransform(translationX: -ext.origin.x, y: -ext.origin.y))

    let maxSide = max(ext.width, ext.height)
    let scale = min(1.0, 192.0 / maxSide)
    let targetW = max(2, Int(round(ext.width * scale)))
    let targetH = max(2, Int(round(ext.height * scale)))
    let scaled = normalized.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    let bounds = CGRect(x: 0, y: 0, width: targetW, height: targetH)

    var floats = [Float](repeating: 0, count: targetW * targetH * 4)
    floats.withUnsafeMutableBytes { rawBuf in
      guard let ptr = rawBuf.baseAddress else { return }
      measureContext.render(
        scaled,
        toBitmap: ptr,
        rowBytes: targetW * 4 * MemoryLayout<Float>.size,
        bounds: bounds,
        format: .RGBAf,
        colorSpace: extendedLinearSRGB
      )
    }

    let pixelCount = targetW * targetH
    var lumas = [Double]()
    lumas.reserveCapacity(pixelCount)
    var gte1Count = 0
    var lt0Count = 0

    for i in 0..<pixelCount {
      let idx = i * 4
      let r = Double(floats[idx])
      let g = Double(floats[idx + 1])
      let b = Double(floats[idx + 2])
      if max(r, max(g, b)) >= 1.0 { gte1Count += 1 }
      if min(r, min(g, b)) < 0.0 { lt0Count += 1 }
      let linearLuma = 0.2126 * r + 0.7152 * g + 0.0722 * b
      lumas.append(linearToSRGB(linearLuma))
    }

    return summarize(lumas: &lumas, gte1Count: gte1Count, lt0Count: lt0Count)
  }

  /// Measures perceptual sRGB luminance percentiles on a downscaled copy of the final `CGImage`.
  static func measurePostLutLuminance(cgImage: CGImage) -> [String: Double] {
    let w = cgImage.width
    let h = cgImage.height
    guard w > 0, h > 0 else { return emptyStats() }

    let scale = min(1.0, 192.0 / Double(max(w, h)))
    let targetW = max(2, Int(round(Double(w) * scale)))
    let targetH = max(2, Int(round(Double(h) * scale)))

    var bytes = [UInt8](repeating: 0, count: targetW * targetH * 4)
    let bitmapInfo =
      CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
    guard let ctx = CGContext(
      data: &bytes,
      width: targetW,
      height: targetH,
      bitsPerComponent: 8,
      bytesPerRow: targetW * 4,
      space: srgbSpace,
      bitmapInfo: bitmapInfo
    ) else {
      return emptyStats()
    }
    ctx.interpolationQuality = .low
    ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: targetW, height: targetH))

    let pixelCount = targetW * targetH
    var lumas = [Double]()
    lumas.reserveCapacity(pixelCount)
    var gte1Count = 0

    for i in 0..<pixelCount {
      let idx = i * 4
      let r = bytes[idx]
      let g = bytes[idx + 1]
      let b = bytes[idx + 2]
      if max(r, max(g, b)) == 255 { gte1Count += 1 }
      let luma = (0.2126 * Double(r) + 0.7152 * Double(g) + 0.0722 * Double(b)) / 255.0
      lumas.append(luma)
    }

    return summarize(lumas: &lumas, gte1Count: gte1Count, lt0Count: 0)
  }

  private static func linearToSRGB(_ v: Double) -> Double {
    if v <= 0.0 { return 0.0 }
    if v <= 0.0031308 { return v * 12.92 }
    return 1.055 * pow(v, 1.0 / 2.4) - 0.055
  }

  private static func summarize(
    lumas: inout [Double],
    gte1Count: Int,
    lt0Count: Int
  ) -> [String: Double] {
    guard !lumas.isEmpty else { return emptyStats() }
    lumas.sort()
    let n = lumas.count
    func pct(_ p: Double) -> Double {
      let idx = min(n - 1, max(0, Int(round(p * Double(n - 1)))))
      return (lumas[idx] * 10000.0).rounded() / 10000.0
    }
    let denom = Double(n)
    return [
      "p1": pct(0.01),
      "p5": pct(0.05),
      "p50": pct(0.50),
      "p95": pct(0.95),
      "p99": pct(0.99),
      "p99_5": pct(0.995),
      "pctGte1": ((Double(gte1Count) / denom) * 10000.0).rounded() / 100.0,
      "pctLt0": ((Double(lt0Count) / denom) * 10000.0).rounded() / 100.0
    ]
  }

  private static func emptyStats() -> [String: Double] {
    return [
      "p1": 0, "p5": 0, "p50": 0, "p95": 0, "p99": 0, "p99_5": 0,
      "pctGte1": 0, "pctLt0": 0
    ]
  }
}
#endif
