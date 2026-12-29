cask 'vibe-db' do
  version '1.14.0'
  sha256 '672416d02b42faf6d92a2f212a0050bfaa7e60c1d1dfec0aaef54a16f87363f4'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
