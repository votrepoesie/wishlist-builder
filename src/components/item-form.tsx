"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, Sparkles, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ItemThumb } from "@/components/item-thumb"
import { storeFromUrl } from "@/lib/store"
import { cn } from "@/lib/utils"
import { PRIORITIES, type Item, type Priority } from "@/lib/types"
import type { ItemInput } from "@/app/dashboard/actions"

type Fields = {
  url: string
  title: string
  price_text: string
  image_url: string
  notes: string
  priority: Priority
}

type Props = {
  id: string
  initial?: Item
  onSubmit: (input: ItemInput) => void
  error?: string | null
}

function looksLikeUrl(v: string) {
  try {
    const u = new URL(v.trim())
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes(".")
  } catch {
    return false
  }
}

export function ItemForm({ id, initial, onSubmit, error }: Props) {
  const [f, setF] = useState<Fields>({
    url: initial?.url ?? "",
    title: initial?.title ?? "",
    price_text: initial?.price_text ?? "",
    image_url: initial?.image_url ?? "",
    notes: initial?.notes ?? "",
    priority: initial?.priority ?? "like",
  })
  const [fetching, setFetching] = useState(false)
  const [filled, setFilled] = useState(false)
  const [priceMissing, setPriceMissing] = useState(false)
  // Why the lookup came back without a photo: the store refused us, or the page had none.
  const [noPhoto, setNoPhoto] = useState<"blocked" | "missing" | null>(null)
  const [photoOpen, setPhotoOpen] = useState(false)
  // Fields the user typed into — autofill never overwrites these.
  const touched = useRef(
    new Set<keyof Fields>(
      initial ? ["title", "price_text", ...(initial.image_url ? (["image_url"] as const) : [])] : []
    )
  )
  // Editing an item with no photo: look the link up again so we can say why.
  const lastFetched = useRef(initial?.image_url ? (initial.url ?? "") : "")

  const set = <K extends keyof Fields>(key: K, value: Fields[K], byUser = true) => {
    if (byUser) touched.current.add(key)
    setF((prev) => ({ ...prev, [key]: value }))
  }

  useEffect(() => {
    const url = f.url.trim()
    if (!looksLikeUrl(url) || url === lastFetched.current) return
    const controller = new AbortController()
    const t = setTimeout(async () => {
      lastFetched.current = url
      setFetching(true)
      setFilled(false)
      setPriceMissing(false)
      setNoPhoto(null)
      try {
        const res = await fetch("/api/unfurl", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url }),
          signal: controller.signal,
        })
        const data: { title?: string; image?: string; price?: string; blocked?: true } = await res.json()
        let any = false
        setF((prev) => {
          const next = { ...prev }
          if (data.title && !touched.current.has("title")) { next.title = data.title; any = true }
          if (data.price && !touched.current.has("price_text")) { next.price_text = data.price; any = true }
          if (data.image && !touched.current.has("image_url")) { next.image_url = data.image; any = true }
          return next
        })
        setFilled(any)
        setPriceMissing(!data.price && !touched.current.has("price_text"))
        if (!data.image && !touched.current.has("image_url")) {
          setNoPhoto(data.blocked ? "blocked" : "missing")
          setPhotoOpen(true)
        }
      } catch {
        // Autofill is best-effort; manual entry still works.
      } finally {
        if (!controller.signal.aborted) setFetching(false)
      }
    }, 450)
    return () => {
      clearTimeout(t)
      controller.abort()
    }
  }, [f.url])

  const store = storeFromUrl(looksLikeUrl(f.url) ? f.url.trim() : null)
  const showPhotoHelp = !f.image_url && !!store && !fetching

  return (
    <form
      id={id}
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(f)
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={`${id}-url`}>Link</Label>
        <Input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="Paste a product link (optional)"
          value={f.url}
          onChange={(e) => set("url", e.target.value)}
        />
        <p className="flex h-4 items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {fetching ? (
            <><Loader2 className="size-3 animate-spin" /> Looking up details…</>
          ) : noPhoto === "blocked" && store ? (
            <>{store.name} blocked us, so we guessed the name from the link.</>
          ) : filled ? (
            <><Sparkles className="size-3" /> Filled in from the link. Edit anything.</>
          ) : null}
        </p>
      </div>

      <div className="flex gap-3">
        {f.image_url && (
          <div className="relative">
            <ItemThumb src={f.image_url} url={f.url} className="size-20" />
            <button
              type="button"
              onClick={() => set("image_url", "")}
              className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full border bg-background shadow-sm"
              aria-label="Remove photo"
            >
              <X className="size-3" />
            </button>
          </div>
        )}
        <div className="flex-1 space-y-2">
          <Label htmlFor={`${id}-title`}>What is it?</Label>
          <Input
            id={`${id}-title`}
            required
            maxLength={200}
            placeholder="e.g. Wool scarf"
            value={f.title}
            onChange={(e) => set("title", e.target.value)}
            disabled={fetching && !f.title}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${id}-price`}>Price</Label>
        {priceMissing && !f.price_text && (
          <p className="text-xs text-muted-foreground">
            This store hides its price from us. Add it if you know it, or leave it blank.
          </p>
        )}
        <Input
          id={`${id}-price`}
          maxLength={40}
          placeholder="Optional"
          value={f.price_text}
          onChange={(e) => set("price_text", e.target.value)}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">How much do you want it?</legend>
        <div role="radiogroup" className="grid grid-cols-3 gap-2">
          {PRIORITIES.map((p) => (
            <button
              key={p.value}
              type="button"
              role="radio"
              aria-checked={f.priority === p.value}
              onClick={() => set("priority", p.value)}
              className={cn(
                "h-11 rounded-lg border px-2 text-sm transition-colors md:h-9",
                f.priority === p.value
                  ? "border-foreground bg-foreground text-background"
                  : "border-input hover:bg-muted"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor={`${id}-notes`}>Notes for gifters</Label>
        <Textarea
          id={`${id}-notes`}
          maxLength={1000}
          rows={2}
          placeholder="Size, color, any store is fine…"
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </div>

      <details
        className="group text-sm"
        open={photoOpen}
        onToggle={(e) => setPhotoOpen(e.currentTarget.open)}
      >
        <summary className="cursor-pointer text-muted-foreground select-none hover:text-foreground">
          {f.image_url ? "Photo link" : "Add a photo"}
        </summary>
        {showPhotoHelp && store && (
          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
            <p>
              {noPhoto === "blocked"
                ? `${store.name} doesn't let us grab its photos, so gifters will see the ${store.name} logo instead.`
                : noPhoto === "missing"
                  ? `We couldn't find a photo at that link, so gifters will see the ${store.name} logo instead.`
                  : `Gifters will see the ${store.name} logo until you add a photo.`}
            </p>
            <p>
              To add one, open the product page, right-click or press and hold the photo, choose
              Copy Image Address, and paste it here.
            </p>
          </div>
        )}
        <Input
          className="mt-2"
          type="url"
          inputMode="url"
          placeholder="https://…"
          value={f.image_url}
          onChange={(e) => set("image_url", e.target.value)}
          aria-label="Photo link"
        />
      </details>

      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  )
}
