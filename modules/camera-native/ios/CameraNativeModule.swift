import CoreGraphics
import ExpoModulesCore
import Foundation

struct FilmRecipeRecord: Record {
  init() {}

  @Field
  var lutId: String = ""

  @Field
  var lutIntensity: Double = 1.0

  @Field
  var grainAmount: Double = 0.0

  @Field
  var grainSize: Double = 0.35

  @Field
  var grainMonochrome: Bool = false

  @Field
  var grainLuminanceWeighted: Bool = true

  @Field
  var grainChroma: Double = 0.0

  @Field
  var halationAmount: Double = 0.0

  @Field
  var halationThreshold: Double = 0.82

  @Field
  var halationRadius: Double = 0.35

  @Field
  var halationWarmth: Double = 0.5

  @Field
  var bloomAmount: Double = 0.0

  @Field
  var bloomThreshold: Double = 0.82

  @Field
  var bloomRadius: Double = 0.35

  @Field
  var preLutExposure: Double = 0.0

  @Field
  var exposure: Double = 0.0

  @Field
  var contrast: Double = 1.0

  @Field
  var saturation: Double = 1.0

  @Field
  var temperatureShift: Double = 0.0

  @Field
  var fade: Double = 0.0

  @Field
  var vignette: Double = 0.0

  func toFilmRecipe() -> FilmRecipe {
    return FilmRecipe(
      lutId: lutId,
      lutIntensity: lutIntensity,
      grainAmount: grainAmount,
      grainSize: grainSize,
      grainMonochrome: grainMonochrome,
      grainLuminanceWeighted: grainLuminanceWeighted,
      grainChroma: grainChroma,
      halationAmount: halationAmount,
      halationThreshold: halationThreshold,
      halationRadius: halationRadius,
      halationWarmth: halationWarmth,
      bloomAmount: bloomAmount,
      bloomThreshold: bloomThreshold,
      bloomRadius: bloomRadius,
      preLutExposure: preLutExposure,
      exposure: exposure,
      contrast: contrast,
      saturation: saturation,
      temperatureShift: temperatureShift,
      fade: fade,
      vignette: vignette
    )
  }
}

struct CaptureOptionsRecord: Record {
  init() {}

  @Field
  var mode: String = "film"

  @Field
  var flashMode: String = "off"

  @Field
  var albumName: String = "Obtura"

  @Field
  var aspectRatio: String = "3:2"

  @Field
  var filmProfileId: String? = nil

  @Field
  var filmProfileName: String? = nil

  @Field
  var filmRecipe: FilmRecipeRecord? = nil
}

/// Expo Module entry point exposing camera permissions, session lifecycle,
/// lens selection, manual controls, photo/RAW capture, gallery asset helpers,
/// and live telemetry.
public final class CameraNativeModule: Module {
  private let moduleToken = UUID()

  public func definition() -> ModuleDefinition {
    Name("CameraNative")

    Events("onCameraState", "onCameraError", "onDevelopComplete", "onDevelopFailed")

    OnCreate {
      CameraSessionController.shared.attachModule(
        token: self.moduleToken,
        onTelemetry: { [weak self] state in
          self?.sendEvent("onCameraState", state)
        },
        onError: { [weak self] code, message in
          self?.sendEvent("onCameraError", [
            "code": code,
            "message": message
          ])
        },
        onDevelop: { [weak self] eventName, payload in
          self?.sendEvent(eventName, payload)
        }
      )
    }

    OnDestroy {
      CameraSessionController.shared.detachModule(token: self.moduleToken)
    }

    OnAppEntersBackground {
      CameraSessionController.shared.handleEnterBackground()
    }

    OnAppEntersForeground {
      CameraSessionController.shared.handleEnterForeground()
    }

    // MARK: - Permissions

    AsyncFunction("getPermissionsAsync") { (promise: Promise) in
      promise.resolve(CameraSessionController.shared.getPermissions())
    }

    AsyncFunction("requestPermissionsAsync") { (promise: Promise) in
      CameraSessionController.shared.requestPermissions { status in
        promise.resolve(status)
      }
    }

    // MARK: - Session & Lenses

    AsyncFunction("startSessionAsync") { (lensId: String?, promise: Promise) in
      CameraSessionController.shared.startSession(lensId: lensId) { result in
        switch result {
        case .success(let capabilities):
          promise.resolve(capabilities)
        case .failure(let error):
          promise.reject("CAMERA_SESSION_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("stopSessionAsync") { (promise: Promise) in
      CameraSessionController.shared.stopSession {
        promise.resolve()
      }
    }

    AsyncFunction("getLensesAsync") { (promise: Promise) in
      CameraSessionController.shared.getLenses { lenses in
        promise.resolve(lenses)
      }
    }

    AsyncFunction("selectLensAsync") { (lensId: String, promise: Promise) in
      CameraSessionController.shared.selectLens(lensId: lensId) { result in
        switch result {
        case .success(let capabilities):
          promise.resolve(capabilities)
        case .failure(let error):
          promise.reject("CAMERA_LENS_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("getCapabilitiesAsync") { (promise: Promise) in
      CameraSessionController.shared.getCapabilities { result in
        switch result {
        case .success(let capabilities):
          promise.resolve(capabilities)
        case .failure(let error):
          promise.reject("CAMERA_CAPABILITIES_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setZoomFactorAsync") { (zoomFactor: Double, promise: Promise) in
      CameraSessionController.shared.setZoomFactor(zoomFactor) { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_ZOOM_ERROR", error.localizedDescription)
        }
      }
    }

    // MARK: - Mode & Manual Controls

    AsyncFunction("setCaptureModeAsync") { (mode: String, promise: Promise) in
      CameraSessionController.shared.setCaptureMode(mode) { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_MODE_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setFocusManualAsync") { (lensPosition: Double, promise: Promise) in
      CameraSessionController.shared.setFocusManual(lensPosition: lensPosition) { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_FOCUS_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setFocusAutoAsync") { (promise: Promise) in
      CameraSessionController.shared.setFocusAuto { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_FOCUS_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("focusAtPointAsync") { (x: Double, y: Double, promise: Promise) in
      CameraSessionController.shared.focusAtPoint(x: x, y: y) { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_FOCUS_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setExposureManualAsync") { (iso: Double, durationSeconds: Double, promise: Promise) in
      CameraSessionController.shared.setExposureManual(iso: iso, durationSeconds: durationSeconds) { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_EXPOSURE_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setExposureAutoAsync") { (promise: Promise) in
      CameraSessionController.shared.setExposureAuto { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_EXPOSURE_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setExposureAutoWithLockedIsoAsync") { (iso: Double, promise: Promise) in
      CameraSessionController.shared.setExposureAutoWithLockedIso(iso: iso) { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_EXPOSURE_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setWhiteBalanceKelvinAsync") { (kelvin: Double, promise: Promise) in
      CameraSessionController.shared.setWhiteBalanceKelvin(kelvin) { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_WB_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setWhiteBalanceAutoAsync") { (promise: Promise) in
      CameraSessionController.shared.setWhiteBalanceAuto { result in
        switch result {
        case .success:
          promise.resolve()
        case .failure(let error):
          promise.reject("CAMERA_WB_ERROR", error.localizedDescription)
        }
      }
    }

    // MARK: - Capture & Gallery Assets

    AsyncFunction("capturePhotoAsync") { (options: CaptureOptionsRecord, promise: Promise) in
      CameraSessionController.shared.capturePhoto(
        mode: options.mode,
        flashMode: options.flashMode,
        albumName: options.albumName,
        aspectRatio: options.aspectRatio,
        filmProfileId: options.mode == "film" ? options.filmProfileId : nil,
        filmProfileName: options.mode == "film" ? options.filmProfileName : nil,
        filmRecipe: options.mode == "film" ? options.filmRecipe?.toFilmRecipe() : nil
      ) { result in
        switch result {
        case .success(let payload):
          promise.resolve(payload)
        case .failure(let error):
          let nsError = error as NSError
          if nsError.code == 429 || nsError.localizedDescription == "DEVELOP_QUEUE_FULL" {
            promise.reject("DEVELOP_QUEUE_FULL", "Still developing — wait a moment")
          } else {
            promise.reject("CAMERA_CAPTURE_ERROR", error.localizedDescription)
          }
        }
      }
    }

    AsyncFunction("getDevelopStatusAsync") { (promise: Promise) in
      CameraSessionController.shared.getDevelopStatus { status in
        promise.resolve(status)
      }
    }

    AsyncFunction("ackDevelopResultsAsync") { (shotIds: [String], promise: Promise) in
      CameraSessionController.shared.ackDevelopResults(shotIds: shotIds)
      promise.resolve()
    }

    AsyncFunction("getLatestThumbnailAsync") { (albumName: String, promise: Promise) in
      PhotoLibrarySaver.fetchLatestThumbnail(albumName: albumName) { uri in
        if let uri = uri {
          promise.resolve(uri)
        } else {
          promise.resolve()
        }
      }
    }

    AsyncFunction("getAssetPreviewAsync") { (assetId: String, maxDimension: Double, promise: Promise) in
      PhotoLibrarySaver.fetchAssetPreview(
        assetId: assetId,
        maxDimension: CGFloat(maxDimension)
      ) { uri in
        if let uri = uri {
          promise.resolve(uri)
        } else {
          promise.resolve()
        }
      }
    }

    AsyncFunction("exportAssetForShareAsync") { (assetId: String, promise: Promise) in
      PhotoLibrarySaver.exportAssetForShare(assetId: assetId) { result in
        switch result {
        case .success(let uri):
          promise.resolve(uri)
        case .failure(let error):
          promise.reject("CAMERA_EXPORT_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("shareAssetsAsync") { (assetIds: [String], fallbackUris: [String], promise: Promise) in
      PhotoLibrarySaver.shareAssets(assetIds: assetIds, fallbackUris: fallbackUris) { result in
        switch result {
        case .success(let sharedCount):
          promise.resolve(sharedCount)
        case .failure(let error):
          promise.reject("CAMERA_SHARE_ERROR", error.localizedDescription)
        }
      }
    }

    AsyncFunction("deleteAssetsAsync") { (assetIds: [String], promise: Promise) in
      PhotoLibrarySaver.deleteAssets(assetIds: assetIds) { result in
        switch result {
        case .success(let deletedCount):
          promise.resolve(deletedCount)
        case .failure(let error):
          promise.reject("CAMERA_DELETE_ERROR", error.localizedDescription)
        }
      }
    }

    // MARK: - Debug Film Self-Test

    AsyncFunction("runFilmSelfTestAsync") { (recipes: [FilmRecipeRecord], fullRes: Bool?, promise: Promise) in
      let measureFullRes = fullRes ?? false
      let parsedRecipes = recipes.map { $0.toFilmRecipe() }
      DispatchQueue.global(qos: .userInitiated).async {
        var results: [[String: Any]] = []
        results.reserveCapacity(parsedRecipes.count)
        for recipe in parsedRecipes {
          autoreleasepool {
            results.append(FilmSelfTest.run(recipe: recipe, fullRes: measureFullRes))
          }
        }
        promise.resolve(results)
      }
    }

    AsyncFunction("getCaptureToneStatsAsync") { (promise: Promise) in
      #if DEBUG
      promise.resolve(CaptureToneDiagnostics.recentEntries())
      #else
      promise.resolve([[String: Any]]())
      #endif
    }

    // MARK: - Native Preview View

    View(CameraPreviewView.self) {
      // Preview attaches directly to CameraSessionController.shared.session.
    }
  }
}
