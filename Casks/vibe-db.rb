cask 'vibe-db' do
  version '1.10.2'
  sha256 'e32930e5daf3c910cf9b75c526fa8e995912656970aa76ae3c2dbc252cff6fe3'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
