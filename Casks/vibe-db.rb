cask 'vibe-db' do
  version '1.13.1'
  sha256 '37fe4ed5c9528a661c6e38f77277b9d0e1b46f4ad6aaa284d7bc8be7ac6f068c'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
