import Link from "next/link"
import { Gift, EyeOff, Users } from "lucide-react"
import { StartButton } from "@/components/start-button"

// Signed-in visitors are redirected to /dashboard by proxy.ts.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-10 px-4 py-16 pb-[max(4rem,env(safe-area-inset-bottom))]">
      <div className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Make a wishlist. Keep the surprise.
        </h1>
        <p className="text-lg text-muted-foreground">
          Add the things you want, share one link, and let friends and family claim gifts —
          without you ever seeing who&apos;s getting what.
        </p>
      </div>

      <ul className="space-y-4 text-sm">
        <li className="flex gap-3">
          <Gift className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <span>Paste a product link and we fill in the name, photo and price.</span>
        </li>
        <li className="flex gap-3">
          <Users className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <span>Gifters see what&apos;s taken, so nobody buys the same thing twice.</span>
        </li>
        <li className="flex gap-3">
          <EyeOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <span>Claims are hidden from you. No spoilers.</span>
        </li>
      </ul>

      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
        <StartButton className="w-full sm:w-auto" />
        <p className="text-center text-sm text-muted-foreground sm:text-left">
          No sign-up needed.{" "}
          <Link href="/login" className="text-foreground underline underline-offset-4">
            I already have a list
          </Link>
        </p>
      </div>
    </main>
  )
}
