cask 'vibe-db' do
  version '1.13.3'
  sha256 'd4d19bb6fed87ff4ca921239e896191540f2fdfc236519f7f8f9f46ce6a9d420'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
