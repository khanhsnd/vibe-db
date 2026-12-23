cask 'vibe-db' do
  version '1.12.0'
  sha256 '0a53db301dc8c2dffc9674ccdeeec560b45f1506f27fb034e149565670d3f05c'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
