cask 'vibe-db' do
  version '1.14.1'
  sha256 'b31461390cbee39401f5981dbc2c89e351126d51555129915bb3cb7f54f22fa3'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
