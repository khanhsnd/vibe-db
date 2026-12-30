cask 'vibe-db' do
  version '1.16.0'
  sha256 'da266b9f120f3b62fe089eec80cc872429891945e89ba6c09b9714be42d40de8'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
