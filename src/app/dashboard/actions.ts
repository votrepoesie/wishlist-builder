"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { analyzeImageBg } from "@/lib/image-bg"
import { createClient } from "@/lib/supabase/server"

export type ActionResult = { ok: true } | { ok: false; error: string }

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()

const optionalUrl = z
  .string()
  .trim()
  .max(2000)
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || /^https?:\/\//i.test(v), "Link must start with http:// or https://")
  .nullable()
  .optional()

const ItemInput = z.object({
  title: z.string().trim().min(1, "Give it a name").max(200),
  url: optionalUrl,
  image_url: optionalUrl,
  price_text: optionalText(40),
  notes: optionalText(1000),
  priority: z.enum(["love", "like", "nice"]),
})

export type ItemInput = z.input<typeof ItemInput>

async function getOwnerContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Not signed in")
  const { data: list } = await supabase
    .from("lists")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at")
    .limit(1)
    .single()
  if (!list) throw new Error("List not found")
  return { supabase, listId: list.id as string }
}

function fail(error: unknown): ActionResult {
  if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Invalid input" }
  return { ok: false, error: error instanceof Error ? error.message : "Something went wrong" }
}

export async function createItem(input: ItemInput): Promise<ActionResult> {
  try {
    const data = ItemInput.parse(input)
    const { supabase, listId } = await getOwnerContext()
    const image_bg = data.image_url ? await analyzeImageBg(data.image_url) : null
    const { error } = await supabase.from("items").insert({ ...data, image_bg, list_id: listId })
    if (error) throw error
    revalidatePath("/dashboard")
    return { ok: true }
  } catch (e) {
    return fail(e)
  }
}

export async function updateItem(id: string, input: ItemInput): Promise<ActionResult> {
  try {
    const data = ItemInput.parse(input)
    const { supabase, listId } = await getOwnerContext()
    const { data: existing } = await supabase
      .from("items")
      .select("image_url, image_bg")
      .eq("id", id)
      .eq("list_id", listId)
      .single()
    const image_bg =
      !data.image_url ? null
        : existing?.image_url === data.image_url && existing.image_bg ? existing.image_bg
        : await analyzeImageBg(data.image_url)
    const { error } = await supabase
      .from("items")
      .update({ ...data, image_bg })
      .eq("id", id)
      .eq("list_id", listId)
    if (error) throw error
    revalidatePath("/dashboard")
    return { ok: true }
  } catch (e) {
    return fail(e)
  }
}

/** Soft delete so gifters who already claimed it can see it was removed. */
export async function archiveItem(id: string): Promise<ActionResult> {
  try {
    const { supabase, listId } = await getOwnerContext()
    const { error } = await supabase
      .from("items")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", id)
      .eq("list_id", listId)
    if (error) throw error
    revalidatePath("/dashboard")
    return { ok: true }
  } catch (e) {
    return fail(e)
  }
}

export async function restoreItem(id: string): Promise<ActionResult> {
  try {
    const { supabase, listId } = await getOwnerContext()
    const { error } = await supabase
      .from("items")
      .update({ archived_at: null })
      .eq("id", id)
      .eq("list_id", listId)
    if (error) throw error
    revalidatePath("/dashboard")
    return { ok: true }
  } catch (e) {
    return fail(e)
  }
}

export async function moveItem(id: string, direction: "up" | "down"): Promise<ActionResult> {
  try {
    const { supabase, listId } = await getOwnerContext()
    const { data: items, error } = await supabase
      .from("items")
      .select("id, position")
      .eq("list_id", listId)
      .is("archived_at", null)
      .order("position")
    if (error) throw error
    const i = items.findIndex((it) => it.id === id)
    const j = direction === "up" ? i - 1 : i + 1
    if (i < 0 || j < 0 || j >= items.length) return { ok: true }
    const a = items[i]
    const b = items[j]
    // Swap positions; nudge if equal so order actually changes.
    const aPos = b.position === a.position ? b.position + (direction === "up" ? -0.001 : 0.001) : b.position
    const [r1, r2] = await Promise.all([
      supabase.from("items").update({ position: aPos }).eq("id", a.id),
      supabase.from("items").update({ position: a.position }).eq("id", b.id),
    ])
    if (r1.error) throw r1.error
    if (r2.error) throw r2.error
    revalidatePath("/dashboard")
    return { ok: true }
  } catch (e) {
    return fail(e)
  }
}

const ListInput = z.object({
  title: z.string().trim().min(1, "Give your list a name").max(120),
  note: optionalText(500),
})

export async function updateList(input: z.input<typeof ListInput>): Promise<ActionResult> {
  try {
    const data = ListInput.parse(input)
    const { supabase, listId } = await getOwnerContext()
    const { error } = await supabase.from("lists").update(data).eq("id", listId)
    if (error) throw error
    revalidatePath("/dashboard")
    return { ok: true }
  } catch (e) {
    return fail(e)
  }
}
