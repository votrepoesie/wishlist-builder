# Wishlist Builder

Make a wishlist, share one link, let friends claim gifts — without spoiling the surprise.

Next.js 16 (App Router, Cache Components) · Tailwind v4 · shadcn/ui (Base UI) · Supabase.

## Run

```bash
npm install
npm run dev   # http://localhost:3000
```

`.env.local` needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. No service-role key is used.

## How the no-spoiler guarantee works

- `claims` table: RLS on, no policies, no grants to `anon`/`authenticated`. Nobody can read it directly.
- Gifters go through `SECURITY DEFINER` functions (`supabase/migrations/0002_gifter_rpc.sql`):
  - `get_public_list(share_id)` returns claims **only when the caller isn't the list owner**.
  - `claim_item` returns a random token; only its sha256 is stored. The gifter's browser keeps the token
    (localStorage) to release a claim or mark it bought.
  - Unique `claims.item_id` stops two people claiming the same thing.
- Removing an item soft-deletes it, so a gifter who already claimed it sees "Removed from the list".

## Routes

| Route | Who | What |
| --- | --- | --- |
| `/` | anyone | Landing |
| `/login` | owner | Magic link + 6-digit code fallback |
| `/dashboard` | owner | Add/edit/reorder/remove items, share link |
| `/l/[shareId]` | gifters | Claim, release, mark bought. Owner sees preview with claims hidden |
| `/api/unfurl` | owner | Product link → title/image/price (SSRF-guarded) |

## Supabase auth setup (dashboard → Authentication)

- **URL Configuration**: Site URL `http://localhost:3000` (add production URL later); redirect URLs `http://localhost:3000/**`.
- **Email templates — both "Confirm signup" (first sign-in) and "Magic Link" (later sign-ins)** — so links work even when opened in a different browser (e.g. phone mail app), and so the code fallback works, use:

  ```html
  <h2>Sign in to your wishlist</h2>
  <p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Sign in</a></p>
  <p>Or enter this code: <strong>{{ .Token }}</strong></p>
  ```
