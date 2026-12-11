cask 'vibe-db' do
  version '1.7.0'
  sha256 '0ac834f4f232b287ab16dd01019943033b714f631e8131f94aa7b412991a92f6'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
