import { type NextRequest } from "next/server"

// Hostnames only: letters, digits, dots, hyphens. Keeps this from being an open proxy.
const DOMAIN = /^(?=.{3,253}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/i
const DAY = 60 * 60 * 24

/**
 * Store logo for items without a product photo (e.g. stores whose pages block
 * server fetches). Proxied so viewers' browsers don't call Google directly.
 */
export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get("domain") ?? ""
  if (!DOMAIN.test(domain)) return new Response(null, { status: 400 })

  try {
    const res = await fetch(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
      { signal: AbortSignal.timeout(5000) }
    )
    // Google answers 404 (with a generic globe) when it has no icon; let the tile fall back.
    const type = res.headers.get("content-type") ?? ""
    if (!res.ok || !type.startsWith("image/")) {
      return new Response(null, { status: 404, headers: { "cache-control": `public, max-age=${DAY}` } })
    }
    return new Response(await res.arrayBuffer(), {
      headers: {
        "content-type": type,
        "cache-control": `public, max-age=${DAY * 7}, stale-while-revalidate=${DAY * 30}`,
      },
    })
  } catch {
    return new Response(null, { status: 502 })
  }
}
