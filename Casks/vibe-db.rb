cask 'vibe-db' do
  version '1.13.2'
  sha256 '816e72dba93d90f5365668c5218a84edd58de2ef97e16b98a0f102a62e4d872f'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
