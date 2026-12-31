cask 'vibe-db' do
  version '1.17.0'
  sha256 '0fe49579b47b5367dcdd88e7fc27eabbf00e3e18f43263281ac549adb4ac1a14'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
