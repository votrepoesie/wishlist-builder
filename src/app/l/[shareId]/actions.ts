"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"

export type ClaimResult =
  | { ok: true; claimId: string; token: string }
  | { ok: false; error: "taken" | "not_found" | "owner" | "invalid_name" | "unknown" }

const ShareId = z.string().regex(/^[a-z0-9]{6,20}$/)
const Uuid = z.uuid()
const Token = z.string().regex(/^[a-f0-9]{64}$/)

export async function claimItem(shareId: string, itemId: string, name: string): Promise<ClaimResult> {
  if (!ShareId.safeParse(shareId).success || !Uuid.safeParse(itemId).success) {
    return { ok: false, error: "not_found" }
  }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("claim_item", {
    p_item_id: itemId,
    p_gifter_name: name.slice(0, 60),
  })
  revalidatePath(`/l/${shareId}`)
  if (error || !data) return { ok: false, error: "unknown" }
  if (data.error) return { ok: false, error: data.error }
  return { ok: true, claimId: data.claim_id, token: data.token }
}

export async function releaseClaim(shareId: string, claimId: string, token: string): Promise<boolean> {
  if (!Uuid.safeParse(claimId).success || !Token.safeParse(token).success) return false
  const supabase = await createClient()
  const { data } = await supabase.rpc("release_claim", { p_claim_id: claimId, p_token: token })
  revalidatePath(`/l/${shareId}`)
  return data === true
}

export async function setPurchased(
  shareId: string,
  claimId: string,
  token: string,
  purchased: boolean
): Promise<boolean> {
  if (!Uuid.safeParse(claimId).success || !Token.safeParse(token).success) return false
  const supabase = await createClient()
  const { data } = await supabase.rpc("set_claim_purchased", {
    p_claim_id: claimId,
    p_token: token,
    p_purchased: purchased,
  })
  revalidatePath(`/l/${shareId}`)
  return data === true
}
