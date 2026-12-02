import Foundation
import ImageIO
import Photos
import UIKit

/// Handles saving captured photos (HEIC/JPEG and untouched DNG) to the Photos
/// library in a dedicated album, high-res gallery previews, original-file share
/// exports, and synchronized deletion via PhotoKit.
final class PhotoLibrarySaver {
  private static let ioQueue = DispatchQueue(
    label: "com.miguelbarreto.obtura.photo.io",
    qos: .userInitiated
  )

  static func photoPermissionStatusString() -> String {
    switch PHPhotoLibrary.authorizationStatus(for: .readWrite) {
    case .authorized:
      return "granted"
    case .limited:
      return "limited"
    case .denied, .restricted:
      return "denied"
    case .notDetermined:
      return "undetermined"
    @unknown default:
      return "denied"
    }
  }

  static func requestPhotoPermission(completion: @escaping (String) -> Void) {
    PHPhotoLibrary.requestAuthorization(for: .readWrite) { _ in
      completion(photoPermissionStatusString())
    }
  }

  /// Writes `data` to a temporary file on a background I/O queue and saves it
  /// via `PHAssetCreationRequest` so DNG files are preserved verbatim without
  /// conversion. Adds the created asset to `albumName` when permitted.
  static func savePhotoData(
    _ data: Data,
    fileExtension: String,
    albumName: String,
    completion: @escaping (Result<String, Error>) -> Void
  ) {
    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    guard status == .authorized || status == .limited else {
      completion(.failure(NSError(
        domain: "CameraNative.PhotoLibrary",
        code: 403,
        userInfo: [NSLocalizedDescriptionKey: "Photos library permission not granted."]
      )))
      return
    }

    ioQueue.async {
      let tempURL = FileManager.default.temporaryDirectory
        .appendingPathComponent("obtura-\(UUID().uuidString)")
        .appendingPathExtension(fileExtension)

      do {
        try data.write(to: tempURL, options: .atomic)
      } catch {
        completion(.failure(error))
        return
      }

      let existingAlbum = fetchAlbum(named: albumName)
      var createdAssetId: String?

      PHPhotoLibrary.shared().performChanges({
        let creationRequest = PHAssetCreationRequest.forAsset()
        let resourceOptions = PHAssetResourceCreationOptions()
        resourceOptions.shouldMoveFile = true
        creationRequest.addResource(with: .photo, fileURL: tempURL, options: resourceOptions)

        guard let placeholder = creationRequest.placeholderForCreatedAsset else {
          return
        }
        createdAssetId = placeholder.localIdentifier

        // In .limited mode, creating/modifying albums may not be allowed; skip album step if limited.
        if status == .authorized && !albumName.isEmpty {
          if let album = existingAlbum,
             let albumChangeRequest = PHAssetCollectionChangeRequest(for: album) {
            albumChangeRequest.addAssets([placeholder] as NSArray)
          } else {
            let newAlbumRequest = PHAssetCollectionChangeRequest.creationRequestForAssetCollection(withTitle: albumName)
            newAlbumRequest.addAssets([placeholder] as NSArray)
          }
        }
      }, completionHandler: { success, error in
        // Clean up temp file if PhotoKit did not move it.
        try? FileManager.default.removeItem(at: tempURL)

        if let error = error {
          completion(.failure(error))
          return
        }
        guard success, let assetId = createdAssetId else {
          completion(.failure(NSError(
            domain: "CameraNative.PhotoLibrary",
            code: 500,
            userInfo: [NSLocalizedDescriptionKey: "Failed to save photo asset to Photos library."]
          )))
          return
        }
        completion(.success(assetId))
      })
    }
  }

  /// Writes a small JPEG thumbnail into the app's caches directory and returns its `file://` URI.
  static func writeThumbnail(
    cgImage: CGImage,
    exifOrientation: UInt32?
  ) -> String? {
    let uiOrientation = uiImageOrientation(fromExif: exifOrientation)
    let image = UIImage(cgImage: cgImage, scale: 1.0, orientation: uiOrientation)
    return writeResizedImage(image, maxSide: 320, quality: 0.78, prefix: "obtura-thumb")
  }

  /// Renders a high-resolution preview JPEG (e.g. 1600px) from the original PHAsset
  /// for crisp fullscreen viewing in the in-app gallery, cached by asset id.
  static func fetchAssetPreview(
    assetId: String,
    maxDimension: CGFloat,
    completion: @escaping (String?) -> Void
  ) {
    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    guard status == .authorized || status == .limited else {
      completion(nil)
      return
    }

    let safeKey = sanitizedCacheKey(assetId)
    let clampedSide = max(400, min(maxDimension, 2400))
    if let cachesDir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first {
      let cachedURL = cachesDir.appendingPathComponent("obtura-hd-\(safeKey)-\(Int(clampedSide)).jpg")
      if FileManager.default.fileExists(atPath: cachedURL.path) {
        completion(cachedURL.absoluteString)
        return
      }
    }

    let fetch = PHAsset.fetchAssets(withLocalIdentifiers: [assetId], options: nil)
    guard let asset = fetch.firstObject else {
      completion(nil)
      return
    }

    let options = PHImageRequestOptions()
    options.deliveryMode = .highQualityFormat
    options.resizeMode = .fast
    options.isNetworkAccessAllowed = true
    options.isSynchronous = false

    let lock = NSLock()
    var completed = false

    PHImageManager.default().requestImage(
      for: asset,
      targetSize: CGSize(width: clampedSide, height: clampedSide),
      contentMode: .aspectFit,
      options: options
    ) { image, _ in
      lock.lock()
      let alreadyCompleted = completed
      completed = true
      lock.unlock()
      if alreadyCompleted { return }

      guard let image = image else {
        completion(nil)
        return
      }

      ioQueue.async {
        let uri = writePreviewToCache(
          image: image,
          safeKey: safeKey,
          sideTag: Int(clampedSide)
        )
        completion(uri)
      }
    }
  }

  /// Exports the original full-resolution asset file (HEIC/JPEG or untouched DNG)
  /// into a temporary file URL so the native iOS Share Sheet shares the real file.
  static func exportAssetForShare(
    assetId: String,
    completion: @escaping (Result<String, Error>) -> Void
  ) {
    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    guard status == .authorized || status == .limited else {
      completion(.failure(NSError(
        domain: "CameraNative.PhotoLibrary",
        code: 403,
        userInfo: [NSLocalizedDescriptionKey: "Photos library permission not granted."]
      )))
      return
    }

    let fetch = PHAsset.fetchAssets(withLocalIdentifiers: [assetId], options: nil)
    guard let asset = fetch.firstObject else {
      completion(.failure(NSError(
        domain: "CameraNative.PhotoLibrary",
        code: 404,
        userInfo: [NSLocalizedDescriptionKey: "Photo asset not found in Photos library."]
      )))
      return
    }

    let resources = PHAssetResource.assetResources(for: asset)
    guard let resource = resources.first(where: { $0.type == .alternatePhoto })
      ?? resources.first(where: { $0.type == .photo })
      ?? resources.first else {
      completion(.failure(NSError(
        domain: "CameraNative.PhotoLibrary",
        code: 404,
        userInfo: [NSLocalizedDescriptionKey: "No exportable resource found for photo asset."]
      )))
      return
    }

    let originalName = resource.originalFilename.isEmpty
      ? "obtura-\(UUID().uuidString).jpg"
      : resource.originalFilename
    let shareDir = FileManager.default.temporaryDirectory
      .appendingPathComponent("obtura-share-\(UUID().uuidString)", isDirectory: true)
    let destURL = shareDir.appendingPathComponent(originalName)

    ioQueue.async {
      do {
        try FileManager.default.createDirectory(at: shareDir, withIntermediateDirectories: true)
      } catch {
        completion(.failure(error))
        return
      }

      let options = PHAssetResourceRequestOptions()
      options.isNetworkAccessAllowed = true

      PHAssetResourceManager.default().writeData(
        for: resource,
        toFile: destURL,
        options: options
      ) { error in
        if let error = error {
          try? FileManager.default.removeItem(at: shareDir)
          completion(.failure(error))
          return
        }
        completion(.success(destURL.absoluteString))
      }
    }
  }

  /// Exports one or more original full-resolution assets (HEIC/JPEG/DNG) and presents
  /// a single native iOS `UIActivityViewController` sharing all selected files at once.
  static func shareAssets(
    assetIds: [String],
    fallbackUris: [String],
    completion: @escaping (Result<Int, Error>) -> Void
  ) {
    let count = max(assetIds.count, fallbackUris.count)
    guard count > 0 else {
      completion(.success(0))
      return
    }

    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    let canReadLibrary = (status == .authorized || status == .limited)

    ioQueue.async {
      let batchDir = FileManager.default.temporaryDirectory
        .appendingPathComponent("obtura-share-batch-\(UUID().uuidString)", isDirectory: true)
      do {
        try FileManager.default.createDirectory(at: batchDir, withIntermediateDirectories: true)
      } catch {
        completion(.failure(error))
        return
      }

      let group = DispatchGroup()
      let lock = NSLock()
      var resolvedURLs: [URL?] = Array(repeating: nil, count: count)
      var usedNames = Set<String>()

      func fallbackURL(at index: Int) -> URL? {
        guard index < fallbackUris.count else { return nil }
        let raw = fallbackUris[index].trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return nil }
        let url = raw.hasPrefix("file://") ? URL(string: raw) : URL(fileURLWithPath: raw)
        guard let fileURL = url, FileManager.default.fileExists(atPath: fileURL.path) else {
          return nil
        }
        return fileURL
      }

      for idx in 0..<count {
        let assetId = idx < assetIds.count ? assetIds[idx] : ""
        guard canReadLibrary, !assetId.isEmpty else {
          lock.lock()
          resolvedURLs[idx] = fallbackURL(at: idx)
          lock.unlock()
          continue
        }

        let fetch = PHAsset.fetchAssets(withLocalIdentifiers: [assetId], options: nil)
        guard let asset = fetch.firstObject else {
          lock.lock()
          resolvedURLs[idx] = fallbackURL(at: idx)
          lock.unlock()
          continue
        }

        let resources = PHAssetResource.assetResources(for: asset)
        guard let resource = resources.first(where: { $0.type == .alternatePhoto })
          ?? resources.first(where: { $0.type == .photo })
          ?? resources.first else {
          lock.lock()
          resolvedURLs[idx] = fallbackURL(at: idx)
          lock.unlock()
          continue
        }

        let baseName = resource.originalFilename.isEmpty
          ? "obtura-\(idx + 1)-\(UUID().uuidString).jpg"
          : resource.originalFilename

        lock.lock()
        let uniqueName: String
        if usedNames.contains(baseName) {
          uniqueName = "\(idx + 1)-\(baseName)"
        } else {
          uniqueName = baseName
        }
        usedNames.insert(uniqueName)
        lock.unlock()

        let destURL = batchDir.appendingPathComponent(uniqueName)
        let options = PHAssetResourceRequestOptions()
        options.isNetworkAccessAllowed = true

        group.enter()
        PHAssetResourceManager.default().writeData(
          for: resource,
          toFile: destURL,
          options: options
        ) { error in
          lock.lock()
          if error == nil {
            resolvedURLs[idx] = destURL
          } else {
            resolvedURLs[idx] = fallbackURL(at: idx)
          }
          lock.unlock()
          group.leave()
        }
      }

      group.notify(queue: .main) {
        let urls = resolvedURLs.compactMap { $0 }
        guard !urls.isEmpty else {
          try? FileManager.default.removeItem(at: batchDir)
          completion(.failure(NSError(
            domain: "CameraNative.PhotoLibrary",
            code: 404,
            userInfo: [NSLocalizedDescriptionKey: "No photos available to share."]
          )))
          return
        }

        guard let presenter = Self.topViewController() else {
          try? FileManager.default.removeItem(at: batchDir)
          completion(.failure(NSError(
            domain: "CameraNative.PhotoLibrary",
            code: 500,
            userInfo: [NSLocalizedDescriptionKey: "Could not find an active view controller to present Share Sheet."]
          )))
          return
        }

        let activityVC = UIActivityViewController(activityItems: urls, applicationActivities: nil)
        if let popover = activityVC.popoverPresentationController {
          popover.sourceView = presenter.view
          popover.sourceRect = CGRect(
            x: presenter.view.bounds.midX,
            y: presenter.view.bounds.maxY - 60,
            width: 1,
            height: 1
          )
        }
        activityVC.completionWithItemsHandler = { _, _, _, _ in
          ioQueue.async {
            try? FileManager.default.removeItem(at: batchDir)
          }
          completion(.success(urls.count))
        }
        presenter.present(activityVC, animated: true, completion: nil)
      }
    }
  }

  private static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let activeScene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
    let keyWindow = activeScene?.windows.first(where: { $0.isKeyWindow }) ?? activeScene?.windows.first
    var top = keyWindow?.rootViewController
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }

  /// Deletes the given assets from the iOS Photos library (iOS shows its native
  /// confirmation prompt when required).
  static func deleteAssets(
    assetIds: [String],
    completion: @escaping (Result<Int, Error>) -> Void
  ) {
    guard !assetIds.isEmpty else {
      completion(.success(0))
      return
    }

    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    guard status == .authorized || status == .limited else {
      completion(.success(0))
      return
    }

    let assets = PHAsset.fetchAssets(withLocalIdentifiers: assetIds, options: nil)
    let count = assets.count
    guard count > 0 else {
      completion(.success(0))
      return
    }

    PHPhotoLibrary.shared().performChanges({
      PHAssetChangeRequest.deleteAssets(assets)
    }, completionHandler: { success, error in
      if let error = error {
        completion(.failure(error))
        return
      }
      completion(.success(success ? count : 0))
    })
  }

  /// Loads a small thumbnail for the most recent asset in `albumName` (or the library).
  static func fetchLatestThumbnail(
    albumName: String,
    completion: @escaping (String?) -> Void
  ) {
    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    guard status == .authorized || status == .limited else {
      completion(nil)
      return
    }

    let fetchOptions = PHFetchOptions()
    fetchOptions.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
    fetchOptions.fetchLimit = 1

    let assets: PHFetchResult<PHAsset>
    if let album = fetchAlbum(named: albumName) {
      assets = PHAsset.fetchAssets(in: album, options: fetchOptions)
    } else {
      assets = PHAsset.fetchAssets(with: .image, options: fetchOptions)
    }

    guard let latestAsset = assets.firstObject else {
      completion(nil)
      return
    }

    let imageOptions = PHImageRequestOptions()
    imageOptions.deliveryMode = .highQualityFormat
    imageOptions.resizeMode = .fast
    imageOptions.isNetworkAccessAllowed = true
    imageOptions.isSynchronous = false

    let lock = NSLock()
    var completed = false

    PHImageManager.default().requestImage(
      for: latestAsset,
      targetSize: CGSize(width: 240, height: 240),
      contentMode: .aspectFill,
      options: imageOptions
    ) { image, _ in
      lock.lock()
      let alreadyCompleted = completed
      completed = true
      lock.unlock()
      if alreadyCompleted { return }

      guard let image = image else {
        completion(nil)
        return
      }
      ioQueue.async {
        completion(writeResizedImage(image, maxSide: 240, quality: 0.75, prefix: "obtura-thumb"))
      }
    }
  }

  // MARK: - Private helpers

  private static func fetchAlbum(named title: String) -> PHAssetCollection? {
    guard !title.isEmpty else { return nil }
    let options = PHFetchOptions()
    options.predicate = NSPredicate(format: "title = %@", title)
    return PHAssetCollection.fetchAssetCollections(
      with: .album,
      subtype: .any,
      options: options
    ).firstObject
  }

  private static func writeResizedImage(
    _ image: UIImage,
    maxSide: CGFloat,
    quality: CGFloat,
    prefix: String
  ) -> String? {
    let size = image.size
    guard size.width > 0, size.height > 0 else { return nil }

    let scale = min(1.0, maxSide / max(size.width, size.height))
    let targetSize = CGSize(
      width: max(1, floor(size.width * scale)),
      height: max(1, floor(size.height * scale))
    )

    let renderer = UIGraphicsImageRenderer(size: targetSize)
    let resized = renderer.image { _ in
      image.draw(in: CGRect(origin: .zero, size: targetSize))
    }

    guard let jpegData = resized.jpegData(compressionQuality: quality),
          let cachesDir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
      return nil
    }

    let fileURL = cachesDir.appendingPathComponent("\(prefix)-\(UUID().uuidString).jpg")
    do {
      try jpegData.write(to: fileURL, options: .atomic)
      return fileURL.absoluteString
    } catch {
      return nil
    }
  }

  private static func writePreviewToCache(
    image: UIImage,
    safeKey: String,
    sideTag: Int
  ) -> String? {
    guard let jpegData = image.jpegData(compressionQuality: 0.88),
          let cachesDir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
      return nil
    }

    let fileURL = cachesDir.appendingPathComponent("obtura-hd-\(safeKey)-\(sideTag).jpg")
    do {
      try jpegData.write(to: fileURL, options: .atomic)
      return fileURL.absoluteString
    } catch {
      return nil
    }
  }

  private static func sanitizedCacheKey(_ raw: String) -> String {
    let allowed = CharacterSet.alphanumerics
    return raw.unicodeScalars.map { allowed.contains($0) ? Character($0) : Character("_") }
      .reduce(into: "") { $0.append($1) }
  }

  private static func uiImageOrientation(fromExif exif: UInt32?) -> UIImage.Orientation {
    guard let raw = exif, let cgOrientation = CGImagePropertyOrientation(rawValue: raw) else {
      return .right
    }
    switch cgOrientation {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    }
  }
}
