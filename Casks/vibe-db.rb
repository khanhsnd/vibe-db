cask 'vibe-db' do
  version '1.8.1'
  sha256 'c9762bd94070c18510fc4d579ebc1b3b1a0f0d1ebaf65a28e57d052ce26fb2d7'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
