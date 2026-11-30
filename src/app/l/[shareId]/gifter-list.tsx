"use client"

import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, ExternalLink, EyeOff, Gift, Loader2, PackageCheck, Undo2 } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ItemThumb } from "@/components/item-thumb"
import { PriorityBadge } from "@/components/priority-badge"
import { ResponsiveSheet } from "@/components/responsive-sheet"
import { getSavedName, saveName, useClaimTokens } from "@/lib/claim-store"
import { cn } from "@/lib/utils"
import { PRIORITY_RANK, type PublicItem, type PublicList } from "@/lib/types"
import { claimItem, releaseClaim, setPurchased } from "./actions"

type Filter = "all" | "available" | "mine"

type Optimistic =
  | { type: "claim"; itemId: string; claimId: string; name: string }
  | { type: "release"; itemId: string }
  | { type: "purchased"; itemId: string; purchased: boolean }

function reducer(items: PublicItem[], a: Optimistic): PublicItem[] {
  return items.map((it) => {
    if (it.id !== a.itemId) return it
    if (a.type === "claim") return { ...it, claim: { id: a.claimId, gifter_name: a.name, purchased: false } }
    if (a.type === "release") return { ...it, claim: null }
    return it.claim ? { ...it, claim: { ...it.claim, purchased: a.purchased } } : it
  })
}

export function GifterList({ shareId, list }: { shareId: string; list: PublicList }) {
  const router = useRouter()
  const { tokens, save, forget } = useClaimTokens()
  const [items, applyOptimistic] = useOptimistic(list.items, reducer)
  const [, startTransition] = useTransition()
  const [filter, setFilter] = useState<Filter>("all")
  const [claiming, setClaiming] = useState<PublicItem | null>(null)

  // Pick up other gifters' claims when coming back to the tab.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && router.refresh()
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [router])

  const isMine = (it: PublicItem) => !!it.claim && !!tokens[it.claim.id]

  const { available, taken, mineCount } = useMemo(() => {
    const visible = items.filter((it) => !it.archived || (it.claim && tokens[it.claim.id]))
    const avail = visible
      .filter((it) => !it.claim)
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    const claimed = visible
      .filter((it) => it.claim)
      .sort((a, b) => Number(!tokens[a.claim!.id]) - Number(!tokens[b.claim!.id]))
    return {
      available: avail,
      taken: claimed,
      mineCount: claimed.filter((it) => tokens[it.claim!.id]).length,
    }
  }, [items, tokens])

  const shown =
    filter === "available" ? available
      : filter === "mine" ? taken.filter(isMine)
      : [...available, ...taken]

  function release(item: PublicItem) {
    const claim = item.claim!
    const token = tokens[claim.id]
    startTransition(async () => {
      applyOptimistic({ type: "release", itemId: item.id })
      const ok = await releaseClaim(shareId, claim.id, token)
      if (ok) {
        forget(claim.id)
        toast("Released — someone else can get it now")
      } else {
        toast.error("Couldn't release that. Try again.")
      }
    })
  }

  function togglePurchased(item: PublicItem) {
    const claim = item.claim!
    const next = !claim.purchased
    startTransition(async () => {
      applyOptimistic({ type: "purchased", itemId: item.id, purchased: next })
      const ok = await setPurchased(shareId, claim.id, tokens[claim.id], next)
      if (!ok) toast.error("Couldn't update. Try again.")
    })
  }

  async function confirmClaim(item: PublicItem, name: string) {
    saveName(name)
    const res = await claimItem(shareId, item.id, name)
    if (res.ok) {
      save(res.claimId, res.token)
      setClaiming(null)
      toast.success("It's yours", { description: `Others will see you're getting “${item.title}”.` })
      return
    }
    setClaiming(null)
    if (res.error === "taken") toast.error("Someone just grabbed this one")
    else if (res.error === "owner") toast.error("You can't claim gifts on your own list")
    else toast.error("Couldn't claim that. Try again.")
    router.refresh()
  }

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-[max(4rem,env(safe-area-inset-bottom))]">
      {list.is_owner && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border bg-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm">
            <EyeOff className="mt-0.5 size-4 shrink-0" />
            This is what gifters see. Claims are hidden from you so you stay surprised.
          </p>
          <Link href="/dashboard" className={buttonVariants({ variant: "outline", className: "shrink-0" })}>
            Back to editing
          </Link>
        </div>
      )}

      <header className="mb-6 space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{list.title}</h1>
        {list.note && <p className="max-w-prose whitespace-pre-line text-muted-foreground">{list.note}</p>}
        {!list.is_owner && (
          <p className="text-sm text-muted-foreground">
            Claim something so nobody doubles up. The list owner won&apos;t see who claimed what.
          </p>
        )}
      </header>

      {!list.is_owner && items.length > 0 && (
        <div role="tablist" aria-label="Filter gifts" className="mb-4 flex gap-2 overflow-x-auto">
          {(
            [
              ["all", "All", available.length + taken.length],
              ["available", "Available", available.length],
              ...(mineCount > 0 ? [["mine", "Yours", mineCount] as const] : []),
            ] as const
          ).map(([value, label, count]) => (
            <button
              key={value}
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "h-10 shrink-0 rounded-full border px-4 text-sm transition-colors md:h-8 md:px-3",
                filter === value ? "border-foreground bg-foreground text-background" : "hover:bg-muted"
              )}
            >
              {label} <span className="opacity-60">{count}</span>
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center text-muted-foreground">
          <Gift className="size-6" />
          {items.length === 0
            ? "Nothing on this list yet. Check back soon."
            : filter === "available"
              ? "Everything's been claimed. 🎉"
              : "Nothing here."}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {shown.map((item) => (
            <GiftCard
              key={item.id}
              item={item}
              mine={isMine(item)}
              ownerView={list.is_owner}
              onClaim={() => setClaiming(item)}
              onRelease={() => release(item)}
              onTogglePurchased={() => togglePurchased(item)}
            />
          ))}
        </ul>
      )}

      <ClaimSheet item={claiming} onClose={() => setClaiming(null)} onConfirm={confirmClaim} />
    </div>
  )
}

function GiftCard({
  item,
  mine,
  ownerView,
  onClaim,
  onRelease,
  onTogglePurchased,
}: {
  item: PublicItem
  mine: boolean
  ownerView: boolean
  onClaim: () => void
  onRelease: () => void
  onTogglePurchased: () => void
}) {
  const claimedByOther = !!item.claim && !mine

  return (
    <li
      className={cn(
        "flex gap-3 rounded-xl border p-3 sm:flex-col sm:p-4",
        claimedByOther && "bg-muted/40",
        mine && "border-foreground/40"
      )}
    >
      <ItemThumb
        src={item.image_url}
        bg={item.image_bg}
        url={item.url}
        className={cn("size-20 sm:aspect-square sm:size-auto sm:w-full", claimedByOther && "opacity-50")}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className={cn("space-y-1", claimedByOther && "opacity-60")}>
          <p className="font-medium break-words">{item.title}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {item.price_text && <span>{item.price_text}</span>}
            <PriorityBadge priority={item.priority} />
          </div>
          {item.notes && <p className="whitespace-pre-line text-sm text-muted-foreground">{item.notes}</p>}
        </div>

        <div className="mt-auto space-y-2 pt-1">
          {mine && item.archived && (
            <p className="text-sm text-destructive">Removed from the list — you may not need to get this.</p>
          )}
          {mine && !item.archived && (
            <p className="flex items-center gap-1.5 text-sm font-medium">
              {item.claim!.purchased ? <PackageCheck className="size-4" /> : <Check className="size-4" />}
              {item.claim!.purchased ? "You bought this" : "You're getting this"}
            </p>
          )}
          {claimedByOther && (
            <p className="text-sm text-muted-foreground">
              {item.claim!.purchased ? "Bought" : "Claimed"} by{" "}
              <span className="font-medium text-foreground">{item.claim!.gifter_name}</span>
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {!item.claim && (
              <Button onClick={onClaim} disabled={ownerView} className="flex-1 sm:flex-none">
                <Gift /> I&apos;ll get this
              </Button>
            )}
            {mine && !item.archived && (
              <Button variant="outline" onClick={onTogglePurchased} className="flex-1 sm:flex-none">
                {item.claim!.purchased ? "Not bought yet" : "Mark as bought"}
              </Button>
            )}
            {mine && (
              <Button variant="ghost" onClick={onRelease} className="flex-1 sm:flex-none">
                <Undo2 /> Release
              </Button>
            )}
            {item.url && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "ghost", size: "icon" })}
                aria-label={`View ${item.title} in store`}
              >
                <ExternalLink />
              </a>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

function ClaimSheet({
  item,
  onClose,
  onConfirm,
}: {
  item: PublicItem | null
  onClose: () => void
  onConfirm: (item: PublicItem, name: string) => Promise<void>
}) {
  const [name, setName] = useState("")
  const [pending, setPending] = useState(false)
  const [lastItem, setLastItem] = useState<PublicItem | null>(null)

  // Prefill the saved name each time the sheet opens.
  if (item && item !== lastItem) {
    setLastItem(item)
    setName(getSavedName())
  }

  const shown = item ?? lastItem

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!item || !name.trim()) return
    setPending(true)
    await onConfirm(item, name.trim())
    setPending(false)
  }

  return (
    <ResponsiveSheet
      open={item !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Claim this gift"
      description={shown ? `“${shown.title}”` : undefined}
      footer={
        <Button type="submit" form="claim-form" size="lg" className="w-full md:w-auto" disabled={pending || !name.trim()}>
          {pending && <Loader2 className="animate-spin" />}
          Claim it
        </Button>
      }
    >
      <form id="claim-form" onSubmit={submit} className="space-y-2">
        <Label htmlFor="gifter-name">Your name</Label>
        <Input
          id="gifter-name"
          autoComplete="name"
          maxLength={60}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Aunt May"
        />
        <p className="text-sm text-muted-foreground">
          Other gifters will see your name. The list owner won&apos;t.
        </p>
      </form>
    </ResponsiveSheet>
  )
}
