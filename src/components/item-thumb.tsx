"use client"

import { useState } from "react"
import { Gift } from "lucide-react"
import { cn } from "@/lib/utils"
import { storeFromUrl } from "@/lib/store"

function StoreFallback({ url }: { url?: string | null }) {
  const store = storeFromUrl(url)
  const [iconFailed, setIconFailed] = useState(false)
  if (!store || iconFailed) return <Gift className="size-1/3 min-h-5 min-w-5" />
  return (
    <div className="@container flex size-full flex-col items-center justify-center gap-2">
      <div className="flex size-1/3 min-h-8 min-w-8 items-center justify-center rounded-[22%] bg-white p-[12%] shadow-xs ring-1 ring-black/5">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny proxied icon */}
        <img
          src={`/api/store-icon?domain=${encodeURIComponent(store.domain)}`}
          alt=""
          loading="lazy"
          className="size-full object-contain"
          onError={() => setIconFailed(true)}
        />
      </div>
      <span className="hidden max-w-[80%] truncate text-sm @[8rem]:block">{store.name}</span>
    </div>
  )
}

function isNearWhite(hex: string) {
  // Only true white blends cleanly; off-whites like #f7f7f7 get a matching tile instead.
  return [1, 3, 5].every((i) => parseInt(hex.slice(i, i + 2), 16) >= 252)
}

/**
 * Product photo in a square tile. `bg` (computed when the item is saved) makes
 * photos from different stores look consistent:
 * - white backdrop → blended into the neutral tile
 * - other flat backdrop → tile takes that exact color, so edges disappear
 * - "photo" (busy edges) → fills the tile
 * - unknown → contained on the neutral tile
 */
export function ItemThumb({
  src,
  bg = null,
  url,
  className,
}: {
  src: string | null
  bg?: string | null
  /** Product link; when there's no photo, the tile shows that store's logo and name. */
  url?: string | null
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const showImage = src && !failed
  const flat = bg?.startsWith("#") ? bg : null
  const white = flat !== null && isNearWhite(flat)

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground",
        flat && !white && "bg-(--thumb-bg)",
        white && "dark:bg-(--thumb-bg)",
        className
      )}
      style={flat ? ({ "--thumb-bg": flat } as React.CSSProperties) : undefined}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote hosts
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={cn(
            "size-full",
            bg === "photo" ? "object-cover" : "object-contain",
            flat && "p-[8%]",
            white && "mix-blend-multiply dark:mix-blend-normal"
          )}
          onError={() => setFailed(true)}
        />
      ) : (
        <StoreFallback key={url ?? ""} url={url} />
      )}
    </div>
  )
}
