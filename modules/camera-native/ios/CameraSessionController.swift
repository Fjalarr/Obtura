import AVFoundation
import CoreImage
import CoreMedia
import Foundation
import ImageIO
import QuartzCore
import UIKit
import UniformTypeIdentifiers

/// Owns the single `AVCaptureSession`, active physical camera device,
/// real-time KVO telemetry, manual hardware controls, and photo capture pipeline.
final class CameraSessionController: NSObject {
  static let shared = CameraSessionController()

  let session = AVCaptureSession()

  private let sessionQueue = DispatchQueue(label: "com.miguelbarreto.obtura.camera.session")
  private let photoOutput = AVCapturePhotoOutput()

  private var activeInput: AVCaptureDeviceInput?
  private var activeDevice: AVCaptureDevice?
  private var activeLensId: String = "wide"
  private var currentMode: String = "film"
  private var isConfigured = false
  private var shouldResumeOnForeground = false

  private weak var previewLayer: AVCaptureVideoPreviewLayer?
  private var kvoObservations: [NSKeyValueObservation] = []
  private var lastTelemetryTime: CFTimeInterval = 0
  private let telemetryLock = NSLock()

  private var inFlightCaptures: [Int64: PhotoCaptureProcessor] = [:]
  private var pendingDevelops: Int = 0
  private let maxPendingDevelops: Int = 3
  private var activeSpoolShotIds = Set<String>()
  private let unackedLock = NSLock()
  private let unackedDefaultsKey = "obtura.develop.unacked"
  private let unackedOrderDefaultsKey = "obtura.develop.unacked.order"
  private let maxUnackedEntries = 200

  // Smooth-preview exposure intent:
  // - `lockedAutoShutterIso`: FILM AUTO mode keeps the viewfinder on smooth 30fps
  //   `.continuousAutoExposure` while composing, applying exact `(filmIso, meteredShutter)`
  //   only for the still capture and restoring smooth preview immediately after readout.
  // - `manualCaptureExposure`: MANUAL mode with slow shutter (> 1/30s) caps live preview
  //   at 1/30s (30fps) and applies the true slow shutter only at capture time.
  private var lockedAutoShutterIso: Float? = nil
  private var manualCaptureExposure: (iso: Float, durationSeconds: Double)? = nil
  private static let maxSmoothPreviewDurationSeconds: Double = 1.0 / 30.0
  private static let handheldMaxAutoShutterSeconds: Double = 1.0 / 30.0
  private static let autoPushIsoCeiling: Float = 3200.0

  private var ownerToken: UUID?
  private var onTelemetry: (([String: Any]) -> Void)?
  private var onError: ((String, String) -> Void)?
  private var onDevelop: ((String, [String: Any]) -> Void)?

  private override init() {
    super.init()
  }

  // MARK: - Module Ownership (prevents stale OnDestroy from wiping telemetry on reload)

  func attachModule(
    token: UUID,
    onTelemetry: @escaping ([String: Any]) -> Void,
    onError: @escaping (String, String) -> Void,
    onDevelop: @escaping (String, [String: Any]) -> Void
  ) {
    sessionQueue.async {
      self.ownerToken = token
      self.onTelemetry = onTelemetry
      self.onError = onError
      self.onDevelop = onDevelop
      if self.session.isRunning {
        self.emitTelemetryNowLocked()
      }
      self.recoverPendingSpoolJobsLocked()
    }
  }

  func detachModule(token: UUID) {
    sessionQueue.async {
      guard self.ownerToken == token else {
        // A newer module instance already took ownership (e.g. during Fast Refresh / reload).
        return
      }
      self.ownerToken = nil
      self.onTelemetry = nil
      self.onError = nil
      self.onDevelop = nil
      self.shouldResumeOnForeground = false
      self.lockedAutoShutterIso = nil
      self.manualCaptureExposure = nil
      if self.session.isRunning {
        self.session.stopRunning()
      }
    }
  }

  // MARK: - Develop Status & Unacked Persistence

  func getDevelopStatus(completion: @escaping ([String: Any]) -> Void) {
    sessionQueue.async {
      let completed = self.loadUnackedResults()
      completion([
        "pendingCount": self.pendingDevelops,
        "completed": completed
      ])
    }
  }

  func ackDevelopResults(shotIds: [String]) {
    guard !shotIds.isEmpty else { return }
    let ackSet = Set(shotIds)
    unackedLock.lock()
    defer { unackedLock.unlock() }

    let defaults = UserDefaults.standard
    var stored =
      (defaults.dictionary(forKey: unackedDefaultsKey) as? [String: [String: Any]]) ?? [:]
    var order = defaults.stringArray(forKey: unackedOrderDefaultsKey) ?? []

    for id in ackSet {
      stored.removeValue(forKey: id)
    }
    order.removeAll { ackSet.contains($0) }

    defaults.set(stored, forKey: unackedDefaultsKey)
    defaults.set(order, forKey: unackedOrderDefaultsKey)
  }

  private func storeUnackedResult(shotId: String, payload: [String: Any]) {
    let safePayload = Self.plistSafeDictionary(payload)
    unackedLock.lock()
    defer { unackedLock.unlock() }

    let defaults = UserDefaults.standard
    var stored =
      (defaults.dictionary(forKey: unackedDefaultsKey) as? [String: [String: Any]]) ?? [:]
    var order = defaults.stringArray(forKey: unackedOrderDefaultsKey) ?? []

    stored[shotId] = safePayload
    order.removeAll { $0 == shotId }
    order.append(shotId)

    while order.count > maxUnackedEntries {
      let oldest = order.removeFirst()
      stored.removeValue(forKey: oldest)
    }
    // Keep dictionary bounded even if order array was ever out of sync.
    if stored.count > maxUnackedEntries {
      let keepSet = Set(order)
      stored = stored.filter { keepSet.contains($0.key) }
    }

    defaults.set(stored, forKey: unackedDefaultsKey)
    defaults.set(order, forKey: unackedOrderDefaultsKey)
  }

  private func loadUnackedResults() -> [[String: Any]] {
    unackedLock.lock()
    defer { unackedLock.unlock() }

    let defaults = UserDefaults.standard
    guard let stored = defaults.dictionary(forKey: unackedDefaultsKey) as? [String: [String: Any]],
          !stored.isEmpty else {
      return []
    }
    let order = defaults.stringArray(forKey: unackedOrderDefaultsKey) ?? Array(stored.keys)
    var results: [[String: Any]] = []
    var seen = Set<String>()
    for shotId in order {
      if let payload = stored[shotId] {
        results.append(payload)
        seen.insert(shotId)
      }
    }
    for (shotId, payload) in stored where !seen.contains(shotId) {
      results.append(payload)
    }
    return results
  }

  private static func plistSafeDictionary(_ dict: [String: Any]) -> [String: Any] {
    var result: [String: Any] = [:]
    for (key, value) in dict {
      if value is NSNull {
        continue
      }
      if let str = value as? String {
        result[key] = str
      } else if let num = value as? NSNumber {
        result[key] = num
      } else if let boolVal = value as? Bool {
        result[key] = boolVal
      } else if let intVal = value as? Int {
        result[key] = intVal
      } else if let dblVal = value as? Double {
        if dblVal.isFinite {
          result[key] = dblVal
        }
      }
    }
    return result
  }

  private func currentDevelopLimit() -> Int {
    let thermal = ProcessInfo.processInfo.thermalState
    if thermal == .serious || thermal == .critical {
      return 1
    }
    return maxPendingDevelops
  }

  // MARK: - Disk Spool & Recovery

  static func spoolDirectoryURL() -> URL? {
    guard let appSupport = FileManager.default.urls(
      for: .applicationSupportDirectory,
      in: .userDomainMask
    ).first else {
      return nil
    }
    let dirURL = appSupport.appendingPathComponent("obtura-pending", isDirectory: true)
    if !FileManager.default.fileExists(atPath: dirURL.path) {
      do {
        try FileManager.default.createDirectory(at: dirURL, withIntermediateDirectories: true)
      } catch {
        return nil
      }
    }
    var resourceValues = URLResourceValues()
    resourceValues.isExcludedFromBackup = true
    var mutableURL = dirURL
    try? mutableURL.setResourceValues(resourceValues)
    return dirURL
  }

  static func writeSpool(job: DevelopJob) {
    guard let dirURL = spoolDirectoryURL() else { return }
    let binURL = dirURL.appendingPathComponent("\(job.shotId).bin")
    let jsonURL = dirURL.appendingPathComponent("\(job.shotId).json")

    let metadata = DevelopJobMetadata(
      shotId: job.shotId,
      mode: job.mode,
      filmProfileId: job.filmProfileId,
      filmProfileName: job.filmProfileName,
      formatName: job.formatName,
      fileExtension: job.fileExtension,
      isProRaw: job.isProRaw,
      isFilmRawBacked: job.isFilmRawBacked,
      zoomFactor: job.zoomFactor,
      aspectRatio: job.aspectRatio,
      filmRecipe: job.filmRecipe,
      iso: job.iso,
      exposureDurationSeconds: job.exposureDurationSeconds,
      albumName: job.albumName,
      width: job.width,
      height: job.height,
      exifOrientation: job.exifOrientation
    )

    do {
      try job.bytes.write(to: binURL, options: .atomic)
      let encoded = try JSONEncoder().encode(metadata)
      try encoded.write(to: jsonURL, options: .atomic)

      var resourceValues = URLResourceValues()
      resourceValues.isExcludedFromBackup = true
      var mutableBin = binURL
      var mutableJson = jsonURL
      try? mutableBin.setResourceValues(resourceValues)
      try? mutableJson.setResourceValues(resourceValues)
    } catch {
      // Non-fatal: continue developing from in-memory bytes if disk spool fails.
      try? FileManager.default.removeItem(at: binURL)
      try? FileManager.default.removeItem(at: jsonURL)
    }
  }

  static func deleteSpool(shotId: String) {
    guard let dirURL = spoolDirectoryURL() else { return }
    let binURL = dirURL.appendingPathComponent("\(shotId).bin")
    let jsonURL = dirURL.appendingPathComponent("\(shotId).json")
    try? FileManager.default.removeItem(at: binURL)
    try? FileManager.default.removeItem(at: jsonURL)
  }

  private func recoverPendingSpoolJobsLocked() {
    guard let dirURL = Self.spoolDirectoryURL(),
          let contents = try? FileManager.default.contentsOfDirectory(
            at: dirURL,
            includingPropertiesForKeys: [.creationDateKey],
            options: [.skipsHiddenFiles]
          ) else {
      return
    }

    let jsonFiles = contents
      .filter { $0.pathExtension == "json" }
      .sorted { lhs, rhs in
        let d1 = (try? lhs.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .distantPast
        let d2 = (try? rhs.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .distantPast
        return d1 < d2
      }

    for jsonURL in jsonFiles {
      let shotId = jsonURL.deletingPathExtension().lastPathComponent
      guard !shotId.isEmpty, !activeSpoolShotIds.contains(shotId) else { continue }

      let binURL = dirURL.appendingPathComponent("\(shotId).bin")
      guard FileManager.default.fileExists(atPath: binURL.path),
            let metaData = try? Data(contentsOf: jsonURL),
            let metadata = try? JSONDecoder().decode(DevelopJobMetadata.self, from: metaData),
            let rawBytes = try? Data(contentsOf: binURL),
            !rawBytes.isEmpty else {
        // Remove broken or orphaned spool entries so they don't loop forever.
        try? FileManager.default.removeItem(at: jsonURL)
        try? FileManager.default.removeItem(at: binURL)
        continue
      }

      let job = DevelopJob(
        bytes: rawBytes,
        shotId: metadata.shotId,
        mode: metadata.mode,
        filmProfileId: metadata.filmProfileId,
        filmProfileName: metadata.filmProfileName,
        formatName: metadata.formatName,
        fileExtension: metadata.fileExtension,
        isProRaw: metadata.isProRaw,
        isFilmRawBacked: metadata.isFilmRawBacked,
        zoomFactor: metadata.zoomFactor,
        aspectRatio: metadata.aspectRatio,
        filmRecipe: metadata.filmRecipe,
        iso: metadata.iso,
        exposureDurationSeconds: metadata.exposureDurationSeconds,
        albumName: metadata.albumName,
        width: metadata.width,
        height: metadata.height,
        previewCGImage: nil,
        exifOrientation: metadata.exifOrientation
      )

      activeSpoolShotIds.insert(shotId)
      pendingDevelops += 1
      enqueueDevelopJob(job, onFinished: nil)
    }
  }

  private func enqueueDevelopJob(
    _ job: DevelopJob,
    onFinished: (() -> Void)?
  ) {
    final class BgTaskHolder {
      var id: UIBackgroundTaskIdentifier = .invalid
    }

    PhotoCaptureProcessor.processingQueue.async { [weak self] in
      let holder = BgTaskHolder()
      let beginTask = {
        holder.id = UIApplication.shared.beginBackgroundTask(
          withName: "ObturaDevelop-\(job.shotId)"
        ) {
          // Expiration handler runs on main thread: leave the disk spool intact for next launch.
          let expiredId = holder.id
          holder.id = .invalid
          if expiredId != .invalid {
            UIApplication.shared.endBackgroundTask(expiredId)
          }
        }
      }
      if Thread.isMainThread {
        beginTask()
      } else {
        DispatchQueue.main.sync(execute: beginTask)
      }

      defer {
        DispatchQueue.main.async {
          let idToEnd = holder.id
          holder.id = .invalid
          if idToEnd != .invalid {
            UIApplication.shared.endBackgroundTask(idToEnd)
          }
        }
      }

      let result = PhotoCaptureProcessor.develop(job: job)

      switch result {
      case .success(let payload):
        Self.deleteSpool(shotId: job.shotId)
        self?.storeUnackedResult(shotId: job.shotId, payload: payload)
        self?.sessionQueue.async {
          self?.pendingDevelops = max(0, (self?.pendingDevelops ?? 1) - 1)
          self?.activeSpoolShotIds.remove(job.shotId)
          onFinished?()
          self?.onDevelop?("onDevelopComplete", payload)
        }
      case .failure(let error):
        self?.sessionQueue.async {
          self?.pendingDevelops = max(0, (self?.pendingDevelops ?? 1) - 1)
          self?.activeSpoolShotIds.remove(job.shotId)
          onFinished?()
          self?.onDevelop?("onDevelopFailed", [
            "shotId": job.shotId,
            "message": error.localizedDescription
          ])
        }
      }
    }
  }

  // MARK: - Preview Layer

  func registerPreviewLayer(_ layer: AVCaptureVideoPreviewLayer) {
    previewLayer = layer
  }

  func unregisterPreviewLayer(_ layer: AVCaptureVideoPreviewLayer) {
    if previewLayer === layer {
      previewLayer = nil
    }
  }

  // MARK: - Permissions

  func getPermissions() -> [String: String] {
    return [
      "camera": cameraPermissionStatusString(),
      "photos": PhotoLibrarySaver.photoPermissionStatusString()
    ]
  }

  func requestPermissions(completion: @escaping ([String: String]) -> Void) {
    let cameraStatus = AVCaptureDevice.authorizationStatus(for: .video)
    let requestPhotos = {
      PhotoLibrarySaver.requestPhotoPermission { _ in
        completion(self.getPermissions())
      }
    }

    if cameraStatus == .notDetermined {
      AVCaptureDevice.requestAccess(for: .video) { _ in
        requestPhotos()
      }
    } else {
      requestPhotos()
    }
  }

  private func cameraPermissionStatusString() -> String {
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized:
      return "granted"
    case .denied, .restricted:
      return "denied"
    case .notDetermined:
      return "undetermined"
    @unknown default:
      return "denied"
    }
  }

  // MARK: - Session Lifecycle

  func startSession(lensId: String?, completion: @escaping (Result<[String: Any], Error>) -> Void) {
    sessionQueue.async {
      guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else {
        completion(.failure(self.makeError(403, "Camera permission not granted.")))
        return
      }

      let requestedLens = lensId ?? self.activeLensId

      do {
        if !self.isConfigured {
          try self.configureSessionLocked(lensId: requestedLens)
          self.isConfigured = true
        } else if requestedLens != self.activeLensId {
          try self.switchLensLocked(to: requestedLens)
        }

        if !self.session.isRunning {
          self.session.startRunning()
        }
        self.shouldResumeOnForeground = true
        self.emitTelemetryNowLocked()
        self.recoverPendingSpoolJobsLocked()
        completion(.success(self.buildCapabilitiesLocked()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  func stopSession(completion: @escaping () -> Void) {
    sessionQueue.async {
      self.shouldResumeOnForeground = false
      if self.session.isRunning {
        self.session.stopRunning()
      }
      completion()
    }
  }

  func handleEnterBackground() {
    sessionQueue.async {
      if self.session.isRunning {
        self.shouldResumeOnForeground = true
        self.session.stopRunning()
      }
    }
  }

  func handleEnterForeground() {
    sessionQueue.async {
      if self.shouldResumeOnForeground && self.isConfigured && !self.session.isRunning {
        self.session.startRunning()
        self.emitTelemetryNowLocked()
      }
    }
  }

  // MARK: - Lenses & Capabilities

  func getLenses(completion: @escaping ([[String: Any]]) -> Void) {
    sessionQueue.async {
      let devices = self.discoverPhysicalBackDevices()
      let teleZoom = self.detectTelephotoZoomFactor()

      let result: [[String: Any]] = devices.compactMap { device in
        guard let lensId = self.lensId(for: device.deviceType) else { return nil }
        let zoomFactor: Double
        let label: String
        switch device.deviceType {
        case .builtInUltraWideCamera:
          zoomFactor = 0.5
          label = "0.5x"
        case .builtInWideAngleCamera:
          zoomFactor = 1.0
          label = "1x"
        case .builtInTelephotoCamera:
          zoomFactor = teleZoom
          label = teleZoom == floor(teleZoom) ? "\(Int(teleZoom))x" : String(format: "%.1fx", teleZoom)
        default:
          return nil
        }

        let isCurrent = self.activeDevice?.uniqueID == device.uniqueID
        // Obtura enforces pure Bayer RAW (DNG) only — Apple ProRAW is intentionally excluded.
        let supportsProRaw = false
        let supportsRaw = isCurrent
          ? self.photoOutput.availableRawPhotoPixelFormatTypes.contains(where: {
              AVCapturePhotoOutput.isBayerRAWPixelFormat($0)
            })
          : true

        return [
          "id": lensId,
          "label": label,
          "zoomFactor": zoomFactor,
          "supportsRaw": supportsRaw,
          "supportsProRaw": supportsProRaw
        ]
      }

      completion(result)
    }
  }

  func selectLens(lensId: String, completion: @escaping (Result<[String: Any], Error>) -> Void) {
    sessionQueue.async {
      do {
        if !self.isConfigured {
          try self.configureSessionLocked(lensId: lensId)
          self.isConfigured = true
          if !self.session.isRunning {
            self.session.startRunning()
          }
        } else {
          try self.switchLensLocked(to: lensId)
        }
        self.emitTelemetryNowLocked()
        completion(.success(self.buildCapabilitiesLocked()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  func getCapabilities(completion: @escaping (Result<[String: Any], Error>) -> Void) {
    sessionQueue.async {
      completion(.success(self.buildCapabilitiesLocked()))
    }
  }

  /// Applies hardware digital zoom (`videoZoomFactor >= 1.0`) to the active physical lens.
  func setZoomFactor(_ zoomFactor: Double, completion: @escaping (Result<Void, Error>) -> Void) {
    sessionQueue.async {
      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      let maxAllowed = min(device.activeFormat.videoMaxZoomFactor, 12.0)
      let clamped = max(1.0, min(CGFloat(zoomFactor), maxAllowed))
      do {
        try device.lockForConfiguration()
        device.videoZoomFactor = clamped
        device.unlockForConfiguration()
        completion(.success(()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  // MARK: - Mode & Manual Controls

  func setCaptureMode(_ mode: String, completion: @escaping (Result<Void, Error>) -> Void) {
    sessionQueue.async {
      self.currentMode = mode
      if mode == "film" {
        // FILM mode uses Apple's automatic processing without ISO/shutter/WB locks.
        do {
          try self.resetAllToAutoLocked()
          self.emitTelemetryNowLocked()
          completion(.success(()))
        } catch {
          completion(.failure(error))
        }
      } else {
        self.emitTelemetryNowLocked()
        completion(.success(()))
      }
    }
  }

  func setFocusManual(lensPosition: Double, completion: @escaping (Result<Void, Error>) -> Void) {
    sessionQueue.async {
      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      guard device.isLockingFocusWithCustomLensPositionSupported else {
        completion(.failure(self.makeError(400, "Manual focus is not supported on this lens.")))
        return
      }

      let clamped = Float(min(max(lensPosition, 0.0), 1.0))
      do {
        try device.lockForConfiguration()
        device.setFocusModeLocked(lensPosition: clamped, completionHandler: nil)
        device.unlockForConfiguration()
        self.emitTelemetryNowLocked()
        completion(.success(()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  func setFocusAuto(completion: @escaping (Result<Void, Error>) -> Void) {
    sessionQueue.async {
      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      do {
        try device.lockForConfiguration()
        if device.isFocusModeSupported(.continuousAutoFocus) {
          device.focusMode = .continuousAutoFocus
        } else if device.isFocusModeSupported(.autoFocus) {
          device.focusMode = .autoFocus
        }
        device.unlockForConfiguration()
        self.emitTelemetryNowLocked()
        completion(.success(()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  func focusAtPoint(x: Double, y: Double, completion: @escaping (Result<Void, Error>) -> Void) {
    let clampedX = CGFloat(min(max(x, 0.0), 1.0))
    let clampedY = CGFloat(min(max(y, 0.0), 1.0))

    DispatchQueue.main.async {
      let devicePoint: CGPoint
      if let layer = self.previewLayer, layer.bounds.width > 0, layer.bounds.height > 0 {
        let layerPoint = CGPoint(x: clampedX * layer.bounds.width, y: clampedY * layer.bounds.height)
        devicePoint = layer.captureDevicePointConverted(fromLayerPoint: layerPoint)
      } else {
        // Fallback mapping for portrait orientation.
        devicePoint = CGPoint(x: clampedY, y: 1.0 - clampedX)
      }

      self.sessionQueue.async {
        guard let device = self.activeDevice else {
          completion(.failure(self.makeError(400, "No active camera device.")))
          return
        }
        do {
          try device.lockForConfiguration()
          if device.isFocusPointOfInterestSupported {
            device.focusPointOfInterest = devicePoint
          }
          if device.isFocusModeSupported(.autoFocus) {
            device.focusMode = .autoFocus
          } else if device.isFocusModeSupported(.continuousAutoFocus) {
            device.focusMode = .continuousAutoFocus
          }

          // Update exposure metering point whenever continuous auto-exposure is active
          // (including FILM AUTO mode with smooth 30fps preview).
          if device.isExposurePointOfInterestSupported {
            if self.lockedAutoShutterIso != nil || device.exposureMode != .custom {
              device.exposurePointOfInterest = devicePoint
              if device.isExposureModeSupported(.continuousAutoExposure) {
                device.exposureMode = .continuousAutoExposure
              }
            }
          }
          device.unlockForConfiguration()
          self.emitTelemetryNowLocked()
          completion(.success(()))
        } catch {
          completion(.failure(error))
        }
      }
    }
  }

  func setExposureManual(
    iso: Double,
    durationSeconds: Double,
    completion: @escaping (Result<Void, Error>) -> Void
  ) {
    sessionQueue.async {
      self.lockedAutoShutterIso = nil

      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      guard device.isExposureModeSupported(.custom) else {
        completion(.failure(self.makeError(400, "Manual exposure is not supported on this lens.")))
        return
      }

      let format = device.activeFormat
      let clampedIso = min(max(Float(iso), format.minISO), format.maxISO)
      let minSec = CMTimeGetSeconds(format.minExposureDuration)
      let maxSec = CMTimeGetSeconds(format.maxExposureDuration)
      let clampedSec = min(max(durationSeconds, minSec), maxSec)

      // Keep the live viewfinder at >= 30fps even when the user dials a slow shutter
      // (1/15s, 1/8s, 1/4s, 1s). The exact slow shutter is applied only at capture time.
      let previewSec: Double
      let previewIso: Float
      if clampedSec > Self.maxSmoothPreviewDurationSeconds {
        self.manualCaptureExposure = (iso: clampedIso, durationSeconds: clampedSec)
        previewSec = Self.maxSmoothPreviewDurationSeconds
        let compensatedIso = Double(clampedIso) * (clampedSec / previewSec)
        previewIso = min(max(Float(compensatedIso), format.minISO), format.maxISO)
      } else {
        self.manualCaptureExposure = nil
        previewSec = clampedSec
        previewIso = clampedIso
      }

      let duration = CMTimeMakeWithSeconds(previewSec, preferredTimescale: 1_000_000_000)

      do {
        try device.lockForConfiguration()
        device.setExposureModeCustom(duration: duration, iso: previewIso, completionHandler: nil)
        device.unlockForConfiguration()
        self.emitTelemetryNowLocked()
        completion(.success(()))
      } catch {
        self.manualCaptureExposure = nil
        completion(.failure(error))
      }
    }
  }

  /// Keeps the live viewfinder running smoothly at 30fps (`.continuousAutoExposure`)
  /// while locking the still capture to the loaded film stock's box ISO with EV-matched
  /// shutter speed computed from the live light meter right at shutter press.
  func setExposureAutoWithLockedIso(
    iso: Double,
    completion: @escaping (Result<Void, Error>) -> Void
  ) {
    sessionQueue.async {
      self.manualCaptureExposure = nil

      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      guard device.isExposureModeSupported(.custom) else {
        self.lockedAutoShutterIso = nil
        completion(.failure(self.makeError(400, "Custom ISO lock is not supported on this lens.")))
        return
      }

      let format = device.activeFormat
      let clampedIso = min(max(Float(iso), format.minISO), format.maxISO)
      self.lockedAutoShutterIso = clampedIso

      do {
        try device.lockForConfiguration()
        if device.isExposureModeSupported(.continuousAutoExposure) {
          device.exposureMode = .continuousAutoExposure
        } else if device.isExposureModeSupported(.autoExpose) {
          device.exposureMode = .autoExpose
        }
        device.unlockForConfiguration()
        self.emitTelemetryNowLocked()
        completion(.success(()))
      } catch {
        self.lockedAutoShutterIso = nil
        completion(.failure(error))
      }
    }
  }

  func setExposureAuto(completion: @escaping (Result<Void, Error>) -> Void) {
    sessionQueue.async {
      self.lockedAutoShutterIso = nil
      self.manualCaptureExposure = nil

      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      do {
        try device.lockForConfiguration()
        if device.isExposureModeSupported(.continuousAutoExposure) {
          device.exposureMode = .continuousAutoExposure
        } else if device.isExposureModeSupported(.autoExpose) {
          device.exposureMode = .autoExpose
        }
        device.unlockForConfiguration()
        self.emitTelemetryNowLocked()
        completion(.success(()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  /// Pure FILM AUTO exposure solver: prefers the loaded film stock's `boxIso` while
  /// capping shutter at `1/30 s` (`handheldMaxAutoShutterSeconds`) to prevent hand-shake blur.
  /// When metered light needs a slower shutter than `1/30 s`, pins shutter at `1/30 s` and
  /// raises ISO up to `min(maxIso, 3200)` ("push the roll") instead of silently underexposing.
  static func resolveAutoExposure(
    meteredIso: Double,
    meteredDurationSeconds: Double,
    boxIso: Float,
    minIso: Float,
    maxIso: Float,
    minDurationSeconds: Double,
    maxDurationSeconds: Double
  ) -> (iso: Float, durationSeconds: Double, didPushIso: Bool) {
    let safeMinIso = minIso.isFinite && minIso > 0 ? minIso : 25.0
    let safeMaxIso = max(safeMinIso, maxIso.isFinite ? maxIso : 1600.0)
    let effectiveBoxIso = min(max(boxIso, safeMinIso), safeMaxIso)
    let effectiveMaxPushIso = max(effectiveBoxIso, min(safeMaxIso, autoPushIsoCeiling))

    let safeMinSec = minDurationSeconds.isFinite && minDurationSeconds > 0
      ? minDurationSeconds
      : (1.0 / 8000.0)
    let hardwareMaxSec = maxDurationSeconds.isFinite && maxDurationSeconds > 0
      ? maxDurationSeconds
      : handheldMaxAutoShutterSeconds
    let safeMaxSec = max(safeMinSec, min(hardwareMaxSec, handheldMaxAutoShutterSeconds))

    guard meteredIso.isFinite, meteredIso > 0,
          meteredDurationSeconds.isFinite, meteredDurationSeconds > 0 else {
      return (
        iso: effectiveBoxIso,
        durationSeconds: min(max(1.0 / 125.0, safeMinSec), safeMaxSec),
        didPushIso: false
      )
    }

    let evProduct = meteredIso * meteredDurationSeconds
    let idealDuration = evProduct / Double(effectiveBoxIso)

    if idealDuration <= safeMaxSec {
      return (
        iso: effectiveBoxIso,
        durationSeconds: min(max(idealDuration, safeMinSec), safeMaxSec),
        didPushIso: false
      )
    }

    let requiredIso = Float(evProduct / safeMaxSec)
    let pushedIso = min(max(requiredIso, effectiveBoxIso), effectiveMaxPushIso)
    return (
      iso: pushedIso,
      durationSeconds: safeMaxSec,
      didPushIso: pushedIso > effectiveBoxIso + 0.5
    )
  }

  /// Computes the EV-equivalent `(iso, duration)` for `boxIso` from the live continuous
  /// auto-exposure sensor reading (0.0 EV bias), capping shutter at `1/30 s` and pushing ISO
  /// up to `min(format.maxISO, 3200)` in dim light.
  private func computeAutoExposureLocked(
    for device: AVCaptureDevice,
    boxIso: Float
  ) -> (iso: Float, durationSeconds: Double, didPushIso: Bool) {
    let format = device.activeFormat
    return Self.resolveAutoExposure(
      meteredIso: Double(device.iso),
      meteredDurationSeconds: CMTimeGetSeconds(device.exposureDuration),
      boxIso: boxIso,
      minIso: format.minISO,
      maxIso: format.maxISO,
      minDurationSeconds: CMTimeGetSeconds(format.minExposureDuration),
      maxDurationSeconds: CMTimeGetSeconds(format.maxExposureDuration)
    )
  }

  /// Restores the smooth 30fps live preview exposure immediately after a capture-time
  /// custom ISO or slow-shutter exposure finishes sensor readout.
  private func restorePreviewExposureLocked() {
    guard let device = activeDevice else { return }
    do {
      try device.lockForConfiguration()
      if lockedAutoShutterIso != nil {
        if device.isExposureModeSupported(.continuousAutoExposure) {
          device.exposureMode = .continuousAutoExposure
        } else if device.isExposureModeSupported(.autoExpose) {
          device.exposureMode = .autoExpose
        }
      } else if let manual = manualCaptureExposure, device.isExposureModeSupported(.custom) {
        let format = device.activeFormat
        let previewSec = Self.maxSmoothPreviewDurationSeconds
        let compensatedIso = Double(manual.iso) * (manual.durationSeconds / previewSec)
        let previewIso = min(max(Float(compensatedIso), format.minISO), format.maxISO)
        let duration = CMTimeMakeWithSeconds(previewSec, preferredTimescale: 1_000_000_000)
        device.setExposureModeCustom(duration: duration, iso: previewIso, completionHandler: nil)
      }
      device.unlockForConfiguration()
    } catch {
      // Non-fatal: keep session running.
    }
  }

  func setWhiteBalanceKelvin(_ kelvin: Double, completion: @escaping (Result<Void, Error>) -> Void) {
    sessionQueue.async {
      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      guard device.isLockingWhiteBalanceWithCustomDeviceGainsSupported else {
        completion(.failure(self.makeError(400, "Manual white balance is not supported on this lens.")))
        return
      }

      let clampedKelvin = Float(min(max(kelvin, 2000.0), 10000.0))
      let tempAndTint = AVCaptureDevice.WhiteBalanceTemperatureAndTintValues(
        temperature: clampedKelvin,
        tint: 0.0
      )
      let rawGains = device.deviceWhiteBalanceGains(for: tempAndTint)
      let clampedGains = self.clampWhiteBalanceGains(rawGains, maxGain: device.maxWhiteBalanceGain)

      do {
        try device.lockForConfiguration()
        device.setWhiteBalanceModeLocked(with: clampedGains, completionHandler: nil)
        device.unlockForConfiguration()
        self.emitTelemetryNowLocked()
        completion(.success(()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  func setWhiteBalanceAuto(completion: @escaping (Result<Void, Error>) -> Void) {
    sessionQueue.async {
      guard let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "No active camera device.")))
        return
      }
      do {
        try device.lockForConfiguration()
        if device.isWhiteBalanceModeSupported(.continuousAutoWhiteBalance) {
          device.whiteBalanceMode = .continuousAutoWhiteBalance
        } else if device.isWhiteBalanceModeSupported(.autoWhiteBalance) {
          device.whiteBalanceMode = .autoWhiteBalance
        }
        device.unlockForConfiguration()
        self.emitTelemetryNowLocked()
        completion(.success(()))
      } catch {
        completion(.failure(error))
      }
    }
  }

  // MARK: - Photo Capture

  func capturePhoto(
    mode: String,
    flashMode: String,
    albumName: String,
    aspectRatio: String,
    filmProfileId: String?,
    filmProfileName: String?,
    filmRecipe: FilmRecipe?,
    completion: @escaping (Result<[String: Any], Error>) -> Void
  ) {
    sessionQueue.async {
      guard self.isConfigured, self.session.isRunning, let device = self.activeDevice else {
        completion(.failure(self.makeError(400, "Camera session is not running.")))
        return
      }

      if self.pendingDevelops >= self.currentDevelopLimit() {
        completion(.failure(self.makeError(429, "DEVELOP_QUEUE_FULL")))
        return
      }

      let settings: AVCapturePhotoSettings
      let formatName: String
      let fileExtension: String
      let isProRaw = false
      var isFilmRawBacked = false

      if mode == "raw" {
        // Pure, unprocessed Bayer RAW (DNG) only — Apple ProRAW is intentionally excluded.
        let availableRaw = self.photoOutput.availableRawPhotoPixelFormatTypes
        let bayerRawFormat = availableRaw.first(where: { AVCapturePhotoOutput.isBayerRAWPixelFormat($0) })

        if let chosenBayer = bayerRawFormat {
          settings = AVCapturePhotoSettings(rawPixelFormatType: chosenBayer)
        } else {
          completion(.failure(self.makeError(422, "Pure Bayer RAW (DNG) capture is not supported on this lens or iPhone model.")))
          return
        }
        formatName = "dng"
        fileExtension = "dng"
      } else {
        let supportsHevc = self.photoOutput.availablePhotoCodecTypes.contains(.hevc)
        formatName = supportsHevc ? "heic" : "jpeg"
        fileExtension = supportsHevc ? "heic" : "jpg"

        let bayerRawFormat = self.photoOutput.availableRawPhotoPixelFormatTypes.first(where: {
          AVCapturePhotoOutput.isBayerRAWPixelFormat($0)
        })
        if let chosenBayer = bayerRawFormat {
          // Primary FILM path: capture Bayer RAW strictly in RAM, develop via CIRAWFilter
          // (bypassing Apple computational processing), and save as a lightweight HEIC/JPEG.
          settings = AVCapturePhotoSettings(rawPixelFormatType: chosenBayer)
          settings.photoQualityPrioritization = .speed
          isFilmRawBacked = true
        } else {
          // Automatic fallback on lenses/devices without Bayer RAW support.
          if supportsHevc {
            settings = AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.hevc])
          } else {
            settings = AVCapturePhotoSettings()
          }
          settings.photoQualityPrioritization = .speed
          isFilmRawBacked = false
        }
      }

      // Flash mode (only apply if supported by the current output & lens)
      let desiredFlash = self.avFlashMode(from: flashMode)
      if self.photoOutput.supportedFlashModes.contains(desiredFlash) {
        settings.flashMode = desiredFlash
      } else {
        settings.flashMode = .off
      }

      // Request a lightweight preview image so we can write a fast thumbnail even for DNG.
      if let previewPixelType = settings.availablePreviewPhotoPixelFormatTypes.first {
        settings.previewPhotoFormat = [
          kCVPixelBufferPixelFormatTypeKey as String: previewPixelType,
          kCVPixelBufferWidthKey as String: 320,
          kCVPixelBufferHeightKey as String: 320
        ]
      }

      let outputMaxDims = self.photoOutput.maxPhotoDimensions
      if outputMaxDims.width > 0 && outputMaxDims.height > 0 {
        settings.maxPhotoDimensions = outputMaxDims
      }

      // Portrait capture orientation
      if let connection = self.photoOutput.connection(with: .video) {
        if #available(iOS 17.0, *) {
          if connection.isVideoRotationAngleSupported(90) {
            connection.videoRotationAngle = 90
          }
        } else if connection.isVideoOrientationSupported {
          connection.videoOrientation = .portrait
        }
      }

      // Resolve capture-time exposure: if the live preview is running at smooth 30fps
      // (FILM AUTO with locked box ISO, or MANUAL with slow shutter > 1/30s), briefly apply
      // the exact hardware (ISO, duration) for this shot and restore 30fps right after readout.
      let captureExposureOverride: (iso: Float, durationSeconds: Double)?
      if let boxIso = self.lockedAutoShutterIso, device.isExposureModeSupported(.custom) {
        let resolved = self.computeAutoExposureLocked(for: device, boxIso: boxIso)
        #if DEBUG
        if resolved.didPushIso {
          NSLog(
            "[Obtura] FILM AUTO pushed ISO %.0f -> %.0f at 1/%.0fs",
            boxIso,
            resolved.iso,
            1.0 / max(resolved.durationSeconds, 1e-6)
          )
        }
        #endif
        captureExposureOverride = (iso: resolved.iso, durationSeconds: resolved.durationSeconds)
      } else if let manual = self.manualCaptureExposure, device.isExposureModeSupported(.custom) {
        captureExposureOverride = manual
      } else {
        captureExposureOverride = nil
      }

      let capturedIso: Double
      let safeDuration: Double
      if let override = captureExposureOverride {
        capturedIso = Double(override.iso)
        safeDuration = override.durationSeconds
      } else {
        capturedIso = Double(device.iso)
        let rawDuration = CMTimeGetSeconds(device.exposureDuration)
        safeDuration = rawDuration.isFinite ? rawDuration : 0
      }

      let capturedZoomFactor = Double(device.videoZoomFactor)
      let uniqueId = settings.uniqueID
      let shotId = UUID().uuidString
      let resolvedFilmProfileId: String? = mode == "film" ? filmProfileId : nil
      let resolvedFilmProfileName: String? = mode == "film" ? filmProfileName : nil

      self.pendingDevelops += 1
      self.activeSpoolShotIds.insert(shotId)

      let processor = PhotoCaptureProcessor(
        shotId: shotId,
        mode: mode,
        filmProfileId: resolvedFilmProfileId,
        filmProfileName: resolvedFilmProfileName,
        albumName: albumName,
        format: formatName,
        fileExtension: fileExtension,
        isProRaw: isProRaw,
        isFilmRawBacked: isFilmRawBacked,
        zoomFactor: capturedZoomFactor,
        aspectRatio: aspectRatio,
        filmRecipe: mode == "film" ? filmRecipe : nil,
        iso: capturedIso,
        exposureDurationSeconds: safeDuration,
        onExposureDone: captureExposureOverride != nil
          ? { [weak self] in
              self?.sessionQueue.async {
                self?.restorePreviewExposureLocked()
              }
            }
          : nil,
        onCaptured: { [weak self] captureResult in
          switch captureResult {
          case .success(let job):
            // Phase 1 resolved immediately after spool is written to disk.
            var phase1Payload: [String: Any] = [
              "shotId": job.shotId,
              "status": "developing",
              "mode": job.mode,
              "iso": job.iso,
              "exposureDurationSeconds": job.exposureDurationSeconds
            ]
            if let filmId = job.filmProfileId {
              phase1Payload["filmProfileId"] = filmId
            }
            completion(.success(phase1Payload))

            // Phase 2 runs serially on the background develop queue.
            self?.enqueueDevelopJob(job) { [weak self] in
              self?.inFlightCaptures.removeValue(forKey: uniqueId)
            }
          case .failure(let error):
            self?.sessionQueue.async {
              self?.pendingDevelops = max(0, (self?.pendingDevelops ?? 1) - 1)
              self?.activeSpoolShotIds.remove(shotId)
              self?.inFlightCaptures.removeValue(forKey: uniqueId)
            }
            completion(.failure(error))
          }
        }
      )

      self.inFlightCaptures[uniqueId] = processor

      if let override = captureExposureOverride {
        let format = device.activeFormat
        let clampedIso = min(max(override.iso, format.minISO), format.maxISO)
        let minSec = CMTimeGetSeconds(format.minExposureDuration)
        let maxSec = CMTimeGetSeconds(format.maxExposureDuration)
        let clampedSec = min(max(override.durationSeconds, minSec), maxSec)
        let targetDuration = CMTimeMakeWithSeconds(clampedSec, preferredTimescale: 1_000_000_000)

        do {
          try device.lockForConfiguration()
          device.setExposureModeCustom(duration: targetDuration, iso: clampedIso) { [weak self] _ in
            self?.sessionQueue.async {
              guard let self = self else { return }
              guard self.session.isRunning else {
                self.restorePreviewExposureLocked()
                self.pendingDevelops = max(0, self.pendingDevelops - 1)
                self.activeSpoolShotIds.remove(shotId)
                self.inFlightCaptures.removeValue(forKey: uniqueId)
                completion(.failure(self.makeError(400, "Camera session stopped before capture.")))
                return
              }
              self.photoOutput.capturePhoto(with: settings, delegate: processor)
            }
          }
          device.unlockForConfiguration()
        } catch {
          self.photoOutput.capturePhoto(with: settings, delegate: processor)
        }
      } else {
        self.photoOutput.capturePhoto(with: settings, delegate: processor)
      }
    }
  }

  // MARK: - Private Session Configuration

  private func configureSessionLocked(lensId: String) throws {
    session.beginConfiguration()
    defer { session.commitConfiguration() }

    session.sessionPreset = .photo

    guard let device = findDevice(for: lensId)
      ?? AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) else {
      throw makeError(404, "No back camera device found.")
    }

    let input = try AVCaptureDeviceInput(device: device)
    guard session.canAddInput(input) else {
      throw makeError(500, "Could not add camera input to AVCaptureSession.")
    }
    session.addInput(input)

    guard session.canAddOutput(photoOutput) else {
      throw makeError(500, "Could not add AVCapturePhotoOutput to AVCaptureSession.")
    }
    session.addOutput(photoOutput)

    photoOutput.maxPhotoQualityPrioritization = .balanced

    // Keep Apple ProRAW disabled so Pro iPhones expose pure Bayer RAW (DNG) only.
    if photoOutput.isAppleProRAWSupported {
      photoOutput.isAppleProRAWEnabled = false
    }

    activeInput = input
    activeDevice = device
    activeLensId = self.lensId(for: device.deviceType) ?? "wide"

    observeDeviceLocked(device)
  }

  private func switchLensLocked(to lensId: String) throws {
    guard let newDevice = findDevice(for: lensId) else {
      throw makeError(404, "Requested lens '\(lensId)' is not available on this device.")
    }
    if activeDevice?.uniqueID == newDevice.uniqueID {
      return
    }
    lockedAutoShutterIso = nil
    manualCaptureExposure = nil

    let newInput = try AVCaptureDeviceInput(device: newDevice)

    session.beginConfiguration()
    if let oldInput = activeInput {
      session.removeInput(oldInput)
    }

    if session.canAddInput(newInput) {
      session.addInput(newInput)
      activeInput = newInput
      activeDevice = newDevice
      activeLensId = lensId
      if photoOutput.isAppleProRAWSupported {
        photoOutput.isAppleProRAWEnabled = false
      }
    } else {
      if let oldInput = activeInput, session.canAddInput(oldInput) {
        session.addInput(oldInput)
      }
      session.commitConfiguration()
      throw makeError(500, "Could not switch to lens '\(lensId)'.")
    }
    session.commitConfiguration()

    // Reset digital zoom to 1.0x cleanly whenever switching physical lenses.
    do {
      try newDevice.lockForConfiguration()
      newDevice.videoZoomFactor = 1.0
      newDevice.unlockForConfiguration()
    } catch {
      // Non-fatal: continue with lens switch.
    }

    observeDeviceLocked(newDevice)
  }

  private func resetAllToAutoLocked() throws {
    lockedAutoShutterIso = nil
    manualCaptureExposure = nil
    guard let device = activeDevice else { return }
    try device.lockForConfiguration()
    if device.isFocusModeSupported(.continuousAutoFocus) {
      device.focusMode = .continuousAutoFocus
    }
    if device.isExposureModeSupported(.continuousAutoExposure) {
      device.exposureMode = .continuousAutoExposure
    }
    if device.isWhiteBalanceModeSupported(.continuousAutoWhiteBalance) {
      device.whiteBalanceMode = .continuousAutoWhiteBalance
    }
    device.unlockForConfiguration()
  }

  // MARK: - KVO Telemetry

  private func observeDeviceLocked(_ device: AVCaptureDevice) {
    kvoObservations.forEach { $0.invalidate() }
    kvoObservations.removeAll()

    kvoObservations = [
      device.observe(\.iso, options: [.new]) { [weak self] _, _ in
        self?.emitTelemetryThrottled()
      },
      device.observe(\.exposureDuration, options: [.new]) { [weak self] _, _ in
        self?.emitTelemetryThrottled()
      },
      device.observe(\.lensPosition, options: [.new]) { [weak self] _, _ in
        self?.emitTelemetryThrottled()
      },
      device.observe(\.deviceWhiteBalanceGains, options: [.new]) { [weak self] _, _ in
        self?.emitTelemetryThrottled()
      },
      device.observe(\.isAdjustingFocus, options: [.new]) { [weak self] _, _ in
        self?.emitTelemetryThrottled()
      },
      device.observe(\.isAdjustingExposure, options: [.new]) { [weak self] _, _ in
        self?.emitTelemetryThrottled()
      }
    ]
  }

  private func emitTelemetryThrottled() {
    telemetryLock.lock()
    let now = CACurrentMediaTime()
    if now - lastTelemetryTime < 0.1 {
      telemetryLock.unlock()
      return
    }
    lastTelemetryTime = now
    telemetryLock.unlock()

    sessionQueue.async { [weak self] in
      self?.emitTelemetryNowLocked()
    }
  }

  private func emitTelemetryNowLocked() {
    guard let device = activeDevice, let callback = onTelemetry else { return }

    let reportedIso: Double
    let reportedDuration: Double
    if let boxIso = lockedAutoShutterIso {
      let resolved = computeAutoExposureLocked(for: device, boxIso: boxIso)
      reportedIso = Double(resolved.iso)
      reportedDuration = resolved.durationSeconds
    } else if let manual = manualCaptureExposure {
      reportedIso = Double(manual.iso)
      reportedDuration = manual.durationSeconds
    } else {
      reportedIso = Double(device.iso)
      let durationSec = CMTimeGetSeconds(device.exposureDuration)
      reportedDuration = durationSec.isFinite ? durationSec : 0.0
    }

    let clampedGains = clampWhiteBalanceGains(
      device.deviceWhiteBalanceGains,
      maxGain: device.maxWhiteBalanceGain
    )
    let tempAndTint = device.temperatureAndTintValues(for: clampedGains)
    let kelvin = tempAndTint.temperature.isFinite ? Double(tempAndTint.temperature) : 5500.0

    callback([
      "iso": reportedIso,
      "exposureDurationSeconds": reportedDuration,
      "lensPosition": Double(device.lensPosition),
      "whiteBalanceKelvin": kelvin,
      "isAdjustingFocus": device.isAdjustingFocus,
      "isAdjustingExposure": device.isAdjustingExposure
    ])
  }

  // MARK: - Device Helpers

  private func buildCapabilitiesLocked() -> [String: Any] {
    guard let device = activeDevice else {
      return [
        "minIso": 50.0,
        "maxIso": 1600.0,
        "minExposureDurationSeconds": 1.0 / 4000.0,
        "maxExposureDurationSeconds": 1.0,
        "minWhiteBalanceKelvin": 2500.0,
        "maxWhiteBalanceKelvin": 9000.0,
        "supportsRaw": false,
        "supportsProRaw": false,
        "hasFlash": false,
        "supportsManualFocus": false
      ]
    }

    let format = device.activeFormat
    let minSec = CMTimeGetSeconds(format.minExposureDuration)
    let maxSec = CMTimeGetSeconds(format.maxExposureDuration)
    let availableRaw = photoOutput.availableRawPhotoPixelFormatTypes
    let supportsBayerRaw = availableRaw.contains(where: {
      AVCapturePhotoOutput.isBayerRAWPixelFormat($0)
    })

    return [
      "minIso": Double(format.minISO),
      "maxIso": Double(format.maxISO),
      "minExposureDurationSeconds": minSec.isFinite ? minSec : (1.0 / 4000.0),
      "maxExposureDurationSeconds": maxSec.isFinite ? maxSec : 1.0,
      "minWhiteBalanceKelvin": 2500.0,
      "maxWhiteBalanceKelvin": 9000.0,
      "supportsRaw": supportsBayerRaw,
      "supportsProRaw": false,
      "hasFlash": device.isFlashAvailable,
      "supportsManualFocus": device.isLockingFocusWithCustomLensPositionSupported
    ]
  }

  private func discoverPhysicalBackDevices() -> [AVCaptureDevice] {
    let discovery = AVCaptureDevice.DiscoverySession(
      deviceTypes: [
        .builtInUltraWideCamera,
        .builtInWideAngleCamera,
        .builtInTelephotoCamera
      ],
      mediaType: .video,
      position: .back
    )
    return discovery.devices
  }

  private func findDevice(for lensId: String) -> AVCaptureDevice? {
    let deviceType: AVCaptureDevice.DeviceType
    switch lensId {
    case "ultraWide":
      deviceType = .builtInUltraWideCamera
    case "telephoto":
      deviceType = .builtInTelephotoCamera
    default:
      deviceType = .builtInWideAngleCamera
    }
    return AVCaptureDevice.default(deviceType, for: .video, position: .back)
  }

  private func lensId(for deviceType: AVCaptureDevice.DeviceType) -> String? {
    switch deviceType {
    case .builtInUltraWideCamera:
      return "ultraWide"
    case .builtInWideAngleCamera:
      return "wide"
    case .builtInTelephotoCamera:
      return "telephoto"
    default:
      return nil
    }
  }

  /// Derives the telephoto optical multiplier relative to the wide lens (2x, 3x, 5x...)
  /// by inspecting Apple's virtual multi-camera switch-over zoom factors when present.
  private func detectTelephotoZoomFactor() -> Double {
    if let triple = AVCaptureDevice.default(.builtInTripleCamera, for: .video, position: .back) {
      let factors = triple.virtualDeviceSwitchOverVideoZoomFactors.map { $0.doubleValue }
      if factors.count >= 2, factors[0] > 0 {
        return round((factors[1] / factors[0]) * 10.0) / 10.0
      }
    }
    if let dual = AVCaptureDevice.default(.builtInDualCamera, for: .video, position: .back),
       let first = dual.virtualDeviceSwitchOverVideoZoomFactors.first?.doubleValue,
       first > 0 {
      return round(first * 10.0) / 10.0
    }
    return 3.0
  }

  private func clampWhiteBalanceGains(
    _ gains: AVCaptureDevice.WhiteBalanceGains,
    maxGain: Float
  ) -> AVCaptureDevice.WhiteBalanceGains {
    let upper = max(1.0, maxGain)
    return AVCaptureDevice.WhiteBalanceGains(
      redGain: min(max(gains.redGain, 1.0), upper),
      greenGain: min(max(gains.greenGain, 1.0), upper),
      blueGain: min(max(gains.blueGain, 1.0), upper)
    )
  }

  private func avFlashMode(from raw: String) -> AVCaptureDevice.FlashMode {
    switch raw {
    case "on":
      return .on
    case "auto":
      return .auto
    default:
      return .off
    }
  }

  private func makeError(_ code: Int, _ message: String) -> NSError {
    return NSError(
      domain: "CameraNative",
      code: code,
      userInfo: [NSLocalizedDescriptionKey: message]
    )
  }
}

// MARK: - Develop Job Models

struct DevelopJobMetadata: Codable {
  let shotId: String
  let mode: String
  let filmProfileId: String?
  let filmProfileName: String?
  let formatName: String
  let fileExtension: String
  let isProRaw: Bool
  let isFilmRawBacked: Bool
  let zoomFactor: Double
  let aspectRatio: String
  let filmRecipe: FilmRecipe?
  let iso: Double
  let exposureDurationSeconds: Double
  let albumName: String
  let width: Int
  let height: Int
  let exifOrientation: UInt32?
}

struct DevelopJob {
  let bytes: Data
  let shotId: String
  let mode: String
  let filmProfileId: String?
  let filmProfileName: String?
  let formatName: String
  let fileExtension: String
  let isProRaw: Bool
  let isFilmRawBacked: Bool
  let zoomFactor: Double
  let aspectRatio: String
  let filmRecipe: FilmRecipe?
  let iso: Double
  let exposureDurationSeconds: Double
  let albumName: String
  let width: Int
  let height: Int
  let previewCGImage: CGImage?
  let exifOrientation: UInt32?
}

// MARK: - PhotoCaptureProcessor

/// Dedicated per-shot delegate (following Apple's AVCam pattern) so multiple
/// captures never overwrite each other's state.
fileprivate final class PhotoCaptureProcessor: NSObject, AVCapturePhotoCaptureDelegate {
  static let processingQueue = DispatchQueue(
    label: "com.miguelbarreto.obtura.capture.processing",
    qos: .userInitiated
  )

  private let shotId: String
  private let mode: String
  private let filmProfileId: String?
  private let filmProfileName: String?
  private let albumName: String
  private let format: String
  private let fileExtension: String
  private let isProRaw: Bool
  private let isFilmRawBacked: Bool
  private let zoomFactor: Double
  private let aspectRatio: String
  private let filmRecipe: FilmRecipe?
  private let iso: Double
  private let exposureDurationSeconds: Double
  private let onExposureDone: (() -> Void)?
  private let onCaptured: (Result<DevelopJob, Error>) -> Void

  private var didNotifyExposureDone = false
  private var capturedData: Data?
  private var previewCGImage: CGImage?
  private var previewExifOrientation: UInt32?
  private var actualIso: Double?
  private var actualExposureDurationSeconds: Double?
  private var photoWidth: Int = 0
  private var photoHeight: Int = 0
  private var captureError: Error?

  init(
    shotId: String,
    mode: String,
    filmProfileId: String?,
    filmProfileName: String?,
    albumName: String,
    format: String,
    fileExtension: String,
    isProRaw: Bool,
    isFilmRawBacked: Bool,
    zoomFactor: Double,
    aspectRatio: String,
    filmRecipe: FilmRecipe?,
    iso: Double,
    exposureDurationSeconds: Double,
    onExposureDone: (() -> Void)? = nil,
    onCaptured: @escaping (Result<DevelopJob, Error>) -> Void
  ) {
    self.shotId = shotId
    self.mode = mode
    self.filmProfileId = filmProfileId
    self.filmProfileName = filmProfileName
    self.albumName = albumName
    self.format = format
    self.fileExtension = fileExtension
    self.isProRaw = isProRaw
    self.isFilmRawBacked = isFilmRawBacked
    self.zoomFactor = zoomFactor
    self.aspectRatio = aspectRatio
    self.filmRecipe = filmRecipe
    self.iso = iso
    self.exposureDurationSeconds = exposureDurationSeconds
    self.onExposureDone = onExposureDone
    self.onCaptured = onCaptured
    super.init()
  }

  private func notifyExposureDoneOnce() {
    guard !didNotifyExposureDone else { return }
    didNotifyExposureDone = true
    onExposureDone?()
  }

  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didCapturePhotoFor resolvedSettings: AVCaptureResolvedPhotoSettings
  ) {
    // Sensor readout is complete — immediately restore smooth 30fps viewfinder preview.
    notifyExposureDoneOnce()
  }

  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishProcessingPhoto photo: AVCapturePhoto,
    error: Error?
  ) {
    if let error = error {
      captureError = error
      return
    }

    guard let data = photo.fileDataRepresentation() else {
      captureError = NSError(
        domain: "CameraNative.Capture",
        code: 500,
        userInfo: [NSLocalizedDescriptionKey: "Photo fileDataRepresentation() returned nil."]
      )
      return
    }

    capturedData = data
    let dims = photo.resolvedSettings.photoDimensions
    photoWidth = Int(dims.width)
    photoHeight = Int(dims.height)

    // Capture CGImage reference quickly; resize/encode off the AVFoundation callback queue.
    previewCGImage = photo.previewCGImageRepresentation() ?? photo.cgImageRepresentation()
    previewExifOrientation = photo.metadata[kCGImagePropertyOrientation as String] as? UInt32

    // Read actual hardware ISO and shutter from the captured photo EXIF so flash-overridden
    // exposures (where iOS flash AE overrides custom ISO/shutter) report real sensor values.
    if let exif = photo.metadata[kCGImagePropertyExifDictionary as String] as? [String: Any] {
      if let isoRatings = exif[kCGImagePropertyExifISOSpeedRatings as String] as? [NSNumber],
         let firstIso = isoRatings.first?.doubleValue,
         firstIso.isFinite, firstIso > 0 {
        actualIso = firstIso
      }
      if let expTime = exif[kCGImagePropertyExifExposureTime as String] as? NSNumber {
        let sec = expTime.doubleValue
        if sec.isFinite, sec > 0 {
          actualExposureDurationSeconds = sec
        }
      }
    }
  }

  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishCaptureFor resolvedSettings: AVCaptureResolvedPhotoSettings,
    error: Error?
  ) {
    notifyExposureDoneOnce()
    if let finalError = error ?? captureError {
      onCaptured(.failure(finalError))
      return
    }

    guard let data = capturedData else {
      onCaptured(.failure(NSError(
        domain: "CameraNative.Capture",
        code: 500,
        userInfo: [NSLocalizedDescriptionKey: "No photo data was captured."]
      )))
      return
    }

    let job = DevelopJob(
      bytes: data,
      shotId: shotId,
      mode: mode,
      filmProfileId: filmProfileId,
      filmProfileName: filmProfileName,
      formatName: format,
      fileExtension: fileExtension,
      isProRaw: isProRaw,
      isFilmRawBacked: isFilmRawBacked,
      zoomFactor: zoomFactor,
      aspectRatio: aspectRatio,
      filmRecipe: filmRecipe,
      iso: actualIso ?? iso,
      exposureDurationSeconds: actualExposureDurationSeconds ?? exposureDurationSeconds,
      albumName: albumName,
      width: photoWidth,
      height: photoHeight,
      previewCGImage: previewCGImage,
      exifOrientation: previewExifOrientation
    )

    // Persist bytes + recipe metadata to disk spool BEFORE releasing the shutter (Phase 1)
    // so an app kill or background expiration during development never loses the shot.
    CameraSessionController.writeSpool(job: job)
    onCaptured(.success(job))
  }

  /// Develops and saves a single `DevelopJob` synchronously on the serial `processingQueue`.
  /// Reused for both live captures and disk-spool crash/background recovery.
  static func develop(job: DevelopJob) -> Result<[String: Any], Error> {
    var finalData = job.bytes
    var finalFormat = job.formatName
    var finalExtension = job.fileExtension
    var finalWidth = job.width
    var finalHeight = job.height
    var finalPreviewCGImage = job.previewCGImage
    var previewAlreadyOriented = false
    var developMs: Int?
    let developPath: String = job.isFilmRawBacked ? "raw" : "heic"
    var developFailed = false

    let targetVisualWOverH = Self.portraitWidthOverHeight(for: job.aspectRatio)

    // Branching order is critical:
    // 1. isFilmRawBacked: FILM mode backed by in-memory Bayer RAW bytes -> develop via
    //    CIRAWFilter + zoom/aspect crop + Metal FilmRenderer -> clean HEIC/JPEG (never DNG
    //    on success; safety net falls back to saving untouched DNG if development fails).
    // 2. mode == "raw" (job.formatName == "dng"): untouched pure Bayer DNG + non-destructive crop.
    // 3. Fallback HEIC/JPEG (lenses without Bayer RAW): ImageIO crop + FilmRenderer via CGImage.
    if job.isFilmRawBacked {
      let developStart = CACurrentMediaTime()
      let targetType: CFString =
        job.formatName == "heic"
          ? UTType.heic.identifier as CFString
          : UTType.jpeg.identifier as CFString
      if let developed = Self.developRawFilmData(
        data: job.bytes,
        zoomFactor: job.zoomFactor,
        portraitWOverH: targetVisualWOverH,
        filmRecipe: job.filmRecipe,
        filmProfileId: job.filmProfileId,
        filmProfileName: job.filmProfileName,
        iso: job.iso,
        exposureDurationSeconds: job.exposureDurationSeconds,
        fallbackExifOrientation: job.exifOrientation,
        utType: targetType
      ) {
        finalData = developed.data
        finalWidth = developed.width
        finalHeight = developed.height
        finalPreviewCGImage = developed.cgImage
      } else {
        // Safety net: never write raw DNG bytes with a .heic/.jpg extension.
        // Preserve the user's photo by saving the untouched original DNG cleanly.
        finalData = job.bytes
        finalFormat = "dng"
        finalExtension = "dng"
        developFailed = true
      }
      developMs = Int(round((CACurrentMediaTime() - developStart) * 1000.0))
    } else if job.formatName == "dng" {
      if let visualRatio = targetVisualWOverH {
        if let patched = Self.patchDngDefaultCrop(data: job.bytes, portraitWOverH: visualRatio) {
          finalData = patched.data
          finalWidth = patched.width
          finalHeight = patched.height
        }
        if let srcPreview = job.previewCGImage,
           let croppedPreview = Self.cropCGImageToAspect(srcPreview, portraitWOverH: visualRatio) {
          finalPreviewCGImage = croppedPreview
        }
      }
    } else if targetVisualWOverH != nil || job.filmRecipe != nil || job.filmProfileName != nil {
      let developStart = CACurrentMediaTime()
      let targetType: CFString =
        job.formatName == "heic"
          ? UTType.heic.identifier as CFString
          : UTType.jpeg.identifier as CFString
      if let processed = Self.processFilmData(
        data: job.bytes,
        portraitWOverH: targetVisualWOverH,
        filmRecipe: job.filmRecipe,
        filmProfileName: job.filmProfileName,
        utType: targetType
      ) {
        finalData = processed.data
        finalWidth = processed.width
        finalHeight = processed.height
        finalPreviewCGImage = processed.cgImage
      }
      developMs = Int(round((CACurrentMediaTime() - developStart) * 1000.0))
    }

    // Spool recovery or safety-net fallback may lack an in-memory previewCGImage:
    // synthesize a lightweight thumbnail directly from the encoded image bytes.
    if finalPreviewCGImage == nil {
      if let generated = Self.thumbnailCGImage(from: finalData)
        ?? Self.thumbnailCGImage(from: job.bytes) {
        finalPreviewCGImage = generated
        previewAlreadyOriented = true
      }
    }

    let thumbUri: String? = finalPreviewCGImage.flatMap {
      PhotoLibrarySaver.writeThumbnail(
        cgImage: $0,
        exifOrientation: previewAlreadyOriented ? nil : job.exifOrientation
      )
    }

    let semaphore = DispatchSemaphore(value: 0)
    var saveResult: Result<String, Error> = .failure(NSError(
      domain: "CameraNative.PhotoLibrary",
      code: 500,
      userInfo: [NSLocalizedDescriptionKey: "PhotoLibrarySaver did not invoke completion."]
    ))

    PhotoLibrarySaver.savePhotoData(
      finalData,
      fileExtension: finalExtension,
      albumName: job.albumName
    ) { result in
      saveResult = result
      semaphore.signal()
    }
    semaphore.wait()

    switch saveResult {
    case .success(let assetId):
      // Build property-list-safe dictionary (never insert NSNull so UserDefaults persists cleanly).
      var payload: [String: Any] = [
        "shotId": job.shotId,
        "mode": job.mode,
        "assetId": assetId,
        "format": finalFormat,
        "isProRaw": job.isProRaw,
        "width": finalWidth,
        "height": finalHeight,
        "iso": job.iso,
        "exposureDurationSeconds": job.exposureDurationSeconds,
        "developPath": developPath
      ]
      if let filmId = job.filmProfileId {
        payload["filmProfileId"] = filmId
      }
      if let thumb = thumbUri {
        payload["thumbnailUri"] = thumb
      }
      if let ms = developMs {
        payload["developMs"] = ms
      }
      if developFailed {
        payload["developFailed"] = true
      }
      return .success(payload)
    case .failure(let saveError):
      return .failure(saveError)
    }
  }

  private static func thumbnailCGImage(from data: Data) -> CGImage? {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil) else {
      return nil
    }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceThumbnailMaxPixelSize: 320,
      kCGImageSourceCreateThumbnailWithTransform: true
    ]
    return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
  }

  /// Returns visual `width / height` in portrait orientation (matching the viewfinder),
  /// or `nil` for native 4:3 full sensor (645).
  private static func portraitWidthOverHeight(for aspectRatio: String) -> Double? {
    switch aspectRatio {
    case "3:2":
      return 2.0 / 3.0
    case "4:3":
      return nil
    case "4:5":
      return 4.0 / 5.0
    case "1:1":
      return 1.0
    case "16:9":
      return 9.0 / 16.0
    case "65:24":
      return 65.0 / 24.0
    default:
      return 2.0 / 3.0
    }
  }

  /// Computes centered crop rect for `(width, height)` matching visual `portraitWOverH`.
  /// In portrait capture, iOS raw buffers are landscape (4032x3024) with 90° CW EXIF
  /// orientation, so `visualWidth / visualHeight == bufferHeight / bufferWidth`.
  private static func centeredCropRect(
    width w: Int,
    height h: Int,
    portraitWOverH: Double,
    evenAlign: Bool = false
  ) -> CGRect {
    guard w > 0, h > 0 else { return .zero }

    let align: (Int) -> Int = { value in
      evenAlign ? (value & ~1) : value
    }

    if w >= h {
      // Landscape pixel buffer rotated 90° CW into portrait: desired bufH / bufW = portraitWOverH
      let currentBufHOverW = Double(h) / Double(w)
      if portraitWOverH <= currentBufHOverW {
        // Narrower portrait (3:2, 16:9): keep full bufW (visual height), crop bufH (visual width)
        let targetH = max(2, align(Int(round(Double(w) * portraitWOverH))))
        let yOffset = align(max(0, (h - targetH) / 2))
        return CGRect(x: 0, y: yOffset, width: w, height: min(h - yOffset, targetH))
      } else {
        // Wider portrait / square / horizontal XPAN (4:5, 1:1, 65:24): keep full bufH, crop bufW
        let targetW = max(2, align(Int(round(Double(h) / portraitWOverH))))
        let xOffset = align(max(0, (w - targetW) / 2))
        return CGRect(x: xOffset, y: 0, width: min(w - xOffset, targetW), height: h)
      }
    } else {
      // Upright portrait pixel buffer: desired bufW / bufH = portraitWOverH
      let currentWOverH = Double(w) / Double(h)
      if portraitWOverH <= currentWOverH {
        let targetW = max(2, align(Int(round(Double(h) * portraitWOverH))))
        let xOffset = align(max(0, (w - targetW) / 2))
        return CGRect(x: xOffset, y: 0, width: min(w - xOffset, targetW), height: h)
      } else {
        let targetH = max(2, align(Int(round(Double(w) / portraitWOverH))))
        let yOffset = align(max(0, (h - targetH) / 2))
        return CGRect(x: 0, y: yOffset, width: w, height: min(h - yOffset, targetH))
      }
    }
  }

  /// Center-crops a CGImage cleanly to the selected aspect ratio.
  private static func cropCGImageToAspect(_ image: CGImage, portraitWOverH: Double) -> CGImage? {
    let rect = centeredCropRect(
      width: image.width,
      height: image.height,
      portraitWOverH: portraitWOverH
    )
    guard rect.width > 0, rect.height > 0 else { return nil }
    return image.cropping(to: rect)
  }

  /// Develops in-memory Bayer RAW bytes via `CIRAWFilter` (bypassing Apple computational
  /// processing), applies proportional digital zoom & aspect-ratio crops directly on the
  /// linear `CIImage`, runs `FilmRenderer` on the Metal GPU without an 8-bit intermediate,
  /// and encodes a clean HEIC/JPEG preserving non-DNG EXIF/TIFF/GPS/Orientation metadata.
  private static func developRawFilmData(
    data: Data,
    zoomFactor: Double,
    portraitWOverH: Double?,
    filmRecipe: FilmRecipe?,
    filmProfileId: String?,
    filmProfileName: String?,
    iso: Double,
    exposureDurationSeconds: Double,
    fallbackExifOrientation: UInt32?,
    utType: CFString
  ) -> (data: Data, width: Int, height: Int, cgImage: CGImage)? {
    guard let rawFilter = CIRAWFilter(
      imageData: data,
      identifierHint: UTType.rawImage.identifier
    ) else {
      return nil
    }

    // Native sensor buffer orientation so centeredCropRect & EXIF orientation stay aligned.
    // Use boostAmount = 0.60 (calibrated against real v0.9.2 captureToneStats where 0.85
    // pushed bright torch-lit shots to p99 0.96-0.99 / 0.6-1.0% >= 1.0) so linear 12-bit
    // Bayer RAW lands in display-ready tonal range (~p50 0.60-0.66, p99 0.89-0.93, <0.5% >= 1.0)
    // while keeping local tone mapping, shadow lift, and sharpening disabled.
    rawFilter.orientation = .up
    rawFilter.boostAmount = 0.60
    if let preLutEv = filmRecipe?.preLutExposure, abs(preLutEv) > 0.001 {
      rawFilter.exposure = Float(min(max(preLutEv, -2.0), 2.0))
    }
    rawFilter.boostShadowAmount = 0.0
    if rawFilter.isLocalToneMapSupported {
      rawFilter.localToneMapAmount = 0.0
    }
    if rawFilter.isSharpnessSupported {
      rawFilter.sharpnessAmount = 0.0
    }
    if rawFilter.isLuminanceNoiseReductionSupported {
      rawFilter.luminanceNoiseReductionAmount = 0.15
    }
    if rawFilter.isColorNoiseReductionSupported {
      rawFilter.colorNoiseReductionAmount = 0.50
    }

    guard var workingCIImage = rawFilter.outputImage else {
      return nil
    }

    if workingCIImage.extent.origin != .zero {
      workingCIImage = workingCIImage.transformed(
        by: CGAffineTransform(
          translationX: -workingCIImage.extent.origin.x,
          y: -workingCIImage.extent.origin.y
        )
      )
    }

    // Proportional digital zoom crop (even pixel dimensions)
    if zoomFactor > 1.001 {
      let ext = workingCIImage.extent
      let cropW = max(2, Int(floor(ext.width / CGFloat(zoomFactor))) & ~1)
      let cropH = max(2, Int(floor(ext.height / CGFloat(zoomFactor))) & ~1)
      let originX = max(0, Int(floor((ext.width - CGFloat(cropW)) / 2.0)) & ~1)
      let originY = max(0, Int(floor((ext.height - CGFloat(cropH)) / 2.0)) & ~1)
      let zoomRect = CGRect(
        x: CGFloat(originX),
        y: CGFloat(originY),
        width: CGFloat(cropW),
        height: CGFloat(cropH)
      )
      workingCIImage = workingCIImage
        .cropped(to: zoomRect)
        .transformed(by: CGAffineTransform(translationX: -zoomRect.origin.x, y: -zoomRect.origin.y))
    }

    // Selected artistic aspect-ratio crop
    if let visualRatio = portraitWOverH {
      let ext = workingCIImage.extent
      let aspectRect = centeredCropRect(
        width: Int(round(ext.width)),
        height: Int(round(ext.height)),
        portraitWOverH: visualRatio,
        evenAlign: true
      )
      if aspectRect.width > 0 && aspectRect.height > 0 {
        workingCIImage = workingCIImage
          .cropped(to: aspectRect)
          .transformed(
            by: CGAffineTransform(translationX: -aspectRect.origin.x, y: -aspectRect.origin.y)
          )
      }
    }

    #if DEBUG
    let preLutStats = CaptureToneDiagnostics.measurePreLutLuminance(ciImage: workingCIImage)
    #endif

    let renderedCGImage: CGImage?
    if let recipe = filmRecipe {
      renderedCGImage = FilmRenderer.shared.apply(recipe, to: workingCIImage, isRawBacked: true)
    } else {
      renderedCGImage = FilmRenderer.shared.renderToCGImage(workingCIImage)
    }
    guard let finalCGImage = renderedCGImage else {
      return nil
    }

    #if DEBUG
    let postLutStats = CaptureToneDiagnostics.measurePostLutLuminance(cgImage: finalCGImage)
    CaptureToneDiagnostics.record(
      filmId: filmProfileId,
      filmName: filmProfileName,
      boostAmount: rawFilter.boostAmount,
      iso: iso,
      exposureDurationSeconds: exposureDurationSeconds,
      preLut: preLutStats,
      postLut: postLutStats
    )
    #endif

    // Build clean HEIC/JPEG metadata from the RAW source (EXIF, TIFF without DNG keys, GPS, Orientation)
    var cleanProperties: [CFString: Any] = [
      kCGImagePropertyPixelWidth: finalCGImage.width,
      kCGImagePropertyPixelHeight: finalCGImage.height,
      kCGImageDestinationLossyCompressionQuality: 0.94
    ]

    if let source = CGImageSourceCreateWithData(data as CFData, nil),
       let srcProps = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] {
      if let exif = srcProps[kCGImagePropertyExifDictionary] {
        cleanProperties[kCGImagePropertyExifDictionary] = exif
      }
      if let tiff = srcProps[kCGImagePropertyTIFFDictionary] as? [String: Any] {
        let filteredTiff = tiff.filter { key, _ in
          !key.localizedCaseInsensitiveContains("DNG")
        }
        if !filteredTiff.isEmpty {
          cleanProperties[kCGImagePropertyTIFFDictionary] = filteredTiff
        }
      }
      if let gps = srcProps[kCGImagePropertyGPSDictionary] {
        cleanProperties[kCGImagePropertyGPSDictionary] = gps
      }
      if let iptc = srcProps[kCGImagePropertyIPTCDictionary] {
        cleanProperties[kCGImagePropertyIPTCDictionary] = iptc
      }
      if let orientation = srcProps[kCGImagePropertyOrientation] {
        cleanProperties[kCGImagePropertyOrientation] = orientation
      } else if let fallback = fallbackExifOrientation {
        cleanProperties[kCGImagePropertyOrientation] = fallback
      }
    } else if let fallback = fallbackExifOrientation {
      cleanProperties[kCGImagePropertyOrientation] = fallback
    }

    Self.applyObturaMetadata(to: &cleanProperties, filmProfileName: filmProfileName)

    let mutableData = NSMutableData()
    guard let destination = CGImageDestinationCreateWithData(mutableData, utType, 1, nil) else {
      return nil
    }
    CGImageDestinationAddImage(destination, finalCGImage, cleanProperties as CFDictionary)
    guard CGImageDestinationFinalize(destination) else {
      return nil
    }

    return (mutableData as Data, finalCGImage.width, finalCGImage.height, finalCGImage)
  }

  /// Center-crops (optional) and develops (optional `FilmRecipe`) encoded HEIC/JPEG data
  /// on the Metal GPU while preserving full EXIF metadata, color space, and orientation.
  private static func processFilmData(
    data: Data,
    portraitWOverH: Double?,
    filmRecipe: FilmRecipe?,
    filmProfileName: String?,
    utType: CFString
  ) -> (data: Data, width: Int, height: Int, cgImage: CGImage)? {
    guard
      let source = CGImageSourceCreateWithData(data as CFData, nil),
      let decoded = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else {
      return nil
    }

    var workingImage = decoded
    if let ratio = portraitWOverH,
       let cropped = cropCGImageToAspect(workingImage, portraitWOverH: ratio) {
      workingImage = cropped
    }

    if let recipe = filmRecipe {
      var inputCI = CIImage(cgImage: workingImage)
      if abs(recipe.preLutExposure) > 0.001,
         let expFilter = CIFilter(name: "CIExposureAdjust") {
        expFilter.setValue(inputCI, forKey: kCIInputImageKey)
        expFilter.setValue(min(max(recipe.preLutExposure, -2.0), 2.0), forKey: kCIInputEVKey)
        if let adjusted = expFilter.outputImage {
          inputCI = adjusted.cropped(to: inputCI.extent)
        }
      }
      if let graded = FilmRenderer.shared.apply(
        recipe,
        to: inputCI,
        isRawBacked: false,
        outputColorSpace: workingImage.colorSpace
      ) {
        workingImage = graded
      }
    }

    var properties =
      (CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]) ?? [:]
    properties[kCGImagePropertyPixelWidth] = workingImage.width
    properties[kCGImagePropertyPixelHeight] = workingImage.height
    properties[kCGImageDestinationLossyCompressionQuality] = 0.94

    Self.applyObturaMetadata(to: &properties, filmProfileName: filmProfileName)

    let mutableData = NSMutableData()
    guard
      let destination = CGImageDestinationCreateWithData(mutableData, utType, 1, nil)
    else {
      return nil
    }
    CGImageDestinationAddImage(destination, workingImage, properties as CFDictionary)
    guard CGImageDestinationFinalize(destination) else {
      return nil
    }

    return (mutableData as Data, workingImage.width, workingImage.height, workingImage)
  }

  /// Embeds Obtura software & film stock attribution into standard TIFF, EXIF, and IPTC
  /// metadata so the film stock appears natively in iOS Photos ("i" info sheet & search),
  /// macOS Preview, Lightroom, and EXIF inspectors.
  private static func applyObturaMetadata(
    to properties: inout [CFString: Any],
    filmProfileName: String?
  ) {
    let trimmedFilm = filmProfileName?.trimmingCharacters(in: .whitespacesAndNewlines)
    let validFilmName: String? = (trimmedFilm?.isEmpty == false) ? trimmedFilm : nil

    var tiff = (properties[kCGImagePropertyTIFFDictionary] as? [String: Any]) ?? [:]
    tiff[kCGImagePropertyTIFFSoftware as String] = "Obtura"
    if let filmName = validFilmName {
      tiff[kCGImagePropertyTIFFImageDescription as String] = "Obtura · \(filmName)"
    }
    properties[kCGImagePropertyTIFFDictionary] = tiff

    guard let filmName = validFilmName else {
      return
    }

    var exif = (properties[kCGImagePropertyExifDictionary] as? [String: Any]) ?? [:]
    exif[kCGImagePropertyExifUserComment as String] = "Obtura Film: \(filmName)"
    properties[kCGImagePropertyExifDictionary] = exif

    var iptc = (properties[kCGImagePropertyIPTCDictionary] as? [String: Any]) ?? [:]
    iptc[kCGImagePropertyIPTCCaptionAbstract as String] = "Obtura · \(filmName)"
    var keywords = (iptc[kCGImagePropertyIPTCKeywords as String] as? [String]) ?? []
    for tag in ["Obtura", filmName] where !keywords.contains(tag) {
      keywords.append(tag)
    }
    iptc[kCGImagePropertyIPTCKeywords as String] = keywords
    properties[kCGImagePropertyIPTCDictionary] = iptc
  }

  /// Non-destructively patches existing DNG TIFF `DefaultCropOrigin` (50719) and
  /// `DefaultCropSize` (50720) tags in-place with even-pixel Bayer alignment.
  /// Never shifts offsets or alters a single raw Bayer sensor pixel.
  private static func patchDngDefaultCrop(
    data: Data,
    portraitWOverH: Double
  ) -> (data: Data, width: Int, height: Int)? {
    var bytes = [UInt8](data)
    guard bytes.count >= 8 else { return nil }

    let isLittleEndian: Bool
    if bytes[0] == 0x49 && bytes[1] == 0x49 {
      isLittleEndian = true
    } else if bytes[0] == 0x4D && bytes[1] == 0x4D {
      isLittleEndian = false
    } else {
      return nil
    }

    func readU16(_ off: Int) -> UInt16? {
      guard off >= 0, off + 2 <= bytes.count else { return nil }
      let b0 = UInt16(bytes[off])
      let b1 = UInt16(bytes[off + 1])
      return isLittleEndian ? (b0 | (b1 << 8)) : ((b0 << 8) | b1)
    }

    func readU32(_ off: Int) -> UInt32? {
      guard off >= 0, off + 4 <= bytes.count else { return nil }
      let b0 = UInt32(bytes[off])
      let b1 = UInt32(bytes[off + 1])
      let b2 = UInt32(bytes[off + 2])
      let b3 = UInt32(bytes[off + 3])
      return isLittleEndian
        ? (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24))
        : ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3)
    }

    func writeU16(_ val: UInt16, at off: Int) {
      guard off >= 0, off + 2 <= bytes.count else { return }
      if isLittleEndian {
        bytes[off] = UInt8(val & 0xFF)
        bytes[off + 1] = UInt8((val >> 8) & 0xFF)
      } else {
        bytes[off] = UInt8((val >> 8) & 0xFF)
        bytes[off + 1] = UInt8(val & 0xFF)
      }
    }

    func writeU32(_ val: UInt32, at off: Int) {
      guard off >= 0, off + 4 <= bytes.count else { return }
      if isLittleEndian {
        bytes[off] = UInt8(val & 0xFF)
        bytes[off + 1] = UInt8((val >> 8) & 0xFF)
        bytes[off + 2] = UInt8((val >> 16) & 0xFF)
        bytes[off + 3] = UInt8((val >> 24) & 0xFF)
      } else {
        bytes[off] = UInt8((val >> 24) & 0xFF)
        bytes[off + 1] = UInt8((val >> 16) & 0xFF)
        bytes[off + 2] = UInt8((val >> 8) & 0xFF)
        bytes[off + 3] = UInt8(val & 0xFF)
      }
    }

    guard readU16(2) == 42, let ifd0Offset = readU32(4) else { return nil }

    struct PairEntry {
      let type: UInt16
      let valueFieldOffset: Int
      let dataOffset: Int
    }

    func readPair(_ entry: PairEntry) -> (Int, Int)? {
      switch entry.type {
      case 3: // SHORT (inline 4 bytes)
        guard let a = readU16(entry.valueFieldOffset),
              let b = readU16(entry.valueFieldOffset + 2) else { return nil }
        return (Int(a), Int(b))
      case 4: // LONG (8 bytes at dataOffset)
        guard let a = readU32(entry.dataOffset),
              let b = readU32(entry.dataOffset + 4) else { return nil }
        return (Int(a), Int(b))
      case 5: // RATIONAL (16 bytes at dataOffset: num1, den1, num2, den2)
        guard let n1 = readU32(entry.dataOffset),
              let d1 = readU32(entry.dataOffset + 4), d1 > 0,
              let n2 = readU32(entry.dataOffset + 8),
              let d2 = readU32(entry.dataOffset + 12), d2 > 0 else { return nil }
        return (Int(n1 / d1), Int(n2 / d2))
      default:
        return nil
      }
    }

    func writePair(_ a: Int, _ b: Int, to entry: PairEntry) {
      let ua = UInt32(max(0, a))
      let ub = UInt32(max(0, b))
      switch entry.type {
      case 3: // SHORT
        writeU16(UInt16(min(ua, UInt32(UInt16.max))), at: entry.valueFieldOffset)
        writeU16(UInt16(min(ub, UInt32(UInt16.max))), at: entry.valueFieldOffset + 2)
      case 4: // LONG
        writeU32(ua, at: entry.dataOffset)
        writeU32(ub, at: entry.dataOffset + 4)
      case 5: // RATIONAL
        writeU32(ua, at: entry.dataOffset)
        writeU32(1, at: entry.dataOffset + 4)
        writeU32(ub, at: entry.dataOffset + 8)
        writeU32(1, at: entry.dataOffset + 12)
      default:
        break
      }
    }

    var ifdQueue: [Int] = [Int(ifd0Offset)]
    var visited = Set<Int>()
    var patchedDims: (Int, Int)?

    while !ifdQueue.isEmpty {
      let ifdOff = ifdQueue.removeFirst()
      guard !visited.contains(ifdOff), let entryCount = readU16(ifdOff) else { continue }
      visited.insert(ifdOff)

      var originEntry: PairEntry?
      var sizeEntry: PairEntry?

      for idx in 0..<Int(entryCount) {
        let entryOff = ifdOff + 2 + idx * 12
        guard
          let tag = readU16(entryOff),
          let type = readU16(entryOff + 2),
          let count = readU32(entryOff + 4),
          let valOrOff = readU32(entryOff + 8)
        else {
          continue
        }

        // SubIFDs tag (0x014A = 330)
        if tag == 330 && count > 0 {
          if count == 1 {
            ifdQueue.append(Int(valOrOff))
          } else {
            for s in 0..<Int(count) {
              if let subOff = readU32(Int(valOrOff) + s * 4) {
                ifdQueue.append(Int(subOff))
              }
            }
          }
        } else if tag == 50719 && count == 2 {
          originEntry = PairEntry(
            type: type,
            valueFieldOffset: entryOff + 8,
            dataOffset: Int(valOrOff)
          )
        } else if tag == 50720 && count == 2 {
          sizeEntry = PairEntry(
            type: type,
            valueFieldOffset: entryOff + 8,
            dataOffset: Int(valOrOff)
          )
        }
      }

      if let origin = originEntry,
         let size = sizeEntry,
         let (origX, origY) = readPair(origin),
         let (origW, origH) = readPair(size),
         origW > 100, origH > 100 {
        let subRect = centeredCropRect(
          width: origW,
          height: origH,
          portraitWOverH: portraitWOverH,
          evenAlign: true
        )
        let newOriginX = origX + Int(subRect.origin.x)
        let newOriginY = origY + Int(subRect.origin.y)
        let newW = Int(subRect.width)
        let newH = Int(subRect.height)
        if newW > 0 && newH > 0 {
          writePair(newOriginX, newOriginY, to: origin)
          writePair(newW, newH, to: size)
          patchedDims = (newW, newH)
        }
      }
    }

    guard let dims = patchedDims else { return nil }
    return (Data(bytes), dims.0, dims.1)
  }
}
