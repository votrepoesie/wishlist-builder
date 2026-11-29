"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Loader2, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

export function LoginForm() {
  const router = useRouter()
  const linkError = useSearchParams().get("error") === "link"
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [step, setStep] = useState<"email" | "sent">("email")
  const [pending, setPending] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  async function sendLink(e?: React.FormEvent) {
    e?.preventDefault()
    setPending(true)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    })
    setPending(false)
    if (error) {
      toast.error(
        error.status === 429
          ? "Too many emails sent. Wait a few minutes, then try again."
          : error.message
      )
      return
    }
    setCooldown(60)
    if (step === "sent") toast.success("Sent another email")
    setStep("sent")
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    const supabase = createClient()
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: "email",
    })
    if (error) {
      setPending(false)
      toast.error("That code didn't work. Check it or send a new one.")
      return
    }
    router.replace("/dashboard")
    router.refresh()
  }

  if (step === "sent") {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <MailCheck className="size-8 text-muted-foreground" />
          <h1 className="text-2xl font-semibold tracking-tight">Check your inbox</h1>
          <p className="text-muted-foreground">
            We sent a sign-in link to <span className="font-medium text-foreground">{email}</span>.
            Open it on this device, or enter the code from the email.
          </p>
          <p className="text-sm text-muted-foreground">
            Not there after a minute? Check Spam and Promotions — it comes from Supabase.
          </p>
        </div>
        <form onSubmit={verifyCode} className="space-y-3">
          <Label htmlFor="code">Code</Label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="123456"
            className="tracking-widest"
          />
          <Button type="submit" size="lg" className="w-full" disabled={pending || code.length < 6}>
            {pending && <Loader2 className="animate-spin" />}
            Sign in
          </Button>
        </form>
        <div className="flex flex-col gap-1 sm:flex-row">
          <Button
            variant="ghost"
            className="flex-1"
            disabled={pending || cooldown > 0}
            onClick={() => sendLink()}
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend email"}
          </Button>
          <Button variant="ghost" className="flex-1" onClick={() => setStep("email")}>
            Use a different email
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={sendLink} className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-muted-foreground">No password. We&apos;ll email you a link.</p>
      </div>
      {linkError && (
        <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          That link expired or was opened in a different browser. If you were confirming your email,
          you&apos;re all set — enter it below to open your list here.
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoFocus
        />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Email me a link
      </Button>
    </form>
  )
}
