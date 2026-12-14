cask 'vibe-db' do
  version '1.11.0'
  sha256 'dc7e93db1657e282bf0c7751168dc55e7c53d5ae287c6552ac00da434ad6529d'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
