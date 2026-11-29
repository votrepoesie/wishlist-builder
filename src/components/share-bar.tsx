"use client"

import { useSyncExternalStore } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Copy, Eye, Share2 } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"

const noop = () => () => {}

export function ShareBar({
  shareId,
  title,
  unconfirmedEmail,
}: {
  shareId: string
  title: string
  unconfirmedEmail?: string | null
}) {
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "")
  const canShare = useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false)
  const url = `${origin}/l/${shareId}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Link copied")
    } catch {
      toast.error("Couldn't copy. Long-press the link to copy it.")
    }
  }

  async function share() {
    try {
      await navigator.share({ title, text: "Here's my wishlist 🎁", url })
    } catch {
      // user cancelled
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="space-y-1">
        <h2 className="text-sm font-medium">Share with gifters</h2>
        <p className="text-sm text-muted-foreground">
          Anyone with this link can claim gifts. You won&apos;t see who claimed what.
        </p>
      </div>
      {unconfirmedEmail && (
        <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          To open this list on another device, tap the link we sent to{" "}
          <span className="font-medium text-foreground">{unconfirmedEmail}</span>.
        </p>
      )}
      <div className="truncate rounded-lg bg-muted px-3 py-2 font-mono text-xs select-all">
        {origin ? url : " "}
      </div>
      <div className="flex flex-wrap gap-2">
        {canShare ? (
          <Button onClick={share} className="flex-1 sm:flex-none">
            <Share2 /> Share
          </Button>
        ) : null}
        <Button variant={canShare ? "outline" : "default"} onClick={copy} className="flex-1 sm:flex-none">
          <Copy /> Copy link
        </Button>
        <Link
          href={`/l/${shareId}`}
          className={buttonVariants({ variant: "ghost", className: "flex-1 sm:flex-none" })}
        >
          <Eye /> Preview
        </Link>
      </div>
    </section>
  )
}
