"use client"

import { useState } from "react"
import { Gift } from "lucide-react"
import { cn } from "@/lib/utils"

export function ItemThumb({ src, className }: { src: string | null; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground",
        className
      )}
    >
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote hosts
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Gift className="size-1/3 min-h-5 min-w-5" />
      )}
    </div>
  )
}
