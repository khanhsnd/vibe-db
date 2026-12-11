cask 'vibe-db' do
  version '1.10.0'
  sha256 '49b4f4a3a5ee470347e7972771c5f5b5697878ec6f0bef31a789edd8e3086514'

  url "https://github.com/khanhsnd/vibe-db/releases/download/v#{version}/vibe-db-#{version}-macos-universal.zip"
  name 'Vibe DB'
  desc 'Database desktop client'
  homepage 'https://github.com/khanhsnd/vibe-db'

  app 'vibe-db.app'
end
