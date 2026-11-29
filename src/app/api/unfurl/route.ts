import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { unfurl } from "@/lib/unfurl"

const Body = z.object({ url: z.url({ protocol: /^https?$/ }).max(2000) })

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "invalid url" }, { status: 400 })

  try {
    return NextResponse.json(await unfurl(parsed.data.url))
  } catch {
    return NextResponse.json({}, { status: 200 })
  }
}
