import AVFoundation
import ExpoModulesCore
import UIKit

/// Native camera preview view backed by `AVCaptureVideoPreviewLayer`.
/// Connects to the shared `CameraSessionController` session so the React
/// component stays completely declarative and lightweight.
final class CameraPreviewView: ExpoView {
  private let previewLayer = AVCaptureVideoPreviewLayer()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black

    previewLayer.videoGravity = .resizeAspectFill
    previewLayer.session = CameraSessionController.shared.session
    layer.addSublayer(previewLayer)

    CameraSessionController.shared.registerPreviewLayer(previewLayer)
  }

  deinit {
    CameraSessionController.shared.unregisterPreviewLayer(previewLayer)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    previewLayer.frame = bounds
    CATransaction.commit()
  }
}
