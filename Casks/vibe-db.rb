cask 'vibe-db' do
  version '1.13.0'
  sha256 'fad0914e4e5d76197375236375b27ddba758fac83c00819e264927b7b2abf018'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
