cask 'vibe-db' do
  version '1.9.0'
  sha256 'eae76648793e23526e69e7ff9df3b8b483b097d0dff8593e6bd041df659e9877'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
