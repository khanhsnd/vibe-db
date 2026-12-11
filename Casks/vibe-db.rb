cask 'vibe-db' do
  version '1.8.2'
  sha256 'e43e8cf79fbf24dbdf9bfbde078304c934c05b0ffe4c16765df3b8853a6be11a'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
