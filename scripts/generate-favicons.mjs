#!/usr/bin/env node
/**
 * Generate the HAY2010 favicon and app icon assets from the supplied brand SVG:
 *
 *   npm run favicons:generate
 *   (node scripts/generate-favicons.mjs)
 *
 * Outputs (Next.js App Router root metadata file conventions):
 *   - app/icon.svg       — square-padded copy of public/brand/hay2010-logo.svg
 *   - app/favicon.ico    — multi-size ICO (16×16, 32×32, 48×48 PNG-in-ICO)
 *   - app/apple-icon.png — 180×180 solid white PNG with centered logo (144×144)
 *
 * Keeps the exact vector paths, title, and brand colours (#3E4D9C, #E97425,
 * #DE212E, #FFFFFF) from `public/brand/hay2010-logo.svg` untouched.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import sharp from "sharp"

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
)
const sourceSvgPath = path.join(
  projectRoot,
  "public",
  "brand",
  "hay2010-logo.svg"
)
const appDir = path.join(projectRoot, "app")
const iconSvgOut = path.join(appDir, "icon.svg")
const faviconIcoOut = path.join(appDir, "favicon.ico")
const appleIconOut = path.join(appDir, "apple-icon.png")

const ORIGINAL_ROOT_TAG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 72 468 355" width="468" height="355" role="img" aria-labelledby="t">'
// Vertically center the 355-tall artwork inside a 468×468 square:
// 72 - (468 - 355) / 2 = 15.5
const SQUARE_ROOT_TAG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 15.5 468 468" width="468" height="468">'

const ICO_SIZES = [16, 32, 48]
const APPLE_CANVAS_SIZE = 180
const APPLE_LOGO_SIZE = 144

/**
 * Pack PNG image buffers into a standard Windows ICO container (ICONDIR +
 * ICONDIRENTRY[] + raw PNG payloads).
 */
function buildIco(entries) {
  const headerSize = 6
  const dirEntrySize = 16
  let offset = headerSize + dirEntrySize * entries.length

  const header = Buffer.alloc(headerSize)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: 1 = icon
  header.writeUInt16LE(entries.length, 4) // count

  const directory = entries.map(({ size, data }) => {
    const entry = Buffer.alloc(dirEntrySize)
    entry.writeUInt8(size >= 256 ? 0 : size, 0) // width
    entry.writeUInt8(size >= 256 ? 0 : size, 1) // height
    entry.writeUInt8(0, 2) // colour palette count
    entry.writeUInt8(0, 3) // reserved
    entry.writeUInt16LE(1, 4) // colour planes
    entry.writeUInt16LE(32, 6) // bits per pixel
    entry.writeUInt32LE(data.length, 8) // payload size in bytes
    entry.writeUInt32LE(offset, 12) // offset from start of file
    offset += data.length
    return entry
  })

  return Buffer.concat([header, ...directory, ...entries.map((e) => e.data)])
}

async function main() {
  const sourceSvg = fs.readFileSync(sourceSvgPath, "utf8")
  if (!sourceSvg.includes(ORIGINAL_ROOT_TAG)) {
    throw new Error(
      `Unexpected root <svg> tag in ${path.relative(projectRoot, sourceSvgPath)}`
    )
  }

  const squareSvg = sourceSvg.replace(ORIGINAL_ROOT_TAG, SQUARE_ROOT_TAG)
  fs.writeFileSync(iconSvgOut, squareSvg, "utf8")

  const squareSvgBuffer = Buffer.from(squareSvg, "utf8")
  const icoEntries = []
  for (const size of ICO_SIZES) {
    const png = await sharp(squareSvgBuffer, { density: 384 })
      .resize(size, size, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer()
    icoEntries.push({ size, data: png })
  }

  const icoBuffer = buildIco(icoEntries)
  fs.writeFileSync(faviconIcoOut, icoBuffer)

  const appleLogoBuffer = await sharp(Buffer.from(sourceSvg, "utf8"), {
    density: 384,
  })
    .resize(APPLE_LOGO_SIZE, APPLE_LOGO_SIZE, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer()

  const appleIconBuffer = await sharp({
    create: {
      width: APPLE_CANVAS_SIZE,
      height: APPLE_CANVAS_SIZE,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{ input: appleLogoBuffer, gravity: "center" }])
    .png()
    .toBuffer()

  fs.writeFileSync(appleIconOut, appleIconBuffer)

  console.log(
    `wrote ${path.relative(projectRoot, iconSvgOut)} — ${Buffer.byteLength(squareSvg, "utf8")} bytes`
  )
  console.log(
    `wrote ${path.relative(projectRoot, faviconIcoOut)} — ${ICO_SIZES.join("/")}px, ${icoBuffer.length} bytes`
  )
  console.log(
    `wrote ${path.relative(projectRoot, appleIconOut)} — ${APPLE_CANVAS_SIZE}×${APPLE_CANVAS_SIZE}, ${appleIconBuffer.length} bytes`
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
