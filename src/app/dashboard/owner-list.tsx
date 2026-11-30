"use client"

import { useOptimistic, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Loader2,
  LogOut,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ItemForm } from "@/components/item-form"
import { ItemThumb } from "@/components/item-thumb"
import { PriorityBadge } from "@/components/priority-badge"
import { ResponsiveSheet } from "@/components/responsive-sheet"
import { SAVE_EMAIL_INPUT_ID, SaveListCard } from "@/components/save-list-card"
import { ShareBar } from "@/components/share-bar"
import { createClient } from "@/lib/supabase/client"
import type { OwnerItem } from "@/lib/types"
import {
  archiveItem,
  createItem,
  moveItem,
  restoreItem,
  updateItem,
  updateList,
  type ActionResult,
  type ItemInput,
} from "./actions"

type List = { id: string; title: string; note: string | null; share_id: string }

type OptimisticAction =
  | { type: "remove"; id: string }
  | { type: "move"; id: string; direction: "up" | "down" }

function reducer(items: OwnerItem[], action: OptimisticAction) {
  if (action.type === "remove") return items.filter((i) => i.id !== action.id)
  const i = items.findIndex((it) => it.id === action.id)
  const j = action.direction === "up" ? i - 1 : i + 1
  if (i < 0 || j < 0 || j >= items.length) return items
  const next = [...items]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

type Account = { isGuest: boolean; email: string | null; pendingEmail: string | null }

export function OwnerList({ list, items, account }: { list: List; items: OwnerItem[]; account: Account }) {
  const unsaved = account.isGuest && !account.pendingEmail
  const [optimisticItems, applyOptimistic] = useOptimistic(items, reducer)
  const [, startTransition] = useTransition()
  const [editing, setEditing] = useState<OwnerItem | "new" | null>(null)
  const [editingList, setEditingList] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  async function signOut() {
    await createClient().auth.signOut()
    router.replace("/")
    router.refresh()
  }

  function focusSaveEmail() {
    const input = document.getElementById(SAVE_EMAIL_INPUT_ID)
    input?.scrollIntoView({ behavior: "smooth", block: "center" })
    // Wait for the menu to close and return focus before moving it.
    setTimeout(() => input?.focus(), 50)
  }

  function openEditor(target: OwnerItem | "new") {
    setFormError(null)
    setEditing(target)
  }

  async function saveItem(input: ItemInput) {
    setSaving(true)
    setFormError(null)
    const res = editing === "new" || !editing ? await createItem(input) : await updateItem(editing.id, input)
    setSaving(false)
    if (!res.ok) {
      setFormError(res.error)
      return
    }
    toast.success(editing === "new" ? "Added to your list" : "Saved")
    setEditing(null)
  }

  function run(action: OptimisticAction, call: () => Promise<ActionResult>, onOk?: () => void) {
    startTransition(async () => {
      applyOptimistic(action)
      const res = await call()
      if (!res.ok) toast.error(res.error)
      else onOk?.()
    })
  }

  function remove(item: OwnerItem) {
    run({ type: "remove", id: item.id }, () => archiveItem(item.id), () =>
      toast("Removed from your list", {
        action: {
          label: "Undo",
          onClick: () => startTransition(async () => void (await restoreItem(item.id))),
        },
      })
    )
  }

  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-16">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{list.title}</h1>
          {list.note && <p className="text-muted-foreground">{list.note}</p>}
          <button
            onClick={() => setEditingList(true)}
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Edit title
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button onClick={() => openEditor("new")} className="hidden md:inline-flex">
            <Plus /> Add item
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account" />}>
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                  {unsaved ? "Saved on this device only" : (account.email ?? account.pendingEmail)}
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              {unsaved ? (
                <DropdownMenuItem onClick={focusSaveEmail}>
                  <Mail /> Save your list
                </DropdownMenuItem>
              ) : account.isGuest ? null : (
                <DropdownMenuItem onClick={signOut}>
                  <LogOut /> Sign out
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {unsaved ? (
        <SaveListCard />
      ) : (
        <ShareBar
          shareId={list.share_id}
          title={list.title}
          unconfirmedEmail={account.isGuest ? account.pendingEmail : null}
        />
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">
          {optimisticItems.length} {optimisticItems.length === 1 ? "item" : "items"}
        </h2>

        {optimisticItems.length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center">
            <p className="text-muted-foreground">Your list is empty. Add the first thing you&apos;d love to get.</p>
            <Button onClick={() => openEditor("new")}>
              <Plus /> Add item
            </Button>
          </div>
        ) : (
          <ul className="divide-y rounded-xl border">
            {optimisticItems.map((item, index) => (
              <li key={item.id} className="flex items-start gap-3 p-3 sm:gap-4 sm:p-4">
                <button
                  onClick={() => openEditor(item)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left sm:gap-4"
                  aria-label={`Edit ${item.title}`}
                >
                  <ItemThumb src={item.image_url} bg={item.image_bg} url={item.url} className="size-16 sm:size-20" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium break-words">{item.title}</p>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      {item.price_text && <span>{item.price_text}</span>}
                      <PriorityBadge priority={item.priority} />
                    </div>
                    {item.notes && <p className="line-clamp-2 text-sm text-muted-foreground">{item.notes}</p>}
                  </div>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="ghost" size="icon" className="-mr-1 shrink-0" aria-label={`Options for ${item.title}`} />}
                  >
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-44">
                    <DropdownMenuItem onClick={() => openEditor(item)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    {item.url && (
                      <DropdownMenuItem
                        render={<a href={item.url} target="_blank" rel="noopener noreferrer" />}
                      >
                        <ExternalLink /> Open link
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      disabled={index === 0}
                      onClick={() => run({ type: "move", id: item.id, direction: "up" }, () => moveItem(item.id, "up"))}
                    >
                      <ArrowUp /> Move up
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={index === optimisticItems.length - 1}
                      onClick={() => run({ type: "move", id: item.id, direction: "down" }, () => moveItem(item.id, "down"))}
                    >
                      <ArrowDown /> Move down
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => remove(item)}>
                      <Trash2 /> Remove
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Thumb-reachable add button on phones */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <Button size="lg" className="w-full" onClick={() => openEditor("new")}>
          <Plus /> Add item
        </Button>
      </div>

      <ResponsiveSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === "new" ? "Add item" : "Edit item"}
        footer={
          <Button type="submit" form="item-form" size="lg" className="w-full md:w-auto" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            {editing === "new" ? "Add to list" : "Save"}
          </Button>
        }
      >
        {editing !== null && (
          <ItemForm
            key={editing === "new" ? "new" : editing.id}
            id="item-form"
            initial={editing === "new" ? undefined : editing}
            onSubmit={saveItem}
            error={formError}
          />
        )}
      </ResponsiveSheet>

      <ListSettingsSheet list={list} open={editingList} onOpenChange={setEditingList} />
    </div>
  )
}

function ListSettingsSheet({
  list,
  open,
  onOpenChange,
}: {
  list: List
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [title, setTitle] = useState(list.title)
  const [note, setNote] = useState(list.note ?? "")
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await updateList({ title, note })
    setSaving(false)
    if (!res.ok) return toast.error(res.error)
    onOpenChange(false)
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit list"
      footer={
        <Button type="submit" form="list-form" size="lg" className="w-full md:w-auto" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          Save
        </Button>
      }
    >
      <form id="list-form" onSubmit={save} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="list-title">Title</Label>
          <Input id="list-title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="list-note">Message to gifters</Label>
          <Textarea
            id="list-note"
            maxLength={500}
            rows={3}
            placeholder="Thank you! Anything secondhand is great too."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </form>
    </ResponsiveSheet>
  )
}
