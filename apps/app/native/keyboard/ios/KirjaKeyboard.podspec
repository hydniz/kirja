Pod::Spec.new do |s|
  s.name = 'KirjaKeyboard'
  s.version = '1.0.0'
  s.summary = 'Single keys of a hardware keyboard'
  s.author = 'Kirja'
  s.homepage = 'https://example.com'
  s.license = 'AGPL-3.0-only'
  s.source = { git: '' }
  s.platforms = { ios: '16.4' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'GameController'
  s.source_files = '*.swift'
end
