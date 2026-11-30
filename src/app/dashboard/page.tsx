import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Skeleton } from "@/components/ui/skeleton"
import { createClient } from "@/lib/supabase/server"
import type { OwnerItem } from "@/lib/types"
import { OwnerList } from "./owner-list"

export const metadata: Metadata = { title: "Your list" }

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  )
}

async function Dashboard() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  let { data: list } = await supabase
    .from("lists")
    .select("id, title, note, share_id")
    .eq("owner_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle()

  if (!list) {
    const { data: created, error } = await supabase
      .from("lists")
      .insert({ title: "My holiday wishlist" })
      .select("id, title, note, share_id")
      .single()
    if (error) throw error
    list = created
  }

  // NOTE: never select from `claims` here — owners must not see who bought what.
  const { data: items } = await supabase
    .from("items")
    .select("id, title, url, image_url, image_bg, price_text, notes, priority, position")
    .eq("list_id", list.id)
    .is("archived_at", null)
    .order("position")

  const account = {
    isGuest: user.is_anonymous === true,
    email: user.email || null,
    pendingEmail: user.new_email || null,
  }

  return <OwnerList list={list} items={(items ?? []) as OwnerItem[]} account={account} />
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 pt-6" aria-busy="true">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-36 w-full rounded-xl" />
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-16 rounded-lg sm:size-20" />
            <div className="flex-1 space-y-2 py-1">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
