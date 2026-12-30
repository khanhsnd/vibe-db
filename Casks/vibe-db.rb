cask 'vibe-db' do
  version '1.15.0'
  sha256 'd25eb7dc1d436c110a93edd3134e3c6b25e9ea5536219c6f726e8e305643c49a'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
