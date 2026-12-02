Pod::Spec.new do |s|
  s.name           = 'CameraNative'
  s.version        = '0.2.0'
  s.summary        = 'Local Swift camera module for Obtura (AVFoundation + CoreImage + Photos)'
  s.description    = 'Owns AVCaptureSession, manual exposure/focus/WB, pure Bayer RAW/DNG capture, post-capture CoreImage film emulation, and PHPhotoLibrary saving.'
  s.author         = 'Obtura'
  s.homepage       = 'https://github.com/Fjalarr/Obtura'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'AVFoundation', 'Photos', 'UIKit', 'CoreMedia', 'ImageIO', 'CoreImage', 'Metal'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = "**/*.{h,m,mm,swift}"
  s.resource_bundles = {
    'CameraNativeLUTs' => ['Resources/luts/*.cube']
  }
end
