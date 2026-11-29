"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

export const SAVE_EMAIL_INPUT_ID = "save-list-email"

/** Shown to guests in place of the share link: one email field unlocks sharing. */
export function SaveListCard() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [pending, setPending] = useState(false)
  const [taken, setTaken] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    setTaken(false)
    const { error } = await createClient().auth.updateUser(
      { email: email.trim() },
      { emailRedirectTo: `${window.location.origin}/auth/callback` }
    )
    setPending(false)
    if (error) {
      if (error.code === "email_exists") setTaken(true)
      else if (error.status === 429) toast.error("Too many emails sent. Wait a few minutes, then try again.")
      else toast.error(error.message)
      return
    }
    toast.success("Your share link is ready", {
      description: "We also emailed you a link so you can open this list on other devices.",
    })
    router.refresh()
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="space-y-1">
        <h2 className="text-sm font-medium">Ready to share?</h2>
        <p className="text-sm text-muted-foreground">
          Add your email to get your share link. It also saves your list so you can find it again on any
          device.
        </p>
      </div>
      <form onSubmit={save} className="flex flex-col gap-2 sm:flex-row">
        <Label htmlFor={SAVE_EMAIL_INPUT_ID} className="sr-only">
          Email
        </Label>
        <Input
          id={SAVE_EMAIL_INPUT_ID}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="sm:flex-1"
        />
        <Button type="submit" disabled={pending} className="sm:w-auto">
          {pending && <Loader2 className="animate-spin" />}
          Get share link
        </Button>
      </form>
      {taken && (
        <p className="text-sm text-muted-foreground">
          That email already has a list.{" "}
          <Link href="/login" className="text-foreground underline underline-offset-4">
            Sign in to open it
          </Link>{" "}
          — items added here won&apos;t move over.
        </p>
      )}
    </section>
  )
}
