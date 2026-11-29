"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"

/** Starts a guest list instantly. Email is asked for later, when sharing. */
export function StartButton({ className }: { className?: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function start() {
    setPending(true)
    const { error } = await createClient().auth.signInAnonymously()
    if (error) {
      // Guest lists unavailable (e.g. disabled in Supabase) — fall back to email sign-in.
      router.push("/login")
      return
    }
    router.replace("/dashboard")
    router.refresh()
  }

  return (
    <Button size="lg" className={className} onClick={start} disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      Start your list
    </Button>
  )
}
