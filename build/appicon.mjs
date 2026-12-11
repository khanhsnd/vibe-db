// Draws build/appicon.png and build/windows/icon.ico from build/appicon.svg.
// Run from the repository root: node build/appicon.mjs   (needs Playwright's Chromium)
//
// The icon is drawn by a browser so every size comes from the vector, not from a shrunk bitmap.
// The 16 and 32 px entries of the .ico are drawn from the tile alone, without the margin around
// it, so the letters stay as large as those sizes allow.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const svg = readFileSync('build/appicon.svg', 'utf8')
const tileOnly = svg.replace('viewBox="0 0 1024 1024"', 'viewBox="64 64 896 896"')

const browser = await chromium.launch()
const page = await browser.newPage()

async function render(source, size) {
  await page.setViewportSize({ width: size, height: size })
  const sized = source.replace(/width="1024" height="1024"/, `width="${size}" height="${size}"`)
  await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`)
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
}

writeFileSync('build/appicon.png', await render(svg, 512))

const entries = []
for (const size of [16, 32, 48, 64, 128, 256]) {
  entries.push({ size, png: await render(size <= 32 ? tileOnly : svg, size) })
}
await browser.close()

// An .ico whose images are PNGs, which every Windows since Vista reads.
const header = Buffer.alloc(6 + 16 * entries.length)
header.writeUInt16LE(0, 0)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(entries.length, 4)
let offset = header.length
entries.forEach(({ size, png }, i) => {
  const at = 6 + 16 * i
  header.writeUInt8(size >= 256 ? 0 : size, at)
  header.writeUInt8(size >= 256 ? 0 : size, at + 1)
  header.writeUInt8(0, at + 2)
  header.writeUInt8(0, at + 3)
  header.writeUInt16LE(1, at + 4)
  header.writeUInt16LE(32, at + 6)
  header.writeUInt32LE(png.length, at + 8)
  header.writeUInt32LE(offset, at + 12)
  offset += png.length
})
writeFileSync('build/windows/icon.ico', Buffer.concat([header, ...entries.map((e) => e.png)]))
