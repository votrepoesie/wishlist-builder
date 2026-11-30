const GENERIC_LABELS = new Set(["co", "com", "net", "org", "shop", "store"])

/** "https://www.aritzia.com/us/..." → { domain: "aritzia.com", name: "Aritzia" } */
export function storeFromUrl(url: string | null | undefined) {
  if (!url) return null
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
  const labels = host.split(".")
  if (labels.length < 2) return null
  // amazon.co.uk → "amazon"; us.shein.com → "shein"
  let i = labels.length - 2
  if (i > 0 && GENERIC_LABELS.has(labels[i])) i--
  const label = labels[i]
  return {
    domain: labels.slice(i).join("."),
    name: label.charAt(0).toUpperCase() + label.slice(1),
  }
}
