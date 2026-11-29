import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refreshes the session cookie. Do not remove.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname

  // If Supabase falls back to the Site URL (redirect not allow-listed), the
  // PKCE code lands on "/" — forward it to the real callback.
  const code = request.nextUrl.searchParams.get("code")
  if (code && !path.startsWith("/auth/")) {
    const url = request.nextUrl.clone()
    url.pathname = "/auth/callback"
    url.search = `?code=${encodeURIComponent(code)}`
    return NextResponse.redirect(url)
  }

  if (!user && path.startsWith("/dashboard")) {
    return redirectWithCookies(request, response, "/login")
  }
  if (user && (path === "/" || (path === "/login" && !user.is_anonymous))) {
    return redirectWithCookies(request, response, "/dashboard")
  }

  return response
}

function redirectWithCookies(request: NextRequest, from: NextResponse, pathname: string) {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  url.search = ""
  const res = NextResponse.redirect(url)
  // Keep any refreshed session cookies.
  from.cookies.getAll().forEach((c) => res.cookies.set(c))
  return res
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
