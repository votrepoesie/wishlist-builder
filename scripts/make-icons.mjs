// Generates the pixel-art gift favicon set from one 16x16 grid.
// Run: node scripts/make-icons.mjs
import { writeFileSync } from "node:fs"
import { deflateSync } from "node:zlib"

const GRID = [
  "................",
  "...KKK....KKK...",
  "..KYYYK..KYYYK..",
  "..KYOOYKKYOOYK..",
  "...KYOYYYYOYK...",
  ".KKKKKKYYKKKKKK.",
  ".KRRRRRYYRRRRRK.",
  ".KRWRRRYYRRRRRK.",
  ".KDDDDDOODDDDDK.",
  "..KRRRRYYRRRRK..",
  "..KRWRRYYRRRRK..",
  "..KRRRRYYRRRRK..",
  "..KRRRRYYRRRRK..",
  "..KDDDDOODDDDK..",
  "..KKKKKKKKKKKK..",
  "................",
]

const PALETTE = {
  K: "#4a2333", // outline
  R: "#e5484d", // wrapping paper
  D: "#b8323a", // paper shadow
  W: "#ff9a9e", // shine
  Y: "#ffd166", // ribbon
  O: "#e0a526", // ribbon shadow
}

GRID.forEach((row, i) => {
  if (row.length !== 16) throw new Error(`row ${i} is ${row.length} wide`)
})

// ---- SVG (horizontal runs merged, crisp edges) ----
let rects = ""
GRID.forEach((row, y) => {
  let x = 0
  while (x < 16) {
    const c = row[x]
    let w = 1
    while (x + w < 16 && row[x + w] === c) w++
    if (c !== ".") rects += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${PALETTE[c]}"/>`
    x += w
  }
})
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects}</svg>\n`

// ---- PNG encoder ----
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function hex(c) {
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
}
function png(size, scale, pad, background) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x - pad) / scale)
      const gy = Math.floor((y - pad) / scale)
      const c = gx >= 0 && gy >= 0 && gx < 16 && gy < 16 ? GRID[gy][gx] : "."
      const o = y * (size * 4 + 1) + 1 + x * 4
      if (c !== ".") raw.set([...hex(PALETTE[c]), 255], o)
      else if (background) raw.set([...hex(background), 255], o)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

// ---- ICO wrapping a 32x32 PNG ----
function ico(pngBuf, size) {
  const header = Buffer.alloc(6 + 16)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt8(size, 6)
  header.writeUInt8(size, 7)
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(pngBuf.length, 14)
  header.writeUInt32LE(22, 18)
  return Buffer.concat([header, pngBuf])
}

const out = new URL("../src/app/", import.meta.url)
writeFileSync(new URL("icon.svg", out), svg)
writeFileSync(new URL("favicon.ico", out), ico(png(32, 2, 0), 32))
// Apple touch icon: opaque cream background, 10px pixels, 10px padding.
writeFileSync(new URL("apple-icon.png", out), png(180, 10, 10, "#fff6e9"))
console.log("wrote icon.svg, favicon.ico, apple-icon.png")
