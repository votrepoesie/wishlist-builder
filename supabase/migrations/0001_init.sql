-- Wishlist Builder schema.
-- Spoiler guard: `claims` has RLS enabled with NO policies and no grants to
-- anon/authenticated, so list owners can never read who claimed what.
-- Only server code using the service-role key touches claims.

create extension if not exists pgcrypto;

create or replace function public.gen_share_id()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(
    substr('abcdefghjkmnpqrstuvwxyz23456789', (1 + floor(random() * 31))::int, 1), ''
  )
  from generate_series(1, 10);
$$;

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'My wishlist' check (char_length(title) between 1 and 120),
  note text check (char_length(note) <= 500),
  share_id text not null unique default public.gen_share_id(),
  created_at timestamptz not null default now()
);
create index lists_owner_id_idx on public.lists (owner_id);

create type public.item_priority as enum ('love', 'like', 'nice');

create table public.items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  url text check (char_length(url) <= 2000),
  image_url text check (char_length(image_url) <= 2000),
  price_text text check (char_length(price_text) <= 40),
  notes text check (char_length(notes) <= 1000),
  priority public.item_priority not null default 'like',
  position double precision not null default extract(epoch from now()),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index items_list_id_idx on public.items (list_id);

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null unique references public.items (id) on delete cascade,
  gifter_name text not null check (char_length(gifter_name) between 1 and 60),
  token_hash text not null,
  purchased boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.lists enable row level security;
alter table public.items enable row level security;
alter table public.claims enable row level security;

create policy "owners manage their lists" on public.lists
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "owners manage their items" on public.items
  for all to authenticated
  using (exists (
    select 1 from public.lists l
    where l.id = items.list_id and l.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.lists l
    where l.id = items.list_id and l.owner_id = (select auth.uid())
  ));

revoke all on public.claims from anon, authenticated;
revoke all on public.lists, public.items from anon;
