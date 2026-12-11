cask 'vibe-db' do
  version '1.8.0'
  sha256 '7e351cd12ab58c7912f8b8922ff6317a5cea197c410d5c2fcb6bac4f67bc1cfd'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
