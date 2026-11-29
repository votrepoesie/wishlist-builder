import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { Skeleton } from "@/components/ui/skeleton"
import { createClient } from "@/lib/supabase/server"
import type { PublicList } from "@/lib/types"
import { GifterList } from "./gifter-list"

export const metadata: Metadata = {
  title: "Wishlist",
  robots: { index: false, follow: false },
}

export default function SharedListPage({ params }: PageProps<"/l/[shareId]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <SharedList params={params} />
    </Suspense>
  )
}

async function SharedList({ params }: { params: PageProps<"/l/[shareId]">["params"] }) {
  const { shareId } = await params
  if (!/^[a-z0-9]{6,20}$/.test(shareId)) notFound()

  await connection()
  const supabase = await createClient()
  // Claims are stripped in Postgres when the viewer is the list owner.
  const { data } = await supabase.rpc("get_public_list", { p_share_id: shareId })
  const list = data as PublicList | null
  if (!list) notFound()

  return (
    <>
      <title>{`${list.title} · Wishlist`}</title>
      <GifterList shareId={shareId} list={list} />
    </>
  )
}

function ListSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 pt-6" aria-busy="true">
      <Skeleton className="h-9 w-1/2" />
      <Skeleton className="h-4 w-3/4 max-w-md" />
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl sm:h-80" />
        ))}
      </div>
    </div>
  )
}
