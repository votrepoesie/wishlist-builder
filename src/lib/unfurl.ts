import "server-only"
import { lookup } from "node:dns/promises"
import { isIP } from "node:net"

export type Unfurled = {
  title?: string
  image?: string
  price?: string
  /** The store refused our request (bot wall etc.); title, if any, is a guess from the URL. */
  blocked?: true
}

const MAX_BYTES = 4_000_000
const TIMEOUT_MS = 8000
const MAX_REDIRECTS = 4

const BROWSER_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
}

// ---------- fetching (SSRF-guarded) ----------

function isPrivateIp(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number)
    return (
      a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224
    )
  }
  const v6 = ip.toLowerCase()
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7))
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80")
}

async function assertPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("bad protocol")
  if (url.username || url.password) throw new Error("credentials in url")
  const host = url.hostname.replace(/^\[|\]$/g, "")
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error("private address")
}

export async function safeFetch(input: URL, accept: string, signal: AbortSignal) {
  let url = input
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    await assertPublicUrl(url)
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: { ...BROWSER_HEADERS, accept },
    })
    const location = res.headers.get("location")
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url)
      continue
    }
    if (!res.ok || !res.body) throw new Error(`status ${res.status}`)

    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      size += value.byteLength
    }
    reader.cancel().catch(() => {})
    return {
      bytes: Buffer.concat(chunks),
      finalUrl: url,
      contentType: res.headers.get("content-type") ?? "",
    }
  }
  throw new Error("too many redirects")
}

// ---------- helpers ----------

function decodeEntities(s: string) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim()
}

function metaContent(html: string, keys: string[]) {
  for (const key of keys) {
    const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]*>`, "i")
    const tag = html.match(re)?.[0]
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1]
    if (content) return decodeEntities(content)
  }
}

const CURRENCY_SYMBOLS: Record<string, string> = { "$": "USD", "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR" }

function formatPrice(amount: unknown, currency?: unknown) {
  if (amount === undefined || amount === null || amount === "") return
  const n = typeof amount === "number" ? amount : Number(String(amount).replace(/[^0-9.]/g, ""))
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return
  const code = typeof currency === "string" && /^[A-Z]{3}$/.test(currency) ? currency : "USD"
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    }).format(n)
  } catch {
    return
  }
}

/** "$1,299.00" / "£45" → normalized display string */
function parseDisplayPrice(text: string) {
  const m = text.match(/([$€£¥₹])\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/)
  if (!m) return
  return formatPrice(m[2].replace(/,/g, ""), CURRENCY_SYMBOLS[m[1]])
}

// ---------- price sources, most to least reliable ----------

type Json = Record<string, unknown>
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v])
const isType = (node: Json, t: string) => asArray(node["@type"]).includes(t)

function collectNodes(node: unknown, out: Json[] = []): Json[] {
  if (!node || typeof node !== "object") return out
  if (Array.isArray(node)) {
    node.forEach((n) => collectNodes(n, out))
    return out
  }
  const obj = node as Json
  out.push(obj)
  collectNodes(obj["@graph"], out)
  return out
}

function priceFromOffers(offers: unknown): string | undefined {
  for (const raw of asArray(offers)) {
    const offer = raw as Json
    if (!offer || typeof offer !== "object") continue
    const spec = asArray(offer.priceSpecification)[0] as Json | undefined
    const amount = offer.price ?? offer.lowPrice ?? spec?.price
    const currency = offer.priceCurrency ?? spec?.priceCurrency
    const formatted = formatPrice(amount, currency)
    if (formatted) return formatted
    const nested = priceFromOffers(offer.offers)
    if (nested) return nested
  }
}

function fromJsonLd(html: string): Unfurled {
  const scripts = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
  for (const [, body] of scripts) {
    let parsed: unknown
    try {
      parsed = JSON.parse(body.trim())
    } catch {
      continue
    }
    const product = collectNodes(parsed).find((n) => isType(n, "Product") || isType(n, "ProductGroup"))
    if (!product) continue

    let price = priceFromOffers(product.offers)
    if (!price) {
      for (const variant of asArray(product.hasVariant)) {
        price = priceFromOffers((variant as Json)?.offers)
        if (price) break
      }
    }

    const image = asArray(product.image)[0] ?? asArray((asArray(product.hasVariant)[0] as Json)?.image)[0]
    const imageUrl = typeof image === "string" ? image : (image as Json | undefined)?.url

    return {
      title: typeof product.name === "string" ? decodeEntities(product.name) : undefined,
      image: typeof imageUrl === "string" ? imageUrl : undefined,
      price,
    }
  }
  return {}
}

function fromMeta(html: string) {
  const amount = metaContent(html, ["product:price:amount", "og:price:amount", "price"])
  const currency = metaContent(html, ["product:price:currency", "og:price:currency", "priceCurrency"])
  if (amount) return formatPrice(amount, currency)
  // microdata on a non-meta element, e.g. <span itemprop="price" content="19.99">
  const micro = html.match(/itemprop=["']price["'][^>]*content=["']([^"']+)["']|content=["']([^"']+)["'][^>]*itemprop=["']price["']/i)
  if (micro) return formatPrice(micro[1] ?? micro[2], currency)
}

function fromEmbeddedJson(html: string) {
  // Known store patterns (Amazon renders the buy-box price in .a-offscreen).
  const amazon = html.match(/id=["']corePrice[\s\S]{0,2000}?class=["']a-offscreen["']>([^<]+)</)
  if (amazon) {
    const p = parseDisplayPrice(amazon[1])
    if (p) return p
  }
  const currency = html.match(/"(?:priceCurrency|currency|currencyCode)"\s*:\s*"([A-Z]{3})"/)?.[1]
  for (const key of ["currentPrice", "salePrice", "priceAmount", "finalPrice", "price"]) {
    const re = new RegExp(`"${key}"\\s*:\\s*"?(\\d+(?:\\.\\d{1,2})?)"?\\s*[,}]`, "g")
    const counts = new Map<string, number>()
    for (const m of html.matchAll(re)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1)
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    const p = best && formatPrice(best, currency)
    if (p) return p
  }
  const display = html.match(/"(?:displayPrice|formattedPrice|priceString)"\s*:\s*"([^"]{1,30})"/)
  if (display) return parseDisplayPrice(display[1])
}

function fromVisibleText(html: string) {
  const m = html.match(
    /class=["'][^"']*\bprice\b[^"']*["'][^>]*>(?:\s*<[^>]+>)*\s*([$€£¥₹]\s?\d[\d,]*(?:\.\d{1,2})?)/i
  )
  return m ? parseDisplayPrice(m[1]) : undefined
}

/** Shopify exposes every product as JSON at /products/<handle>.js (price in cents). */
async function fromShopify(pageUrl: URL, html: string, signal: AbortSignal) {
  if (!/cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(html)) return
  const handle = pageUrl.pathname.match(/\/products\/([^/?#]+)/)?.[1]
  if (!handle) return
  try {
    const { bytes } = await safeFetch(new URL(`/products/${handle}.js`, pageUrl), "application/json", signal)
    const data = JSON.parse(bytes.toString("utf8")) as { price?: number; title?: string }
    const currency = html.match(/Shopify\.currency\s*=\s*\{"active":"([A-Z]{3})"/)?.[1]
    return typeof data.price === "number" ? formatPrice(data.price / 100, currency) : undefined
  } catch {
    return
  }
}

/** Product photo when the page has no og:image (e.g. Amazon). */
function fromImageMarkup(html: string) {
  // Amazon main image: hi-res URL, else the largest of its responsive set.
  const landing = html.match(/<img[^>]+id=["'](?:landingImage|imgBlkFront|ebooksImgBlkFront)["'][^>]*>/i)?.[0]
  if (landing) {
    const hires = landing.match(/data-old-hires=["'](https?:[^"']+)["']/i)?.[1]
    if (hires) return hires
    const dynamic = landing.match(/data-a-dynamic-image=["']([^"']+)["']/i)?.[1]
    if (dynamic) {
      try {
        const sizes = JSON.parse(decodeEntities(dynamic)) as Record<string, [number, number]>
        const best = Object.entries(sizes).sort((a, b) => b[1][0] - a[1][0])[0]?.[0]
        if (best) return best
      } catch {}
    }
    const src = landing.match(/\ssrc=["'](https?:[^"']+)["']/i)?.[1]
    if (src) return src
  }
  const imageSrc = html.match(/<link[^>]+rel=["']image_src["'][^>]*href=["']([^"']+)["']/i)?.[1]
  if (imageSrc) return decodeEntities(imageSrc)
  const micro = html.match(/itemprop=["']image["'][^>]*(?:content|src)=["']([^"']+)["']/i)?.[1]
  if (micro) return decodeEntities(micro)
}

function cleanTitle(raw: string, url: URL) {
  const brand = url.hostname.replace(/^www\./, "").split(".")[0].toLowerCase()
  let t = raw.replace(/^amazon\.[a-z.]+\s*:\s*/i, "")
  // Drop a trailing " - Walmart.com" / " | Nike" style store suffix.
  const parts = t.split(/\s+[|\-–—]\s+/)
  if (parts.length > 1 && parts.at(-1)!.toLowerCase().replace(/[^a-z0-9]/g, "").includes(brand)) {
    t = parts.slice(0, -1).join(" - ")
  }
  // Marketplace titles are keyword soup; keep the part before the first comma.
  if (t.length > 80) {
    const cut = t.slice(20).search(/,\s|\s[-|–]\s/)
    if (cut > 0) t = t.slice(0, 20 + cut)
  }
  return t.trim()
}

/**
 * Best-guess name from the URL slug, for stores that block server fetches
 * (e.g. Cloudflare bot challenges): /product/polartec-thermal-pro-1%2F2-zip/135462.html
 * → "Polartec Thermal Pro 1/2 Zip".
 */
export function titleFromUrl(input: string): string | undefined {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    return
  }
  const words = (seg: string) => {
    let s = seg
    try {
      s = decodeURIComponent(seg)
    } catch {}
    return s
      .replace(/\.(html?|php|aspx?)$/i, "")
      .replace(/[-_+]+/g, " ")
      .replace(/\s+/g, " ")
      // Trailing SKU-ish code, e.g. "... shoes 6n3vKB".
      .replace(/\s(?=\S*\d)(?=\S*[a-z])\S{5,}$/i, "")
      .trim()
  }
  const best = url.pathname
    .split("/")
    .map(words)
    // Needs real words: skip ids, locales and short route names like "product".
    .filter((w) => w.includes(" ") && (w.match(/[a-z]/gi)?.length ?? 0) >= 6)
    .sort((a, b) => b.length - a.length)[0]
  if (!best) return
  return best
    .split(" ")
    .map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ")
    .slice(0, 200)
}

const BLOCK_PAGE_TITLES = /^(just a moment|attention required|access denied|robot or human|are you a robot|pardon our interruption)/i

// ---------- main ----------

export async function unfurl(input: string): Promise<Unfurled> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let fetched: Awaited<ReturnType<typeof safeFetch>>
  try {
    fetched = await safeFetch(new URL(input), BROWSER_HEADERS.accept, signal)
  } catch {
    // Blocked or unreachable: the URL itself is all we have.
    return { title: titleFromUrl(input), blocked: true }
  }
  const { bytes, finalUrl, contentType } = fetched
  if (!contentType.includes("html")) throw new Error("not html")
  const html = bytes.toString("utf8")
  const pageTitle = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? ""
  if (BLOCK_PAGE_TITLES.test(decodeEntities(pageTitle))) return { title: titleFromUrl(input), blocked: true }

  const ld = fromJsonLd(html)

  const title =
    ld.title ??
    metaContent(html, ["og:title", "twitter:title"]) ??
    (decodeEntities(pageTitle) || titleFromUrl(input))
  const image =
    ld.image ??
    metaContent(html, ["og:image:secure_url", "og:image", "twitter:image"]) ??
    fromImageMarkup(html)
  const price =
    ld.price ??
    fromMeta(html) ??
    (await fromShopify(finalUrl, html, signal)) ??
    fromEmbeddedJson(html) ??
    fromVisibleText(html)

  let absImage: string | undefined
  if (image) {
    try {
      const u = new URL(image, finalUrl)
      if (u.protocol === "https:" || u.protocol === "http:") absImage = u.toString()
    } catch {}
  }

  return {
    title: title ? cleanTitle(title, finalUrl).slice(0, 200) : undefined,
    image: absImage,
    price: price?.slice(0, 40),
  }
}
