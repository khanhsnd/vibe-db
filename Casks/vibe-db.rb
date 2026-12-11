cask 'vibe-db' do
  version '1.6.0'
  sha256 '372cd6a6ab56a35e0c53bbbe74ea4541552802781ed47ae4c29104f5898e46c1'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
