import "server-only"
import sharp from "sharp"
import { safeFetch } from "./unfurl"

/** '#rrggbb' when the photo sits on a flat color, 'photo' when its edges are busy. */
export type ImageBg = string

const TOLERANCE = 18 // max per-channel difference to count as "same color"
// Share of edge pixels that must match for a flat background. Product shots
// often touch the frame (≈0.6–1.0); real photos score far lower (≈0.1).
const SOLID_SHARE = 0.5

const toHex = (n: number) => n.toString(16).padStart(2, "0")

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

export async function analyzeImageBg(url: string): Promise<ImageBg | null> {
  try {
    const { bytes, contentType } = await safeFetch(
      new URL(url),
      "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
      AbortSignal.timeout(5000)
    )
    if (!contentType.startsWith("image/")) return null

    const { data, info } = await sharp(bytes, { limitInputPixels: 50_000_000 })
      .ensureAlpha()
      .resize(48, 48, { fit: "inside" })
      .raw()
      .toBuffer({ resolveWithObject: true })

    const { width: w, height: h } = info
    const at = (x: number, y: number) => {
      const o = (y * w + x) * 4
      return [data[o], data[o + 1], data[o + 2], data[o + 3]]
    }
    const edge: number[][] = []
    for (let x = 0; x < w; x++) edge.push(at(x, 0), at(x, h - 1))
    for (let y = 1; y < h - 1; y++) edge.push(at(0, y), at(w - 1, y))

    const opaque = edge.filter((p) => p[3] >= 200)
    // Transparent cut-outs look fine on the default tile.
    if (opaque.length < edge.length / 2) return null

    const bg = [0, 1, 2].map((c) => median(opaque.map((p) => p[c])))
    const matching = opaque.filter((p) => [0, 1, 2].every((c) => Math.abs(p[c] - bg[c]) <= TOLERANCE))

    if (matching.length / opaque.length < SOLID_SHARE) return "photo"
    return `#${bg.map(toHex).join("")}`
  } catch {
    return null
  }
}
