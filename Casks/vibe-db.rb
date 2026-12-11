cask 'vibe-db' do
  version '1.10.1'
  sha256 'a6561a7833e79289d8c9445dd843567c03b80c03efdedade600eefa87a7805b5'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
