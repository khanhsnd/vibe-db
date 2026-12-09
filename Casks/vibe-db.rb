cask 'vibe-db' do
  version '1.5.1'
  sha256 '45aa7573a6c84fd795eff94a846ad5f70a47212ee38093f9d367dd7363d06f19'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
